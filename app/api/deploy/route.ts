
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS, getBotRepository } from "@/lib/bots";
import { deployToRender } from "@/lib/render";
import { createUptimeMonitor } from "@/lib/uptimerobot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;
const DEPLOYMENT_DAYS = 35;

function createSafeName(projectName: string, deploymentId: string) {
  const base = projectName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/-git-/g, "-source-")
    .replace(/^-|-$/g, "")
    .slice(0, 28)
    .replace(/-git$/g, "-source")
    .replace(/-+$/g, "");

  const uniqueSuffix = deploymentId.replace(/-/g, "").slice(0, 10);

  return `${base || "scanty-bot"}-${uniqueSuffix}`;
}

/**
 * Atomically reserve the deployment fee.
 * Two simultaneous requests cannot spend the same wallet balance.
 */
async function reserveDeploymentFee(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string
): Promise<boolean> {
  const users = db.collection<any>("users");

  const result = await users.updateOne(
    {
      _id: userId,
      reservedDeploymentIds: { $ne: deploymentId },
      $expr: {
        $gte: [
          { $ifNull: ["$balanceGhs", 0] },
          BOT_PRICE_GHS,
        ],
      },
    },
    {
      $inc: {
        balanceGhs: -BOT_PRICE_GHS,
      },
      $addToSet: {
        reservedDeploymentIds: deploymentId,
      },
    }
  );

  return result.modifiedCount === 1;
}

/**
 * Refund a reservation only once.
 */
async function refundDeploymentFee(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string
): Promise<boolean> {
  const users = db.collection<any>("users");

  const result = await users.updateOne(
    {
      _id: userId,
      reservedDeploymentIds: deploymentId,
      refundedDeploymentIds: { $ne: deploymentId },
    },
    {
      $inc: {
        balanceGhs: BOT_PRICE_GHS,
      },
      $addToSet: {
        refundedDeploymentIds: deploymentId,
      },
    }
  );

  return result.modifiedCount === 1;
}

function isDefiniteRenderRejection(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : String(error);

  // These responses mean Render rejected the request.
  // Network failures and timeouts are deliberately not treated
  // as definite rejection because Render may have created the service.
  return /Render API request failed \((400|401|403|404|409|422)\)/i.test(
    message
  );
}

