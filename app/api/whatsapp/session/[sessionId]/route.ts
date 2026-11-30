import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

import {
  getWhatsAppSession
} from "@/lib/whatsapp";

import {
  verifySession
} from "@/lib/auth";

export async function GET(
  request: NextRequest,
  context: {
    params: Promise<{
      sessionId: string;
    }>;
  }
) {
  try {
    const token =
      request.cookies.get("scanty_session")?.value;

    if (!token) {
      return NextResponse.json(
        {
          error: "Unauthorized"
        },
        {
          status: 401
        }
      );
    }

    const session =
      await verifySession(token);

    const { sessionId } =
      await context.params;

    const result =
      await getWhatsAppSession(
        session.sub,
        sessionId
      );

    let qrDataUrl: string | null = null;

    if (result.qr) {
      qrDataUrl =
        result.qr.startsWith("data:image")
          ? result.qr
          : await QRCode.toDataURL(
              result.qr,
              {
                width: 320,
                margin: 2
              }
            );
    }

    return NextResponse.json({
      sessionId:
        result.sessionId,

      status:
        result.status,

      qr:
        qrDataUrl,

      pairingCode:
        result.pairingCode,

      expiresAt:
        result.expiresAt
    });
  } catch (error) {
    console.error(
      "WhatsApp session GET error:",
      error
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to get WhatsApp session"
      },
      {
        status: 500
      }
    );
  }
}
