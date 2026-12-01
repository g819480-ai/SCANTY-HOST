
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import {
  createDeposit,
  getUserDeposits,
} from "@/lib/deposits";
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

export async function POST(request: NextRequest) {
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

    const body = await request.json();

    const amountGhs = Number(body.amountGhs);
    const screenshotUrl = String(
      body.screenshotUrl ?? ""
    ).trim();

    const paymentReference =
      typeof body.paymentReference === "string"
        ? body.paymentReference.trim()
        : undefined;

    if (
      !Number.isFinite(amountGhs) ||
      amountGhs <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Enter a valid deposit amount greater than zero.",
        },
        { status: 400 }
      );
    }

    if (!screenshotUrl) {
      return NextResponse.json(
        {
          success: false,
          error: "Payment screenshot is required.",
        },
        { status: 400 }
      );
    }

    // Only accept an HTTPS image URL from an upload provider.
    let parsedUrl: URL;

    try {
      parsedUrl = new URL(screenshotUrl);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid screenshot URL.",
        },
        { status: 400 }
      );
    }

    if (
      parsedUrl.protocol !== "https:" ||
      !/\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(
        parsedUrl.pathname + parsedUrl.search
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Please upload a valid image screenshot.",
        },
        { status: 400 }
      );
    }

    const deposit = await createDeposit({
      userId: user.id,
      amountGhs,
      screenshotUrl,
      paymentReference,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Deposit submitted for manual review.",
        deposit,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Create deposit error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to submit your deposit.",
      },
      { status: 500 }
    );
  }
}
