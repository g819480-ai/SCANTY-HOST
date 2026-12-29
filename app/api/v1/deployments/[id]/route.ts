import { NextRequest } from "next/server";
import { apiError, apiResponse, authenticateApiKey, enforceApiRateLimit, publicDeployment } from "@/lib/developer-api";
import { enqueueAicCommand } from "@/lib/aic-queue";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function owned(request: NextRequest, id: string) {
  const auth = await authenticateApiKey(request); if (!auth) return { error: apiError("A valid Bearer API key is required.", 401, "invalid_api_key") };
  const limit = await enforceApiRateLimit(auth.userId); if (!limit.allowed) return { error: apiError("Rate limit exceeded.", 429, "rate_limit_exceeded") };
  const bot = await auth.db.collection("bots").findOne({ deploymentId: id, userId: auth.userId, source: "developer_api", status: { $ne: "deleted" } });
  if (!bot) return { error: apiError("Deployment not found.", 404, "deployment_not_found") };
  return { auth, bot };
}
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params; const result = await owned(request, id); if (result.error) return result.error;
  return apiResponse({ data: publicDeployment(result.bot as Record<string, any>) });
}
export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params; const result = await owned(request, id); if (result.error) return result.error;
  const { auth, bot } = result;
  if (bot.status === "deleting") return apiResponse({ data: publicDeployment(bot as Record<string, any>) }, 202);
  await auth.db.collection("bots").updateOne({ _id: bot._id, userId: auth.userId }, { $set: { status: "deleting", providerStatus: "deleting", updatedAt: new Date() } });
  await auth.db.collection("aic_jobs").updateMany({ deploymentId: id, status: "queued" }, { $set: { status: "cancelled", updatedAt: new Date() } });
  await enqueueAicCommand(auth.db, id, "delete");
  return apiResponse({ data: { id, status: "deleting" } }, 202);
}
