
import { NextRequest, NextResponse } from "next/server";
import { managerRequest } from "@/lib/scanty-manager";
import { enqueueAicCommand } from "@/lib/aic-queue";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { suspendRenderService } from "@/lib/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const deploymentId = String(body.deploymentId || "").trim();

    if (!deploymentId) {
      return NextResponse.json(
        { success: false, error: "Deployment ID is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    // Verify ownership before contacting any provider.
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

    // SCANTY HOST shared manager.
    if (bot.provider === "scanty-manager") {
      if (bot.managerProvider === "aic") {
        await enqueueAicCommand(db, deploymentId, "stop");

        await db.collection("bots").updateOne(
          { _id: bot._id, userId: user.id, deploymentId },
          {
            $set: {
              status: "stopping",
              providerStatus: "stopping",
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "stopping",
          message: "Stop request accepted. Your bot is stopping.",
        }, { status: 202 });
      }

      await managerRequest(
        `/api/bots/${encodeURIComponent(deploymentId)}/stop`,
        { method: "POST" }, bot.managerProvider || "render"
      );

      await db.collection("bots").updateOne(
        {
          _id: bot._id,
          userId: user.id,
          deploymentId,
        },
        {
          $set: {
            status: "stopped",
            providerStatus: "stopped",
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "stopped",
        message: "Bot stopped successfully.",
      });
    }

    // Existing Render support.
    if (
      bot.provider === "render" &&
      typeof bot.serviceId === "string" &&
      bot.serviceId.trim()
    ) {
      await suspendRenderService(String(bot.serviceId));

      await db.collection("bots").updateOne(
        { _id: bot._id, userId: user.id },
        {
          $set: {
            status: "stopped",
            providerStatus: "suspended",
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "stopped",
        message: "Bot stopped successfully.",
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Stopping bots from this provider is not supported yet.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("Stop bot error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not stop this bot.",
      },
      { status: 502 }
    );
  }
}
