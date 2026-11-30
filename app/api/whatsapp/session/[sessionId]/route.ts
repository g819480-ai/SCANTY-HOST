import { NextRequest, NextResponse } from "next/server";
import { toDataURL } from "qrcode";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getWhatsAppSession } from "@/lib/whatsapp";

export const runtime = "nodejs";

export async function GET(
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
    const session = await getWhatsAppSession(user.sub, sessionId);

    const qrImage = session.qr
      ? await toDataURL(session.qr)
      : null;

    return NextResponse.json({
      success: true,
      sessionId: session.sessionId,
      status: session.status,
      qr: qrImage,
      pairingCode: session.pairingCode,
      expiresAt: session.expiresAt
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Session not found" },
      { status: 404 }
    );
  }
}
