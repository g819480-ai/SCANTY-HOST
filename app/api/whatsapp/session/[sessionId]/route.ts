import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

import { getWhatsAppSession } from "@/lib/whatsapp";
import { verifySession } from "@/lib/auth";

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
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const auth =
      await verifySession(token);

    const { sessionId } =
      await context.params;

    const session =
      await getWhatsAppSession(
        auth.sub,
        sessionId
      );

    let qr: string | null = null;

    if (session.qr) {
      try {
        qr =
          session.qr.startsWith(
            "data:image"
          )
            ? session.qr
            : await QRCode.toDataURL(
                session.qr,
                {
                  width: 360,
                  margin: 2
                }
              );
      } catch (qrError) {
        console.error(
          "QR conversion failed:",
          qrError
        );
      }
    }

    return NextResponse.json({
      sessionId:
        session.sessionId,

      status:
        session.status,

      qr,

      pairingCode:
        session.pairingCode ??
        null,

      expiresAt:
        session.expiresAt ??
        null,

      /*
       * Temporary diagnostic information.
       * This tells us whether the API actually
       * received the QR from MongoDB.
       */
      qrAvailable:
        Boolean(session.qr),

      pairingAvailable:
        Boolean(
          session.pairingCode
        )
    });

  } catch (error) {
    console.error(
      "WhatsApp session API error:",
      error
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to get WhatsApp session"
      },
      { status: 500 }
    );
  }
}
