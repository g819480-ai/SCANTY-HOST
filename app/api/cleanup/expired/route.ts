import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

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
  const expiredCount = await db.collection("bots").countDocuments({
    expiresAt: { $lte: now },
    status: { $ne: "deleted" },
  });

  // Expiry processing intentionally does not delete deployments, services, or records.
  return NextResponse.json({
    success: true,
    checked: expiredCount,
    deleted: 0,
    failed: 0,
    skipped: expiredCount,
    message: "Expired deployment records and services are retained for owner-requested handling.",
    ranAt: now.toISOString(),
  });
}
