
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS } from "@/lib/bots";
import { importEnzonicProject } from "@/lib/enzonic";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getProviderProjectId(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;

  const data = value as Record<string, unknown>;

  for (const key of ["id", "project_id", "projectId"]) {
    const item = data[key];

    if (typeof item === "string" || typeof item === "number") {
      return String(item);
    }
  }

  for (const key of ["project", "data", "result"]) {
    const nested = getProviderProjectId(data[key]);
    if (nested) return nested;
  }

  return undefined;
}

export async function POST(request: NextRequest) {
  let deploymentId: string | undefined;
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;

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

    if (!botId || !projectName || typeof sessionId !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: "Bot, service name and Session ID are required."
        },
        { status: 400 }
      );
    }

    if (projectName.length > 40) {
      return NextResponse.json(
        {
          success: false,
          error: "Service name must be 40 characters or fewer."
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

    if (!bot || bot.status !== "available" || !bot.repository) {
      return NextResponse.json(
        {
          success: false,
          error: "This bot is not available for deployment."
        },
        { status: 400 }
      );
    }

    const installationValue =
      bot.enzonic?.installationId ||
      process.env.ENZONIC_INSTALLATION_ID;

    const installationId = Number(installationValue);

    if (
      !installationValue ||
      !Number.isSafeInteger(installationId) ||
      installationId <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "A valid Enzonic GitHub installation ID is required."
        },
        { status: 500 }
      );
    }

    db = await getDatabase();
    deploymentId = randomUUID();

    await db.collection("bots").insertOne({
      deploymentId,
      userId: user.id,
      botId: bot.id,
      name: projectName,
      type: bot.name,
      status: "provisioning",
      provider: "enzonic",
      createdAt: new Date(),
      updatedAt: new Date()
    });

    try {
      const envVars: Record<string, string> = {
        ...(bot.enzonic?.envVars || {}),
        [bot.sessionEnvVar || "SESSION_ID"]: sessionId.trim()
      };

      const env = Object.entries(envVars).map(([key, value]) => ({
        key,
        value
      }));

      const result = await importEnzonicProject({
        installation_id: installationId,
        repo_full_name: bot.repository,
        branch: bot.branch || "main",
        name: projectName,
        install_command:
          bot.enzonic?.installCommand ||
          "npm install --no-audit --no-fund",
        build_command: bot.enzonic?.buildCommand,
        output_directory: bot.enzonic?.outputDirectory,
        env
      });

      const providerProjectId = getProviderProjectId(result);

      if (!providerProjectId) {
        throw new Error(
          "Enzonic accepted the import but did not return a project ID."
        );
      }

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "provisioning",
            serviceId: providerProjectId,
            providerProjectId,
            updatedAt: new Date()
          }
        }
      );

      return NextResponse.json({
        success: true,
        deploymentId,
        serviceId: providerProjectId,
        status: "provisioning"
      });
    } catch (error) {
      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status: "failed",
            updatedAt: new Date()
          }
        }
      );

      throw error;
    }
  } catch (error) {
    console.error("Deployment error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Deployment failed."
      },
      { status: 500 }
    );
  }
}
