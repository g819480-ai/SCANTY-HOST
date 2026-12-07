import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { deleteRenderService } from "@/lib/render";
import { enqueueAicCommand } from "@/lib/aic-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CLEANUP_SECRET = process.env.CRON_SECRET;

function isExpired(value: unknown, now: Date) {
  const expiry = value instanceof Date ? value : new Date(String(value ?? ""));
  return !Number.isNaN(expiry.getTime()) && expiry.getTime() <= now.getTime();
}

function isAicDeployment(bot: any) {
  return (
    bot?.provider === "scanty-manager" &&
    String(bot?.managerProvider ?? "").toLowerCase() === "aic" &&
    typeof bot?.deploymentId === "string" &&
    bot.deploymentId.length > 0
  );
}

function isRenderDeployment(bot: any) {
  return (
    (bot?.provider === "render" ||
      (bot?.provider === "scanty-manager" &&
        String(bot?.managerProvider ?? "").toLowerCase() === "render")) &&
    typeof bot?.serviceId === "string" &&
    bot.serviceId.trim().length > 0
  );
}

export async function GET(request: NextRequest) {
  if (!CLEANUP_SECRET) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET is not configured." },
      { status: 500 }
    );
  }

  if (request.headers.get("authorization") !== `Bearer ${CLEANUP_SECRET}`) {
    return NextResponse.json(
      { success: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  const db = await getDatabase();
  const now = new Date();
  const bots = await db
    .collection("bots")
    .find({
      expiresAt: { $exists: true, $lte: now },
      status: { $nin: ["deleted"] },
    })
    .sort({ expiresAt: 1 })
    .toArray();

  let queued = 0;
  let deleted = 0;
  let failed = 0;
  let skipped = 0;

  for (const bot of bots) {
    if (!isExpired(bot.expiresAt, now)) {
      skipped++;
      continue;
    }

    const deploymentId = String(bot.deploymentId ?? "");

    try {
      if (isAicDeployment(bot)) {
        if (!deploymentId) {
          skipped++;
          continue;
        }

        const activeDeleteCommand = await db.collection("aic_commands").findOne({
          deploymentId,
          command: "delete",
          status: { $in: ["queued", "processing"] },
        });

        if (activeDeleteCommand) {
          skipped++;
          continue;
        }

        // Do not let a queued job start after its bot has expired. A processing
        // job is left for the worker to report; the delete command follows it.
        await db.collection("aic_jobs").updateMany(
          {
            deploymentId,
            status: "queued",
          },
          {
            $set: {
              status: "cancelled",
              cancelReason: "Deployment expired before starting",
              updatedAt: now,
            },
            $unset: { leaseUntil: "" },
          }
        );

        const transition = await db.collection("bots").updateOne(
          {
            _id: bot._id,
            deploymentId,
            expiresAt: { $lte: now },
            status: { $nin: ["deleted", "deleting"] },
          },
          {
            $set: {
              status: "deleting",
              providerStatus: "deletion_queued",
              deletionQueuedAt: now,
              updatedAt: now,
            },
          }
        );

        if (transition.modifiedCount === 1 || bot.status === "deleting") {
          await enqueueAicCommand(db, deploymentId, "delete", {
            reason: "hosting_expired",
            expiresAt: bot.expiresAt,
          });
          queued++;
        } else {
          skipped++;
        }
        continue;
      }

      if (isRenderDeployment(bot)) {
        // Render deletion is synchronous. The historical bot record is only
        // updated after Render accepts the deletion request.
        await deleteRenderService(String(bot.serviceId));
        const result = await db.collection("bots").updateOne(
          {
            _id: bot._id,
            expiresAt: { $lte: now },
            status: { $ne: "deleted" },
          },
          {
            $set: {
              status: "deleted",
              providerStatus: "deleted",
              serviceId: null,
              url: null,
              deletedAt: new Date(),
              updatedAt: new Date(),
            },
          }
        );
        if (result.modifiedCount === 1) deleted++;
        continue;
      }

      skipped++;
    } catch (error) {
      failed++;
      await db.collection("bots").updateOne(
        {
          _id: bot._id,
          status: { $ne: "deleted" },
        },
        {
          $set: {
            status: "deletion_failed",
            providerStatus: "deletion_failed",
            deletionError:
              error instanceof Error ? error.message.slice(0, 500) : "Deletion failed",
            deletionFailedAt: new Date(),
            deletionRetryAt: new Date(Date.now() + 15 * 60 * 1000),
            updatedAt: new Date(),
          },
        }
      );
      console.error("Expired deployment cleanup failed:", deploymentId, error);
    }
  }

  return NextResponse.json({
    success: true,
    checked: bots.length,
    queued,
    deleted,
    failed,
    skipped,
    ranAt: now.toISOString(),
  });
}
