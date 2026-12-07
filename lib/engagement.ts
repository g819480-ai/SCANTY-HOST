import { randomBytes, randomUUID } from "node:crypto";
import type { Document } from "mongodb";
import { getDatabase, getMongoClient } from "@/lib/mongodb";

export const REFERRAL_REWARD_GHS = 3.5;

type ReferralUser = Document & {
  _id: string;
  referralCode?: string;
  referredBy?: string;
  rewardedReferralIds?: string[];
  balanceGhs?: number;
};

export async function createNotification(input: {
  userId: string;
  type: string;
  title: string;
  message: string;
  eventKey: string;
  href?: string;
}) {
  const db = await getDatabase();

  await db.collection("notifications").updateOne(
    { userId: input.userId, eventKey: input.eventKey },
    {
      $setOnInsert: {
        id: randomUUID(),
        ...input,
        read: false,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );
}

export async function ensureReferralCode(userId: string) {
  const db = await getDatabase();
  const users = db.collection<ReferralUser>("users");

  const user = await users.findOne(
    { _id: userId },
    { projection: { referralCode: 1 } }
  );

  if (user?.referralCode) {
    return String(user.referralCode);
  }

  for (let i = 0; i < 5; i++) {
    const code = randomBytes(5)
      .toString("hex")
      .toUpperCase();

    const existing = await users.findOne({
      referralCode: code,
    });

    if (existing) continue;

    await users.updateOne(
      {
        _id: userId,
        referralCode: { $exists: false },
      },
      {
        $set: { referralCode: code },
      }
    );

    const saved = await users.findOne(
      { _id: userId },
      { projection: { referralCode: 1 } }
    );

    if (saved?.referralCode) {
      return String(saved.referralCode);
    }
  }

  throw new Error("Could not create referral code.");
}

/**
 * Pays the one-time referral reward after the referred customer's deposit
 * has been approved and credited. The wallet credit and reward-history record
 * are committed together, and the per-referral guard prevents duplicate pay.
 */
export async function applyReferralReward(
  referredUserId: string,
  qualifyingDepositId: string
) {
  const db = await getDatabase();
  const deposits = db.collection("deposits");
  const users = db.collection<ReferralUser>("users");
  const rewards = db.collection("referralRewards");

  const qualifyingDeposit = await deposits.findOne({
    id: qualifyingDepositId,
    userId: referredUserId,
    status: "approved",
  });

  if (!qualifyingDeposit) {
    return;
  }

  const referred = await users.findOne(
    { _id: referredUserId },
    { projection: { referredBy: 1 } }
  );
  const referrerId = String(referred?.referredBy || "");

  if (!referrerId || referrerId === referredUserId) {
    return;
  }

  const session = (await getMongoClient()).startSession();

  try {
    const paidReward = await session.withTransaction(async () => {
      // Existing history or the atomic user marker means this referral was
      // already rewarded, even if another approved deposit is later submitted.
      const existingReward = await rewards.findOne(
        { referredUserId },
        { session }
      );

      if (existingReward) {
        return null;
      }

      const credit = await users.updateOne(
        {
          _id: referrerId,
          rewardedReferralIds: { $ne: referredUserId },
        },
        {
          $inc: { balanceGhs: REFERRAL_REWARD_GHS },
          $addToSet: { rewardedReferralIds: referredUserId },
        },
        { session }
      );

      if (credit.modifiedCount !== 1) {
        return null;
      }

      const id = randomUUID();
      const paidAt = new Date();

      await rewards.insertOne(
        {
          id,
          type: "referral_reward",
          sourceDepositId: qualifyingDepositId,
          referredUserId,
          referrerUserId: referrerId,
          amountGhs: REFERRAL_REWARD_GHS,
          status: "paid",
          paidAt,
          createdAt: paidAt,
        },
        { session }
      );

      return {
        referrerUserId: referrerId,
        amountGhs: REFERRAL_REWARD_GHS,
      };
    });

    if (paidReward) {
      await createNotification({
        userId: paidReward.referrerUserId,
        type: "referral_reward",
        title: "Referral reward received",
        message: `You received GHS ${paidReward.amountGhs.toFixed(2)} for referring a customer.`,
        eventKey: `referral-reward:${referredUserId}`,
        href: "/referrals",
      });
    }
  } finally {
    await session.endSession();
  }
}
