import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { triggerRenderDeployment } from "@/lib/render";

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
      provider: "render",
      serviceId: { $type: "string", $ne: "" },
    });

    if (!bot) {
      return NextResponse.json(
        { success: false, error: "Your Render deployment was not found." },
        { status: 404 }
      );
    }

    const deployment = await triggerRenderDeployment(
      String(bot.serviceId)
    );

    await db.collection("bots").updateOne(
      { deploymentId, userId: user.id },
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
  } catch (error) {
    console.error("Customer Render restart error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Render could not restart this deployment. Please try again.",
      },
      { status: 502 }
    );
  }
}
