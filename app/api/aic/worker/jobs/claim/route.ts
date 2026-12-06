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

    for (let attempt = 0; attempt < 20; attempt++) {
      const job = await db.collection("aic_jobs").findOneAndUpdate(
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

      if (!job) {
        return NextResponse.json({
          success: true,
          job: null,
        });
      }

      const bot = await db.collection("bots").findOne(
        {
          deploymentId: job.deploymentId,
          provider: "scanty-manager",
          managerProvider: "aic",
        },
        {
          projection: { status: 1 },
        }
      );

      if (!bot || ["deleting", "deleted"].includes(bot.status)) {
        await db.collection("aic_jobs").updateOne(
          {
            jobId: job.jobId,
            deploymentId: job.deploymentId,
            workerId,
            status: "processing",
          },
          {
            $set: {
              status: "cancelled",
              cancelReason: !bot
                ? "Deployment record not found"
                : "Deployment is deleting or deleted",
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
        job: {
          jobId: job.jobId,
          deploymentId: job.deploymentId,
          encryptedPayload: job.encryptedPayload,
          attempts: job.attempts,
          leaseUntil,
        },
      });
    }

    return NextResponse.json({
      success: true,
      job: null,
    });
  } catch (error) {
    console.error("AIC job claim error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to claim job" },
      { status: 500 }
    );
  }
}
