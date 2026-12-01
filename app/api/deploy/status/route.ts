
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getEnzonicProject } from "@/lib/enzonic";
import { getBwmBot } from "@/lib/bwm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getNestedValue(
  value: unknown,
  keys: string[]
): unknown {
  if (!value || typeof value !== "object") return undefined;

  const data = value as Record<string, unknown>;

  for (const key of keys) {
    if (data[key] !== undefined && data[key] !== null) {
      return data[key];
    }
  }

  for (const key of ["data", "result", "bot", "deployment", "project"]) {
    const nested = getNestedValue(data[key], keys);
    if (nested !== undefined) return nested;
  }

  return undefined;
}

function getProviderStatus(value: unknown): string {
  const status = getNestedValue(value, ["status", "state", "phase"]);
  return typeof status === "string" ? status : "";
}

function getProviderUrl(value: unknown): string | undefined {
  const url = getNestedValue(value, [
    "url",
    "deployment_url",
    "deploymentUrl",
    "live_url",
    "liveUrl",
    "preview_url",
    "previewUrl",
  ]);

  return typeof url === "string" && url ? url : undefined;
}

function normalizeStatus(value: unknown): string {
  const status = String(value ?? "").toLowerCase();

  if (
    status.includes("stop") ||
    status.includes("suspend")
  ) {
    return "stopped";
  }

  if (
    status.includes("ready") ||
    status.includes("live") ||
    status.includes("running") ||
    status.includes("success") ||
    status.includes("complete") ||
    status.includes("online")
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

  if (
    status.includes("provision") ||
    status.includes("deploy") ||
    status.includes("build") ||
    status.includes("pending") ||
    status.includes("queue")
  ) {
    return "building";
  }

  return status || "building";
}

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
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

    const deploymentId =
      request.nextUrl.searchParams.get("deploymentId");

    if (!deploymentId) {
      return NextResponse.json(
        {
          success: false,
          error: "Deployment ID is required.",
        },
        { status: 400 }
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
        { status: 404 }
      );
    }

    // BWM deployment status
    if (
      String(deployment.provider ?? "").toLowerCase().includes("bwm") &&
      deployment.serviceId
    ) {
      const providerResult = await getBwmBot(
        String(deployment.serviceId)
      );

      const providerStatus = getProviderStatus(providerResult);
      const providerUrl = getProviderUrl(providerResult);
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
            ...(providerUrl ? { url: providerUrl } : {}),
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: nextStatus,
        serviceId: String(deployment.serviceId),
        url: providerUrl ?? deployment.url ?? null,
        deploymentId,
      });
    }

    // Preserve polling for existing Enzonic deployments.
    if (
      deployment.provider === "enzonic" &&
      deployment.providerProjectId
    ) {
      const providerResult = await getEnzonicProject(
        String(deployment.providerProjectId)
      );

      const providerStatus = getProviderStatus(providerResult);
      const providerUrl = getProviderUrl(providerResult);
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
            ...(providerUrl ? { url: providerUrl } : {}),
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: nextStatus,
        serviceId: String(deployment.providerProjectId),
        url: providerUrl ?? deployment.url ?? null,
        deploymentId,
      });
    }

    // Keep stored status for older deployments without a provider ID.
    return NextResponse.json({
      success: true,
      status: deployment.status ?? "unknown",
      serviceId: deployment.serviceId ?? null,
      url: deployment.url ?? null,
      deploymentId,
    });
  } catch (error) {
    console.error("Deployment status error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve deployment status. Please try again.",
      },
      { status: 500 }
    );
  }
}
