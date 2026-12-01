
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS } from "@/lib/bots";
import { deployBwmBot } from "@/lib/bwm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;
const DEPLOYMENT_DAYS = 35;

function createBwmAppName(
  projectName: string,
  deploymentId: string
): string {
  const base = projectName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const suffix = deploymentId.slice(0, 8);
  const availableLength = 40 - suffix.length - 1;

  const safeBase = (base || "scanty-bot")
    .slice(0, availableLength)
    .replace(/-+$/g, "");

  return `${safeBase}-${suffix}`;
}

export async function POST(request: NextRequest) {
  let deploymentId: string | undefined;
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;
  let userId: string | undefined;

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

    userId = user.id;

    const body = await request.json();

    const botId = String(body.bot_id ?? "");
    const projectName = String(body.project_name ?? "").trim();
    const sessionId = body.session_id;

    if (
      !botId ||
      !projectName ||
      typeof sessionId !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Bot, service name and Session ID are required.",
        },
        { status: 400 }
      );
    }

    if (projectName.length > 40) {
      return NextResponse.json(
        {
          success: false,
          error: "Service name must be 40 characters or fewer.",
        },
        { status: 400 }
      );
    }

    if (!sessionId.trim() || sessionId.length > 20000) {
      return NextResponse.json(
        {
          success: false,
          error: "Please provide a valid Session ID.",
        },
        { status: 400 }
      );
    }

    const bot = BOTS.find((item) => item.id === botId);

    if (
      !bot ||
      bot.status !== "available" ||
      !bot.bwmTemplateId
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "This bot is not currently available for deployment.",
        },
        { status: 400 }
      );
    }

    db = await getDatabase();

    // Keep the existing SCANTY HOST customer charge unchanged.
    const debitResult = await db
      .collection<{
        _id: string;
        balanceGhs?: number;
      }>("users")
      .updateOne(
        {
          _id: user.id,
          $expr: {
            $gte: [
              { $ifNull: ["$balanceGhs", 0] },
              BOT_PRICE_GHS,
            ],
          },
        },
        {
          $inc: {
            balanceGhs: -BOT_PRICE_GHS,
          },
        }
      );

    if (debitResult.modifiedCount !== 1) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Insufficient SCANTY HOST balance. You need GHS 10.00 to deploy a bot.",
        },
        { status: 402 }
      );
    }

    deploymentId = randomUUID();

    const createdAt = new Date();
    const initialExpiry = new Date(
      createdAt.getTime() +
        DEPLOYMENT_DAYS * 24 * 60 * 60 * 1000
    );

    const appName = createBwmAppName(
      projectName,
      deploymentId
    );

    // Save the deployment before calling the provider.
    // Customer charges are never automatically refunded.
    await db.collection("bots").insertOne({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      name: projectName,
      type: bot.name,
      status: "provisioning",
      provider: "bwm",
      serviceId: null,
      providerDeploymentId: null,
      appName,
      templateId: bot.bwmTemplateId,
      priceGhs: BOT_PRICE_GHS,
      days: DEPLOYMENT_DAYS,
      createdAt,
      expiresAt: initialExpiry,
      updatedAt: createdAt,
    });

    let result;

    try {
      result = await deployBwmBot({
        app_name: appName,
        session_id: sessionId.trim(),
        days: DEPLOYMENT_DAYS,
        custom_name: projectName,
        template_id: bot.bwmTemplateId,
      });
    } catch (error) {
      await db.collection("bots").updateOne(
        {
          deploymentId,
          userId: user.id,
        },
        {
          $set: {
            status: "attention_required",
            deploymentError:
              error instanceof Error
                ? error.message
                : "Deployment request needs checking.",
            updatedAt: new Date(),
          },
        }
      );

      console.error("BWM deployment request:", error);

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: "attention_required",
          error:
            "The deployment request needs checking. Your customer charge has not been refunded. Check the deployment before submitting another request.",
        },
        { status: 502 }
      );
    }

    const providerDeploymentId = result.data?.id;

    if (
      providerDeploymentId === undefined ||
      providerDeploymentId === null
    ) {
      await db.collection("bots").updateOne(
        {
          deploymentId,
          userId: user.id,
        },
        {
          $set: {
            status: "deployment_unknown",
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: "deployment_unknown",
          error:
            "The hosting service did not return a deployment ID. Check the deployment before trying again.",
        },
        { status: 502 }
      );
    }

    const actualExpiry = result.data?.expires_at
      ? new Date(result.data.expires_at)
      : initialExpiry;

    const expiresAt =
      Number.isNaN(actualExpiry.getTime())
        ? initialExpiry
        : actualExpiry;

    const providerStatus =
      result.data?.status || "deploying";

    await db.collection("bots").updateOne(
      {
        deploymentId,
        userId: user.id,
      },
      {
        $set: {
          status: providerStatus,
          serviceId: String(providerDeploymentId),
          providerDeploymentId: String(providerDeploymentId),
          appName: result.data?.app_name || appName,
          templateId:
            result.data?.template_id || bot.bwmTemplateId,
          chargedXd: result.charged_xd ?? null,
          expiresAt,
          days: DEPLOYMENT_DAYS,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      deploymentId,
      serviceId: String(providerDeploymentId),
      appName: result.data?.app_name || appName,
      status: providerStatus,
      chargedGhs: BOT_PRICE_GHS,
      days: DEPLOYMENT_DAYS,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("Deployment request error:", error);

    if (db && deploymentId && userId) {
      try {
        await db.collection("bots").updateOne(
          {
            deploymentId,
            userId,
          },
          {
            $set: {
              status: "attention_required",
              updatedAt: new Date(),
            },
          }
        );
      } catch (updateError) {
        console.error("Deployment record update error:", updateError);
      }
    }

    return NextResponse.json(
      {
        success: false,
        deploymentId: deploymentId ?? null,
        error:
          "Unable to complete the deployment request. Check your deployment dashboard.",
      },
      { status: 500 }
    );
  }
}
