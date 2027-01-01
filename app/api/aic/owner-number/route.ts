
import {
  createCipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const OWNER_JID_PATTERN =
  /^([0-9]{7,15})(?::[0-9]+)?@(s\.whatsapp\.net|c\.us)$/i;

function normalizeWhatsAppNumber(jid: unknown): string | null {
  if (typeof jid !== "string") return null;

  const match = OWNER_JID_PATTERN.exec(jid.trim());
  return match?.[1] ?? null;
}

function getEncryptionKey(): Buffer {
  const encoded = process.env.AIC_QUEUE_ENCRYPTION_KEY;

  if (!encoded) {
    throw new Error("AIC encryption key is missing");
  }

  const key = Buffer.from(encoded, "base64");

  if (key.length !== 32) {
    throw new Error("Invalid AIC encryption key");
  }

  return key;
}

// Compatible with worker decryptWorkerSecret().
function encryptWorkerSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    iv,
  );

  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);

  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: encrypted.toString("base64"),
  };
}

function matchesToken(
  supplied: string,
  expectedHash: string,
): boolean {
  const actual = createHash("sha256")
    .update(supplied)
    .digest();

  const expected = Buffer.from(expectedHash, "hex");

  return (
    expected.length === actual.length &&
    timingSafeEqual(actual, expected)
  );
}

function json(
  body: Record<string, unknown>,
  status = 200,
) {
  return NextResponse.json(body, { status });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const deploymentId = String(
      body?.deploymentId || "",
    ).trim();

    const suppliedToken = (
      request.headers.get("authorization") || ""
    ).replace(/^Bearer\s+/i, "");

    const ownerNumber = normalizeWhatsAppNumber(body?.jid);

    if (
      !/^[a-zA-Z0-9_-]{8,100}$/.test(deploymentId) ||
      !suppliedToken ||
      !ownerNumber
    ) {
      return json({
        success: false,
        error: "Invalid owner detection request",
      }, 400);
    }

    const db = await getDatabase();
    const deployments = db.collection("bots");
    const managedBots = db.collection("managed_bots");

    const deployment = await deployments.findOne(
      {
        deploymentId,
        provider: "scanty-manager",
        managerProvider: "aic",
      },
      {
        projection: {
          ownerCallbackTokenHash: 1,
          ownerNumberExplicit: 1,
          ownerNumberHash: 1,
          status: 1,
        },
      },
    );

    if (
      !deployment ||
      !deployment.ownerCallbackTokenHash ||
      ["deleting", "deleted"].includes(deployment.status) ||
      !matchesToken(
        suppliedToken,
        deployment.ownerCallbackTokenHash,
      )
    ) {
      return json({
        success: false,
        error: "Unauthorized",
      }, 401);
    }

    if (deployment.ownerNumberExplicit === true) {
      return json({
        success: true,
        accepted: false,
      });
    }

    const ownerNumberHash = createHash("sha256")
      .update(ownerNumber)
      .digest("hex");

    // Check the AIC worker's actual deployment record.
    const managed = await managedBots.findOne({
      deploymentId,
      hostingProvider: "aic",
    });

    if (!managed || managed.status === "deleted") {
      return json({
        success: false,
        error: "Worker deployment is not ready",
      }, 503);
    }

    // Never replace an owner number already stored for this deployment.
    if (managed.encryptedOwnerNumberHash) {
      if (
        managed.encryptedOwnerNumberHash !== ownerNumberHash
      ) {
        return json({
          success: true,
          accepted: false,
        });
      }
    } else {
      const encryptedOwnerNumber =
        encryptWorkerSecret(ownerNumber);

      await managedBots.updateOne(
        {
          deploymentId,
          hostingProvider: "aic",
          encryptedOwnerNumberHash: { $exists: false },
          status: { $ne: "deleted" },
        },
        {
          $set: {
            encryptedOwnerNumber,
            encryptedOwnerNumberHash: ownerNumberHash,
            ownerNumberSource: "whatsapp_socket",
            ownerNumberDetectedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );

      // Confirm the write, including concurrent callback attempts.
      const confirmed = await managedBots.findOne({
        deploymentId,
        hostingProvider: "aic",
      });

      if (
        !confirmed ||
        confirmed.encryptedOwnerNumberHash !== ownerNumberHash
      ) {
        return json({
          success: true,
          accepted: false,
        });
      }
    }

    // Keep the public deployment record in sync.
    // This also repairs a partial previous attempt where the worker
    // record was saved but the public record was not.
    if (
      deployment.ownerNumberHash &&
      deployment.ownerNumberHash !== ownerNumberHash
    ) {
      return json({
        success: true,
        accepted: false,
      });
    }

    await deployments.updateOne(
      {
        deploymentId,
        provider: "scanty-manager",
        managerProvider: "aic",
        ownerCallbackTokenHash:
          deployment.ownerCallbackTokenHash,
        ownerNumberExplicit: { $ne: true },
        $or: [
          { ownerNumberHash: { $exists: false } },
          { ownerNumberHash },
        ],
      },
      {
        $set: {
          ownerNumberHash,
          ownerNumberSource: "whatsapp_socket",
          ownerNumberDetectedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );

    const finalDeployment = await deployments.findOne(
      {
        deploymentId,
        provider: "scanty-manager",
        managerProvider: "aic",
      },
      {
        projection: {
          ownerNumberHash: 1,
          ownerNumberExplicit: 1,
        },
      },
    );

    if (
      !finalDeployment ||
      finalDeployment.ownerNumberHash !== ownerNumberHash ||
      finalDeployment.ownerNumberExplicit === true
    ) {
      return json({
        success: true,
        accepted: false,
      });
    }

    return json({
      success: true,
      accepted: true,
      ownerNumber,
    });
  } catch (error) {
    console.error(
      "[SCANTY HOST] Owner-number callback failed:",
      error,
    );

    return json({
      success: false,
      error: "Unable to process owner detection",
    }, 500);
  }
}
