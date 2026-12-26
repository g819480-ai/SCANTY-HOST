
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserDeposits } from "@/lib/deposits";
import { getUserById } from "@/lib/users";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const token =
      request.cookies.get(SESSION_COOKIE)?.value;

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

    const deposits = await getUserDeposits(user.id);

    return NextResponse.json(
      {
        success: true,
        balanceGhs: user.balanceGhs,
        deposits,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Get deposits error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load your deposits.",
      },
      { status: 500 }
    );
  }
}

// Manual deposit submission is retired (Berrapay only). Existing
// deposit records and balances are preserved; GET above still returns
// the customer's history and balance. New manual submissions return 410.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Manual deposits are no longer accepted. Please deposit with Berrapay.",
    },
    {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
