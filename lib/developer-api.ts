import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import type { NextRequest } from "next/server";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { BOTS, getBotRepository } from "@/lib/bots";
import { encryptAicPayload } from "@/lib/aic-queue";
import { BotMaintenanceError, buildDeploymentExtraEnv, isBotDeployable, maintenanceMessage } from "@/lib/deployment-config";

export const API_VERSION = "2026-01-01";
export const API_RATE_LIMIT = 120;
export const DEPLOYMENT_PRICE_GHS = 10;
export const DEPLOYMENT_DAYS = 40;

export type DeveloperApiKey = {
  _id: string;
  userId: string;
  keyHash: string;
  keyPrefix: string;
  createdAt: Date;
  lastUsedAt?: Date;
  revokedAt?: Date;
};

export function hashApiKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function generateApiSecret() {
  return `sk_scanty_${randomBytes(32).toString("base64url")}`;
}

export function apiError(error: string, status: number, code: string) {
  return Response.json(
    { error: { code, message: error } },
    { status, headers: securityHeaders() }
  );
}

function securityHeaders(): HeadersInit {
  return {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  };
}

export function apiResponse(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { ...securityHeaders(), "X-Scanty-API-Version": API_VERSION },
  });
}

function suppliedKey(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return "";
  return authorization.slice(7).trim();
}

export async function authenticateApiKey(request: NextRequest) {
  const key = suppliedKey(request);
  if (!key || key.length > 160) return null;

  const db = await getDatabase();
  const record = await db.collection<DeveloperApiKey>("developer_api_keys").findOne({
    keyHash: hashApiKey(key),
    revokedAt: { $exists: false },
  });
  if (!record) return null;

  const now = new Date();
  await db.collection<any>("developer_api_keys").updateOne(
    { _id: record._id, revokedAt: { $exists: false } },
    { $set: { lastUsedAt: now } }
  );
  await db.collection<any>("developer_api_audit").insertOne({
    userId: record.userId,
    keyId: record._id,
    method: request.method,
    path: request.nextUrl.pathname,
    createdAt: now,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown",
  });

  return { db, key: record, userId: record.userId };
}

export async function enforceApiRateLimit(userId: string) {
  const db = await getDatabase();
  const now = new Date();
  const windowStart = new Date(now.getTime() - 60_000);
  const count = await db.collection<any>("developer_api_audit").countDocuments({
    userId,
    createdAt: { $gte: windowStart },
  });
  return { allowed: count <= API_RATE_LIMIT, remaining: Math.max(0, API_RATE_LIMIT - count) };
}

