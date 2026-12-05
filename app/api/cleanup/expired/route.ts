
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { deleteRailwayProject } from "@/lib/railway";
import { deleteEnzonicProject } from "@/lib/enzonic";
import { managerRequest } from "@/lib/scanty-manager";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CLEANUP_SECRET = process.env.CRON_SECRET;

export async function GET(request: NextRequest) {
  if (!CLEANUP_SECRET) {
    return NextResponse.json(
      {
        success: false,
        error: "CRON_SECRET is not configured.",
      },
      { status: 500 }
    );
  }

  if (
    request.headers.get("authorization") !==
    `Bearer ${CLEANUP_SECRET}`
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized.",
      },
      { status: 401 }
    );
  }

  const db = await getDatabase();
  const now = new Date();

  const expiredBots = await db
    .collection("bots")
    .find({
      expiresAt: { $lte: now },
      status: { $ne: "deleted" },
    })
    .toArray();

  let deleted = 0;
  let failed = 0;

  for (const bot of expiredBots) {
    try {
      if (bot.provider === "scanty-manager") {
        await managerRequest(
          `/api/bots/${encodeURIComponent(String(bot.deploymentId))}`,
          { method: "DELETE" },
          bot.managerProvider || "render"
        );
      } else if (bot.provider === "railway") {
        if (bot.providerProjectId) {
          await deleteRailwayProject(
            String(bot.providerProjectId)
          );
        }
      } else if (bot.provider === "enzonic") {
        if (!bot.providerProjectId) {
          throw new Error(
            "Cannot delete Enzonic deployment: project ID is missing."
          );
        }

        await deleteEnzonicProject(
          String(bot.providerProjectId)
        );
      }

      await db.collection("bots").deleteOne({
        _id: bot._id,
      });

      deleted++;
    } catch (error) {
      failed++;

      console.error(
        `Failed to delete expired ${String(
          bot.provider ?? "unknown"
        )} bot:`,
        bot._id,
        error
      );
    }
  }

  return NextResponse.json({
    success: true,
    checked: expiredBots.length,
    deleted,
    failed,
    ranAt: now.toISOString(),
  });
}
