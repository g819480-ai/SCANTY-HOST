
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
    // Authenticate customer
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

    // Validate deposit amount
    const body = await request.json();
    const amountGhs =
      Math.round(Number(body.amountGhs) * 100) / 100;

    if (
      !Number.isFinite(amountGhs) ||
      amountGhs < 1 ||
      amountGhs > 100000
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Enter a deposit amount between GHS 1 and GHS 100,000.",
        },
        { status: 400 }
      );
    }

    // Validate Berrapay configuration
    const apiKey = (
      process.env.BERRAPAY_SECRET_KEY || ""
    ).trim();

    const mode = (
      process.env.BERRAPAY_MODE || "test"
    ).trim().toLowerCase();

    if (apiKey && !/^[\x21-\x7E]+$/.test(apiKey)) {
      console.error(
        "Berrapay API key contains invalid non-ASCII characters."
      );

      return NextResponse.json(
        {
          success: false,
          error:
            "Berrapay API key contains invalid characters. Please re-enter it in Vercel.",
        },
        { status: 503 }
      );
    }

    if (
      !apiKey ||
      !["test", "live"].includes(mode) ||
      (mode === "test" && !apiKey.startsWith("bp_test_")) ||
      (mode === "live" && !apiKey.startsWith("bp_live_"))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Berrapay is not configured correctly.",
        },
        { status: 503 }
      );
    }

    // Prepare customer details using safe ASCII characters
    const customerName = (
      user.name || "SCANTY HOST customer"
    )
      .normalize("NFKD")
      .replace(/[^\x20-\x7E]/g, "")
      .trim() || "SCANTY HOST customer";

    const customerEmail = String(user.email || "")
      .trim()
      .toLowerCase();

    if (!customerEmail || !/^[\x20-\x7E]+$/.test(customerEmail)) {
      return NextResponse.json(
        {
          success: false,
          error: "Your account email address is invalid.",
        },
        { status: 400 }
      );
    }

    // Create pending wallet deposit order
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

    // Create Berrapay checkout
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
          description: "SCANTY HOST wallet deposit",
          reference: orderId,
          customer: {
            name: customerName,
            email: customerEmail,
          },
          return_url:
            `${origin}/payments/berrapay/return?reference=${encodeURIComponent(orderId)}`,
          expires_in_minutes: 30,
        }),
        cache: "no-store",
      }
    );

    const checkout = await providerResponse.json();

    if (
      !providerResponse.ok ||
      typeof checkout.url !== "string"
    ) {
      await db.collection("berrapay_orders").updateOne(
        { orderId, status: "pending" },
        {
          $set: {
            status: "failed",
            updatedAt: new Date(),
          },
        }
      );

      console.error("Berrapay checkout request failed:", {
        status: providerResponse.status,
        response: checkout,
      });

      return NextResponse.json(
        {
          success: false,
          error: "Unable to create Berrapay checkout.",
        },
        { status: 502 }
      );
    }

    // Only allow secure Berrapay checkout URLs
    let checkoutUrl: URL;

    try {
      checkoutUrl = new URL(checkout.url);
    } catch {
      checkoutUrl = new URL("https://invalid.example");
    }

    if (
      checkoutUrl.protocol !== "https:" ||
      !(
        checkoutUrl.hostname === "berrapay.com" ||
        checkoutUrl.hostname.endsWith(".berrapay.com")
      )
    ) {
      await db.collection("berrapay_orders").updateOne(
        { orderId },
        {
          $set: {
            status: "failed",
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json(
        {
          success: false,
          error: "Invalid Berrapay checkout address.",
        },
        { status: 502 }
      );
    }

    // Save checkout details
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
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to start wallet deposit.",
      },
      { status: 500 }
    );
  }
}
