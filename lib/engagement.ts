
import { randomBytes, randomUUID } from "node:crypto";
import type { Document } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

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

export async function applyReferralReward(
  referredUserId: string
) {
  const db = await getDatabase();
  const users = db.collection<ReferralUser>("users");

  const referred = await users.findOne(
    { _id: referredUserId },
    { projection: { referredBy: 1 } }
  );

  const referrerId = String(
    referred?.referredBy || ""
  );

  if (
    !referrerId ||
    referrerId === referredUserId
  ) {
    return;
  }

  const setting = await db
    .collection("settings")
    .findOne({
      key: "referralRewardGhs",
    });

  const reward = Number(
    setting?.value ??
      process.env.REFERRAL_REWARD_GHS ??
      2
  );

  if (
    !Number.isFinite(reward) ||
    reward <= 0
  ) {
    return;
  }

  // Prevents the same referral from being rewarded twice.
  const credit = await users.updateOne(
    {
      _id: referrerId,
      rewardedReferralIds: {
        $ne: referredUserId,
      },
    },
    {
      $inc: {
        balanceGhs: reward,
      },
      $addToSet: {
        rewardedReferralIds: referredUserId,
      },
    } as any
  );

  if (credit.modifiedCount !== 1) {
    return;
  }

  await db.collection("referralRewards").insertOne({
    id: randomUUID(),
    referredUserId,
    referrerUserId: referrerId,
    amountGhs: reward,
    status: "paid",
    paidAt: new Date(),
  });

  await createNotification({
    userId: referrerId,
    type: "referral_reward",
    title: "Referral reward received",
    message: `You received GHS ${reward.toFixed(2)} for referring a customer.`,
    eventKey: `referral-reward:${referredUserId}`,
    href: "/referrals",
  });
}
