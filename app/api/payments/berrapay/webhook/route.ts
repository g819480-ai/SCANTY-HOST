
import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { applyReferralReward } from "@/lib/engagement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function verifySignature(
  rawBody: string,
  header: string,
  secret: string
): boolean {
  const values: Record<string, string> = {};

  for (const part of header.split(",")) {
    const index = part.indexOf("=");

    if (index > 0) {
      values[part.slice(0, index).trim()] =
        part.slice(index + 1).trim();
    }
  }

  const timestamp = Number(values.t);
  const signature = values.v1 || "";

  if (
    !Number.isFinite(timestamp) ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  if (Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${values.t}.${rawBody}`)
    .digest();

  const supplied = Buffer.from(signature, "hex");

  return (
    expected.length === supplied.length &&
    timingSafeEqual(expected, supplied)
  );
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();

    const secret =
      process.env.BERRAPAY_WEBHOOK_SECRET?.trim() || "";

    const signature =
      request.headers.get("Berrapay-Signature") || "";

    if (
      !secret ||
      !verifySignature(rawBody, signature, secret)
    ) {
      return NextResponse.json(
        { received: false, error: "Invalid signature." },
        { status: 400 }
      );
    }

    // CRITICAL SECURITY CHECK:
    // Test-mode payments must never credit real wallets.
    const expectedMode = (
      process.env.BERRAPAY_MODE || "test"
    ).trim().toLowerCase();

    if (expectedMode !== "live") {
      console.warn(
        "Berrapay test-mode webhook ignored. No wallet credit issued."
      );

      return NextResponse.json({
        received: true,
        ignored: true,
        reason: "Test mode cannot credit customer wallets.",
      });
    }

    let event: any;

    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { received: false, error: "Invalid JSON." },
        { status: 400 }
      );
    }

    if (event.type !== "checkout.paid") {
      return NextResponse.json({
        received: true,
        ignored: true,
      });
    }

    if (
      event.mode &&
      String(event.mode).toLowerCase() !== "live"
    ) {
      return NextResponse.json(
        { received: false, error: "Payment mode mismatch." },
        { status: 400 }
      );
    }

    const checkout = event.data?.object;
    const orderId = String(checkout?.reference || "");
    const eventId = String(event.id || "");

    if (
      !orderId ||
      !eventId ||
      checkout?.status !== "paid"
    ) {
      return NextResponse.json(
        {
          received: false,
          error: "Invalid paid checkout event.",
        },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    const order = await db.collection("berrapay_orders").findOne({
      orderId,
      kind: "wallet_deposit",
    });

    if (!order) {
      return NextResponse.json(
        {
          received: false,
          error: "Wallet deposit order not found.",
        },
        { status: 404 }
      );
    }

    const expectedAmount =
      Math.round(Number(order.amountGhs) * 100) / 100;

    const paidAmount =
      Math.round(
        Number(checkout.amount_paid ?? checkout.amount) * 100
      ) / 100;

    const checkoutAmount =
      Math.round(Number(checkout.amount) * 100) / 100;

    if (
      !Number.isFinite(expectedAmount) ||
      expectedAmount <= 0 ||
      paidAmount !== expectedAmount ||
      checkoutAmount !== expectedAmount ||
      String(checkout.currency).toUpperCase() !== "GHS"
    ) {
      return NextResponse.json(
        {
          received: false,
          error: "Payment amount mismatch.",
        },
        { status: 400 }
      );
    }

    if (
      order.checkoutId &&
      String(checkout.id || "") !== String(order.checkoutId)
    ) {
      return NextResponse.json(
        {
          received: false,
          error: "Checkout ID mismatch.",
        },
        { status: 400 }
      );
    }

    const client = await getMongoClient();
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        const currentOrder = await db
          .collection("berrapay_orders")
          .findOne(
            { orderId, kind: "wallet_deposit" },
            { session }
          );

        if (!currentOrder) {
          throw new Error("ORDER_NOT_FOUND");
        }

        if (currentOrder.status === "credited") {
          return;
        }

        if (currentOrder.status !== "pending") {
          throw new Error("ORDER_NOT_PENDING");
        }

        const credit = await db
          .collection<{
            _id: string;
            balanceGhs?: number;
          }>("users")
          .updateOne(
            { _id: String(currentOrder.userId) },
            {
              $inc: {
                balanceGhs: expectedAmount,
              },
            },
            { session }
          );

        if (credit.matchedCount !== 1) {
          throw new Error("USER_NOT_FOUND");
        }

        const update = await db
          .collection("berrapay_orders")
          .updateOne(
            {
              orderId,
              kind: "wallet_deposit",
              status: "pending",
            },
            {
              $set: {
                status: "credited",
                eventId,
                checkoutId: String(checkout.id || ""),
                paidAt: new Date(),
                creditedAt: new Date(),
                updatedAt: new Date(),
              },
            },
            { session }
          );

        if (update.modifiedCount !== 1) {
          throw new Error("ORDER_UPDATE_FAILED");
        }

        await db.collection("berrapay_events").updateOne(
          { eventId },
          {
            $setOnInsert: {
              eventId,
              orderId,
              type: "checkout.paid",
              receivedAt: new Date(),
            },
          },
          {
            upsert: true,
            session,
          }
        );
      });

      // Record the verified live payment in deposit history.
      await db.collection("deposits").updateOne(
        { id: orderId },
        {
          $setOnInsert: {
            id: orderId,
            userId: String(order.userId),
            amountGhs: expectedAmount,
            paymentReference: orderId,
            screenshotUrl: "",
            status: "approved",
            createdAt: order.createdAt || new Date(),
            reviewedAt: new Date(),
            reviewedBy: "berrapay",
            source: "berrapay",
          },
        },
        { upsert: true }
      );

      await applyReferralReward(
        String(order.userId),
        orderId
      );

      return NextResponse.json({
        received: true,
        credited: true,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown error";

      if (message === "ORDER_NOT_FOUND") {
        return NextResponse.json(
          { received: false, error: "Order not found." },
          { status: 404 }
        );
      }

      if (message === "ORDER_NOT_PENDING") {
        const latest = await db
          .collection("berrapay_orders")
          .findOne({ orderId });

        if (latest?.status === "credited") {
          try {
            await db.collection("deposits").updateOne(
              { id: orderId },
              {
                $setOnInsert: {
                  id: orderId,
                  userId: String(order.userId),
                  amountGhs: expectedAmount,
                  paymentReference: orderId,
                  screenshotUrl: "",
                  status: "approved",
                  createdAt: order.createdAt || new Date(),
                  reviewedAt: new Date(),
                  reviewedBy: "berrapay",
                  source: "berrapay",
                },
              },
              { upsert: true }
            );

            await applyReferralReward(
              String(order.userId),
              orderId
            );

            return NextResponse.json({
              received: true,
              duplicate: true,
            });
          } catch (repairError) {
            console.error(
              "Berrapay duplicate repair failed:",
              repairError
            );

            return NextResponse.json(
              {
                received: false,
                error: "Payment follow-up processing failed.",
              },
              { status: 500 }
            );
          }
        }

        return NextResponse.json(
          {
            received: false,
            error: "Order is not payable.",
          },
          { status: 409 }
        );
      }

      console.error(
        "Berrapay wallet webhook error:",
        message
      );

      return NextResponse.json(
        {
          received: false,
          error: "Wallet credit or follow-up processing failed.",
        },
        { status: 500 }
      );
    } finally {
      await session.endSession();
    }
  } catch (error) {
    console.error(
      "Berrapay webhook processing error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        received: false,
        error: "Webhook processing failed.",
      },
      { status: 500 }
    );
  }
}
