import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getRenderServiceLogs } from "@/lib/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Account not found." },
        { status: 401 }
      );
    }

    const deploymentId =
      request.nextUrl.searchParams.get("deploymentId") || "";

    if (!deploymentId) {
      return NextResponse.json(
        { success: false, error: "Deployment ID is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    const bot = await db.collection("bots").findOne({
      deploymentId,
      userId: user.id,
      provider: "render",
      serviceId: { $type: "string", $ne: "" },
    });

    if (!bot) {
      return NextResponse.json(
        { success: false, error: "Bot not found." },
        { status: 404 }
      );
    }

    const logs = await getRenderServiceLogs(
      String(bot.serviceId)
    );

    return NextResponse.json({
      success: true,
      logs,
    });
  } catch (error) {
    console.error("Bot logs error:", error);

    return NextResponse.json(
      { success: false, error: "Could not retrieve bot logs." },
      { status: 502 }
    );
  }
}
