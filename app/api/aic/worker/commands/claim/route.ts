import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { authorizeAicWorker } from "@/lib/aic-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    if (!authorizeAicWorker(request)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const workerId = String(body.workerId || "").trim();

    if (!workerId || workerId.length > 100) {
      return NextResponse.json(
        { success: false, error: "Invalid worker ID" },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + 90_000);

    const command = await db.collection("aic_commands").findOneAndUpdate(
      {
        $or: [
          { status: "queued" },
          {
            status: "processing",
            leaseUntil: { $lt: now },
          },
        ],
      },
      {
        $set: {
          status: "processing",
          workerId,
          leaseUntil,
          claimedAt: now,
          updatedAt: now,
        },
        $inc: { attempts: 1 },
      },
      {
        sort: { createdAt: 1 },
        returnDocument: "after",
      }
    );

    if (!command) {
      return NextResponse.json({
        success: true,
        command: null,
      });
    }

    return NextResponse.json({
      success: true,
      command: {
        commandId: command.commandId,
        deploymentId: command.deploymentId,
        command: command.command,
        encryptedPayload: command.encryptedPayload,
        attempts: command.attempts,
        leaseUntil,
      },
    });
  } catch (error) {
    console.error("AIC command claim error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to claim command" },
      { status: 500 }
    );
  }
}
