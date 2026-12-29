import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/mongodb";
import {
  decryptAicPayload,
  enqueueAicCommand,
} from "@/lib/aic-queue";
import { deleteRenderService } from "@/lib/render";
import { managerRequest } from "@/lib/scanty-manager";
import { deleteUptimeMonitor } from "@/lib/uptimerobot";
import { clearWhatsAppRuntimeStates } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DELETE_CONFIRMATION = "DELETE USER";
const AIC_DELETE_TIMEOUT_MS = 60_000;

type BotRecord = {
  _id?: unknown;
  userId?: string;
  deploymentId?: string;
  provider?: string;
  managerProvider?: string;
  serviceId?: string | null;
  uptimeMonitorId?: string | number | null;
  status?: string;
};

type CustomerRecord = {
  _id: string;
  email: string;
  name?: string;
  role?: string;
  balanceGhs?: number;
  accountStatus?: "active" | "deleted";
  deletedAt?: Date;
  createdAt?: Date;
};

function dateValue(value: unknown) {
  return value instanceof Date ? value.toISOString() : value || null;
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown cleanup error.";
  return message.slice(0, 500);
}

function errorResponse(error: unknown) {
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
  console.error("Admin customer management error:", error);
  return NextResponse.json(
    { success: false, error: "Unable to complete the customer request." },
    { status: 500 }
  );
}

async function waitForAicDeletion(
  db: any,
  commandId: string,
  deploymentId: string,
  userId: string
) {
  const deadline = Date.now() + AIC_DELETE_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const command = await db.collection("aic_commands").findOne({ commandId });

    if (command?.status === "failed") {
      throw new Error("The NODE-02 worker reported that the bot container was not removed.");
    }

    if (command?.status === "completed" && command.encryptedResult) {
      const result = decryptAicPayload<any>(command.encryptedResult);
      if (result?.success !== true || result?.containerRemoved === false) {
        throw new Error(
          typeof result?.error === "string"
            ? result.error.slice(0, 500)
            : "The worker did not confirm container removal."
        );
      }
      return;
    }

    const bot = await db.collection("bots").findOne(
      {
        userId,
        deploymentId,
        provider: "scanty-manager",
        managerProvider: "aic",
      },
      { projection: { status: 1 } }
    );

    // The report route removes the command after a confirmed successful delete.
    // A deleted bot is therefore a valid confirmation when the command is gone.
    if (!command && bot?.status === "deleted") return;

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error("The NODE-02 worker did not confirm deletion within 60 seconds.");
}

