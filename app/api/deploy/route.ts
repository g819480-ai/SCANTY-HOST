
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS, getBotRepository } from "@/lib/bots";
import { managerRequest } from "@/lib/scanty-manager";
import { encryptAicPayload } from "@/lib/aic-queue";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;
const DEPLOYMENT_DAYS = 35;

async function reserveDeploymentFee(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string
): Promise<boolean> {
  const result = await db.collection<{ _id: string; balanceGhs?: number; reservedDeploymentIds?: string[]; refundedDeploymentIds?: string[] }>("users").updateOne(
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
      $inc: { balanceGhs: -BOT_PRICE_GHS },
      $addToSet: { reservedDeploymentIds: deploymentId },
    }
  );

  return result.modifiedCount === 1;
}

async function refundDeploymentFee(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string
): Promise<boolean> {
  const result = await db.collection<{ _id: string; balanceGhs?: number; reservedDeploymentIds?: string[]; refundedDeploymentIds?: string[] }>("users").updateOne(
    {
      _id: userId,
      reservedDeploymentIds: deploymentId,
      refundedDeploymentIds: { $ne: deploymentId },
    },
    {
      $inc: { balanceGhs: BOT_PRICE_GHS },
      $addToSet: { refundedDeploymentIds: deploymentId },
    }
  );

  return result.modifiedCount === 1;
}

export async function POST(request: NextRequest) {
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;
  let deploymentId: string | undefined;
  let userId: string | undefined;
  let reservationMade = false;
  let deploymentRecordCreated = false;
  let managerRequestStarted = false;
  let managerProvider: "render" | "aic" | undefined;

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
          error: "Service name must be 40 characters or fewer and use letters, numbers, spaces, or hyphens.",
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
    managerProvider = "aic";
    deploymentId = randomUUID();

    reservationMade = await reserveDeploymentFee(
      db,
      user.id,
      deploymentId
    );

    if (!reservationMade) {
      return NextResponse.json(
        {
          success: false,
          error: "Insufficient SCANTY HOST balance. You need GHS 10.00 available for each deployment.",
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

    const serviceName = projectName
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "scanty-bot";

    await db.collection("bots").insertOne({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      name: projectName,
      type: bot.name,

      status: "provisioning",
      provider: "scanty-manager",
      managerProvider,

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

    const extraEnv: Record<string, string> = {
      ...((bot.railwayEnvVars || {}) as Record<string, string>),
    };
    if (bot.id === "scanty-md") {
  if (!/^SCANTY-MD~[A-Za-z0-9_-]{40,}$/.test(sessionId)) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid SCANTY MD Session ID. Generate a new one from the pairing site.",
      },
      { status: 400 }
    );
  }

  const mongoUri = process.env.MONGO_URI?.trim();

  if (!mongoUri) {
    throw new Error(
      "MONGO_URI is not configured for SCANTY MD deployments."
    );
  }

  extraEnv.MONGO_URI = mongoUri;
  extraEnv.MONGO_DB_NAME =
    process.env.MONGO_DB_NAME?.trim() || "scanty_md_bot";

  // Each customer's container loads only their own WhatsApp session.
  extraEnv.MONGO_SESSION_ID = sessionId;
}

    if (bot.id === "keith-md") {
      const mongoUri = process.env.MONGODB_URI?.trim();
      const mongoDb = process.env.MONGODB_DB?.trim();

      if (!mongoUri) {
        throw new Error(
          "SCANTY HOST MONGODB_URI is not configured for KEITH deployment."
        );
      }

      extraEnv.MONGODB_URI = mongoUri;

      if (mongoDb) {
        extraEnv.MONGODB_DB = mongoDb;
      }
    }

    const botConfig = {
      name: bot.name,
      repository,
      branch: bot.branch || "main",
      buildCommand: bot.buildCommand || "npm install",
      startCommand: bot.startCommand || "npm start",
      sessionEnvVar: bot.sessionEnvVar || "SESSION_ID",
      extraEnv,
    };

    managerRequestStarted = true;

    let result: {
      success: boolean;
      deploymentId: string;
      status: string;
    };

    if (managerProvider === "aic") {
      const jobId = randomUUID();
      const encryptedPayload = encryptAicPayload({
        deploymentId,
        userId: user.id,
        botId: bot.id,
        sessionId,
        botConfig,
      });

      await db.collection("aic_jobs").insertOne({
        jobId,
        deploymentId,
        userId: user.id,
        workerId: null,
        status: "queued",
        encryptedPayload,
        attempts: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      result = {
        success: true,
        deploymentId,
        status: "queued",
      };
    } else {
      result = await managerRequest<{
        success: boolean;
        deploymentId: string;
        status: string;
      }>("/api/bots/create", {
        method: "POST",
        body: {
          deploymentId,
          userId: user.id,
          botId: bot.id,
          sessionId,
          botConfig,
        },
      }, managerProvider);
    }

    await db.collection("bots").updateOne(
      { deploymentId, userId: user.id },
      {
        $set: {
          status: "queued",
          provider: "scanty-manager",
          managerDeploymentId: deploymentId,
          appName: serviceName,
          paymentStatus: "paid",
          chargedGhs: BOT_PRICE_GHS,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      deploymentId,
      provider: "scanty-manager",
      appName: serviceName,
      status: "queued",
      paymentStatus: "paid",
      chargedGhs: BOT_PRICE_GHS,
      chargePending: false,
      days: DEPLOYMENT_DAYS,
      expiresAt: expiresAt.toISOString(),
      managerStatus: result.status || "queued",
    });
  } catch (error) {
    console.error("SCANTY Manager deployment error:", error);

    const errorMessage =
      error instanceof Error
        ? error.message
        : "Unable to confirm manager deployment.";

    if (db && deploymentId && userId && reservationMade) {
      // Once the manager request begins, its result may be uncertain.
      // Never refund automatically if the manager may have accepted it.
      if (!managerRequestStarted) {
        await refundDeploymentFee(db, userId, deploymentId);

        if (deploymentRecordCreated) {
          await db.collection("bots").updateOne(
            { deploymentId, userId },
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
        }

        return NextResponse.json(
          {
            success: false,
            deploymentId,
            status: "failed",
            paymentStatus: "refunded",
            chargedGhs: 0,
            refundedGhs: BOT_PRICE_GHS,
            error: "Deployment could not be submitted. Your GHS 10.00 has been refunded.",
          },
          { status: 502 }
        );
      }

      if (deploymentRecordCreated) {
        await db.collection("bots").updateOne(
          { deploymentId, userId },
          {
            $set: {
              status: "deployment_unknown",
              provider: "scanty-manager",
              paymentStatus: "paid",
              chargedGhs: BOT_PRICE_GHS,
              deploymentError: errorMessage,
              updatedAt: new Date(),
            },
          }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        deploymentId: deploymentId ?? null,
        status: managerRequestStarted ? "deployment_unknown" : "failed",
        paymentStatus:
          managerRequestStarted && reservationMade
            ? "paid"
            : "not_charged",
        chargedGhs:
          managerRequestStarted && reservationMade
            ? BOT_PRICE_GHS
            : 0,
        error: managerRequestStarted
          ? "The manager response could not be confirmed. Your payment is reserved while we check the deployment. Do not retry yet."
          : errorMessage,
      },
      { status: 502 }
    );
  }
}
