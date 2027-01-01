import { BotMaintenanceError, DeploymentConfigError } from "@/lib/deployment-config";
import { NextRequest } from "next/server";
import { authenticateApiKey, apiError, apiResponse, enforceApiRateLimit, createDeveloperDeployment, publicDeployment, dispatchDeploymentEvent } from "@/lib/developer-api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
    const limit = await enforceApiRateLimit(auth.userId); if (!limit.allowed) return apiError("Rate limit exceeded.", 429, "rate_limit_exceeded");
    const status = request.nextUrl.searchParams.get("status") || undefined;
    const items = await auth.db.collection("bots").find({ userId: auth.userId, source: "developer_api", ...(status ? { status } : {}) }).sort({ createdAt: -1 }).limit(100).toArray();
    return apiResponse({ data: items.map(publicDeployment), pagination: { count: items.length, limit: 100 } });
  } catch { return apiError("Unable to list deployments.", 500, "internal_error"); }
}
export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
    const limit = await enforceApiRateLimit(auth.userId); if (!limit.allowed) return apiError("Rate limit exceeded.", 429, "rate_limit_exceeded");
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || "";
    if (!idempotencyKey || idempotencyKey.length > 120) return apiError("Idempotency-Key header is required.", 400, "missing_idempotency_key");
    const body = await request.json();
    const botId = String(body.botId || body.bot_id || "").trim();
    const projectName = String(body.projectName || body.project_name || "").trim();
    const sessionId = String(body.sessionId || body.session_id || "").trim();
    if (!botId || !projectName || !sessionId || projectName.length > 40 || sessionId.length > 20000 || !/^[a-zA-Z0-9 _-]+$/.test(projectName)) return apiError("botId, projectName, and sessionId are required; projectName must be valid.", 400, "invalid_request");
    const deployment = await createDeveloperDeployment(auth.db, auth.userId, { botId, projectName, sessionId, idempotencyKey });
    void dispatchDeploymentEvent(auth.userId, String((deployment as Record<string, any>).deploymentId), "deployment.created", { deploymentId: String((deployment as Record<string, any>).deploymentId), status: "queued" });
    return apiResponse({ data: publicDeployment(deployment as Record<string, any>), chargedGhs: 10, days: 40 }, 202);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "INSUFFICIENT_BALANCE") return apiError("Insufficient wallet balance. GHS 10 is required.", 402, "insufficient_balance");
    if (error instanceof DeploymentConfigError) return apiError(code, 400, "invalid_deployment_config");
    if (error instanceof BotMaintenanceError) return apiError(code, 503, "bot_maintenance");
    if (code === "BOT_UNAVAILABLE") return apiError("The requested bot is unavailable.", 400, "bot_unavailable");
    if (/^(Unsupported repository structure|Missing start command|Unable to determine the bot's required session variable|Unable to inspect bot)/.test(code)) return apiError(code, 422, "bot_compatibility_error");
    if (code.includes("duplicate")) return apiError("This Idempotency-Key was already used.", 409, "idempotency_conflict");
    console.error("Developer API deployment error:", code || "unknown");
    return apiError("Unable to create deployment.", 500, "internal_error");
  }
}
