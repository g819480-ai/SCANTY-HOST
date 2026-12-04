
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { createNotification } from "@/lib/engagement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false }, { status: 401 });
  }

  try {
    const db = await getDatabase();
    const now = new Date();
    const bots = await db.collection("bots").find({
      expiresAt: { $exists: true, $ne: null },
      userId: { $exists: true },
    }).toArray();

    let sent = 0;

    for (const bot of bots) {
      const expiry = new Date(String(bot.expiresAt));
      if (Number.isNaN(expiry.getTime())) continue;

      const days = Math.ceil(
        (expiry.getTime() - now.getTime()) / 86400000
      );

      let key = "";
      let title = "";
      let message = "";

      if (days === 3) {
        key = "3-days";
        title = "Bot hosting expires in 3 days";
        message = `${bot.name || "Your bot"} expires in 3 days. Renew your hosting to keep it active.`;
      } else if (days === 1) {
        key = "1-day";
        title = "Bot hosting expires tomorrow";
        message = `${bot.name || "Your bot"} expires tomorrow. Renew now to avoid interruption.`;
      } else if (days <= 0) {
        key = "expired";
        title = "Bot hosting has expired";
        message = `${bot.name || "Your bot"} has reached its hosting expiry date.`;
      } else {
        continue;
      }

      await createNotification({
        userId: String(bot.userId),
        type: "hosting_expiry",
        title,
        message,
        eventKey: `expiry:${String(bot.deploymentId || bot._id)}:${key}`,
        href: "/",
      });

      sent++;
    }

    return NextResponse.json({ success: true, notificationsCreated: sent });
  } catch (error) {
    console.error("Expiry alert cron error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to process expiry alerts." },
      { status: 500 }
    );
  }
}
