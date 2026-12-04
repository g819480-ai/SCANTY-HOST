
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    const db = await getDatabase();
    const setting = await db.collection("settings").findOne({
      key: "referralRewardGhs",
    });

    return NextResponse.json(
      {
        success: true,
        rewardGhs: Number(
          setting?.value ?? process.env.REFERRAL_REWARD_GHS ?? 2
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status =
      message === "UNAUTHORIZED" ? 401 :
      message === "FORBIDDEN" ? 403 : 500;

    return NextResponse.json(
      { success: false, error: status === 500
        ? "Unable to load referral settings."
        : "Admin access required." },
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

    const amount = Math.round(rewardGhs * 100) / 100;
    const db = await getDatabase();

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
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status =
      message === "UNAUTHORIZED" ? 401 :
      message === "FORBIDDEN" ? 403 : 500;

    return NextResponse.json(
      { success: false, error: status === 500
        ? "Unable to save referral settings."
        : "Admin access required." },
      { status }
    );
  }
}
