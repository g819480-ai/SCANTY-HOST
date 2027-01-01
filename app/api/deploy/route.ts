import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { BOTS, getBotRepository } from "@/lib/bots";
import { encryptAicPayload } from "@/lib/aic-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;
const DEPLOYMENT_DAYS = 40;
const NEW_DEPLOYMENT_NODE_ID = "NODE-02";

type PackageManager = "npm" | "yarn" | "pnpm" | "bun";

async function reserveDeploymentFee(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string,
  deploymentRecord: Record<string, unknown>
): Promise<"reserved" | "already_reserved" | "insufficient"> {
  const client = await getMongoClient();
  const session = client.startSession();

  let outcome: "reserved" | "already_reserved" | "insufficient" =
    "insufficient";

  try {
    await session.withTransaction(async () => {
      const users = db.collection<{
        _id: string;
        balanceGhs?: number;
        reservedDeploymentIds?: string[];
      }>("users");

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
          $inc: { balanceGhs: -BOT_PRICE_GHS },
          $addToSet: { reservedDeploymentIds: deploymentId },
        },
        { session }
      );

      if (result.modifiedCount !== 1) {
        const existingReservation = await users.findOne(
          { _id: userId, reservedDeploymentIds: deploymentId },
          { session, projection: { _id: 1 } }
        );

        outcome = existingReservation
          ? "already_reserved"
          : "insufficient";

        return;
      }

      const now = new Date();

      await db.collection<{
        _id: string;
        userId: string;
        deploymentId: string;
        type: "debit" | "refund";
        amountGhs: number;
        description: string;
        createdAt: Date;
      }>("wallet_transactions").insertOne(
        {
          _id: `deployment:${deploymentId}:debit`,
          userId,
          deploymentId,
          type: "debit",
          amountGhs: BOT_PRICE_GHS,
          description: "Bot hosting deployment (40 days)",
          createdAt: now,
        },
        { session }
      );

      await db.collection("bots").insertOne(
        deploymentRecord,
        { session }
      );

      outcome = "reserved";
    });
  } finally {
    await session.endSession();
  }

  return outcome;
}

async function refundDeploymentFee(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string
): Promise<boolean> {
  const client = await getMongoClient();
  const session = client.startSession();

  let refunded = false;

  try {
    await session.withTransaction(async () => {
      const users = db.collection<{
        _id: string;
        balanceGhs?: number;
        reservedDeploymentIds?: string[];
        refundedDeploymentIds?: string[];
      }>("users");

      const result = await users.updateOne(
        {
          _id: userId,
          reservedDeploymentIds: deploymentId,
          refundedDeploymentIds: { $ne: deploymentId },
        },
        {
          $inc: { balanceGhs: BOT_PRICE_GHS },
          $addToSet: { refundedDeploymentIds: deploymentId },
        },
        { session }
      );

      if (result.modifiedCount !== 1) return;

      await db.collection<{
        _id: string;
        userId: string;
        deploymentId: string;
        type: "debit" | "refund";
        amountGhs: number;
        description: string;
        createdAt: Date;
      }>("wallet_transactions").insertOne(
        {
          _id: `deployment:${deploymentId}:refund`,
          userId,
          deploymentId,
          type: "refund",
          amountGhs: BOT_PRICE_GHS,
          description: "Refund for unsuccessful bot deployment",
          createdAt: new Date(),
        },
        { session }
      );

      refunded = true;
    });
  } finally {
    await session.endSession();
  }

  return refunded;
}

