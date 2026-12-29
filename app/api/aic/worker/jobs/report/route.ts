import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import {
  authorizeAicWorker,
  decryptAicPayload,
} from "@/lib/aic-queue";
import { dispatchDeploymentEvent } from "@/lib/developer-api";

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
    const jobId = String(body.jobId || "").trim();
    const deploymentId = String(body.deploymentId || "").trim();
    const outcome = String(body.outcome || "");
    const encryptedResult = body.encryptedResult;

    if (
      !workerId ||
      !jobId ||
      !deploymentId ||
      !["completed", "failed"].includes(outcome) ||
      !encryptedResult?.iv ||
      !encryptedResult?.data ||
      !encryptedResult?.tag
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid job report" },
        { status: 400 }
      );
    }

    const result = decryptAicPayload<{
      status?: string;
      providerStatus?: string;
      lastError?: string;
    }>(encryptedResult);

    const db = await getDatabase();
    const now = new Date();

    const jobUpdate = await db.collection("aic_jobs").updateOne(
      {
        jobId,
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

    if (!jobUpdate.matchedCount) {
      return NextResponse.json(
        { success: false, error: "Job not found or lease expired" },
        { status: 409 }
      );
    }

    const raw = String(
      result.providerStatus || result.status || outcome
    ).toLowerCase();

    const status =
      outcome === "failed"
        ? "failed"
        : ["running", "ready", "online"].includes(raw)
          ? "ready"
          : ["failed", "crashed", "error"].includes(raw)
            ? "failed"
            : ["stopped", "deleted"].includes(raw)
              ? "stopped"
              : "building";

    await db.collection("bots").updateOne(
      {
        deploymentId,
        provider: "scanty-manager",
        managerProvider: "aic",
        status: { $nin: ["deleting", "deleted"] },
      },
      {
        $set: {
          status,
          providerStatus: raw,
          ...(result.lastError
            ? { deploymentError: result.lastError }
            : {}),
          updatedAt: now,
        },
      }
    );

    const deployment = await db.collection("bots").findOne(
      { deploymentId, provider: "scanty-manager", managerProvider: "aic" },
      { projection: { userId: 1 } }
    );
    if (deployment?.userId) {
      const event = status === "ready"
        ? "deployment.active"
        : status === "failed"
          ? "deployment.crashed"
          : "deployment.building";
      void dispatchDeploymentEvent(String(deployment.userId), deploymentId, event, {
        deploymentId,
        status,
        providerStatus: raw,
      });
    }

    return NextResponse.json({
      success: true,
      deploymentId,
      status,
    });
  } catch (error) {
    console.error("AIC job report error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to process job report" },
      { status: 500 }
    );
  }
}
