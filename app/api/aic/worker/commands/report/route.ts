
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import {
  authorizeAicWorker,
  decryptAicPayload,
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
    const commandId = String(body.commandId || "").trim();
    const deploymentId = String(body.deploymentId || "").trim();
    const outcome = String(body.outcome || "");
    const encryptedResult = body.encryptedResult;

    if (
      !workerId ||
      !commandId ||
      !deploymentId ||
      workerId.length > 100 ||
      commandId.length > 150 ||
      deploymentId.length > 150 ||
      !["completed", "failed"].includes(outcome)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid command report" },
        { status: 400 }
      );
    }

    if (
      !encryptedResult ||
      typeof encryptedResult.iv !== "string" ||
      typeof encryptedResult.data !== "string" ||
      typeof encryptedResult.tag !== "string"
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid encrypted result" },
        { status: 400 }
      );
    }

    decryptAicPayload(encryptedResult);

    const db = await getDatabase();
    const now = new Date();

    const commandRecord = await db.collection("aic_commands").findOne({
      commandId,
      deploymentId,
      workerId,
      status: "processing",
      leaseUntil: { $gt: now },
    });

    if (!commandRecord) {
      return NextResponse.json(
        { success: false, error: "Command not found or lease expired" },
        { status: 409 }
      );
    }

    const update = await db.collection("aic_commands").updateOne(
      {
        commandId,
        deploymentId,
        workerId,
        status: "processing",
        leaseUntil: { $gt: now },
      },
      {
        $set: {
          status: outcome,
          encryptedResult,
          completedAt: now,
          updatedAt: now,
        },
        $unset: {
          leaseUntil: "",
        },
      }
    );

    if (!update.matchedCount) {
      return NextResponse.json(
        { success: false, error: "Command lease expired during report" },
        { status: 409 }
      );
    }

    const result = decryptAicPayload<any>(encryptedResult);
    const monitoringUpdate: Record<string, unknown> = {};
    const connectionStatus = result?.connectionStatus || result?.whatsappStatus;
    if (typeof connectionStatus === "string" && connectionStatus.length <= 40) {
      monitoringUpdate.connectionStatus = connectionStatus.toLowerCase();
    }
    for (const [field, source] of [
      ["lastSuccessfulConnection", result?.lastSuccessfulConnection || result?.lastConnectedAt],
      ["lastDisconnection", result?.lastDisconnection || result?.disconnectedAt],
    ] as const) {
      if (source) {
        const date = new Date(source);
        if (!Number.isNaN(date.getTime())) monitoringUpdate[field] = date;
      }
    }
    if (typeof result?.disconnectionReason === "string") {
      monitoringUpdate.disconnectionReason = result.disconnectionReason.slice(0, 240);
    }
    if (typeof result?.runtimeHealth === "string") {
      monitoringUpdate.runtimeHealth = result.runtimeHealth.slice(0, 120);
    }
    if (typeof result?.sessionExists === "boolean") monitoringUpdate.sessionExists = result.sessionExists;
    const deleteConfirmationFailure =
      commandRecord.command === "delete" &&
      outcome === "completed" &&
      (result?.success !== true || result?.containerRemoved === false);

    if (deleteConfirmationFailure) {
      await db.collection("aic_commands").updateOne(
        { commandId, status: "completed" },
        {
          $set: {
            status: "failed",
            error:
              typeof result?.error === "string"
                ? result.error.slice(0, 500)
                : "The worker reported that the container was not removed.",
            nextRetryAt: new Date(Date.now() + 15 * 60 * 1000),
            updatedAt: now,
          },
        }
      );

      await db.collection("bots").updateOne(
        {
          deploymentId,
          provider: "scanty-manager",
          managerProvider: "aic",
          status: { $ne: "deleted" },
        },
        {
          $set: {
            status: "deletion_failed",
            providerStatus: "deletion_failed",
            deletionError:
              typeof result?.error === "string"
                ? result.error.slice(0, 500)
                : "The worker reported that the container was not removed.",
            deletionFailedAt: now,
            deletionRetryAt: new Date(Date.now() + 15 * 60 * 1000),
            updatedAt: now,
          },
        }
      );
    } else if (outcome === "completed") {

      if (result?.success !== false) {
        const botUpdate: Record<string, any> = {
          updatedAt: now,
          ...monitoringUpdate,
        };

        switch (commandRecord.command) {
          case "stop":
            botUpdate.status = "stopped";
            botUpdate.providerStatus = "stopped";
            break;

          case "delete":
            botUpdate.status = "deleted";
            botUpdate.providerStatus = "deleted";
            botUpdate.serviceId = null;
            botUpdate.url = null;
            botUpdate.deletedAt = now;
            break;

          case "restart":
          case "manage_update":
            botUpdate.status = "building";
            botUpdate.providerStatus = "restarting";
            break;

          case "status": {
            const containerState = String(result?.containerState || "").toLowerCase();
            const containerRunning =
              containerState === "running" ||
              result?.containerRunning === true;
            const raw = String(
              containerRunning
                ? "running"
                : result?.status ||
                  result?.providerStatus ||
                  result?.containerState ||
                  ""
            ).toLowerCase();

            if (containerRunning) {
              botUpdate.status = "ready";
            } else if (["failed", "failure", "error", "crashed", "dead", "oomkilled"].includes(raw)) {
              botUpdate.status = "failed";
            } else if (["exited", "stopped", "deleted", "dead", "paused"].includes(raw)) {
              botUpdate.status = raw === "deleted" ? "deleted" : "stopped";
            } else if (
              ["starting", "building", "queued", "created"].includes(raw)
            ) {
              botUpdate.status = "building";
            }

            if (raw) botUpdate.providerStatus = raw;

            const progress = Number(result?.progress);
            if (Number.isFinite(progress)) {
              botUpdate.progress = Math.max(0, Math.min(100, progress));
            }

            if (typeof result?.progressStage === "string") {
              botUpdate.progressStage = result.progressStage.slice(0, 100);
            }

            if (result?.progressUpdatedAt) {
              const progressDate = new Date(result.progressUpdatedAt);
              if (!Number.isNaN(progressDate.getTime())) {
                botUpdate.progressUpdatedAt = progressDate;
              }
            }

            break;
          }
        }

        if (Object.keys(botUpdate).length > 1) {
          await db.collection("bots").updateOne(
            {
              deploymentId,
              provider: "scanty-manager",
              managerProvider: "aic",
              ...(commandRecord.command === "delete"
                ? {}
                : { status: { $nin: ["deleting", "deleted"] } }),
            },
            { $set: botUpdate }
          );
        }
      }
    } else if (commandRecord.command === "delete") {
      await db.collection("bots").updateOne(
        {
          deploymentId,
          provider: "scanty-manager",
          managerProvider: "aic",
          status: { $ne: "deleted" },
        },
        {
          $set: {
            status: "deletion_failed",
            providerStatus: "deletion_failed",
            deletionError:
              typeof result?.error === "string"
                ? result.error.slice(0, 500)
                : "The AIC worker could not complete deletion.",
            deletionFailedAt: now,
            deletionRetryAt: new Date(Date.now() + 15 * 60 * 1000),
            updatedAt: now,
          },
        }
      );
    }

    // Remove encrypted deployment payloads and command records
    // only after the VPS worker confirms successful deletion.
    if (
      commandRecord.command === "delete" &&
      outcome === "completed" &&
      !deleteConfirmationFailure
    ) {
      if (result?.success !== false) {
        await db.collection("aic_jobs").deleteMany({
          deploymentId,
        });

        await db.collection("aic_commands").deleteMany({
          deploymentId,
        });
      }
    }

    return NextResponse.json({
      success: true,
      commandId,
    });
    
  
  } catch (error) {
    console.error("AIC command report error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to report command result" },
      { status: 500 }
    );
  }
}
