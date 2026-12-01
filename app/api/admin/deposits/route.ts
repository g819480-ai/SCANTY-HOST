
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  approveDeposit,
  rejectDeposit,
} from "@/lib/deposits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function requireAdmin(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (!token) {
    throw new Error("UNAUTHORIZED");
  }

  const session = await verifySessionToken(token);
  const user = await getUserById(session.sub);

  if (!user || user.role !== "admin") {
    throw new Error("FORBIDDEN");
  }

  return user;
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    const db = await getDatabase();
    const collection = db.collection("deposits");

    const [deposits, counts] = await Promise.all([
      collection
        .find({})
        .sort({ createdAt: -1 })
        .limit(500)
        .toArray(),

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

      if (item._id === "pending") {
        summary.pendingCount = count;
      }

      if (item._id === "approved") {
        summary.approvedCount = count;
        summary.totalApprovedGhs = amount;
      }

      if (item._id === "rejected") {
        summary.rejectedCount = count;
      }
    }

    const userIds = [
      ...new Set(
        deposits.map((deposit) => String(deposit.userId))
      ),
    ];

    const customers = await db
      .collection<{
        _id: string;
        email?: string;
        name?: string;
      }>("users")
      .find({ _id: { $in: userIds } })
      .project({
        _id: 1,
        email: 1,
        name: 1,
      })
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
      reviewedBy: deposit.reviewedBy || null,
      rejectionReason: deposit.rejectionReason || "",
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
          totalSubmittedGhs: Number(
            summary.totalSubmittedGhs.toFixed(2)
          ),
          totalApprovedGhs: Number(
            summary.totalApprovedGhs.toFixed(2)
          ),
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
    const message =
      error instanceof Error ? error.message : "";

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

    console.error("Admin deposits GET error:", message);

    return NextResponse.json(
      { success: false, error: "Unable to load admin deposits." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();

    const depositId = String(body.depositId || "").trim();
    const action = String(body.action || "").trim();

    if (!depositId) {
      return NextResponse.json(
        { success: false, error: "Deposit ID is required." },
        { status: 400 }
      );
    }

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { success: false, error: "Invalid review action." },
        { status: 400 }
      );
    }

    if (action === "approve") {
      const result = await approveDeposit(
        depositId,
        admin.id
      );

      return NextResponse.json({
        success: true,
        message: "Deposit approved and customer balance credited.",
        newBalanceGhs: result.newBalance,
      });
    }

    const reason =
      typeof body.reason === "string"
        ? body.reason.trim().slice(0, 500)
        : undefined;

    await rejectDeposit(
      depositId,
      admin.id,
      reason
    );

    return NextResponse.json({
      success: true,
      message: "Deposit rejected. No balance was credited.",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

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

    if (
      message.includes("not found") ||
      message.includes("already reviewed")
    ) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 409 }
      );
    }

    console.error("Admin deposit review error:", message);

    return NextResponse.json(
      {
        success: false,
        error: message || "Unable to review deposit.",
      },
      { status: 500 }
    );
  }
}
