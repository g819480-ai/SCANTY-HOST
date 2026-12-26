import { getDatabase } from "./mongodb";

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

// Manual deposit creation/approval were removed when manual payments
// were retired. Berrapay credits wallets via its webhook in
// app/api/payments/berrapay/webhook/route.ts, with duplicate-credit
// protection. The read helpers above (getUserDeposits /
// getPendingDeposits) remain for history/admin views. Existing
// deposit records are never deleted by this change.
