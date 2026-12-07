import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { REFERRAL_REWARD_GHS } from "@/lib/engagement";

export const dynamic = "force-dynamic";

function errorResponse(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  const status =
    message === "UNAUTHORIZED" ? 401 :
    message === "FORBIDDEN" ? 403 : 500;

  return NextResponse.json(
    {
      success: false,
      error: status === 500 ? fallback : "Admin access required.",
    },
    { status }
  );
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    return NextResponse.json(
      { success: true, rewardGhs: REFERRAL_REWARD_GHS },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return errorResponse(error, "Unable to load referral settings.");
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request);

    const body = await request.json();
    const requestedReward = Number(body.rewardGhs);

    if (
      !Number.isFinite(requestedReward) ||
      Math.round(requestedReward * 100) / 100 !== REFERRAL_REWARD_GHS
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "The referral reward is fixed at GHS 3.50.",
          rewardGhs: REFERRAL_REWARD_GHS,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      rewardGhs: REFERRAL_REWARD_GHS,
    });
  } catch (error) {
    return errorResponse(error, "Unable to save referral settings.");
  }
}
