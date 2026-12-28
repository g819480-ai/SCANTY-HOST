import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { BOTS } from "@/lib/bots";
import { managerRequest } from "@/lib/scanty-manager";
import { enqueueAicCommand, waitForAicCommandResult } from "@/lib/aic-queue";
import { getRenderEnvironmentVariables } from "@/lib/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : message === "NOT_FOUND" ? 404 : 502;
  return NextResponse.json(
    { success: false, error: status === 404 ? "Deployment not found." : status === 502 ? "Unable to retrieve session credentials." : "Admin access required." },
    { status, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  );
}

function sessionFromEnv(envVars: unknown, key: string) {
  if (!Array.isArray(envVars)) return "";
  const match = envVars.find((item) => item && typeof item === "object" && "key" in item && (item as { key?: unknown }).key === key) as { value?: unknown } | undefined;
  return typeof match?.value === "string" ? match.value : "";
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const deploymentId = request.nextUrl.searchParams.get("deploymentId")?.trim() || "";
    if (!deploymentId) throw new Error("NOT_FOUND");

    const db = await getDatabase();
    const bot = await db.collection("bots").findOne({ deploymentId, status: { $ne: "deleted" } });
    if (!bot) throw new Error("NOT_FOUND");

    const template = BOTS.find((item) => item.id === bot.botId);
    const sessionKey = String(bot.sessionEnvVar || template?.sessionEnvVar || "SESSION_ID");
    if (sessionKey !== "SESSION" && sessionKey !== "SESSION_ID") {
      throw new Error("SESSION_UNAVAILABLE");
    }
    let envVars: unknown[] = [];

    if (bot.provider === "scanty-manager" && bot.managerProvider === "aic") {
      const commandId = await enqueueAicCommand(db, deploymentId, "manage_get");
      const result = await waitForAicCommandResult<{ envVars?: unknown[]; sessionKey?: string; success?: boolean; error?: string }>(db, commandId, 15000);
      if (result?.success === false) throw new Error("SESSION_UNAVAILABLE");
      envVars = Array.isArray(result?.envVars) ? result.envVars : [];
    } else if (bot.provider === "scanty-manager") {
      const result = await managerRequest<{ envVars?: unknown[] }>(`/api/bots/${encodeURIComponent(deploymentId)}/manage`, {}, bot.managerProvider || "render");
      envVars = Array.isArray(result?.envVars) ? result.envVars : [];
    } else if (bot.provider === "render" && bot.serviceId) {
      envVars = await getRenderEnvironmentVariables(String(bot.serviceId));
    } else {
      throw new Error("SESSION_UNAVAILABLE");
    }

    const session = sessionFromEnv(envVars, sessionKey);
    if (!session) {
      return NextResponse.json({ success: true, deploymentId, sessionEnvVar: sessionKey, exists: false, session: null }, { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate" } });
    }

    return NextResponse.json(
      { success: true, deploymentId, sessionEnvVar: sessionKey, exists: true, sessionFormat: session.includes("~") ? "prefixed session string" : "environment variable value", session },
      { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate", Pragma: "no-cache" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
