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

export async function POST(request: NextRequest) {
  let deploymentId: string | undefined;
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;
  let userId: string | undefined;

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

    db = await getDatabase();

    const users = db.collection<{
      _id: string;
      balanceGhs?: number;
    }>("users");

    const wallet = await users.findOne(
      { _id: user.id },
      { projection: { balanceGhs: 1 } }
    );

    if (Number(wallet?.balanceGhs ?? 0) < BOT_PRICE_GHS) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Insufficient SCANTY HOST balance. You need GHS 10.00 to deploy a bot.",
        },
        { status: 402 }
      );
    }

    deploymentId = randomUUID();

    const createdAt = new Date();
    const expiresAt = new Date(
      createdAt.getTime() +
        DEPLOYMENT_DAYS * 24 * 60 * 60 * 1000
    );

    const serviceName = createSafeName(projectName, deploymentId);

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
      chargedGhs: 0,
      paymentStatus: "pending",

      days: DEPLOYMENT_DAYS,
      createdAt,
      expiresAt,
      updatedAt: createdAt,
    });

    try {
      // Preserve the existing bot environment variables.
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
              paymentStatus: "not_charged",
              chargedGhs: 0,
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json(
          {
            success: false,
            deploymentId,
            status: "deployment_unknown",
            chargedGhs: 0,
            error:
              "Render returned an incomplete service response. Your wallet was not charged.",
          },
          { status: 502 }
        );
      }

      // Save the successful Render deployment first.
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
            updatedAt: new Date(),
          },
        }
      );

      // UptimeRobot is optional: its failure must never fail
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
        paymentStatus: "pending",
        chargedGhs: 0,
        chargePending: true,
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

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "failed",
            provider: "render",
            paymentStatus: "not_charged",
            chargedGhs: 0,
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
          chargedGhs: 0,
          error:
            "Render could not create the bot service. Your wallet was not charged.",
        },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error("Deployment request error:", error);

    if (db && deploymentId && userId) {
      try {
        await db.collection("bots").updateOne(
          { deploymentId, userId },
          {
            $set: {
              status: "deployment_unknown",
              paymentStatus: "not_charged",
              chargedGhs: 0,
              updatedAt: new Date(),
            },
          }
        );
      } catch {}
    }

    return NextResponse.json(
      {
        success: false,
        deploymentId: deploymentId ?? null,
        chargedGhs: 0,
        error:
          "Unable to confirm the deployment request. Your wallet was not charged.",
      },
      { status: 500 }
    );
  }
}
