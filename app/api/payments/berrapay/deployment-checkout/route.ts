
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS, getBotRepository } from "@/lib/bots";
import { encryptAicPayload } from "@/lib/aic-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PRICE_GHS = 10;
const DURATION_DAYS = 40;
const NODE_ID = "NODE-02";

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

    const botId = String(body.bot_id ?? "");
    const projectName = String(body.project_name ?? "").trim();
    const sessionId = body.session_id;

    if (
      !botId ||
      !projectName ||
      typeof sessionId !== "string" ||
      !sessionId.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Bot, service name and Session ID are required.",
        },
        { status: 400 }
      );
    }

    if (
      projectName.length > 40 ||
      !/^[a-zA-Z0-9 _-]+$/.test(projectName)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid service name." },
        { status: 400 }
      );
    }

    if (sessionId.length > 20000) {
      return NextResponse.json(
        { success: false, error: "Session ID is too long." },
        { status: 400 }
      );
    }

    const bot = BOTS.find((item) => item.id === botId);

    if (!bot || bot.status !== "available") {
      return NextResponse.json(
        { success: false, error: "This bot is unavailable." },
        { status: 400 }
      );
    }

    const repository = getBotRepository(bot);

    if (!repository) {
      return NextResponse.json(
        { success: false, error: "Bot repository is not configured." },
        { status: 503 }
      );
    }

    const extraEnv: Record<string, string> = {
      ...(bot.extraEnvVars || {}),
    };

    if (bot.id === "scanty-md") {
      if (!/^SCANTY-MD~[A-Za-z0-9_-]{40,}$/.test(sessionId)) {
        return NextResponse.json(
          { success: false, error: "Invalid SCANTY MD Session ID." },
          { status: 400 }
        );
      }

      const mongoUri = process.env.MONGO_URI?.trim();

      if (!mongoUri) {
        return NextResponse.json(
          { success: false, error: "SCANTY MD database is not configured." },
          { status: 503 }
        );
      }

      extraEnv.MONGO_URI = mongoUri;
      extraEnv.MONGO_DB_NAME =
        process.env.MONGO_DB_NAME?.trim() || "scanty_md_bot";
      extraEnv.MONGO_SESSION_ID = sessionId;
    }

    if (bot.id === "keith-md") {
      const mongoUri = process.env.MONGODB_URI?.trim();
      const mongoDb = process.env.MONGODB_DB?.trim();

      if (!mongoUri) {
        return NextResponse.json(
          { success: false, error: "KEITH database is not configured." },
          { status: 503 }
        );
      }

      extraEnv.MONGODB_URI = mongoUri;

      if (mongoDb) {
        extraEnv.MONGODB_DB = mongoDb;
      }
    }

    const botConfig = {
      name: bot.name,
      repository,
      branch: bot.branch || "main",
      buildCommand: bot.buildCommand || "npm install",
      startCommand: bot.startCommand || "npm start",
      sessionEnvVar: bot.sessionEnvVar || "SESSION_ID",
      extraEnv,
    };

    const orderId = randomUUID();
    const deploymentId = randomUUID();

    const appName =
      projectName
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "scanty-bot";

    // Session data is encrypted before it is stored.
    const encryptedPayload = encryptAicPayload({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      sessionId,
      nodeId: NODE_ID,
      botConfig,
    });

    const db = await getDatabase();
    const now = new Date();

    await db.collection("berrapay_orders").insertOne({
      orderId,
      kind: "deployment",
      userId: user.id,
      botId: bot.id,
      deploymentId,
      projectName,
      appName,
      amountGhs: PRICE_GHS,
      currency: "GHS",
      days: DURATION_DAYS,
      status: "pending",
      encryptedPayload,
      createdAt: now,
      updatedAt: now,
    });

    const apiKey = process.env.BERRAPAY_SECRET_KEY?.trim();
    const mode = (
      process.env.BERRAPAY_MODE || "test"
    ).trim().toLowerCase();

    if (
      !apiKey ||
      (mode === "test" && !apiKey.startsWith("bp_test_")) ||
      (mode === "live" && !apiKey.startsWith("bp_live_")) ||
      !["test", "live"].includes(mode)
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
        { success: false, error: "Berrapay is not configured correctly." },
        { status: 503 }
      );
    }

    const origin = new URL(request.url).origin;

    const providerResponse = await fetch(
      "https://berrapay.com/api/v1/checkouts",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `order-${orderId}`,
        },
        body: JSON.stringify({
          amount: PRICE_GHS,
          description: `${bot.name} hosting - ${DURATION_DAYS} days`,
          reference: orderId,
          customer: {
            name: user.name || "SCANTY HOST customer",
            email: user.email,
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
        {
          $set: {
            status: "failed",
            updatedAt: new Date(),
          },
        }
      );

      console.error("Berrapay checkout creation failed:", {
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
      throw new Error("Untrusted Berrapay checkout URL.");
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
      "Berrapay checkout error:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to start payment. Please try again.",
      },
      { status: 500 }
    );
  }
}