async function markDeletionFailure(db: any, bot: BotRecord, error: unknown) {
  if (!bot._id) return;
  const message = safeError(error);
  await db.collection("bots").updateOne(
    { _id: bot._id, userId: bot.userId },
    {
      $set: {
        status: "deletion_failed",
        providerStatus: "deletion_failed",
        deletionError: message,
        deletionFailedAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );
}

async function removeBotResource(db: any, bot: BotRecord) {
  const deploymentId = String(bot.deploymentId || "").trim();
  if (!deploymentId) {
    throw new Error("A deployment record is missing its deployment ID.");
  }

  if (bot.uptimeMonitorId !== undefined && bot.uptimeMonitorId !== null && String(bot.uptimeMonitorId).trim()) {
    await deleteUptimeMonitor(bot.uptimeMonitorId);
  }

  if (bot.status === "deleted") return;

  if (bot.provider === "scanty-manager" && bot.managerProvider === "aic") {
    await db.collection("bots").updateOne(
      {
        _id: bot._id,
        userId: bot.userId,
        deploymentId,
        status: { $nin: ["deleting", "deleted"] },
      },
      {
        $set: {
          status: "deleting",
          providerStatus: "deleting",
          updatedAt: new Date(),
        },
      }
    );

    await db.collection("aic_jobs").updateMany(
      { deploymentId, status: "queued" },
      {
        $set: {
          status: "cancelled",
          cancelReason: "Administrator customer deletion requested",
          updatedAt: new Date(),
        },
        $unset: { leaseUntil: "" },
      }
    );

    const commandId = await enqueueAicCommand(db, deploymentId, "delete");
    await waitForAicDeletion(db, commandId, deploymentId, String(bot.userId || ""));
    return;
  }

  if (bot.provider === "render") {
    if (typeof bot.serviceId !== "string" || !bot.serviceId.trim()) {
      throw new Error("The Render deployment is missing its service ID.");
    }
    await deleteRenderService(bot.serviceId);
    return;
  }

  if (bot.provider === "scanty-manager" && (bot.managerProvider || "render") === "render") {
    await managerRequest(
      `/api/bots/${encodeURIComponent(deploymentId)}`,
      { method: "DELETE" },
      "render"
    );
    return;
  }

  if (bot.status === "deleted") return;

  throw new Error(
    "This deployment has no supported resource manager and cannot be safely deleted."
  );
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const db = await getDatabase();

    const [users, bots, sessions] = await Promise.all([
      db.collection<CustomerRecord>("users")
        .find({ role: "customer", accountStatus: { $ne: "deleted" } })
        .project({ _id: 1, email: 1, name: 1, role: 1, balanceGhs: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection("bots")
        .find({ status: { $ne: "deleted" } })
        .project({ userId: 1, deploymentId: 1, status: 1 })
        .toArray(),
      db.collection("whatsapp_sessions")
        .find({})
        .project({ userId: 1 })
        .toArray(),
    ]);

    const botCounts = new Map<string, number>();
    const sessionCounts = new Map<string, number>();
    for (const bot of bots) {
      const userId = String(bot.userId || "");
      if (userId) botCounts.set(userId, (botCounts.get(userId) || 0) + 1);
    }
    for (const session of sessions) {
      const userId = String(session.userId || "");
      if (userId) sessionCounts.set(userId, (sessionCounts.get(userId) || 0) + 1);
    }

    return NextResponse.json(
      {
        success: true,
        customers: users.map((user) => ({
          id: String(user._id),
          email: user.email,
          name: user.name || "",
          balanceGhs: Number(user.balanceGhs || 0),
          createdAt: dateValue(user.createdAt),
          botCount: botCounts.get(String(user._id)) || 0,
          sessionCount: sessionCounts.get(String(user._id)) || 0,
        })),
      },
      { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin(request);
    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId || "").trim();
    const confirmation = String(body.confirmation || "").trim();
    const emailConfirmation = String(body.emailConfirmation || "").trim().toLowerCase();

    if (!userId || userId.length > 100) {
      return NextResponse.json({ success: false, error: "A valid customer ID is required." }, { status: 400 });
    }
    if (confirmation !== DELETE_CONFIRMATION) {
      return NextResponse.json({ success: false, error: `Type ${DELETE_CONFIRMATION} to confirm.` }, { status: 400 });
    }

    const db = await getDatabase();
    const user = await db.collection<CustomerRecord>("users").findOne({ _id: userId });

    if (!user) {
      return NextResponse.json({ success: false, error: "Customer account not found." }, { status: 404 });
    }
    if (user.role !== "customer") {
      return NextResponse.json({ success: false, error: "Administrator accounts cannot be deleted here." }, { status: 403 });
    }
    if (emailConfirmation !== String(user.email).trim().toLowerCase()) {
      return NextResponse.json({ success: false, error: "Enter the customer's email address to confirm." }, { status: 400 });
    }

    const bots = await db.collection<BotRecord>("bots").find({ userId }).toArray();
    const deploymentIds = new Set(
      bots.map((bot) => String(bot.deploymentId || "").trim()).filter(Boolean)
    );
    const encryptedJobs = await db.collection("aic_jobs")
      .find({ userId })
      .project({ deploymentId: 1 })
      .toArray();
    const orphanedJobs = encryptedJobs.filter(
      (job) => !deploymentIds.has(String(job.deploymentId || "").trim())
    );
    if (orphanedJobs.length > 0) {
      return NextResponse.json(
        { success: false, error: "An encrypted deployment record has no matching deployment. Account deletion was stopped for safety." },
        { status: 409 }
      );
    }

    const failures: Array<{ deploymentId: string; error: string }> = [];
    for (const bot of bots) {
      if (bot.status === "deleted" && !String(bot.uptimeMonitorId || "").trim()) continue;
      try {
        await removeBotResource(db, { ...bot, userId });
      } catch (error) {
        await markDeletionFailure(db, { ...bot, userId }, error);
        failures.push({
          deploymentId: String(bot.deploymentId || "unknown"),
          error: safeError(error),
        });
      }
    }

    if (failures.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Customer account was not deleted because one or more resources could not be confirmed removed.",
          failures,
        },
        { status: 502 }
      );
    }

    const remainingActiveBots = await db.collection("bots").countDocuments({
      userId,
      status: { $ne: "deleted" },
    });
    if (remainingActiveBots > 0) {
      return NextResponse.json(
        { success: false, error: "Customer account was not deleted because active deployments remain." },
        { status: 409 }
      );
    }

    const sessionRecords = await db.collection("whatsapp_sessions")
      .find({ userId })
      .project({ sessionId: 1 })
      .toArray();
    const sessionIds = sessionRecords
      .map((session) => String(session.sessionId || "").trim())
      .filter(Boolean);

    await Promise.all([
      db.collection("whatsapp_sessions").deleteMany({ userId }),
      db.collection("notifications").deleteMany({ userId }),
      db.collection("supportTickets").deleteMany({ userId }),
      db.collection("aic_jobs").deleteMany({
        $or: [
          { userId },
          ...(deploymentIds.size ? [{ deploymentId: { $in: [...deploymentIds] } }] : []),
        ],
      }),
      db.collection("aic_commands").deleteMany(
        deploymentIds.size ? { deploymentId: { $in: [...deploymentIds] } } : { deploymentId: "__no_deployments__" }
      ),
      db.collection("bots").deleteMany({ userId }),
    ]);
    await clearWhatsAppRuntimeStates(sessionIds);

    const deletedUser = await db.collection<CustomerRecord>("users").updateOne(
      { _id: userId, role: "customer", accountStatus: { $ne: "deleted" } },
      {
        $set: {
          accountStatus: "deleted",
          deletedAt: new Date(),
        },
        $unset: {
          passwordHash: "",
          googleId: "",
        },
      }
    );
    if (deletedUser.modifiedCount !== 1) {
      return NextResponse.json(
        { success: false, error: "Resources were cleaned, but the customer account could not be marked deleted. Contact support before retrying." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedUserId: userId,
      deletedDeployments: bots.length,
      deletedSessions: sessionIds.length,
      preservedFinancialRecords: true,
      message: "Customer account was deactivated and all confirmed customer-owned resources were deleted. Wallet balance, financial, and referral records were preserved.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
