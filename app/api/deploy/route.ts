
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS, getBotRepository } from "@/lib/bots";
import { importEnzonicProject } from "@/lib/enzonic";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;
const DEPLOYMENT_DAYS = 35;

function createSafeName(projectName: string, deploymentId: string) {
  const base = projectName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/-git-/g, "-source-")
    .replace(/^-|-$/g, "")
    .slice(0, 28)
    .replace(/-git$/g, "-source")
    .replace(/-+$/g, "");

  const uniqueSuffix = deploymentId.replace(/-/g, "").slice(0, 10);

  return `${base || "scanty-bot"}-${uniqueSuffix}`;
}

function getObject(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return undefined;
}

function getNestedId(
  data: Record<string, unknown>,
  objectName: string
): string | undefined {
  const nested = getObject(data[objectName]);
  const id = nested?.id ?? nested?.[`${objectName}_id`];

  return typeof id === "string" || typeof id === "number"
    ? String(id)
    : undefined;
}

function getResponseId(
  data: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = data[key];

    if (typeof value === "string" || typeof value === "number") {
      return String(value);
    }
  }

  return undefined;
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

    if (!bot || bot.status !== "available") {
      return NextResponse.json(
        {
          success: false,
          error: "This bot is not currently available for deployment.",
        },
        { status: 400 }
      );
    }

    const repository = getBotRepository(bot);

    if (!repository) {
      return NextResponse.json(
        {
          success: false,
          error: "This bot's source repository has not been configured.",
        },
        { status: 503 }
      );
    }

    const installationId = Number(
      process.env.ENZONIC_GITHUB_INSTALLATION_ID
    );

    if (!Number.isSafeInteger(installationId) || installationId <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Enzonic GitHub installation is not configured.",
        },
        { status: 503 }
      );
    }

    db = await getDatabase();

    const users = db.collection<{
      _id: string;
      balanceGhs?: number;
    }>("users");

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
    const expiresAt = new Date(
      createdAt.getTime() +
        DEPLOYMENT_DAYS * 24 * 60 * 60 * 1000
    );

    const serviceName = createSafeName(projectName, deploymentId);

    await db.collection("bots").insertOne({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      name: projectName,
      type: bot.name,

      status: "provisioning",
      provider: "enzonic",

      providerProjectId: null,
      providerEnvironmentId: null,
      serviceId: null,
      providerDeploymentId: null,

      appName: serviceName,
      templateId: bot.id,
      repository,
      branch: bot.branch || "main",

      priceGhs: BOT_PRICE_GHS,
      chargedGhs: 0,
      paymentStatus: "pending",

      days: DEPLOYMENT_DAYS,
      createdAt,
      expiresAt,
      updatedAt: createdAt,
    });

    try {
      const variables: Record<string, string> = {
        [bot.sessionEnvVar || "SESSION_ID"]: sessionId.trim(),
        ...(bot.railwayEnvVars || {}),
      };

      const env = Object.entries(variables).map(([key, value]) => ({
        key,
        value,
      }));

      const imported = await importEnzonicProject(
        {
          installation_id: installationId,
          repo_full_name: repository,
          branch: bot.branch || "main",
          name: serviceName,
          ...(bot.buildCommand
            ? { build_command: bot.buildCommand }
            : {}),
          env,
        },
        deploymentId
      );

      const response = getObject(imported) || {};
      const data = getObject(response.data) || response;

      const projectId =
        getNestedId(data, "project") ||
        getResponseId(data, ["project_id"]);

      const providerDeploymentId =
        getNestedId(data, "deployment") ||
        getResponseId(data, ["deployment_id"]);

      const returnedUrl =
        typeof data.url === "string"
          ? data.url
          : typeof getObject(data.project)?.url === "string"
            ? String(getObject(data.project)?.url)
            : null;

      if (!projectId) {
        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "deployment_unknown",
              provider: "enzonic",
              deploymentResponse: response,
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
              "Enzonic accepted a response, but the project ID could not be confirmed. Your wallet was not charged.",
          },
          { status: 502 }
        );
      }

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "building",
            provider: "enzonic",
            providerProjectId: projectId,
            providerDeploymentId: providerDeploymentId || null,
            appName: serviceName,
            url: returnedUrl,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        deploymentId,
        provider: "enzonic",
        providerProjectId: projectId,
        providerDeploymentId: providerDeploymentId || null,
        appName: serviceName,
        status: "building",
        paymentStatus: "pending",
        chargedGhs: 0,
        chargePending: true,
        days: DEPLOYMENT_DAYS,
        expiresAt: expiresAt.toISOString(),
        url: returnedUrl,
      });
    } catch (error) {
      console.error("Enzonic deployment error:", error);

      const errorMessage =
        error instanceof Error
          ? error.message
          : "Unable to confirm Enzonic deployment.";

      const rejectedName =
        errorMessage.includes("409") &&
        errorMessage.includes("name_unavailable");

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: rejectedName ? "failed" : "deployment_unknown",
            provider: "enzonic",
            paymentStatus: "not_charged",
            chargedGhs: 0,
            deploymentError: errorMessage,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status: rejectedName ? "failed" : "deployment_unknown",
          chargedGhs: 0,
          error: rejectedName
            ? "Enzonic rejected this project name. Please choose another name."
            : "Unable to confirm the Enzonic deployment. Your wallet was not charged.",
        },
        { status: 502 }
      );
    }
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
      } catch {}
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
