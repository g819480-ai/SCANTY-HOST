import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { requestWhatsAppPairingCode } from "@/lib/whatsapp";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (!token) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const user = await verifySessionToken(token);
    const { sessionId } = await context.params;
    const body = await request.json();

    const result = await requestWhatsAppPairingCode(
      user.sub,
      sessionId,
      String(body.phoneNumber ?? "")
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Pairing failed" },
      { status: 400 }
    );
  }
}
