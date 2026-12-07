
import { NextRequest, NextResponse } from "next/server";
import { managerRequest } from "@/lib/scanty-manager";
import { enqueueAicCommand } from "@/lib/aic-queue";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { triggerRenderDeployment } from "@/lib/render";
import { deployRailwayService } from "@/lib/railway";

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
    const deploymentId = String(body.deploymentId ?? "").trim();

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
        await enqueueAicCommand(db, deploymentId, "restart");

        await db.collection("bots").updateOne(
          { _id: bot._id, userId: user.id, deploymentId },
          {
            $set: {
              status: "building",
              providerStatus: "restarting",
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "building",
          message: "Restart request accepted. Your bot is restarting.",
        }, { status: 202 });
      }

      const result = await managerRequest<{
        status?: string;
      }>(
        `/api/bots/${encodeURIComponent(deploymentId)}/restart`,
        { method: "POST" },
        bot.managerProvider || "render"
      );

      const providerStatus = String(
        result.status || "restarting"
      ).toLowerCase();

      await db.collection("bots").updateOne(
        {
          _id: bot._id,
          userId: user.id,
          deploymentId,
        },
        {
          $set: {
            status: "building",
            providerStatus,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "building",
        providerStatus,
        message: "Restart request accepted by SCANTY HOST Manager.",
      });
    }

    // Railway support for Keith deployments.
    if (bot.provider === "railway") {
      const serviceId = String(bot.serviceId || "").trim();
      const environmentId = String(
        bot.providerEnvironmentId || ""
      ).trim();

      if (!serviceId || !environmentId) {
        return NextResponse.json(
          {
            success: false,
            error: "Railway service or environment information is missing.",
          },
          { status: 400 }
        );
      }

      const railwayDeploymentId = await deployRailwayService(
        serviceId,
        environmentId
      );

      await db.collection("bots").updateOne(
        {
          _id: bot._id,
          userId: user.id,
          deploymentId,
        },
        {
          $set: {
            status: "building",
            providerStatus: "building",
            providerDeploymentId: railwayDeploymentId,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "building",
        providerStatus: "building",
        message: "Restart request accepted by Railway.",
      }, { status: 202 });
    }

    // Existing Render support.
    if (
      bot.provider === "render" &&
      typeof bot.serviceId === "string" &&
      bot.serviceId.trim()
    ) {
      const deployment = await triggerRenderDeployment(
        String(bot.serviceId)
      );

      await db.collection("bots").updateOne(
        { _id: bot._id, userId: user.id },
        {
          $set: {
            status: "building",
            providerStatus: deployment.status ?? "created",
            providerDeploymentId: deployment.id ?? null,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "building",
        providerStatus: deployment.status ?? "created",
        message: "Restart request accepted by Render.",
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Restarting bots from this provider is not supported yet.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("Bot restart error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not restart this bot.",
      },
      { status: 502 }
    );
  }
}