export async function POST(request: NextRequest) {
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;
  let deploymentId: string | undefined;
  let userId: string | undefined;
  let reservationMade = false;
  let deploymentRecordCreated = false;
  let providerRequestStarted = false;

  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Please sign in first.",
        },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "Account not found.",
        },
        { status: 401 }
      );
    }

    userId = user.id;

    const body = await request.json();

    const botId = String(body.bot_id ?? "");
    const projectName = String(body.project_name ?? "").trim();
    const sessionId = body.session_id;
    const requestId = String(body.request_id ?? "");

    if (
      !botId ||
      !projectName ||
      typeof sessionId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        requestId
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Bot, service name, Session ID and a valid request ID are required.",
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
        {
          success: false,
          error: "Please provide a valid Session ID.",
        },
        { status: 400 }
      );
    }

    const bot = BOTS.find((item) => item.id === botId);

    if (!bot || bot.status !== "available") {
      return NextResponse.json(
        {
          success: false,
          error:
            "This bot is not currently available for deployment.",
        },
        { status: 400 }
      );
    }

    const repository = getBotRepository(bot);

    if (!repository) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This bot's source repository has not been configured.",
        },
        { status: 503 }
      );
    }

    /*
     * Use the approved catalogue configuration.
     *
     * Do not scan GitHub during a customer's deployment request.
     * This allows the request to enter the AIC queue without waiting
     * for multiple GitHub API requests and source-file inspections.
     */
    const sessionEnvVar = bot.sessionEnvVar?.trim();
    const startCommand = bot.startCommand?.trim() || "";
    const installCommand = bot.buildCommand?.trim() || "npm install";

    if (
      !sessionEnvVar ||
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(sessionEnvVar)
    ) {
      throw new Error(
        "Invalid session environment variable in bot configuration."
      );
    }

    if (!startCommand) {
      throw new Error(
        "Start command is missing from bot configuration."
      );
    }

    const packageManagerName = installCommand
      .split(/\s+/, 1)[0]
      .toLowerCase();

    if (
      !["npm", "yarn", "pnpm", "bun"].includes(packageManagerName)
    ) {
      throw new Error(
        "Unsupported package manager in bot configuration."
      );
    }

    const packageManager =
      packageManagerName as PackageManager;

    const compatibility = {
      version: 1 as const,
      repository,
      branch: bot.branch || "main",
      sessionEnvVar,
      supportedSessionEnvVars: [sessionEnvVar],
      nodeVersion: null,
      bunVersion: null,
      packageManager,
      installCommand,
      startCommand,
      detectedFrom: ["SCANTY HOST bot catalogue"],
    };

    db = await getDatabase();
    deploymentId = requestId;

    const existingDeployment = await db.collection("bots").findOne({
      deploymentId,
      userId: user.id,
    });

    if (existingDeployment) {
      if (
        existingDeployment.botId !== bot.id ||
        existingDeployment.name !== projectName
      ) {
        return NextResponse.json(
          {
            success: false,
            error:
              "This deployment request ID has already been used.",
          },
          { status: 409 }
        );
      }

      if (existingDeployment.paymentStatus === "refunded") {
        return NextResponse.json(
          {
            success: false,
            error:
              "This deployment request was refunded. Reset the form to submit a new deployment.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        deploymentId,
        provider:
          existingDeployment.provider || "scanty-manager",
        appName: existingDeployment.appName,
        status: existingDeployment.status || "queued",
        paymentStatus:
          existingDeployment.paymentStatus || "paid",
        chargedGhs: Number(
          existingDeployment.chargedGhs ?? BOT_PRICE_GHS
        ),
        chargePending: false,
        days: Number(
          existingDeployment.days ?? DEPLOYMENT_DAYS
        ),
        expiresAt:
          existingDeployment.expiresAt instanceof Date
            ? existingDeployment.expiresAt.toISOString()
            : existingDeployment.expiresAt,
        managerStatus:
          existingDeployment.status || "queued",
      });
    }

    const createdAt = new Date();
    const ownerCallbackToken = randomBytes(32).toString("base64url");
    const ownerCallbackTokenHash = createHash("sha256")
      .update(ownerCallbackToken)
      .digest("hex");

    const expiresAt = new Date(
      createdAt.getTime() +
        DEPLOYMENT_DAYS * 24 * 60 * 60 * 1000
    );

    const serviceName =
      projectName
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "scanty-bot";

    const outcome = await reserveDeploymentFee(
      db,
      user.id,
      deploymentId,
      {
        deploymentId,
        userId: user.id,
        botId: bot.id,
        name: projectName,
        type: bot.name,
        status: "provisioning",
        provider: "scanty-manager",
        managerProvider: "aic",
        nodeId: NEW_DEPLOYMENT_NODE_ID,
        serviceId: null,
        providerDeploymentId: null,
        managerDeploymentId: deploymentId,
        appName: serviceName,
        templateId: bot.id,
        ownerCallbackTokenHash,
        ownerNumberExplicit: Boolean(
          bot.extraEnvVars?.OWNER_NUMBER?.trim()
        ),
        sessionEnvVar: compatibility.sessionEnvVar,
        supportedSessionEnvVars:
          compatibility.supportedSessionEnvVars,
        runtimeNodeVersion: compatibility.nodeVersion,
        runtimePackageManager:
          compatibility.packageManager,
        sessionExists: Boolean(sessionId.trim()),
        sessionFormat: sessionId.includes("~")
          ? "prefixed session string"
          : "environment variable value",
        repository,
        branch: bot.branch || "main",
        priceGhs: BOT_PRICE_GHS,
        chargedGhs: BOT_PRICE_GHS,
        paymentStatus: "paid",
        days: DEPLOYMENT_DAYS,
        createdAt,
        expiresAt,
        updatedAt: createdAt,
      }
    );

    if (outcome === "already_reserved") {
      const reservedDeployment = await db
        .collection("bots")
        .findOne({
          deploymentId,
          userId: user.id,
        });

      if (reservedDeployment) {
        return NextResponse.json({
          success: true,
          deploymentId,
          provider:
            reservedDeployment.provider || "scanty-manager",
          appName: reservedDeployment.appName,
          status: reservedDeployment.status || "queued",
          paymentStatus:
            reservedDeployment.paymentStatus || "paid",
          chargedGhs: Number(
            reservedDeployment.chargedGhs ?? BOT_PRICE_GHS
          ),
          chargePending: false,
          days: Number(
            reservedDeployment.days ?? DEPLOYMENT_DAYS
          ),
          expiresAt:
            reservedDeployment.expiresAt instanceof Date
              ? reservedDeployment.expiresAt.toISOString()
              : reservedDeployment.expiresAt,
          managerStatus:
            reservedDeployment.status || "queued",
        });
      }

      return NextResponse.json(
        {
          success: false,
          error:
            "This deployment request is already being processed. Check your deployments before trying again.",
        },
        { status: 409 }
      );
    }

    if (outcome === "insufficient") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Insufficient wallet balance. GH₵10.00 is required for 40 days of hosting.",
          requiredGhs: BOT_PRICE_GHS,
          topUpUrl: "/#wallet",
        },
        { status: 402 }
      );
    }

    reservationMade = true;
    deploymentRecordCreated = true;

    const extraEnv: Record<string, string> = {
      ...(bot.extraEnvVars || {}),
    };

    if (bot.id === "scanty-md") {
      if (!/^SCANTY-MD~[A-Za-z0-9_-]{40,}$/.test(sessionId)) {
        throw new Error(
          "Invalid SCANTY MD Session ID. Generate a new one from the pairing site."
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
      buildCommand: compatibility.installCommand,
      startCommand: compatibility.startCommand,
      sessionEnvVar: compatibility.sessionEnvVar,
      compatibility,
      extraEnv,
    };

    const jobId = randomUUID();

    const encryptedPayload = encryptAicPayload({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      sessionId,
      sessionEnvVar: compatibility.sessionEnvVar,
      nodeId: NEW_DEPLOYMENT_NODE_ID,
      botConfig,
      ownerCallbackToken,
    });

    providerRequestStarted = true;

    await db.collection("aic_jobs").insertOne({
      jobId,
      deploymentId,
      userId: user.id,
      nodeId: NEW_DEPLOYMENT_NODE_ID,
      workerId: null,
      status: "queued",
      encryptedPayload,
      attempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.collection("bots").updateOne(
      { deploymentId, userId: user.id },
      {
        $set: {
          status: "queued",
          provider: "scanty-manager",
          managerProvider: "aic",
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
      managerStatus: "queued",
    });
  } catch (error) {
    console.error(
      "SCANTY HOST deployment error:",
      error
    );

    const errorMessage =
      error instanceof Error
        ? error.message
        : "Unable to confirm deployment.";

    if (
      db &&
      deploymentId &&
      userId &&
      reservationMade
    ) {
      if (!providerRequestStarted) {
        await refundDeploymentFee(
          db,
          userId,
          deploymentId
        );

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
            error:
              "Deployment could not be submitted. Your GH₵10.00 has been refunded.",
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
              managerProvider: "aic",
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
        status: providerRequestStarted
          ? "deployment_unknown"
          : "failed",
        paymentStatus:
          providerRequestStarted && reservationMade
            ? "paid"
            : "not_charged",
        chargedGhs:
          providerRequestStarted && reservationMade
            ? BOT_PRICE_GHS
            : 0,
        error: providerRequestStarted
          ? "The deployment queue response could not be confirmed. Your payment is reserved while we check the deployment. Do not retry yet."
          : errorMessage,
      },
      { status: 502 }
    );
  }
}
