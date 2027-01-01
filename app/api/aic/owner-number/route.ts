import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { decryptAicPayload, encryptAicPayload } from "@/lib/aic-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const OWNER_JID_PATTERN =
  /^([0-9]{7,15})(?::[0-9]+)?@(s\.whatsapp\.net|c\.us)$/i;

function normalizeWhatsAppNumber(jid: unknown): string | null {
  if (typeof jid !== "string") return null;

  const match = OWNER_JID_PATTERN.exec(jid.trim());
  return match?.[1] ?? null;
}

function matchesToken(supplied: string, expectedHash: string): boolean {
  const actual = createHash("sha256").update(supplied).digest();
  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const deploymentId = String(body.deploymentId || "").trim();
    const suppliedToken = (request.headers.get("authorization") || "")
      .replace(/^Bearer\s+/i, "");
    const ownerNumber = normalizeWhatsAppNumber(body.jid);

    if (
      !/^[a-zA-Z0-9_-]{8,100}$/.test(deploymentId) ||
      !suppliedToken ||
      !ownerNumber
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid owner detection request" },
        { status: 400 },
      );
    }

    const db = await getDatabase();
    const deployments = db.collection("bots");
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
          ownerNumberEncrypted: 1,
          status: 1,
        },
      },
    );

    if (
      !deployment ||
      !deployment.ownerCallbackTokenHash ||
      ["deleting", "deleted"].includes(deployment.status) ||
      !matchesToken(suppliedToken, deployment.ownerCallbackTokenHash)
    ) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    if (deployment.ownerNumberExplicit === true) {
      return NextResponse.json({ success: true, accepted: false });
    }

    const ownerNumberHash = createHash("sha256")
      .update(ownerNumber)
      .digest("hex");

    if (deployment.ownerNumberHash) {
      if (deployment.ownerNumberHash !== ownerNumberHash) {
        return NextResponse.json({ success: true, accepted: false });
      }

      const stored = decryptAicPayload<{ ownerNumber: string }>(
        deployment.ownerNumberEncrypted,
      );
      return NextResponse.json({
        success: true,
        accepted: true,
        ownerNumber: stored.ownerNumber,
      });
    }

    const result = await deployments.updateOne(
      {
        deploymentId,
        provider: "scanty-manager",
        managerProvider: "aic",
        ownerCallbackTokenHash: deployment.ownerCallbackTokenHash,
        ownerNumberExplicit: { $ne: true },
        ownerNumberHash: { $exists: false },
      },
      {
        $set: {
          ownerNumberHash,
          ownerNumberEncrypted: encryptAicPayload({ ownerNumber }),
          ownerNumberSource: "whatsapp_socket",
          ownerNumberDetectedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );

    if (result.modifiedCount === 1) {
      return NextResponse.json({
        success: true,
        accepted: true,
        ownerNumber,
      });
    }

    const current = await deployments.findOne(
      { deploymentId },
      { projection: { ownerNumberHash: 1, ownerNumberEncrypted: 1 } },
    );
    if (current?.ownerNumberHash === ownerNumberHash) {
      const stored = decryptAicPayload<{ ownerNumber: string }>(
        current.ownerNumberEncrypted,
      );
      return NextResponse.json({
        success: true,
        accepted: true,
        ownerNumber: stored.ownerNumber,
      });
    }

    return NextResponse.json({ success: true, accepted: false });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to process owner detection" },
      { status: 500 },
    );
  }
}
