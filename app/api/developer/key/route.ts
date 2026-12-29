import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { generateApiSecret, hashApiKey } from "@/lib/developer-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  return getUserById(session.sub);
}

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const db = await getDatabase();
    const key = await db.collection<any>("developer_api_keys").findOne(
      { userId: user.id, revokedAt: { $exists: false } },
      { projection: { keyHash: 0 } }
    );
    const [requests, deployments] = await Promise.all([
      db.collection("developer_api_audit").countDocuments({ userId: user.id }),
      db.collection("bots").countDocuments({ userId: user.id, source: "developer_api", status: { $ne: "deleted" } }),
    ]);
    return NextResponse.json({ success: true, key: key ? { id: key._id, prefix: key.keyPrefix, createdAt: key.createdAt, lastUsedAt: key.lastUsedAt || null } : null, usage: { requests, deployments }, limits: { requestsPerMinute: 120 } });
  } catch { return NextResponse.json({ error: "Unable to load API settings." }, { status: 500 }); }
}

export async function POST(request: NextRequest) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const action = String((await request.json().catch(() => ({}))).action || "generate");
    if (!["generate", "regenerate", "revoke"].includes(action)) return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    const db = await getDatabase();
    const now = new Date();
    await db.collection<any>("developer_api_keys").updateMany({ userId: user.id, revokedAt: { $exists: false } }, { $set: { revokedAt: now } });
    if (action === "revoke") return NextResponse.json({ success: true, revoked: true });
    const secret = generateApiSecret();
    const id = randomUUID();
    await db.collection<any>("developer_api_keys").insertOne({ _id: id, userId: user.id, keyHash: hashApiKey(secret), keyPrefix: secret.slice(0, 18), createdAt: now });
    return NextResponse.json({ success: true, apiKey: secret, warning: "Copy this key now. It will not be shown again." });
  } catch (error) { console.error("Developer API key error:", error instanceof Error ? error.message : "unknown"); return NextResponse.json({ error: "Unable to update API key." }, { status: 500 }); }
}
