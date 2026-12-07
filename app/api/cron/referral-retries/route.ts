import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { applyReferralReward } from "@/lib/engagement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  const db = await getDatabase();
  const now = new Date();
  const abandonedBefore = new Date(now.getTime() - 30 * 60 * 1000);
  const rewards = await db
    .collection("referralRewards")
    .find({
      $or: [
        {
          status: { $in: ["pending", "failed"] },
          $or: [
            { nextRetryAt: { $exists: false } },
            { nextRetryAt: { $lte: now } },
          ],
        },
        { status: "processing", updatedAt: { $lte: abandonedBefore } },
      ],
    })
    .sort({ createdAt: 1 })
    .limit(100)
    .toArray();

  let processed = 0;
  let paid = 0;
  let failed = 0;

  for (const reward of rewards) {
    const claimed = await db.collection("referralRewards").updateOne(
      {
        _id: reward._id,
        $or: [
          {
            status: { $in: ["pending", "failed"] },
            $or: [
              { nextRetryAt: { $exists: false } },
              { nextRetryAt: { $lte: now } },
            ],
          },
          { status: "processing", updatedAt: { $lte: abandonedBefore } },
        ],
      },
      {
        $set: { status: "processing", updatedAt: new Date() },
        $inc: { attempts: 1 },
      }
    );

    if (claimed.modifiedCount !== 1) continue;
    processed++;

    try {
      const before = await db.collection("referralRewards").findOne({ _id: reward._id });
      if (!before || before.status === "paid") {
        paid++;
        continue;
      }

      await applyReferralReward(
        String(reward.referredUserId),
        String(reward.sourceDepositId)
      );

      const after = await db.collection("referralRewards").findOne({ _id: reward._id });
      if (after?.status === "paid") {
        paid++;
      } else {
        failed++;
        await db.collection("referralRewards").updateOne(
          { _id: reward._id, status: "processing" },
          {
            $set: {
              status: "failed",
              lastError: "Reward attempt did not reach paid state.",
              nextRetryAt: new Date(Date.now() + 15 * 60 * 1000),
              updatedAt: new Date(),
            },
          }
        );
      }
    } catch (error) {
      failed++;
      await db.collection("referralRewards").updateOne(
        { _id: reward._id, status: { $ne: "paid" } },
        {
          $set: {
            status: "failed",
            lastError: error instanceof Error ? error.message.slice(0, 500) : "Reward retry failed",
            nextRetryAt: new Date(Date.now() + 15 * 60 * 1000),
            updatedAt: new Date(),
          },
        }
      );
      console.error("Referral reward retry failed:", reward._id, error);
    }
  }

  return NextResponse.json({
    success: true,
    checked: rewards.length,
    processed,
    paid,
    failed,
    ranAt: now.toISOString(),
  });
}
