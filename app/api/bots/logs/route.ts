
import { NextRequest, NextResponse } from "next/server";
import { managerRequest } from "@/lib/scanty-manager";
import {
  enqueueAicCommand,
  waitForAicCommandResult,
} from "@/lib/aic-queue";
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
      request.nextUrl.searchParams.get("deploymentId")?.trim() || "";

    if (!deploymentId) {
      return NextResponse.json(
        { success: false, error: "Deployment ID is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    // Confirm deployment ownership before contacting a provider.
    const bot = await db.collection("bots").findOne({
      deploymentId,
      userId: user.id,
      status: { $ne: "deleted" },
    });

    if (!bot) {
      return NextResponse.json(
        { success: false, error: "Bot not found." },
        { status: 404 }
      );
    }

    // AIC worker queue.
    if (
      bot.provider === "scanty-manager" &&
      bot.managerProvider === "aic"
    ) {
      const commandId = await enqueueAicCommand(
        db,
        deploymentId,
        "logs"
      );

      const result = await waitForAicCommandResult<any>(
        db,
        commandId,
        12000
      );

      if (result?.success === false) {
        throw new Error(
          result.error || "Could not retrieve bot logs."
        );
      }

      return NextResponse.json({
        success: true,
        logs: Array.isArray(result.logs) ? result.logs : [],
      });
    }

    // SCANTY HOST shared manager.
    if (bot.provider === "scanty-manager") {
      const result = await managerRequest<{
        logs?: Array<{
          time?: string | Date;
          message?: string;
        }>;
      }>(
        `/api/bots/${encodeURIComponent(deploymentId)}/logs`,
        {},
        bot.managerProvider || "render"
      );

      return NextResponse.json({
        success: true,
        logs: Array.isArray(result.logs) ? result.logs : [],
      });
    }

    // Existing Render support.
    if (
      bot.provider === "render" &&
      typeof bot.serviceId === "string" &&
      bot.serviceId.trim()
    ) {
      const logs = await getRenderServiceLogs(
        String(bot.serviceId)
      );

      return NextResponse.json({
        success: true,
        logs,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Logs are not supported for this provider yet.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("Bot logs error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not retrieve bot logs.",
      },
      { status: 502 }
    );
  }
}