export async function POST(request: NextRequest) {
  let deploymentId: string | undefined;
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;
  let userId: string | undefined;
  let reservationMade = false;
  let deploymentRecordCreated = false;
  let renderRequestStarted = false;

  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Please sign in first." },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Account not found." },
        { status: 401 }
      );
    }

    userId = user.id;

    const body = await request.json();
    const botId = String(body.bot_id ?? "");
    const projectName = String(body.project_name ?? "").trim();
    const sessionId = body.session_id;

    if (!botId || !projectName || typeof sessionId !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: "Bot, service name and Session ID are required.",
        },
        { status: 400 }
      );
    }

    if (
      projectName.length > 40 ||
      !/^[a-zA-Z0-9 _-]+$/.test(projectName)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Service name must be 40 characters or fewer and use letters, numbers, spaces, or hyphens.",
        },
        { status: 400 }
      );
    }

    if (!sessionId.trim() || sessionId.length > 20000) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid Session ID." },
        { status: 400 }
      );
    }

    const bot = BOTS.find((item) => item.id === botId);

    if (!bot || bot.status !== "available") {
      return NextResponse.json(
        {
          success: false,
          error: "This bot is not currently available for deployment.",
        },
        { status: 400 }
      );
    }

    const repository = getBotRepository(bot);

    if (!repository) {
      return NextResponse.json(
        {
          success: false,
          error: "This bot's source repository has not been configured.",
        },
        { status: 503 }
      );
    }

    if (bot.id === "keith-md" && !process.env.MONGODB_URI?.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: "KEITH deployment storage is not configured.",
        },
        { status: 503 }
      );
    }

    db = await getDatabase();
    deploymentId = randomUUID();

    // IMPORTANT: Charge before contacting Render.
    // This is an atomic MongoDB operation.
    reservationMade = await reserveDeploymentFee(
      db,
      user.id,
      deploymentId
    );

    if (!reservationMade) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Insufficient SCANTY HOST balance. You need GHS 10.00 available for each deployment.",
          requiredGhs: BOT_PRICE_GHS,
        },
        { status: 402 }
      );
    }

    const createdAt = new Date();
    const expiresAt = new Date(
      createdAt.getTime() +
        DEPLOYMENT_DAYS * 24 * 60 * 60 * 1000
    );

    const serviceName = createSafeName(projectName, deploymentId);

    // Record the already-paid deployment before creating the service.
    await db.collection("bots").insertOne({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      name: projectName,
      type: bot.name,

      status: "provisioning",
      provider: "render",

      providerProjectId: null,
      providerEnvironmentId: null,
      serviceId: null,
      providerDeploymentId: null,

      appName: serviceName,
      templateId: bot.id,
      repository,
      branch: bot.branch || "main",

      priceGhs: BOT_PRICE_GHS,
      chargedGhs: BOT_PRICE_GHS,
      paymentStatus: "paid",

      days: DEPLOYMENT_DAYS,
      createdAt,
      expiresAt,
      updatedAt: createdAt,
    });

    deploymentRecordCreated = true;

    try {
      // Preserve all existing bot environment variables.
      // Set the Session ID last so it cannot be overwritten.
      const variables: Record<string, string> = {
        ...((bot.railwayEnvVars || {}) as Record<string, string>),
        [bot.sessionEnvVar || "SESSION_ID"]: sessionId.trim(),
      };

      // KEITH restores its WhatsMulti authentication namespace
      // from the same MongoDB used by SCANTY HOST.
      if (bot.id === "keith-md") {
        const mongoUri = process.env.MONGODB_URI?.trim();
        const mongoDb = process.env.MONGODB_DB?.trim();

        if (!mongoUri) {
          throw new Error(
            "SCANTY HOST MONGODB_URI is not configured for KEITH deployment"
          );
        }

        variables.MONGODB_URI = mongoUri;

        if (mongoDb) {
          variables.MONGODB_DB = mongoDb;
        }
      }

      const env = Object.entries(variables)
        .filter(
          ([key, value]) =>
            Boolean(key.trim()) && typeof value === "string"
        )
        .map(([key, value]) => ({
          key,
          value,
        }));

      renderRequestStarted = true;

      const result = await deployToRender({
        name: serviceName,
        repoFullName: repository,
        branch: bot.branch || "main",
        buildCommand: bot.buildCommand || "npm install",
        startCommand: bot.startCommand || "npm start",
        envVars: env,
        autoDeploy: true,
        plan: "free",
        region: "oregon",
      });

      const serviceId = result.serviceId;
      const providerDeploymentId = result.deploymentId;
      const returnedUrl = result.url;

      if (!serviceId) {
        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "deployment_unknown",
              provider: "render",
              paymentStatus: "paid",
              chargedGhs: BOT_PRICE_GHS,
              deploymentError:
                "Render returned an incomplete service response.",
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json(
          {
            success: false,
            deploymentId,
            status: "deployment_unknown",
            paymentStatus: "paid",
            chargedGhs: BOT_PRICE_GHS,
            error:
              "Render returned an incomplete response. Your payment is reserved while the deployment is checked. Contact support if it does not appear.",
          },
          { status: 502 }
        );
      }

      // Save the Render service details.
      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "building",
            provider: "render",
            providerProjectId: null,
            providerEnvironmentId: null,
            serviceId,
            providerDeploymentId: providerDeploymentId || null,
            appName: serviceName,
            url: returnedUrl || null,
            paymentStatus: "paid",
            chargedGhs: BOT_PRICE_GHS,
            updatedAt: new Date(),
          },
        }
      );

      // UptimeRobot is optional. Its failure must never fail
      // or cancel the Render deployment.
      let uptimeMonitorId: string | null = null;
      let monitoringStatus = "waiting_for_url";

      if (returnedUrl) {
        try {
          const monitor = await createUptimeMonitor(
            `SCANTY HOST - ${projectName}`,
            returnedUrl
          );

          uptimeMonitorId = monitor.id;
          monitoringStatus = "monitoring";
        } catch (monitorError) {
          monitoringStatus = "setup_failed";

          console.error(
            "UptimeRobot monitor setup failed:",
            monitorError instanceof Error
              ? monitorError.message
              : "Unknown error"
          );
        }
      }

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            uptimeMonitorId,
            monitoringProvider: "uptimerobot",
            monitoringStatus,
            monitoringUrl: returnedUrl || null,
            monitoringUpdatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        deploymentId,
        provider: "render",
        serviceId,
        providerDeploymentId: providerDeploymentId || null,
        appName: serviceName,
        status: "building",
        paymentStatus: "paid",
        chargedGhs: BOT_PRICE_GHS,
        chargePending: false,
        days: DEPLOYMENT_DAYS,
        expiresAt: expiresAt.toISOString(),
        url: returnedUrl,
        monitoring: {
          provider: "uptimerobot",
          status: monitoringStatus,
          monitorId: uptimeMonitorId,
        },
      });
    } catch (error) {
      console.error("Render deployment error:", error);

      const errorMessage =
        error instanceof Error
          ? error.message
          : "Unable to confirm Render deployment.";

      // If Render definitely rejected the creation request,
      // refund the fee. A timeout or network failure is ambiguous:
      // Render may already have created the service.
      if (
        !renderRequestStarted ||
        isDefiniteRenderRejection(error)
      ) {
        await refundDeploymentFee(
          db,
          user.id,
          deploymentId
        );

        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "failed",
              paymentStatus: "refunded",
              chargedGhs: 0,
              refundedGhs: BOT_PRICE_GHS,
              deploymentError: errorMessage,
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json(
          {
            success: false,
            deploymentId,
            status: "failed",
            paymentStatus: "refunded",
            chargedGhs: 0,
            refundedGhs: BOT_PRICE_GHS,
            error:
              "Render rejected the deployment. Your GHS 10.00 has been refunded.",
          },
          { status: 502 }
        );
      }

      // Do not refund an ambiguous request. Render might have
      // created the service even though the response was lost.
      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "deployment_unknown",
            paymentStatus: "paid",
            chargedGhs: BOT_PRICE_GHS,
            deploymentError: errorMessage,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: "deployment_unknown",
          paymentStatus: "paid",
          chargedGhs: BOT_PRICE_GHS,
          error:
            "Render's response could not be confirmed. Your payment is reserved while we check whether the service was created. Please contact support before retrying.",
        },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error("Deployment request error:", error);

    // If the fee was reserved but the bot record could not be
    // created, safely refund the reservation.
    if (
      db &&
      deploymentId &&
      userId &&
      reservationMade &&
      !deploymentRecordCreated
    ) {
      try {
        await refundDeploymentFee(db, userId, deploymentId);
      } catch (refundError) {
        console.error(
          "Deployment reservation refund failed:",
          refundError
        );
      }
    }

    // If a deployment record exists, preserve its payment state.
    // Do not automatically refund a potentially created service.
    if (db && deploymentId && userId && deploymentRecordCreated) {
      try {
        await db.collection("bots").updateOne(
          { deploymentId, userId },
          {
            $set: {
              status: "deployment_unknown",
              paymentStatus: "paid",
              chargedGhs: BOT_PRICE_GHS,
              updatedAt: new Date(),
            },
          }
        );
      } catch (updateError) {
        console.error(
          "Could not update uncertain deployment:",
          updateError
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        deploymentId: deploymentId ?? null,
        chargedGhs:
          reservationMade && deploymentRecordCreated
            ? BOT_PRICE_GHS
            : 0,
        error:
          "Unable to confirm the deployment request. Please check your deployments before trying again.",
      },
      { status: 500 }
    );
  }
}
