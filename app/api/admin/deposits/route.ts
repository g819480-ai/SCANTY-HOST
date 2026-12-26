import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    const db = await getDatabase();
    const collection = db.collection("deposits");

    const [deposits, counts] = await Promise.all([
      collection.find({}).sort({ createdAt: -1 }).limit(500).toArray(),
      collection.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amount: { $sum: "$amountGhs" },
          },
        },
      ]).toArray(),
    ]);

    const summary = {
      totalDeposits: 0,
      pendingCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      totalSubmittedGhs: 0,
      totalApprovedGhs: 0,
    };

    for (const item of counts) {
      const count = Number(item.count || 0);
      const amount = Number(item.amount || 0);

      summary.totalDeposits += count;
      summary.totalSubmittedGhs += amount;

      if (item._id === "pending") summary.pendingCount = count;

      if (item._id === "approved") {
        summary.approvedCount = count;
        summary.totalApprovedGhs = amount;
      }

      if (item._id === "rejected") summary.rejectedCount = count;
    }

    const userIds = [
      ...new Set(deposits.map((deposit) => String(deposit.userId))),
    ];

    const customers = await db
      .collection<{
        _id: string;
        email?: string;
        name?: string;
      }>("users")
      .find({ _id: { $in: userIds } })
      .project({ _id: 1, email: 1, name: 1 })
      .toArray();

    const customerMap = new Map(
      customers.map((customer) => [
        String(customer._id),
        {
          email: String(customer.email || ""),
          name: String(customer.name || ""),
        },
      ])
    );

    const records = deposits.map((deposit) => ({
      id: String(deposit.id || ""),
      userId: String(deposit.userId || ""),
      amountGhs: Number(deposit.amountGhs || 0),
      paymentReference: deposit.paymentReference || "",
      screenshotUrl: deposit.screenshotUrl || "",
      status: deposit.status || "pending",
      createdAt: deposit.createdAt,
      reviewedAt: deposit.reviewedAt || null,
      creditedAt:
        deposit.status === "approved"
          ? deposit.reviewedAt || deposit.createdAt
          : null,
      reviewedBy: deposit.reviewedBy || null,
      rejectionReason: deposit.rejectionReason || "",
      paymentMethod:
        deposit.source === "berrapay" ? "Berrapay" : "Manual MoMo (legacy)",
      customer: customerMap.get(String(deposit.userId)) || {
        name: "",
        email: "Customer account not found",
      },
    }));

    return NextResponse.json(
      {
        success: true,
        overview: {
          ...summary,
          totalSubmittedGhs: Number(summary.totalSubmittedGhs.toFixed(2)),
          totalApprovedGhs: Number(summary.totalApprovedGhs.toFixed(2)),
        },
        deposits: records,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (message === "UNAUTHORIZED") {
      return NextResponse.json(
        { success: false, error: "Please sign in first." },
        { status: 401 }
      );
    }

    if (message === "FORBIDDEN") {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    console.error("Admin deposits GET error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to load admin deposits." },
      { status: 500 }
    );
  }
}

// Manual approval is retired (Berrapay only). This endpoint no longer
// approves/rejects deposits or credits wallets. Berrapay deposits are
// credited by the Berrapay webhook, not here. Existing deposit records
// remain visible via GET above; nothing is deleted or altered.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Manual deposit approval is no longer available. Berrapay deposits are credited automatically after verification.",
    },
    {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
