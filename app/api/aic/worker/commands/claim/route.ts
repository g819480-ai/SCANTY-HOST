
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import {
  authorizeAicWorker,
  AIC_WORKER_HEARTBEAT_STALE_MS,
} from "@/lib/aic-queue";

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
    const nodeId = String(body.nodeId || "").trim();

    if (
      !workerId ||
      workerId.length > 100 ||
      !nodeId ||
      nodeId.length > 100 ||
      workerId !== nodeId
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid worker or node identity" },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const now = new Date();

    const worker = await db.collection("aic_workers").findOne({
      workerId,
      nodeId,
      status: "online",
      lastSeen: { $gt: new Date(now.getTime() - AIC_WORKER_HEARTBEAT_STALE_MS) },
    });

    if (!worker) {
      return NextResponse.json(
        { success: false, error: "Worker is not registered or heartbeat is stale" },
        { status: 409 }
      );
    }

    const ownershipFilter =
      nodeId === "NODE-01"
        ? {
            $or: [
              { nodeId: "NODE-01" },
              { nodeId: { $exists: false } },
              { nodeId: null },
            ],
          }
        : { nodeId };

    const leaseUntil = new Date(now.getTime() + 90_000);

    for (let attempt = 0; attempt < 20; attempt++) {
      const command = await db.collection("aic_commands").findOneAndUpdate(
        {
          $and: [
            ownershipFilter,
            {
              $or: [
                { status: "queued" },
                {
                  status: "processing",
                  leaseUntil: { $lt: now },
                },
              ],
            },
          ],
        },
        {
          $set: {
            status: "processing",
            workerId,
            nodeId,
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

      const bot = await db.collection("bots").findOne(
        {
          deploymentId: command.deploymentId,
          provider: "scanty-manager",
          managerProvider: "aic",
        },
        {
          projection: {
            status: 1,
            nodeId: 1,
          },
        }
      );

      const botNodeId =
        typeof bot?.nodeId === "string" && bot.nodeId.trim()
          ? bot.nodeId.trim()
          : "NODE-01";

      if (
        !bot ||
        botNodeId !== nodeId ||
        (bot.status === "deleted" && command.command !== "delete") ||
        (bot.status === "deleting" && command.command !== "delete")
      ) {
        await db.collection("aic_commands").updateOne(
          {
            commandId: command.commandId,
            deploymentId: command.deploymentId,
            workerId,
            nodeId,
            status: "processing",
          },
          {
            $set: {
              status: "cancelled",
              cancelReason: !bot
                ? "Deployment record not found"
                : botNodeId !== nodeId
                  ? "Deployment belongs to another node"
                  : bot.status === "deleted"
                    ? "Deployment is deleted"
                    : "Deployment is deleting and this command is no longer valid",
              updatedAt: new Date(),
            },
            $unset: {
              leaseUntil: "",
            },
          }
        );

        continue;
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
    }

    return NextResponse.json({
      success: true,
      command: null,
    });
  } catch (error) {
    console.error("AIC command claim error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to claim command" },
      { status: 500 }
    );
  }
}
