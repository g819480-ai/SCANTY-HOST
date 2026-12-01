import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { deleteEnzonicProject } from "@/lib/enzonic";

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

  const authorization =
    request.headers.get("authorization");

  if (
    authorization !==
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
      expiresAt: {
        $lte: now,
      },
      status: {
        $ne: "deleted",
      },
    })
    .toArray();

  let deleted = 0;
  let failed = 0;

  for (const bot of expiredBots) {
    try {
      // Delete the actual Enzonic project first.
      if (
        bot.provider === "enzonic" &&
        bot.providerProjectId
      ) {
        await deleteEnzonicProject(
          String(bot.providerProjectId)
        );
      }

      // Remove the bot from SCANTY HOST.
      await db.collection("bots").deleteOne({
        _id: bot._id,
      });

      deleted++;
    } catch (error) {
      failed++;

      console.error(
        "Failed to delete expired bot:",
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
