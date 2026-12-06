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

    if (!workerId || workerId.length > 100) {
      return NextResponse.json(
        { success: false, error: "Invalid worker ID" },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    await db.collection("aic_workers").updateOne(
      { workerId },
      {
        $set: {
          workerId,
          status: "online",
          lastSeen: new Date(),
          capacity: Math.max(1, Math.min(100, Number(body.capacity) || 1)),
          activeJobs: Math.max(0, Number(body.activeJobs) || 0),
          provider: "aic",
        },
      },
      { upsert: true }
    );

    return NextResponse.json({
      success: true,
      workerId,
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
