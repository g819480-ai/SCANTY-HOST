
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    const db = await getDatabase();
    const users = db.collection("users");
    const bots = db.collection("bots");
    const deposits = db.collection("deposits");

    const now = new Date();
    const sevenDays = new Date(
      now.getTime() + 7 * 24 * 60 * 60 * 1000
    );

    const [
      totalCustomers,
      totalBots,
      activeBots,
      buildingBots,
      stoppedBots,
      failedBots,
      expiringBots,
      expiredBots,
      botRevenue,
      depositStats,
      recentBots,
      recentDeposits,
    ] = await Promise.all([
      users.countDocuments({
        role: "customer",
        accountStatus: { $ne: "deleted" },
      }),

      bots.countDocuments({}),

      bots.countDocuments({
        status: {
          $in: ["ready", "live", "running", "active", "online"],
        },
      }),

      bots.countDocuments({
        status: {
          $in: ["building", "provisioning", "deploying"],
        },
      }),

      bots.countDocuments({
        status: { $in: ["stopped", "suspended"] },
      }),

      bots.countDocuments({
        status: {
          $in: ["failed", "payment_required", "deployment_unknown"],
        },
      }),

      bots.countDocuments({
        expiresAt: { $gte: now, $lte: sevenDays },
      }),

      bots.countDocuments({
        expiresAt: { $lt: now },
      }),

      bots.aggregate([
        {
          $match: {
            paymentStatus: "paid",
            chargedGhs: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$chargedGhs" },
            count: { $sum: 1 },
          },
        },
      ]).toArray(),

      deposits.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amount: { $sum: "$amountGhs" },
          },
        },
      ]).toArray(),

      bots.find({})
        .sort({ createdAt: -1 })
        .limit(8)
        .project({
          _id: 0,
          deploymentId: 1,
          name: 1,
          type: 1,
          status: 1,
          paymentStatus: 1,
          chargedGhs: 1,
          createdAt: 1,
          expiresAt: 1,
        })
        .toArray(),

      deposits.find({})
        .sort({ createdAt: -1 })
        .limit(6)
        .project({
          _id: 0,
          id: 1,
          amountGhs: 1,
          status: 1,
          createdAt: 1,
        })
        .toArray(),
    ]);

    const depositSummary = {
      pending: { count: 0, amount: 0 },
      approved: { count: 0, amount: 0 },
      rejected: { count: 0, amount: 0 },
    };

    for (const item of depositStats) {
      const status = String(item._id || "").toLowerCase();

      if (status in depositSummary) {
        depositSummary[
          status as keyof typeof depositSummary
        ] = {
          count: Number(item.count || 0),
          amount: Number(item.amount || 0),
        };
      }
    }

    const revenue = Number(botRevenue[0]?.total || 0);
    const paidDeployments = Number(botRevenue[0]?.count || 0);

    return NextResponse.json(
      {
        success: true,
        generatedAt: now.toISOString(),
        overview: {
          totalCustomers,
          totalBots,
          activeBots,
          buildingBots,
          stoppedBots,
          failedBots,
          expiringBots,
          expiredBots,
          revenueGhs: Number(revenue.toFixed(2)),
          paidDeployments,
          averageRevenuePerPaidDeployment:
            paidDeployments > 0
              ? Number((revenue / paidDeployments).toFixed(2))
              : 0,
        },
        deposits: {
          pendingCount: depositSummary.pending.count,
          approvedCount: depositSummary.approved.count,
          rejectedCount: depositSummary.rejected.count,
          pendingGhs: Number(
            depositSummary.pending.amount.toFixed(2)
          ),
          approvedGhs: Number(
            depositSummary.approved.amount.toFixed(2)
          ),
          rejectedGhs: Number(
            depositSummary.rejected.amount.toFixed(2)
          ),
        },
        recentBots,
        recentDeposits,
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

    console.error("Admin analytics error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to load analytics." },
      { status: 500 }
    );
  }
}
