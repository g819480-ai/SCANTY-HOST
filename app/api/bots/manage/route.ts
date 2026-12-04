import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { BOTS } from "@/lib/bots";
import {
  getRenderEnvironmentVariables,
  updateRenderEnvironment,
  triggerRenderDeployment,
} from "@/lib/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function getOwnedBot(request: NextRequest, deploymentId: string) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) throw new Error("UNAUTHORIZED");

  const session = await verifySessionToken(token);
  const user = await getUserById(session.sub);
  if (!user) throw new Error("UNAUTHORIZED");

  const db = await getDatabase();

  const bot = await db.collection("bots").findOne({
    deploymentId,
    userId: user.id,
    provider: "render",
    serviceId: { $type: "string", $ne: "" },
    status: { $ne: "deleted" },
  });

  if (!bot) throw new Error("NOT_FOUND");

  return { db, user, bot };
}

export async function GET(request: NextRequest) {
  try {
    const deploymentId = request.nextUrl.searchParams.get("deploymentId") || "";
    if (!deploymentId) {
      return NextResponse.json(
        { error: "Deployment ID is required." },
        { status: 400 }
      );
    }

    const { bot } = await getOwnedBot(request, deploymentId);
    const envVars = await getRenderEnvironmentVariables(
      String(bot.serviceId)
    );

    const template = BOTS.find((item) => item.id === bot.botId);
    const sessionKey = template?.sessionEnvVar || "SESSION_ID";
return NextResponse.json({
  success: true,
  deploymentId,
  name: bot.name,
  sessionKey,
  pairingUrl: template?.pairingUrl || "",
  envVars,
});
    return NextResponse.json({
      success: true,
      deploymentId,
      name: bot.name,
      sessionKey,
      envVars,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    return NextResponse.json(
      {
        success: false,
        error:
          message === "UNAUTHORIZED"
            ? "Please sign in again."
            : message === "NOT_FOUND"
              ? "Bot not found."
              : "Could not load environment variables.",
      },
      {
        status:
          message === "UNAUTHORIZED"
            ? 401
            : message === "NOT_FOUND"
              ? 404
              : 502,
      }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const deploymentId = String(body.deploymentId || "").trim();

    if (!deploymentId || !Array.isArray(body.envVars)) {
      return NextResponse.json(
        { success: false, error: "Invalid update request." },
        { status: 400 }
      );
    }

    const { db, user, bot } = await getOwnedBot(
      request,
      deploymentId
    );

    const envVars = body.envVars;

    if (
      envVars.length > 100 ||
      envVars.some(
        (item: any) =>
          !item ||
          typeof item.key !== "string" ||
          typeof item.value !== "string" ||
          !/^[A-Za-z_][A-Za-z0-9_]*$/.test(item.key) ||
          item.value.length > 20000
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid environment variables." },
        { status: 400 }
      );
    }

    const keys = envVars.map((item: any) => item.key);
    if (new Set(keys).size !== keys.length) {
      return NextResponse.json(
        { success: false, error: "Duplicate environment variable keys." },
        { status: 400 }
      );
    }

    const template = BOTS.find((item) => item.id === bot.botId);
    const sessionKey = template?.sessionEnvVar || "SESSION_ID";
    const sessionVariable = envVars.find(
      (item: any) => item.key === sessionKey
    );

    if (!sessionVariable?.value.trim()) {
      return NextResponse.json(
        { success: false, error: `${sessionKey} is required.` },
        { status: 400 }
      );
    }

    await updateRenderEnvironment(
      String(bot.serviceId),
      envVars
    );

    const deployment = await triggerRenderDeployment(
      String(bot.serviceId)
    );

    await db.collection("bots").updateOne(
      { _id: bot._id, userId: user.id },
      {
        $set: {
          status: "building",
          providerStatus: deployment.status || "created",
          providerDeploymentId: deployment.id || null,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      status: "building",
      message: "Variables saved. Your existing bot is restarting.",
    });
  } catch (error) {
    console.error("Update bot variables error:", error);

    const message = error instanceof Error ? error.message : "";

    return NextResponse.json(
      {
        success: false,
        error:
          message === "UNAUTHORIZED"
            ? "Please sign in again."
            : message === "NOT_FOUND"
              ? "Bot not found."
              : "Could not update this bot. Please try again.",
      },
      {
        status:
          message === "UNAUTHORIZED"
            ? 401
            : message === "NOT_FOUND"
              ? 404
              : 502,
      }
    );
  }
}
