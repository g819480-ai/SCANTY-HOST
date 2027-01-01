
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

import { BOTS } from "@/lib/bots";
import { isBotDeployable, isListedForCustomers } from "@/lib/deployment-config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Please sign in first." },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Account not found." },
        { status: 401 }
      );
    }

    const catalogue = BOTS.filter(isListedForCustomers).map((bot) => ({
      id: bot.id,
      name: bot.name,
      developer: bot.developer,
      description: bot.description,
      image: bot.image,
      priceGhs: bot.priceGhs,
      durationDays: bot.durationDays,
      deployedCount: bot.deployedCount,
      status: bot.status,
      pairingUrl: bot.pairingUrl ?? null,
      availableForDeployment: isBotDeployable(bot),
    }));

    return NextResponse.json(
      {
        success: true,
        currency: "GHS",
        pricing: catalogue,
        templates: catalogue,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "SCANTY HOST catalogue error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load bot catalogue.",
      },
      { status: 500 }
    );
  }
}
