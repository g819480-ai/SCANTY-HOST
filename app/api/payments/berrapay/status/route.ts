
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Please sign in." },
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

    const reference =
      request.nextUrl.searchParams.get("reference") || "";

    if (!reference) {
      return NextResponse.json(
        { success: false, error: "Missing payment reference." },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    const order = await db.collection("berrapay_orders").findOne(
      {
        orderId: reference,
        userId: user.id,
        kind: "wallet_deposit",
      },
      {
        projection: {
          orderId: 1,
          status: 1,
          amountGhs: 1,
          creditedAt: 1,
        },
      }
    );

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Wallet deposit not found." },
        { status: 404 }
      );
    }

    const updatedUser = await getUserById(user.id);

    return NextResponse.json(
      {
        success: true,
        status: order.status,
        amountGhs: Number(order.amountGhs || 0),
        credited: order.status === "credited",
        creditedAt: order.creditedAt || null,
        balanceGhs: updatedUser?.balanceGhs ?? 0,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to check payment status.",
      },
      { status: 500 }
    );
  }
}
