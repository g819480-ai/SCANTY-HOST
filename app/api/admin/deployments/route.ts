import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { AIC_WORKER_HEARTBEAT_STALE_MS } from "@/lib/aic-queue";
import { getDatabase } from "@/lib/mongodb";
import { BOTS } from "@/lib/bots";
import { normalizeBotConnectionStatus } from "@/lib/monitoring";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function dateValue(value: unknown) {
  return value instanceof Date ? value.toISOString() : value || null;
}

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
  return NextResponse.json(
    { success: false, error: status === 500 ? "Unable to load deployment monitoring." : "Admin access required." },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const db = await getDatabase();
    const now = new Date();
    const [bots, users, workers] = await Promise.all([
      db.collection("bots").find({ status: { $ne: "deleted" } }).sort({ createdAt: -1 }).limit(500).toArray(),
      db.collection("users").find({}).project({ _id: 1, email: 1, name: 1 }).toArray(),
      db.collection("aic_workers").find({}).project({ _id: 0 }).toArray(),
    ]);

    const userMap = new Map(users.map((user) => [String(user._id), user]));
    const workerMap = new Map(workers.map((worker) => [String(worker.nodeId || worker.workerId), worker]));

    const deployments = bots.map((bot) => {
      const template = BOTS.find((item) => item.id === bot.botId);
      const worker = bot.managerProvider === "aic"
        ? workerMap.get(String(bot.nodeId || "NODE-01"))
        : null;
      const workerLastSeen = worker?.lastSeen instanceof Date ? worker.lastSeen : worker?.lastSeen ? new Date(worker.lastSeen) : null;
      const workerOnline = Boolean(workerLastSeen && now.getTime() - workerLastSeen.getTime() <= AIC_WORKER_HEARTBEAT_STALE_MS);
      const reported = normalizeBotConnectionStatus(bot.connectionStatus || bot.whatsappStatus);
      const connectionStatus = bot.managerProvider === "aic" && !workerOnline
        ? "worker_unavailable"
        : reported !== "unknown"
          ? reported
          : "unknown";
      const customer = userMap.get(String(bot.userId));

      return {
        deploymentId: String(bot.deploymentId || ""),
        customerId: String(bot.userId || ""),
        customerName: customer?.name || "",
        customerEmail: customer?.email || "",
        botName: String(bot.name || bot.type || template?.name || "Bot"),
        botId: String(bot.botId || ""),
        provider: String(bot.provider || ""),
        managerProvider: String(bot.managerProvider || ""),
        nodeId: String(bot.nodeId || ""),
        deploymentStatus: String(bot.status || "unknown"),
        connectionStatus,
        sessionEnvVar: String(bot.sessionEnvVar || template?.sessionEnvVar || "SESSION_ID"),
        sessionExists: bot.sessionExists !== false,
        sessionFormat: String(bot.sessionFormat || "environment variable"),
        lastSuccessfulConnection: dateValue(bot.lastSuccessfulConnection || bot.lastConnectedAt),
        lastDisconnection: dateValue(bot.lastDisconnection || bot.disconnectedAt),
        disconnectionReason: bot.disconnectionReason ? String(bot.disconnectionReason).slice(0, 240) : null,
        runtimeHealth: bot.runtimeHealth ? String(bot.runtimeHealth).slice(0, 120) : null,
        lastWorkerHeartbeat: dateValue(worker?.lastSeen),
        workerAvailable: bot.managerProvider === "aic" ? workerOnline : null,
        updatedAt: dateValue(bot.updatedAt),
      };
    });

    return NextResponse.json(
      {
        success: true,
        generatedAt: now.toISOString(),
        workers: workers.map((worker) => {
          const lastSeen = worker.lastSeen instanceof Date ? worker.lastSeen : worker.lastSeen ? new Date(worker.lastSeen) : null;
          return {
            workerId: String(worker.workerId || ""),
            nodeId: String(worker.nodeId || ""),
            available: Boolean(lastSeen && now.getTime() - lastSeen.getTime() <= AIC_WORKER_HEARTBEAT_STALE_MS),
            lastSeen: dateValue(worker.lastSeen),
            activeDeployments: Number(worker.activeDeployments ?? worker.activeJobs ?? 0),
            resourceMetrics: worker.resourceMetrics || null,
          };
        }),
        deployments,
      },
      { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
