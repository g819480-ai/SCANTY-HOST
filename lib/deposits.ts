import { randomUUID } from "node:crypto";
import { getDatabase } from "./mongodb";
import { creditUserBalance } from "./users";
import { applyReferralReward } from "./engagement";

export type DepositStatus =
  | "pending"
  | "approved"
  | "rejected";

export type DepositRecord = {
  id: string;
  userId: string;
  amountGhs: number;
  paymentReference?: string;
  screenshotUrl: string;
  status: DepositStatus;
  createdAt: Date;
  reviewedAt?: Date;
  reviewedBy?: string;
  rejectionReason?: string;
};

function normalizeAmount(value: unknown): number {
  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    throw new Error(
      "Deposit amount must be greater than zero."
    );
  }

  return Math.round(amount * 100) / 100;
}

export async function createDeposit(input: {
  userId: string;
  amountGhs: number;
  screenshotUrl: string;
  paymentReference?: string;
}) {
  const db = await getDatabase();

  const amountGhs =
    normalizeAmount(input.amountGhs);

  const screenshotUrl =
    String(
      input.screenshotUrl ?? ""
    ).trim();

  if (!screenshotUrl) {
    throw new Error(
      "Payment screenshot is required."
    );
  }

  const paymentReference =
    input.paymentReference
      ?.trim()
      .slice(0, 200);

  const document: DepositRecord = {
    id: randomUUID(),
    userId: input.userId,
    amountGhs,
    screenshotUrl,
    paymentReference:
      paymentReference ||
      undefined,
    status: "pending",
    createdAt: new Date(),
  };

  await db
    .collection<DepositRecord>(
      "deposits"
    )
    .insertOne(document);

  return document;
}

export async function getUserDeposits(
  userId: string
) {
  const db = await getDatabase();

  return db
    .collection<DepositRecord>(
      "deposits"
    )
    .find({
      userId,
    })
    .sort({
      createdAt: -1,
    })
    .toArray();
}

export async function getPendingDeposits() {
  const db = await getDatabase();

  return db
    .collection<DepositRecord>(
      "deposits"
    )
    .find({
      status: "pending",
    })
    .sort({
      createdAt: 1,
    })
    .toArray();
}

export async function approveDeposit(
  depositId: string,
  adminUserId: string
) {
  const db = await getDatabase();

  const deposit =
    await db
      .collection<DepositRecord>(
        "deposits"
      )
      .findOneAndUpdate(
        {
          id: depositId,
          status: "pending",
        },
        {
          $set: {
            status: "approved",
            reviewedAt:
              new Date(),
            reviewedBy:
              adminUserId,
          },
        },
        {
          returnDocument:
            "after",
        }
      );

  if (!deposit) {
    throw new Error(
      "Deposit not found or already reviewed."
    );
  }

  let newBalance: number;

  try {
    newBalance = await creditUserBalance(
      deposit.userId,
      deposit.amountGhs
    );
  } catch (error) {
    await db
      .collection<DepositRecord>(
        "deposits"
      )
      .updateOne(
        {
          id: depositId,
          status: "approved",
        },
        {
          $set: {
            status: "pending",
            reviewedAt:
              undefined,
            reviewedBy:
              undefined,
          },
        }
      );

    throw error;
  }

  try {
    await applyReferralReward(deposit.userId, deposit.id);
  } catch (error) {
    // The deposit and customer wallet credit are already successful. Do not
    // revert the payment if referral reward processing has a transient error.
    console.error(
      "Referral reward processing failed after approved deposit:",
      deposit.id,
      error
    );
  }

  return {
    deposit,
    newBalance,
  };
}

export async function rejectDeposit(
  depositId: string,
  adminUserId: string,
  reason?: string
) {
  const db = await getDatabase();

  const result =
    await db
      .collection<DepositRecord>(
        "deposits"
      )
      .findOneAndUpdate(
        {
          id: depositId,
          status: "pending",
        },
        {
          $set: {
            status: "rejected",
            reviewedAt:
              new Date(),
            reviewedBy:
              adminUserId,
            rejectionReason:
              reason?.trim()
                .slice(0, 500) ||
              "Deposit was not approved.",
          },
        },
        {
          returnDocument:
            "after",
        }
      );

  if (!result) {
    throw new Error(
      "Deposit not found or already reviewed."
    );
  }

  return result;
}
