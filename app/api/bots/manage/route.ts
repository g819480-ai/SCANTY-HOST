
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { BOTS } from "@/lib/bots";
import { detectedOwnerPayload } from "@/lib/detected-owner";
import { hideHostEnv, restoreHostEnv } from "@/lib/deployment-config";
import { managerRequest } from "@/lib/scanty-manager";
import { enqueueAicCommand, waitForAicCommandResult } from "@/lib/aic-queue";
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
    status: { $ne: "deleted" },
  });

  if (!bot) throw new Error("NOT_FOUND");

  return { db, user, bot };
}

function errorResponse(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";

  return NextResponse.json(
    {
      success: false,
      error:
        message === "UNAUTHORIZED"
          ? "Please sign in again."
          : message === "NOT_FOUND"
            ? "Bot not found."
            : message || fallback,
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

export async function GET(request: NextRequest) {
  try {
    const deploymentId =
      request.nextUrl.searchParams.get("deploymentId") || "";

    if (!deploymentId) {
      return NextResponse.json(
        { success: false, error: "Deployment ID is required." },
        { status: 400 }
      );
    }

    const { db: botDb, bot } = await getOwnedBot(request, deploymentId);
    const template = BOTS.find((item) => item.id === bot.botId);

    if (bot.provider === "scanty-manager" && bot.managerProvider === "aic") {
      const commandId = await enqueueAicCommand(botDb, deploymentId, "manage_get");
      const result = await waitForAicCommandResult<any>(botDb, commandId, 12000);

      if (result?.success === false) {
        throw new Error(result.error || "Could not load bot configuration.");
      }

      return NextResponse.json({
        success: true,
        deploymentId,
        name: result.name || bot.name,
        sessionKey: result.sessionKey || template?.sessionEnvVar || "SESSION_ID",
        pairingUrl: template?.pairingUrl || "",
        envVars: hideHostEnv(String(bot.botId), Array.isArray(result.envVars) ? result.envVars : []),
      });
    }

    if (bot.provider === "scanty-manager") {
      const result = await managerRequest<{
        name?: string;
        sessionKey?: string;
        envVars?: Array<{ key: string; value: string }>;
      }>(
        `/api/bots/${encodeURIComponent(deploymentId)}/manage`,
        {}, bot.managerProvider || "render"
      );

      return NextResponse.json({
        success: true,
        deploymentId,
        name: result.name || bot.name,
        sessionKey: result.sessionKey || template?.sessionEnvVar || "SESSION_ID",
        pairingUrl: template?.pairingUrl || "",
        envVars: hideHostEnv(String(bot.botId), Array.isArray(result.envVars) ? result.envVars : []),
      });
    }

    if (
      bot.provider === "render" &&
      typeof bot.serviceId === "string" &&
      bot.serviceId.trim()
    ) {
      const envVars = await getRenderEnvironmentVariables(bot.serviceId);

      return NextResponse.json({
        success: true,
        deploymentId,
        name: bot.name,
        sessionKey: template?.sessionEnvVar || "SESSION_ID",
        pairingUrl: template?.pairingUrl || "",
        envVars: hideHostEnv(String(bot.botId), envVars),
      });
    }

    return NextResponse.json(
      { success: false, error: "Management is not supported for this provider." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Load bot configuration error:", error);
    return errorResponse(error, "Could not load environment variables.");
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

    const { db, user, bot } = await getOwnedBot(request, deploymentId);
    let envVars = body.envVars;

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

    // Put back the host-supplied values the customer never received.
    envVars = restoreHostEnv(String(bot.botId), envVars, sessionKey);

    if (bot.provider === "scanty-manager" && bot.managerProvider === "aic") {
      const ownerNumberExplicit = envVars.some(
        (item: any) =>
          ["OWNER_NUMBER", "OWNER_NUMBERS", "NUMERO_OWNER"].includes(item.key) &&
          item.value.trim()
      );

      await enqueueAicCommand(db, deploymentId, "manage_update", {
        envVars,
        ...detectedOwnerPayload({ ...bot, ownerNumberExplicit }),
      });

      await db.collection("bots").updateOne(
        { _id: bot._id, userId: user.id, deploymentId },
        {
          $set: {
            status: "building",
            providerStatus: "restarting",
            ownerNumberExplicit,
            updatedAt: new Date(),
          },
          // The session may belong to another number: detect it again.
          $unset: {
            ownerNumberHash: "",
            ownerNumberEncrypted: "",
            ownerNumberDetectedAt: "",
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "building",
        message: "Variables saved. Your bot is restarting.",
      }, { status: 202 });
    }

    if (bot.provider === "scanty-manager") {
      await managerRequest(
        `/api/bots/${encodeURIComponent(deploymentId)}/manage`,
        {
          method: "POST",
          body: { envVars },
        }, bot.managerProvider || "render"
      );

      await db.collection("bots").updateOne(
        { _id: bot._id, userId: user.id },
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
        message: "Variables saved. Your bot is restarting.",
      });
    }

    if (
      bot.provider === "render" &&
      typeof bot.serviceId === "string" &&
      bot.serviceId.trim()
    ) {
      await updateRenderEnvironment(bot.serviceId, envVars);

      const deployment = await triggerRenderDeployment(bot.serviceId);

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
    }

    return NextResponse.json(
      { success: false, error: "Management is not supported for this provider." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Update bot variables error:", error);
    return errorResponse(error, "Could not update this bot. Please try again.");
  }
}
