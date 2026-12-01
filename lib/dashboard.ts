import { getDatabase } from "./mongodb";

export async function getDashboardData(
  userId: string
) {
  const db = await getDatabase();

  const user = await db
    .collection<{
      _id: string;
      balanceGhs?: number;
    }>("users")
    .findOne({
      _id: userId,
    });

  const bots = await db
    .collection("bots")
    .find({ userId })
    .sort({ createdAt: -1 })
    .toArray();

  return {
    walletBalance: Number(
      user?.balanceGhs ?? 0
    ),

    bots: bots.map((bot) => ({
      id: String(bot._id),
      name: String(bot.name ?? ""),
      type: String(bot.type ?? ""),
      status: String(
        bot.status ?? "unknown"
      ),
      serviceId: String(
        bot.serviceId ?? ""
      ),
      createdAt:
        bot.createdAt ?? null,
      expiresAt:
        bot.expiresAt ?? null,
    })),
  };
}
