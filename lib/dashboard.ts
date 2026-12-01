
import { getDatabase } from "./mongodb";

export async function getDashboardData(userId: string) {
  const db = await getDatabase();

  const user = await db
    .collection<{
      _id: string;
      balanceGhs?: number;
    }>("users")
    .findOne({ _id: userId });

  const allBots = await db
    .collection("bots")
    .find({ userId })
    .sort({ createdAt: -1 })
    .toArray();

  const hiddenStatuses = new Set([
    "failed",
    "attention_required",
    "deployment_unknown",
    "payment_required",
    "unknown",
  ]);

  // Only show actual provider deployments that are not failed
  // or awaiting confirmation/payment.
  const bots = allBots.filter((bot) => {
    const status = String(bot.status ?? "unknown").toLowerCase();
    const serviceId = String(bot.serviceId ?? "").trim();

    return Boolean(serviceId) && !hiddenStatuses.has(status);
  });

  return {
    walletBalance: Number(user?.balanceGhs ?? 0),

    bots: bots.map((bot) => ({
      id: String(bot._id),
      name: String(bot.name ?? ""),
      type: String(bot.type ?? ""),
      status: String(bot.status ?? "unknown"),
      serviceId: String(bot.serviceId ?? ""),
      createdAt: bot.createdAt ?? null,
      expiresAt: bot.expiresAt ?? null,
    })),
  };
}
