
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

async function requireAdmin(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) throw new Error("UNAUTHORIZED");

  const session = await verifySessionToken(token);
  const user = await getUserById(session.sub);

  if (!user || user.role !== "admin") {
    throw new Error("FORBIDDEN");
  }
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const db = await getDatabase();
    const setting = await db.collection("settings").findOne({
      key: "referralRewardGhs",
    });

    return NextResponse.json({
      success: true,
      rewardGhs: Number(
        setting?.value ?? process.env.REFERRAL_REWARD_GHS ?? 2
      ),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "FORBIDDEN" ? 403 : 401;

    return NextResponse.json(
      { success: false, error: "Admin access required." },
      { status }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const rewardGhs = Number(body.rewardGhs);

    if (
      !Number.isFinite(rewardGhs) ||
      rewardGhs < 0 ||
      rewardGhs > 100
    ) {
      return NextResponse.json(
        { success: false, error: "Reward must be between GHS 0 and GHS 100." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const amount = Math.round(rewardGhs * 100) / 100;

    await db.collection("settings").updateOne(
      { key: "referralRewardGhs" },
      {
        $set: {
          value: amount,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ success: true, rewardGhs: amount });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to save referral settings." },
      { status: 500 }
    );
  }
}
