import { NextRequest } from "next/server";
import { apiError, apiResponse, authenticateApiKey, enforceApiRateLimit } from "@/lib/developer-api";
import { enqueueAicCommand, waitForAicCommandResult } from "@/lib/aic-queue";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
    const limit = await enforceApiRateLimit(auth.userId); if (!limit.allowed) return apiError("Rate limit exceeded.", 429, "rate_limit_exceeded");
    const { id } = await context.params;
    const bot = await auth.db.collection("bots").findOne({ deploymentId: id, userId: auth.userId, source: "developer_api", status: { $ne: "deleted" } });
    if (!bot) return apiError("Deployment not found.", 404, "deployment_not_found");
    const commandId = await enqueueAicCommand(auth.db, id, "logs");
    const result = await waitForAicCommandResult<any>(auth.db, commandId, 12000);
    if (result?.success === false) return apiError(result.error || "Logs unavailable.", 502, "provider_error");
    const logs = Array.isArray(result?.logs) ? result.logs.map((entry: any) => ({ time: entry.time || null, message: String(entry.message || "").slice(0, 4000) })) : [];
    return apiResponse({ data: logs });
  } catch { return apiError("Unable to retrieve logs.", 502, "provider_error"); }
}
