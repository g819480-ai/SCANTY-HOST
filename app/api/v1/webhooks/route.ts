import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { authenticateApiKey, apiError, apiResponse, enforceApiRateLimit } from "@/lib/developer-api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const events = ["deployment.created", "deployment.building", "deployment.active", "deployment.logged_out", "deployment.crashed", "deployment.deleted"];
export async function GET(request: NextRequest) {
  const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
  const hooks = await auth.db.collection<any>("developer_webhooks").find({ userId: auth.userId }).project({ secret: 0 }).sort({ createdAt: -1 }).toArray();
  return apiResponse({ data: hooks });
}
export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
    const limit = await enforceApiRateLimit(auth.userId); if (!limit.allowed) return apiError("Rate limit exceeded.", 429, "rate_limit_exceeded");
    const body = await request.json(); const url = String(body.url || "").trim();
    let parsed: URL; try { parsed = new URL(url); } catch { return apiError("A valid HTTPS webhook URL is required.", 400, "invalid_url"); }
    if (parsed.protocol !== "https:") return apiError("Webhook URLs must use HTTPS.", 400, "invalid_url");
    const selected = Array.isArray(body.events) ? body.events.filter((event: unknown) => events.includes(String(event))) : events;
    if (!selected.length) return apiError("At least one supported event is required.", 400, "invalid_events");
    const record = { userId: auth.userId, url, events: selected, secret: `whsec_${randomBytes(32).toString("base64url")}`, active: true, createdAt: new Date() };
    const result = await auth.db.collection<any>("developer_webhooks").insertOne(record);
    return apiResponse({ id: result.insertedId, url, events: selected, secret: record.secret, warning: "Store this signing secret now. It will not be shown again." }, 201);
  } catch { return apiError("Unable to register webhook.", 500, "internal_error"); }
}
export async function DELETE(request: NextRequest) {
  const auth = await authenticateApiKey(request); if (!auth) return apiError("A valid Bearer API key is required.", 401, "invalid_api_key");
  const id = request.nextUrl.searchParams.get("id") || "";
  if (!id) return apiError("Webhook id is required.", 400, "invalid_request");
  await auth.db.collection<any>("developer_webhooks").updateOne({ _id: id, userId: auth.userId }, { $set: { active: false, revokedAt: new Date() } });
  return apiResponse({ deleted: true });
}
