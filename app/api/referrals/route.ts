
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { ensureReferralCode } from "@/lib/engagement";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (!token) {
      return NextResponse.json({ success: false }, { status: 401 });
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);
    if (!user) {
      return NextResponse.json({ success: false }, { status: 401 });
    }

    const db = await getDatabase();
    const code = await ensureReferralCode(user.id);

    const [referrals, rewards, setting] = await Promise.all([
      db.collection("users")
        .find({ referredBy: user.id })
        .toArray(),
      db.collection("referralRewards")
        .find({ referrerUserId: user.id, status: "paid" })
        .sort({ paidAt: -1 })
        .limit(100)
        .toArray(),
      db.collection("settings").findOne({ key: "referralRewardGhs" }),
    ]);

    const rewardGhs = Number(
      setting?.value ?? process.env.REFERRAL_REWARD_GHS ?? 2
    );

    return NextResponse.json({
      success: true,
      code,
      link: `${request.nextUrl.origin}/register?ref=${encodeURIComponent(code)}`,
      referralCount: referrals.length,
      rewardGhs,
      totalEarnedGhs: rewards.reduce(
        (sum, item) => sum + Number(item.amountGhs || 0),
        0
      ),
      rewards: rewards.map((item) => ({
        amountGhs: item.amountGhs,
        paidAt: item.paidAt,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to load referrals." },
      { status: 500 }
    );
  }
}
