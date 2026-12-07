
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { deleteRenderService } from "@/lib/render";
import { deleteRailwayService } from "@/lib/railway";
import { managerRequest } from "@/lib/scanty-manager";
import { enqueueAicCommand } from "@/lib/aic-queue";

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
        { success: false, error: "Your deployment was not found." },
        { status: 404 }
      );
    }

    if (bot.provider === "scanty-manager") {
      if (bot.managerProvider === "aic") {
        if (bot.status === "deleting") {
          return NextResponse.json({
            success: true,
            status: "deleting",
            message: "Deletion is already queued or in progress.",
          }, { status: 202 });
        }

        const now = new Date();

        const transition = await db.collection("bots").updateOne(
          {
            _id: bot._id,
            userId: user.id,
            deploymentId,
            status: { $nin: ["deleting", "deleted"] },
          },
          {
            $set: {
              status: "deleting",
              providerStatus: "deleting",
              updatedAt: now,
            },
          }
        );

        if (transition.modifiedCount !== 1) {
          const latest = await db.collection("bots").findOne(
            { _id: bot._id, userId: user.id, deploymentId },
            { projection: { status: 1 } }
          );

          if (latest?.status === "deleting") {
            return NextResponse.json({
              success: true,
              status: "deleting",
              message: "Deletion is already queued or in progress.",
            }, { status: 202 });
          }

          return NextResponse.json(
            {
              success: false,
              error: "The deployment state changed. Please refresh and try again.",
            },
            { status: 409 }
          );
        }

        await db.collection("aic_jobs").updateMany(
          {
            deploymentId,
            status: "queued",
          },
          {
            $set: {
              status: "cancelled",
              cancelReason: "Deployment deletion requested",
              updatedAt: new Date(),
            },
            $unset: {
              leaseUntil: "",
            },
          }
        );

        await enqueueAicCommand(db, deploymentId, "delete");

        return NextResponse.json({
          success: true,
          status: "deleting",
          message: "Deletion request accepted. Removing your bot container.",
        }, { status: 202 });
      }

      await managerRequest(
        `/api/bots/${encodeURIComponent(deploymentId)}`,
        { method: "DELETE" },
        bot.managerProvider || "render"
      );
    } else if (bot.provider === "railway") {
      if (
        typeof bot.serviceId !== "string" ||
        !bot.serviceId.trim()
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Railway service ID is missing. The shared Railway project has not been changed.",
          },
          { status: 400 }
        );
      }

      await db.collection("bots").updateOne(
        {
          _id: bot._id,
          userId: user.id,
          deploymentId,
        },
        {
          $set: {
            status: "deleting",
            providerStatus: "deleting",
            updatedAt: new Date(),
          },
        }
      );

      // Delete only this customer's service.
      // Never delete the shared Railway project.
      await deleteRailwayService(String(bot.serviceId));
    } else if (bot.provider === "render") {
      if (
        typeof bot.serviceId !== "string" ||
        !bot.serviceId.trim()
      ) {
        return NextResponse.json(
          { success: false, error: "Render service ID is missing." },
          { status: 400 }
        );
      }

      await deleteRenderService(bot.serviceId);
    } else {
      return NextResponse.json(
        { success: false, error: "This deployment provider is not supported." },
        { status: 400 }
      );
    }

    await db.collection("bots").updateOne(
      {
        _id: bot._id,
        userId: user.id,
        deploymentId,
      },
      {
        $set: {
          status: "deleted",
          providerStatus: "deleted",
          serviceId: null,
          url: null,
          deletedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      message: "Bot deleted successfully.",
    });
  } catch (error) {
    console.error("Customer bot deletion error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not delete this bot. Please try again.",
      },
      { status: 502 }
    );
  }
}
