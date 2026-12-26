
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { NextRequest } from "next/server";

function getEncryptionKey(): Buffer {
  const value = process.env.AIC_QUEUE_ENCRYPTION_KEY || "";
  const key = Buffer.from(value, "base64");

  if (key.length !== 32) {
    throw new Error("AIC_QUEUE_ENCRYPTION_KEY must be a 32-byte base64 key.");
  }

  return key;
}

export function encryptAicPayload(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);

  return {
    iv: iv.toString("base64"),
    data: encrypted.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptAicPayload<T = unknown>(payload: {
  iv: string;
  data: string;
  tag: string;
}): T {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(payload.iv, "base64")
  );

  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.data, "base64")),
    decipher.final(),
  ]);

  return JSON.parse(decrypted.toString("utf8")) as T;
}

export function authorizeAicWorker(request: NextRequest): boolean {
  const expected = process.env.AIC_WORKER_TOKEN || "";
  const header = request.headers.get("authorization") || "";
  const supplied = header.startsWith("Bearer ")
    ? header.slice(7)
    : "";

  if (!expected || !supplied) return false;

  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  return a.length === b.length && timingSafeEqual(a, b);
}

// Worker heartbeat freshness window for claim endpoints.
// The NODE-02 worker should heartbeat about every 60s while idle
// (faster while jobs are active). 180s allows two missed heartbeats
// plus clock/network jitter before a worker is treated as stale.
// The 90s job/command lease is unchanged: heartbeat renews leases
// for active jobs (see /api/aic/worker/heartbeat).
export const AIC_WORKER_HEARTBEAT_STALE_MS = 180_000;

export async function enqueueAicCommand(
  db: any,
  deploymentId: string,
  command: string,
  payload: unknown = {}
) {
  if (command === "delete") {
    const existing = await db.collection("aic_commands").findOne(
      {
        deploymentId,
        command: "delete",
        status: { $in: ["queued", "processing"] },
      },
      { projection: { commandId: 1 } }
    );

    if (existing?.commandId) return String(existing.commandId);
  }

  const bot = await db.collection("bots").findOne(
    {
      deploymentId,
      provider: "scanty-manager",
      managerProvider: "aic",
    },
    {
      projection: {
        nodeId: 1,
      },
    }
  );

  // Preserve legacy deployment ownership.
  // Bots without an assigned node remain on NODE-01.
  const nodeId =
    typeof bot?.nodeId === "string" && bot.nodeId.trim()
      ? bot.nodeId.trim()
      : "NODE-01";

  const commandId = randomUUID();
  const now = new Date();

  await db.collection("aic_commands").insertOne({
    commandId,
    deploymentId,
    nodeId,
    command,
    encryptedPayload: encryptAicPayload(payload),
    status: "queued",
    workerId: null,
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  });

  return commandId;
}

export async function waitForAicCommandResult<T = any>(
  db: any,
  commandId: string,
  timeoutMs = 15000
): Promise<T> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const command = await db.collection("aic_commands").findOne({
      commandId,
    });

    if (command?.status === "completed" && command.encryptedResult) {
      return decryptAicPayload<T>(command.encryptedResult);
    }

    if (command?.status === "failed") {
      throw new Error("The worker could not complete this command.");
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error("The command is still queued. Please try again shortly.");
}
