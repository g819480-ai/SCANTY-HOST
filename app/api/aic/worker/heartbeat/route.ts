
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function authorized(request: NextRequest) {
  const expected = process.env.AIC_WORKER_TOKEN || "";
  const supplied = request.headers.get("authorization") || "";
  const actual = supplied.startsWith("Bearer ")
    ? supplied.slice(7)
    : "";

  if (!expected || !actual) return false;

  const a = Buffer.from(expected);
  const b = Buffer.from(actual);

  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  try {
    if (!authorized(request)) {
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
    const renewedLeaseUntil = new Date(now.getTime() + 90_000);

    const activeJobIds = Array.isArray(body.activeJobIds)
      ? [...new Set(
          body.activeJobIds
            .map((id: unknown) => String(id).trim())
            .filter((id: string) => id.length > 0 && id.length <= 100)
        )]
      : [];

    const memoryTotalMb = Number(body.memoryTotalMb);
    const memoryUsedMb = Number(body.memoryUsedMb);
    const diskTotalMb = Number(body.diskTotalMb);
    const diskUsedMb = Number(body.diskUsedMb);
    const diskAvailableMb = Number(body.diskAvailableMb);
    const cpuCount = Number(body.cpuCount);
    const activeDeployments = Number(body.activeDeployments);

    const resourceMetrics = {
      memoryTotalMb:
        Number.isFinite(memoryTotalMb) && memoryTotalMb > 0
          ? Math.round(memoryTotalMb)
          : null,
      memoryUsedMb:
        Number.isFinite(memoryUsedMb) && memoryUsedMb >= 0
          ? Math.round(memoryUsedMb)
          : null,
      diskTotalMb:
        Number.isFinite(diskTotalMb) && diskTotalMb > 0
          ? Math.round(diskTotalMb)
          : null,
      diskUsedMb:
        Number.isFinite(diskUsedMb) && diskUsedMb >= 0
          ? Math.round(diskUsedMb)
          : null,
      diskAvailableMb:
        Number.isFinite(diskAvailableMb) && diskAvailableMb >= 0
          ? Math.round(diskAvailableMb)
          : null,
      cpuCount:
        Number.isFinite(cpuCount) && cpuCount > 0
          ? Math.round(cpuCount)
          : null,
    };

    await db.collection("aic_workers").updateOne(
      { workerId },
      {
        $set: {
          workerId,
          nodeId,
          status: "online",
          lastSeen: now,
          capacity: Math.max(1, Math.min(100, Number(body.capacity) || 1)),
          activeJobs: Math.max(0, Number(body.activeJobs) || 0),
          activeDeployments:
            Number.isFinite(activeDeployments) && activeDeployments >= 0
              ? Math.round(activeDeployments)
              : Math.max(0, Number(body.activeJobs) || 0),
          resourceMetrics,
          provider: "aic",
        },
      },
      { upsert: true }
    );

    if (activeJobIds.length > 0) {
      await db.collection("aic_jobs").updateMany(
        {
          jobId: { $in: activeJobIds },
          workerId,
          status: "processing",
          leaseUntil: { $gt: now },
        },
        {
          $set: {
            leaseUntil: renewedLeaseUntil,
            updatedAt: now,
          },
        }
      );
    }

    // Renew active command leases owned by this worker.
    // This prevents long-running commands from being reclaimed
    // while a restart or environment update is still running.
    await db.collection("aic_commands").updateMany(
      {
        workerId,
        status: "processing",
        leaseUntil: { $gt: now },
      },
      {
        $set: {
          leaseUntil: renewedLeaseUntil,
          updatedAt: now,
        },
      }
    );

    return NextResponse.json({
      success: true,
      workerId,
      nodeId,
      status: "online",
    });
  } catch (error) {
    console.error("AIC heartbeat error:", error);
    return NextResponse.json(
      { success: false, error: "Heartbeat failed" },
      { status: 500 }
    );
  }
}
