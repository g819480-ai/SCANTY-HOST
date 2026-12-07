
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
    "payment_processing",
    "unknown",
    "deleted",
  ]);

  const bots = allBots.filter((bot) => {
    const status = String(bot.status ?? "unknown").toLowerCase();

    const providerId = String(
      bot.providerProjectId ?? bot.serviceId ?? ""
    ).trim();

    const isAicDeployment =
      String(bot.managerProvider ?? "").toLowerCase() === "aic" &&
      String(bot.deploymentId ?? "").trim().length > 0;

    return (isAicDeployment || providerId.length > 0) && !hiddenStatuses.has(status);
  });

  return {
    walletBalance: Number(user?.balanceGhs ?? 0),

    bots: bots.map((bot) => {
      const isManaged =
        String(bot.managerProvider ?? "").toLowerCase() === "aic" ||
        bot.provider === "scanty-manager" ||
        bot.provider === "render";

      return {
        id: String(bot._id ?? bot.deploymentId),
        deploymentId: String(bot.deploymentId ?? ""),
        name: String(bot.name ?? ""),
        type: String(bot.type ?? ""),
        status: isManaged
          ? String(bot.status ?? "unknown")
          : "legacy_unmanaged",
        url: isManaged ? String(bot.url ?? "") : "",
        createdAt: bot.createdAt ?? null,
        expiresAt: bot.expiresAt ?? null,
      };
    }),
  };
}