export async function createDeveloperDeployment(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  input: { botId: string; projectName: string; sessionId: string; idempotencyKey: string }
) {
  const bot = BOTS.find((item) => item.id === input.botId);
  if (bot?.status === "maintenance") throw new BotMaintenanceError(maintenanceMessage(bot));
  if (!bot || !isBotDeployable(bot)) throw new Error("BOT_UNAVAILABLE");
  const repository = getBotRepository(bot);
  if (!repository) throw new Error("BOT_UNAVAILABLE");

  const existing = await db.collection<any>("developer_idempotency").findOne({
    userId,
    key: input.idempotencyKey,
    scope: "deployment.create",
  });
  if (existing?.deploymentId) {
    return db.collection("bots").findOne({ deploymentId: existing.deploymentId, userId });
  }

  // Same catalogue configuration as the dashboard, checked before any charge.
  const sessionEnvVar = String(bot.sessionEnvVar);
  const installCommand = bot.buildCommand || "npm install";
  const startCommand = String(bot.startCommand);
  const packageManager = installCommand.split(" ", 1)[0] as "npm" | "yarn" | "pnpm" | "bun";
  const compatibility = {
    version: 1 as const, repository, branch: bot.branch || "main", sessionEnvVar,
    supportedSessionEnvVars: [sessionEnvVar], nodeVersion: null, bunVersion: null,
    packageManager, installCommand, startCommand, detectedFrom: ["SCANTY HOST bot catalogue"],
  };
  const extraEnv = buildDeploymentExtraEnv(bot, input.sessionId);
  const ownerCallbackToken = randomBytes(32).toString("base64url");

  const deploymentId = randomUUID();
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + DEPLOYMENT_DAYS * 86400000);
  const appName = input.projectName.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "scanty-bot";
  const deployment = {
    deploymentId,
    userId,
    botId: bot.id,
    name: input.projectName,
    type: bot.name,
    status: "queued",
    provider: "scanty-manager",
    managerProvider: "aic",
    nodeId: "NODE-02",
    serviceId: null,
    providerDeploymentId: null,
    managerDeploymentId: deploymentId,
    appName,
    templateId: bot.id,
    ownerCallbackTokenHash: createHash("sha256").update(ownerCallbackToken).digest("hex"),
    ownerNumberExplicit: Boolean(extraEnv.OWNER_NUMBER?.trim()),
    sessionEnvVar: compatibility.sessionEnvVar,
    supportedSessionEnvVars: compatibility.supportedSessionEnvVars,
    runtimeNodeVersion: compatibility.nodeVersion,
    runtimePackageManager: compatibility.packageManager,
    repository,
    branch: bot.branch || "main",
    priceGhs: DEPLOYMENT_PRICE_GHS,
    chargedGhs: DEPLOYMENT_PRICE_GHS,
    paymentStatus: "paid",
    days: DEPLOYMENT_DAYS,
    createdAt,
    expiresAt,
    updatedAt: createdAt,
    source: "developer_api",
  };

  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const debit = await db.collection<any>("users").updateOne(
        {
          _id: userId,
          reservedDeploymentIds: { $ne: deploymentId },
          $expr: { $gte: [{ $ifNull: ["$balanceGhs", 0] }, DEPLOYMENT_PRICE_GHS] },
        },
        { $inc: { balanceGhs: -DEPLOYMENT_PRICE_GHS }, $addToSet: { reservedDeploymentIds: deploymentId } },
        { session }
      );
      if (debit.modifiedCount !== 1) throw new Error("INSUFFICIENT_BALANCE");
      await db.collection<any>("wallet_transactions").insertOne({
        _id: `deployment:${deploymentId}:debit`, userId, deploymentId, type: "debit",
        amountGhs: DEPLOYMENT_PRICE_GHS, description: "Bot hosting deployment (40 days)", createdAt,
      }, { session });
      await db.collection("bots").insertOne(deployment, { session });
      await db.collection("aic_jobs").insertOne({
        jobId: randomUUID(), deploymentId, userId, nodeId: "NODE-02", workerId: null,
        status: "queued", encryptedPayload: encryptAicPayload({
          deploymentId, userId, botId: bot.id, sessionId: input.sessionId,
          sessionEnvVar: compatibility.sessionEnvVar, nodeId: "NODE-02",
          botConfig: {
            name: bot.name, repository, branch: bot.branch || "main",
            buildCommand: compatibility.installCommand, startCommand: compatibility.startCommand,
            sessionEnvVar: compatibility.sessionEnvVar, compatibility,
            extraEnv,
          },
          ownerCallbackToken,
        }), attempts: 0, createdAt, updatedAt: createdAt,
      }, { session });
      await db.collection("developer_idempotency").insertOne({
        userId, key: input.idempotencyKey, scope: "deployment.create", deploymentId, createdAt,
      }, { session });
    });
  } finally {
    await session.endSession();
  }
  return deployment;
}

export function publicDeployment(bot: Record<string, any>) {
  return {
    id: String(bot.deploymentId), name: bot.name, type: bot.type,
    status: bot.status, providerStatus: bot.providerStatus || null,
    url: bot.url || null, createdAt: bot.createdAt || null, expiresAt: bot.expiresAt || null,
    progress: Number.isFinite(Number(bot.progress)) ? Number(bot.progress) : null,
    progressStage: bot.progressStage || null,
    connectionStatus: bot.connectionStatus || null,
    lastUsedAt: bot.updatedAt || null,
  };
}

export function signWebhook(secret: string, timestamp: string, body: string) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export async function dispatchDeploymentEvent(userId: string, deploymentId: string, event: string, data: unknown) {
  const db = await getDatabase();
  const hooks = await db.collection("developer_webhooks").find({ userId, active: true, events: event }).toArray();
  await Promise.all(hooks.map(async (hook) => {
    const payload = JSON.stringify({ id: randomUUID(), type: event, createdAt: new Date().toISOString(), data });
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = signWebhook(String(hook.secret), timestamp, payload);
    let lastError = "delivery failed";
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(String(hook.url), {
          method: "POST", headers: { "content-type": "application/json", "user-agent": "SCANTY-HOST-Webhook/1.0", "x-scanty-timestamp": timestamp, "x-scanty-signature": `sha256=${signature}` },
          body: payload, signal: AbortSignal.timeout(10000),
        });
        if (response.ok || (response.status >= 400 && response.status < 500)) {
          await db.collection<any>("developer_webhook_deliveries").insertOne({ hookId: hook._id, userId, event, status: response.status, attempt: attempt + 1, deliveredAt: new Date() });
          return;
        }
        lastError = `HTTP ${response.status}`;
      } catch (error) {
        lastError = error instanceof Error ? error.message.slice(0, 200) : lastError;
      }
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
    await db.collection<any>("developer_webhook_deliveries").insertOne({ hookId: hook._id, userId, event, status: 0, attempts: 3, error: lastError, deliveredAt: new Date() });
  }));
}

export function safeCompare(a: string, b: string) {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
