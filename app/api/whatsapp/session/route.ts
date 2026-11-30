import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { createWhatsAppSession } from "@/lib/whatsapp";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (!token) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const user = await verifySessionToken(token);
    const session = await createWhatsAppSession(user.sub);

    return NextResponse.json({ success: true, ...session });
  } catch (error) {
    console.error("Create WhatsApp session:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Session creation failed" },
      { status: 500 }
    );
  }
}
