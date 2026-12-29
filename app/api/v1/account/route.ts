import { NextRequest } from "next/server";
import { getUserById } from "@/lib/users";
import { authenticateApiKey, apiError, apiResponse, enforceApiRateLimit } from "@/lib/developer-api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
    const limit = await enforceApiRateLimit(auth.userId);
    if (!limit.allowed) return apiError("Rate limit exceeded.", 429, "rate_limit_exceeded");
    const user = await getUserById(auth.userId);
    if (!user) return apiError("Account not found.", 404, "account_not_found");
    return apiResponse({ id: user.id, email: user.email, name: user.name || null, walletBalanceGhs: Number(user.balanceGhs || 0), limits: { requestsPerMinute: 120, deploymentPriceGhs: 10, deploymentDays: 40 } });
  } catch { return apiError("Unable to load account.", 500, "internal_error"); }
}
