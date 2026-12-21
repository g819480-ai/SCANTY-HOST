
import {
  createHmac,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { decryptAicPayload } from "@/lib/aic-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type DeploymentPayload = {
  deploymentId: string;
  userId: string;
  botId: string;
  sessionId: string;
  nodeId: string;
  botConfig: {
    name: string;
    repository: string;
    branch: string;
    buildCommand: string;
    startCommand: string;
    sessionEnvVar: string;
    extraEnv: Record<string, string>;
  };
};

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
    return NextResponse.json({ received: true, ignored: true });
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
      { received: false, error: "Invalid paid checkout event." },
      { status: 400 }
    );
  }

  const db = await getDatabase();

  const order = await db.collection("berrapay_orders").findOne({
    orderId,
    kind: "deployment",
  });

  if (!order) {
    return NextResponse.json(
      { received: false, error: "Order not found." },
      { status: 404 }
    );
  }

  if (
    Number(checkout.amount_paid ?? checkout.amount) !==
      Number(order.amountGhs) ||
    Number(checkout.amount) !== Number(order.amountGhs) ||
    String(checkout.currency).toUpperCase() !== "GHS"
  ) {
    return NextResponse.json(
      { received: false, error: "Payment amount mismatch." },
      { status: 400 }
    );
  }

  if (
    order.checkoutId &&
    String(checkout.id || "") !== String(order.checkoutId)
  ) {
    return NextResponse.json(
      { received: false, error: "Checkout ID mismatch." },
      { status: 400 }
    );
  }

  const expectedMode = (
    process.env.BERRAPAY_MODE || "test"
  ).toLowerCase();

  if (
    event.mode &&
    event.mode !== expectedMode
  ) {
    return NextResponse.json(
      { received: false, error: "Payment mode mismatch." },
      { status: 400 }
    );
  }

  if (["queued", "paid"].includes(order.status)) {
    return NextResponse.json({
      received: true,
      duplicate: true,
    });
  }

  const claim = await db.collection("berrapay_orders").updateOne(
    {
      orderId,
      status: "pending",
    },
    {
      $set: {
        status: "processing",
        eventId,
        paidAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );

  if (claim.modifiedCount !== 1) {
    const latest = await db.collection("berrapay_orders").findOne({
      orderId,
    });

    return NextResponse.json({
      received: true,
      duplicate: latest?.status !== "pending",
    });
  }

  try {
    const payload =
      decryptAicPayload<DeploymentPayload>(
        order.encryptedPayload
      );

    const now = new Date();
    const days = Number(order.days || 40);
    const price = Number(order.amountGhs);

    const expiresAt = new Date(
      now.getTime() + days * 24 * 60 * 60 * 1000
    );

    // Create the bot record once.
    await db.collection("bots").updateOne(
      { deploymentId: payload.deploymentId },
      {
        $setOnInsert: {
          deploymentId: payload.deploymentId,
          userId: payload.userId,
          botId: payload.botId,
          name: order.projectName,
          type: payload.botConfig.name,
          status: "queued",
          provider: "scanty-manager",
          managerProvider: "aic",
          nodeId: payload.nodeId,
          serviceId: null,
          providerDeploymentId: null,
          managerDeploymentId: payload.deploymentId,
          appName: order.appName,
          templateId: payload.botId,
          repository: payload.botConfig.repository,
          branch: payload.botConfig.branch,
          priceGhs: price,
          chargedGhs: price,
          paymentStatus: "paid",
          paymentProvider: "berrapay",
          paymentReference: orderId,
          days,
          createdAt: now,
          expiresAt,
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    // Upsert by deploymentId to prevent duplicate AIC jobs.
    await db.collection("aic_jobs").updateOne(
      { deploymentId: payload.deploymentId },
      {
        $setOnInsert: {
          jobId: randomUUID(),
          deploymentId: payload.deploymentId,
          userId: payload.userId,
          nodeId: payload.nodeId,
          workerId: null,
          status: "queued",
          encryptedPayload: order.encryptedPayload,
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    await db.collection("bots").updateOne(
      { deploymentId: payload.deploymentId },
      {
        $set: {
          status: "queued",
          paymentStatus: "paid",
          paymentProvider: "berrapay",
          paymentReference: orderId,
          chargedGhs: price,
          updatedAt: new Date(),
        },
      }
    );

    await db.collection("berrapay_orders").updateOne(
      { orderId, status: "processing" },
      {
        $set: {
          status: "queued",
          updatedAt: new Date(),
        },
        $unset: {
          encryptedPayload: "",
          processingError: "",
        },
      }
    );

    await db.collection("berrapay_events").updateOne(
      { eventId },
      {
        $setOnInsert: {
          eventId,
          orderId,
          receivedAt: new Date(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(
      "Berrapay webhook processing error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    await db.collection("berrapay_orders").updateOne(
      { orderId, status: "processing" },
      {
        $set: {
          status: "pending",
          processingError: "Queue processing failed. Awaiting retry.",
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json(
      { received: false, error: "Processing failed." },
      { status: 500 }
    );
  }
}
