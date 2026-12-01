import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";

import {
  getUserById,
} from "@/lib/users";

import {
  BOTS,
} from "@/lib/bots";

export const dynamic =
  "force-dynamic";

export const runtime =
  "nodejs";

export async function GET(
  request: NextRequest
) {
  try {
    const token =
      request.cookies.get(
        SESSION_COOKIE
      )?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Please sign in first.",
        },
        { status: 401 }
      );
    }

    const session =
      await verifySessionToken(
        token
      );

    const user =
      await getUserById(
        session.sub
      );

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Account not found.",
        },
        { status: 401 }
      );
    }

    const catalogue =
      BOTS.map((bot) => ({
        id: bot.id,
        name: bot.name,
        developer:
          bot.developer,
        description:
          bot.description,
        image:
          bot.image,
        priceGhs:
          bot.priceGhs,
        durationDays:
          bot.durationDays,
        deployedCount:
          bot.deployedCount,
        status:
          bot.status,
        pairingUrl:
          bot.pairingUrl ??
          null,
        availableForDeployment:
          bot.status ===
            "available" &&
          Boolean(
            bot.repository ||
              process.env[
                `RAILWAY_${bot.id
                  .toUpperCase()
                  .replace(
                    /[^A-Z0-9]+/g,
                    "_"
                  )}_REPO`
              ]
          ),
      }));

    return NextResponse.json(
      {
        success: true,
        provider:
          "railway",
        currency:
          "GHS",
        pricing:
          catalogue,
        templates:
          catalogue,
      },
      {
        headers: {
          "Cache-Control":
            "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "SCANTY HOST catalogue error:",
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to load bot catalogue.",
      },
      { status: 500 }
    );
  }
}
