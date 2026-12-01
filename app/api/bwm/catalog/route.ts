
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import {
  getBwmBalance,
  getBwmPricing,
  getBwmTemplates
} from "@/lib/bwm";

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

    const currency =
      request.nextUrl.searchParams.get("currency") || "GHS";

    if (!/^[A-Z]{3}$/.test(currency)) {
      return NextResponse.json(
        { success: false, error: "Invalid currency." },
        { status: 400 }
      );
    }

    const [balance, pricing, templates] = await Promise.all([
      getBwmBalance(currency),
      getBwmPricing(currency),
      getBwmTemplates()
    ]);

    return NextResponse.json(
      {
        success: true,
        provider: "bwm",
        currency,
        balance: balance.data,
        pricing: pricing.data,
        templates: templates.data
      },
      {
        headers: {
          "Cache-Control": "private, no-store"
        }
      }
    );
  } catch (error) {
    console.error(
      "BWM catalog error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to load BWM hosting information."
      },
      { status: 500 }
    );
  }
}
