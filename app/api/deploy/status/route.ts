import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getEnzonicProject } from "@/lib/enzonic";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function normalizeStatus(value: unknown): string {
  const status = String(value ?? "").toLowerCase();

  if (
    status.includes("ready") ||
    status.includes("live") ||
    status.includes("running") ||
    status.includes("success") ||
    status.includes("complete")
  ) {
    return "ready";
  }

  if (
    status.includes("fail") ||
    status.includes("error") ||
    status.includes("cancel")
  ) {
    return "failed";
  }

  return "building";
}

function getProviderStatus(value: unknown): string {
  if (!value || typeof value !== "object") return "";

  const data = value as Record<string, unknown>;

  for (const key of ["status", "state", "phase"]) {
    if (typeof data[key] === "string") {
      return data[key] as string;
    }
  }

  for (const key of ["project", "data", "result", "deployment"]) {
    const nested = getProviderStatus(data[key]);

    if (nested) {
      return nested;
    }
  }

  return "";
}

function getProviderUrl(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;

  const data = value as Record<string, unknown>;

  for (const key of [
    "url",
    "deployment_url",
    "deploymentUrl",
    "live_url",
    "liveUrl",
    "preview_url",
    "previewUrl",
  ]) {
    if (typeof data[key] === "string" && data[key]) {
      return data[key] as string;
    }
  }

  for (const key of ["project", "data", "result", "deployment"]) {
    const nested = getProviderUrl(data[key]);

    if (nested) {
      return nested;
    }
  }

  return undefined;
}

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized",
        },
        {
          status: 401,
        }
      );
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "Account not found.",
        },
        {
          status: 401,
        }
      );
    }

    const deploymentId =
      request.nextUrl.searchParams.get("deploymentId");

    if (!deploymentId) {
      return NextResponse.json(
        {
          success: false,
          error: "Deployment ID is required.",
        },
        {
          status: 400,
        }
      );
    }

    const db = await getDatabase();

    const deployment = await db.collection("bots").findOne({
      deploymentId,
      userId: user.id,
    });

    if (!deployment) {
      return NextResponse.json(
        {
          success: false,
          error: "Deployment not found.",
        },
        {
          status: 404,
        }
      );
    }

    /*
     * Non-Enzonic deployments keep using their existing status flow.
     */
    if (
      deployment.provider !== "enzonic" ||
      !deployment.providerProjectId
    ) {
      return NextResponse.json({
        success: true,
        status: deployment.status ?? "unknown",
        provider: deployment.provider ?? null,
        serviceId: deployment.serviceId ?? null,
        url: deployment.url ?? null,
      });
    }

    /*
     * Ask Enzonic for the current project/deployment state.
     */
    const provider = await getEnzonicProject(
      String(deployment.providerProjectId)
    );

    const providerStatus = getProviderStatus(provider);
    const providerUrl = getProviderUrl(provider);

    const nextStatus = normalizeStatus(providerStatus);

    await db.collection("bots").updateOne(
      {
        deploymentId,
        userId: user.id,
      },
      {
        $set: {
          status: nextStatus,
          providerStatus: providerStatus || null,
          ...(providerUrl
            ? {
                url: providerUrl,
              }
            : {}),
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      status: nextStatus,
      providerStatus: providerStatus || null,
      serviceId: String(deployment.providerProjectId),
      url: providerUrl ?? deployment.url ?? null,
      deploymentId,
    });
  } catch (error) {
    console.error("Deployment status error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to read deployment status.",
      },
      {
        status: 500,
      }
    );
  }
}
