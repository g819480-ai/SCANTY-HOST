
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const amountGhs = Math.round(Number(body.amountGhs) * 100) / 100;

    if (!Number.isFinite(amountGhs) || amountGhs < 1 || amountGhs > 100000) {
      return NextResponse.json(
        { success: false, error: "Enter a deposit amount between GHS 1 and GHS 100,000." },
        { status: 400 }
      );
    }

    const apiKey = process.env.BERRAPAY_SECRET_KEY?.trim();
    const mode = (process.env.BERRAPAY_MODE || "test").trim().toLowerCase();

    if (
      !apiKey ||
      !["test", "live"].includes(mode) ||
      (mode === "test" && !apiKey.startsWith("bp_test_")) ||
      (mode === "live" && !apiKey.startsWith("bp_live_"))
    ) {
      return NextResponse.json(
        { success: false, error: "Berrapay is not configured correctly." },
        { status: 503 }
      );
    }

    const orderId = randomUUID();
    const now = new Date();
    const db = await getDatabase();

    await db.collection("berrapay_orders").insertOne({
      orderId,
      kind: "wallet_deposit",
      userId: user.id,
      amountGhs,
      currency: "GHS",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    const origin = new URL(request.url).origin;

    const providerResponse = await fetch(
      "https://berrapay.com/api/v1/checkouts",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `wallet-${orderId}`,
        },
        body: JSON.stringify({
          amount: amountGhs,
          description: `SCANTY HOST wallet deposit`,
          reference: orderId,
          customer: {
  name: (user.name || "SCANTY HOST customer")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .trim() || "SCANTY HOST customer",
  email: user.email.trim().toLowerCase(),
},
          return_url:
            `${origin}/payments/berrapay/return?reference=${encodeURIComponent(orderId)}`,
          expires_in_minutes: 30,
        }),
        cache: "no-store",
      }
    );

    const checkout = await providerResponse.json();

    if (!providerResponse.ok || typeof checkout.url !== "string") {
      await db.collection("berrapay_orders").updateOne(
        { orderId, status: "pending" },
        { $set: { status: "failed", updatedAt: new Date() } }
      );

      console.error("Berrapay wallet checkout failed:", {
        status: providerResponse.status,
      });

      return NextResponse.json(
        { success: false, error: "Unable to create Berrapay checkout." },
        { status: 502 }
      );
    }

    const checkoutUrl = new URL(checkout.url);

    if (
      checkoutUrl.protocol !== "https:" ||
      !checkoutUrl.hostname.endsWith("berrapay.com")
    ) {
      await db.collection("berrapay_orders").updateOne(
        { orderId },
        { $set: { status: "failed", updatedAt: new Date() } }
      );

      return NextResponse.json(
        { success: false, error: "Invalid Berrapay checkout address." },
        { status: 502 }
      );
    }

    await db.collection("berrapay_orders").updateOne(
      { orderId, status: "pending" },
      {
        $set: {
          checkoutId: checkout.id || null,
          checkoutUrl: checkout.url,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      checkoutUrl: checkout.url,
      orderId,
    });
  } catch (error) {
    console.error(
      "Berrapay wallet deposit error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      { success: false, error: "Unable to start wallet deposit." },
      { status: 500 }
    );
  }
}
