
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

function createBwmAppName(projectName: string, deploymentId: string) {
  const base = projectName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const suffix = deploymentId.slice(0, 8);
  const safeBase = (base || "scanty-bot")
    .slice(0, 40 - suffix.length - 1)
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

    if (!botId || !projectName || typeof sessionId !== "string") {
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
        {
          success: false,
          error:
            "Service name must be 40 characters or fewer and use letters, numbers, spaces, or hyphens.",
        },
        { status: 400 }
      );
    }

    if (!sessionId.trim() || sessionId.length > 20000) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid Session ID." },
        { status: 400 }
      );
    }

    const bot = BOTS.find((item) => item.id === botId);

    if (!bot || bot.status !== "available" || !bot.bwmTemplateId) {
      return NextResponse.json(
        {
          success: false,
          error: "This bot is not currently available for deployment.",
        },
        { status: 400 }
      );
    }

    db = await getDatabase();

    // User IDs are strings in this application, not MongoDB ObjectIds.
    const users = db.collection<{ _id: string; balanceGhs?: number }>(
      "users"
    );

    // Check funds only. No deduction happens during deployment submission.
    const wallet = await users.findOne(
      { _id: user.id },
      { projection: { balanceGhs: 1 } }
    );

    if (Number(wallet?.balanceGhs ?? 0) < BOT_PRICE_GHS) {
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
      createdAt.getTime() + DEPLOYMENT_DAYS * 24 * 60 * 60 * 1000
    );

    const appName = createBwmAppName(projectName, deploymentId);

    // Record the request before contacting BWM.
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
      chargedGhs: 0,
      paymentStatus: "pending",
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
      console.error("BWM deployment request error:", error);

      // A network error may mean BWM received the request.
      // Keep it unconfirmed, hidden and uncharged.
      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "deployment_unknown",
            paymentStatus: "not_charged",
            chargedGhs: 0,
            deploymentError:
              error instanceof Error
                ? error.message
                : "Provider response could not be confirmed.",
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: "deployment_unknown",
          chargedGhs: 0,
          error:
            "We could not confirm the deployment. Your wallet was not charged. Please check the deployment before trying again.",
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
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "deployment_unknown",
            paymentStatus: "not_charged",
            chargedGhs: 0,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: "deployment_unknown",
          chargedGhs: 0,
          error:
            "The hosting service did not confirm a bot was created. Your wallet was not charged. Please check before trying again.",
        },
        { status: 502 }
      );
    }

    const providerStatus = String(
      result.data?.status || "building"
    ).toLowerCase();

    const failed =
      providerStatus.includes("fail") ||
      providerStatus.includes("error") ||
      providerStatus.includes("cancel");

    const expiryFromProvider = result.data?.expires_at
      ? new Date(result.data.expires_at)
      : initialExpiry;

    const expiresAt = Number.isNaN(expiryFromProvider.getTime())
      ? initialExpiry
      : expiryFromProvider;

    await db.collection("bots").updateOne(
      { deploymentId, userId: user.id },
      {
        $set: {
          status: failed ? "failed" : providerStatus,
          paymentStatus: failed ? "not_charged" : "pending",
          serviceId: String(providerDeploymentId),
          providerDeploymentId: String(providerDeploymentId),
          appName: result.data?.app_name || appName,
          templateId: result.data?.template_id || bot.bwmTemplateId,
          chargedXd: result.charged_xd ?? null,
          chargedGhs: 0,
          expiresAt,
          days: DEPLOYMENT_DAYS,
          updatedAt: new Date(),
        },
      }
    );

    if (failed) {
      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: "failed",
          chargedGhs: 0,
          error: "The bot deployment failed. Your wallet was not charged.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      deploymentId,
      serviceId: String(providerDeploymentId),
      appName: result.data?.app_name || appName,
      status: providerStatus,
      paymentStatus: "pending",
      chargedGhs: 0,
      chargePending: true,
      days: DEPLOYMENT_DAYS,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("Deployment request error:", error);

    if (db && deploymentId && userId) {
      try {
        await db.collection("bots").updateOne(
          { deploymentId, userId },
          {
            $set: {
              status: "deployment_unknown",
              paymentStatus: "not_charged",
              chargedGhs: 0,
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
        chargedGhs: 0,
        error:
          "Unable to confirm the deployment request. Your wallet was not charged.",
      },
      { status: 500 }
    );
  }
}
