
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
import {
  getRailwayDeploymentLogs,
  getRailwayServiceStatus,
} from "@/lib/railway";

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

    // Railway logs for Keith deployments.
    if (bot.provider === "railway") {
      const serviceId = String(bot.serviceId || "").trim();
      const environmentId = String(
        bot.providerEnvironmentId || ""
      ).trim();

      const projectId = String(
        bot.providerProjectId || ""
      ).trim();

      if (!serviceId || !environmentId || !projectId) {
        return NextResponse.json(
          {
            success: false,
            error: "Railway service information is incomplete.",
          },
          { status: 400 }
        );
      }

      // Prefer the deployment ID saved during deployment or restart.
      let railwayDeploymentId = String(
        bot.providerDeploymentId || ""
      ).trim();

      // If no deployment ID is saved, retrieve the latest one.
      if (!railwayDeploymentId) {
        const latest = await getRailwayServiceStatus(
          projectId,
          environmentId,
          serviceId
        );

        railwayDeploymentId = String(latest?.id || "").trim();
      }

      if (!railwayDeploymentId) {
        return NextResponse.json({
          success: true,
          logs: [],
          message: "No Railway deployment logs are available yet.",
        });
      }

      const railwayLogs = await getRailwayDeploymentLogs(
        railwayDeploymentId,
        100
      );

      const logs = Array.isArray(railwayLogs)
        ? railwayLogs.map((entry) => ({
            time: entry.timestamp,
            message: entry.message,
            severity: entry.severity,
          }))
        : [];

      return NextResponse.json({
        success: true,
        logs,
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
