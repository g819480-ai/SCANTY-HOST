import { NextRequest } from "next/server";
import { apiError, apiResponse, authenticateApiKey, enforceApiRateLimit } from "@/lib/developer-api";
import { enqueueAicCommand } from "@/lib/aic-queue";
import { detectedOwnerPayload } from "@/lib/detected-owner";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
    const limit = await enforceApiRateLimit(auth.userId); if (!limit.allowed) return apiError("Rate limit exceeded.", 429, "rate_limit_exceeded");
    const { id } = await context.params;
    const bot = await auth.db.collection("bots").findOne({ deploymentId: id, userId: auth.userId, source: "developer_api", status: { $nin: ["deleted", "deleting"] } });
    if (!bot) return apiError("Deployment not found.", 404, "deployment_not_found");
    await enqueueAicCommand(auth.db, id, "restart", detectedOwnerPayload(bot));
    await auth.db.collection("bots").updateOne({ _id: bot._id, userId: auth.userId }, { $set: { status: "building", providerStatus: "restarting", updatedAt: new Date() } });
    return apiResponse({ data: { id, status: "building" } }, 202);
  } catch { return apiError("Unable to restart deployment.", 502, "provider_error"); }
}
