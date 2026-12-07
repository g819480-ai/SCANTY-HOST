
import { NextRequest, NextResponse } from "next/server";
import { enqueueAicCommand } from "@/lib/aic-queue";
import { managerRequest } from "@/lib/scanty-manager";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import {
  getRailwayServiceStatus,
  createRailwayDomain,
} from "@/lib/railway";
import { createUptimeMonitor } from "@/lib/uptimerobot";
import { createNotification } from "@/lib/engagement";
import {
  getEnzonicDeployment,
  getEnzonicDeployments,
} from "@/lib/enzonic";
import {
  getLatestRenderDeployment,
  getRenderDeployment,
  getRenderServiceUrl,
  normalizeRenderDeploymentStatus,
} from "@/lib/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;

function normalizeStatus(value: unknown): string {
  const status = String(value ?? "").toLowerCase();

  if (
    [
      "success",
      "successful",
      "complete",
      "completed",
      "running",
      "ready",
      "active",
      "healthy",
      "live",
    ].some((word) => status.includes(word))
  ) {
    return "ready";
  }

  if (
    ["fail", "error", "cancel", "rejected"].some(
      (word) => status.includes(word)
    )
  ) {
    return "failed";
  }

  if (
    ["sleep", "stopped", "suspend"].some(
      (word) => status.includes(word)
    )
  ) {
    return "stopped";
  }

  if (
    [
      "build",
      "deploy",
      "initial",
      "queue",
      "provision",
      "pending",
      "created",
    ].some((word) => status.includes(word))
  ) {
    return "building";
  }

  return "building";
}

function asObject(
  value: unknown
): Record<string, unknown> {
  return value &&
    typeof value === "object" &&
    !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function extractDeployment(
  value: unknown
): Record<string, unknown> {
  const root = asObject(value);
  const data = asObject(root.data);
  const deployment = asObject(data.deployment);

  if (Object.keys(deployment).length) {
    return deployment;
  }

  const rootDeployment = asObject(root.deployment);

  if (Object.keys(rootDeployment).length) {
    return rootDeployment;
  }

  return Object.keys(data).length ? data : root;
}

function extractStatus(
  value: Record<string, unknown>
): string {
  return String(
    value.status ??
      value.state ??
      value.deployment_status ??
      value.phase ??
      "building"
  );
}

function extractUrl(
  value: Record<string, unknown>
): string | null {
  const url =
    value.url ??
    value.deployment_url ??
    value.public_url ??
    value.domain;

  return typeof url === "string" ? url : null;
}

async function notifyStatusTransition(
  userId: string,
  deploymentId: string,
  deployment: Record<string, any>,
  status: string
) {
  try {
    const previousStatus = String(
      deployment.status ?? ""
    ).toLowerCase();

    const wasOnline = [
      "ready",
      "running",
      "online",
      "active",
    ].includes(previousStatus);

    const transitionKey = new Date(
      deployment.updatedAt ?? 0
    ).getTime();

    if (status === "ready" && !wasOnline) {
      await createNotification({
        userId,
        type: "bot_online",
        title: "Your bot is online",
        message: `${
          deployment.name || "Your bot"
        } is now online.`,
        eventKey: `bot-status:${deploymentId}:online:${transitionKey}`,
        href: "/",
      });
    }

    if (
      (status === "failed" || status === "stopped") &&
      wasOnline
    ) {
      await createNotification({
        userId,
        type: "bot_offline",
        title: "Your bot is offline",
        message: `${
          deployment.name || "Your bot"
        } is no longer running. Check your deployment.`,
        eventKey: `bot-status:${deploymentId}:offline:${transitionKey}`,
        href: "/",
      });
    }
  } catch (error) {
    console.error("Bot notification error:", error);
  }
}

async function chargeDeploymentOnce(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string,
  price: number
): Promise<"paid" | "insufficient"> {
  const users = db.collection<{
    _id: string;
    balanceGhs?: number;
    chargedDeploymentIds?: string[];
    [key: string]: any;
  }>("users");

  const debit = await users.updateOne(
    {
      _id: userId,
      chargedDeploymentIds: {
        $ne: deploymentId,
      },
      $expr: {
        $gte: [
          {
            $ifNull: ["$balanceGhs", 0],
          },
          price,
        ],
      },
    },
    {
      $inc: {
        balanceGhs: -price,
      },
      $addToSet: {
        chargedDeploymentIds: deploymentId,
      },
    }
  );

  if (debit.modifiedCount === 1) {
    return "paid";
  }

  const wallet = await users.findOne(
    { _id: userId },
    {
      projection: {
        balanceGhs: 1,
        chargedDeploymentIds: 1,
      },
    }
  );

  const charged = Array.isArray(
    wallet?.chargedDeploymentIds
  )
    ? wallet.chargedDeploymentIds.map(String)
    : [];

  return charged.includes(deploymentId)
    ? "paid"
    : "insufficient";
}

async function handleProviderStatus(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string,
  deployment: Record<string, any>,
  providerStatus: string,
  url: string | null
) {
  const status = normalizeStatus(providerStatus);

  await notifyStatusTransition(
    userId,
    deploymentId,
    deployment,
    status
  );

  if (status === "failed") {
    await db.collection("bots").updateOne(
      {
        deploymentId,
        userId,
      },
      {
        $set: {
          status: "failed",
          paymentStatus:
            deployment.paymentStatus === "paid"
              ? "paid"
              : "not_charged",
          providerStatus,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      status: "failed",
      providerStatus,
      paymentStatus:
        deployment.paymentStatus === "paid"
          ? "paid"
          : "not_charged",
      chargedGhs: Number(deployment.chargedGhs ?? 0),
      deploymentId,
      url: url ?? deployment.url ?? null,
    });
  }

  if (status === "ready") {
    const price = Number(
      deployment.priceGhs ?? BOT_PRICE_GHS
    );

    const payment =
      deployment.paymentStatus === "paid"
        ? "paid"
        : await chargeDeploymentOnce(
            db,
            userId,
            deploymentId,
            price
          );

    if (payment === "insufficient") {
      await db.collection("bots").updateOne(
        {
          deploymentId,
          userId,
        },
        {
          $set: {
            status: "payment_required",
            paymentStatus: "payment_required",
            chargedGhs: 0,
            providerStatus,
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status: "payment_required",
        providerStatus,
        paymentStatus: "payment_required",
        chargedGhs: 0,
        deploymentId,
        url: url ?? deployment.url ?? null,
        error:
          "Your bot is ready, but your wallet needs GHS 10.00 before activation.",
      });
    }

    await db.collection("bots").updateOne(
      {
        deploymentId,
        userId,
      },
      {
        $set: {
          status: "ready",
          paymentStatus: "paid",
          chargedGhs: price,
          providerStatus,
          ...(url ? { url } : {}),
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      status: "ready",
      providerStatus,
      paymentStatus: "paid",
      chargedGhs: price,
      deploymentId,
      url: url ?? deployment.url ?? null,
    });
  }

  await db.collection("bots").updateOne(
    {
      deploymentId,
      userId,
    },
    {
      $set: {
        status,
        providerStatus,
        ...(url ? { url } : {}),
        updatedAt: new Date(),
      },
    }
  );

  return NextResponse.json({
    success: true,
    status,
    providerStatus,
    paymentStatus:
      deployment.paymentStatus ?? "pending",
    chargedGhs:
      deployment.paymentStatus === "paid"
        ? Number(
            deployment.chargedGhs ??
              BOT_PRICE_GHS
          )
        : 0,
    deploymentId,
    url: url ?? deployment.url ?? null,
  });
}

async function retryUptimeRobot(
  db: Awaited<ReturnType<typeof getDatabase>>,
  deployment: Record<string, any>,
  userId: string,
  deploymentId: string,
  serviceUrl: string
) {
  if (deployment.uptimeMonitorId) return;

  const retryAfter = new Date(
    Date.now() - 2 * 60 * 1000
  );

  const claim = await db.collection("bots").updateOne(
    {
      deploymentId,
      userId,
      uptimeMonitorId: {
        $in: [null, ""],
      },
      $or: [
        {
          uptimeMonitorSetupAt: {
            $exists: false,
          },
        },
        {
          uptimeMonitorSetupAt: {
            $lt: retryAfter,
          },
        },
      ],
    },
    {
      $set: {
        uptimeMonitorSetupAt: new Date(),
        monitoringProvider: "uptimerobot",
        monitoringStatus: "creating",
        monitoringUrl: serviceUrl,
      },
    }
  );

  if (claim.modifiedCount !== 1) return;

  try {
    const monitor = await createUptimeMonitor(
      `SCANTY HOST - ${String(
        deployment.name || "Bot"
      )}`,
      serviceUrl
    );

    await db.collection("bots").updateOne(
      {
        deploymentId,
        userId,
      },
      {
        $set: {
          uptimeMonitorId: monitor.id,
          monitoringProvider: "uptimerobot",
          monitoringStatus: "monitoring",
          monitoringUrl: serviceUrl,
          monitoringUpdatedAt: new Date(),
        },
        $unset: {
          monitoringError: "",
        },
      }
    );

    console.log(
      `UptimeRobot monitor created for ${deploymentId}: ${monitor.id}`
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown UptimeRobot error";

    console.error(
      "UptimeRobot retry failed:",
      message
    );

    await db.collection("bots").updateOne(
      {
        deploymentId,
        userId,
      },
      {
        $set: {
          monitoringStatus: "setup_failed",
          monitoringError: message,
          monitoringUpdatedAt: new Date(),
        },
      }
    );
  }
}

export async function GET(
  request: NextRequest
) {
  try {
    const token = request.cookies.get(
      SESSION_COOKIE
    )?.value;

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
      request.nextUrl.searchParams.get(
        "deploymentId"
      );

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

    const deployment = await db
      .collection("bots")
      .findOne({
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

    // SCANTY HOST shared manager deployments.
    if (deployment.provider === "scanty-manager") {
      if (deployment.managerProvider === "aic") {
        const checkAfter = new Date(Date.now() - 15_000);

        const claim = await db.collection("bots").updateOne(
          {
            deploymentId,
            userId: user.id,
            provider: "scanty-manager",
            managerProvider: "aic",
            $or: [
              { statusCheckQueuedAt: { $exists: false } },
              { statusCheckQueuedAt: { $lt: checkAfter } },
            ],
          },
          {
            $set: {
              statusCheckQueuedAt: new Date(),
            },
          }
        );

        if (claim.modifiedCount === 1) {
          const pending = await db.collection("aic_commands").findOne({
            deploymentId,
            status: { $in: ["queued", "processing"] },
          });

          if (!pending) {
            await enqueueAicCommand(db, deploymentId, "status");
          }
        }

        const raw = String(
          deployment.providerStatus || deployment.status || "queued"
        ).toLowerCase();

        const status = String(
          deployment.status || "building"
        ).toLowerCase();

        if (status === "ready") {
          return handleProviderStatus(
            db,
            user.id,
            deploymentId,
            deployment,
            raw,
            deployment.url ?? null
          );
        }

        await notifyStatusTransition(
          user.id,
          deploymentId,
          deployment,
          status
        );

        return NextResponse.json({
          success: true,
          status,
          providerStatus: raw,
          paymentStatus: deployment.paymentStatus || "paid",
          chargedGhs: Number(
            deployment.chargedGhs ?? BOT_PRICE_GHS
          ),
          deploymentId,
          url: deployment.url ?? null,
          progress:
            status === "ready"
              ? 100
              : Number(deployment.progress ?? 0),
          progressStage:
            status === "ready"
              ? "Deployment successful"
              : String(
                  deployment.progressStage || "Request received"
                ),
          progressUpdatedAt:
            deployment.progressUpdatedAt ?? null,
          ...(deployment.deploymentError
            ? { error: deployment.deploymentError }
            : {}),
        });
      }

      const manager = await managerRequest<{
        success: boolean;
        status: string;
        lastError?: string | null;
      }>(
        `/api/bots/${encodeURIComponent(deploymentId)}/status`,
        {},
        deployment.managerProvider || "render"
      );

      const raw = String(manager.status || "queued").toLowerCase();

      const status = ["running", "ready", "online"].includes(raw)
        ? "ready"
        : ["failed", "crashed", "error"].includes(raw)
          ? "failed"
          : ["stopped", "deleted"].includes(raw)
            ? "stopped"
            : "building";

      await notifyStatusTransition(
        user.id,
        deploymentId,
        deployment,
        status
      );

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
        {
          $set: {
            status,
            providerStatus: raw,
            ...(manager.lastError
              ? { deploymentError: manager.lastError }
              : {}),
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        success: true,
        status,
        providerStatus: raw,
        paymentStatus: deployment.paymentStatus || "paid",
        chargedGhs: Number(
          deployment.chargedGhs ?? BOT_PRICE_GHS
        ),
        deploymentId,
        url: null,
        ...(manager.lastError
          ? { error: manager.lastError }
          : {}),
      });
    }

    // Render deployments.
    if (
      deployment.provider === "render" &&
      deployment.serviceId
    ) {
      const serviceId = String(
        deployment.serviceId
      );

      let providerDeployment:
        | Record<string, any>
        | null = null;

      if (deployment.providerDeploymentId) {
        try {
          providerDeployment =
            await getRenderDeployment(
              serviceId,
              String(deployment.providerDeploymentId)
            );
        } catch {
          // The initial deployment may not yet be available.
        }
      }

      if (!providerDeployment) {
        providerDeployment =
          await getLatestRenderDeployment(serviceId);
      }

      if (!providerDeployment) {
        return NextResponse.json({
          success: true,
          status: deployment.status ?? "building",
          providerStatus: deployment.providerStatus ?? "creating",
          paymentStatus: deployment.paymentStatus ?? "pending",
          chargedGhs: Number(deployment.chargedGhs ?? 0),
          deploymentId,
          serviceId,
          url: deployment.url ?? null,
        });
      }

      const providerDeploymentId =
        providerDeployment.id
          ? String(providerDeployment.id)
          : null;

      const rawProviderStatus = String(
        providerDeployment.status ?? "building"
      );

      const normalized =
        normalizeRenderDeploymentStatus(
          rawProviderStatus
        );

      const providerStatus =
        normalized === "ready"
          ? "live"
          : normalized === "failed"
            ? "failed"
            : normalized === "stopped"
              ? "stopped"
              : rawProviderStatus;

      let serviceUrl: string | null =
        deployment.url ?? null;

      try {
        serviceUrl =
          (await getRenderServiceUrl(serviceId)) ?? serviceUrl;
      } catch (error) {
        console.error(
          "Render service URL lookup error:",
          error
        );
      }

      await db.collection("bots").updateOne(
        {
          deploymentId,
          userId: user.id,
        },
        {
          $set: {
            ...(providerDeploymentId
              ? { providerDeploymentId }
              : {}),
            providerStatus,
            ...(serviceUrl ? { url: serviceUrl } : {}),
            updatedAt: new Date(),
          },
        }
      );

      // Retry UptimeRobot when Render has a confirmed live URL.
      if (
        normalized === "ready" &&
        serviceUrl &&
        !deployment.uptimeMonitorId
      ) {
        await retryUptimeRobot(
          db,
          deployment,
          user.id,
          deploymentId,
          serviceUrl
        );
      }

      if (normalized === "stopped") {
        await notifyStatusTransition(
          user.id,
          deploymentId,
          deployment,
          "stopped"
        );

        await db.collection("bots").updateOne(
          {
            deploymentId,
            userId: user.id,
          },
          {
            $set: {
              status: "stopped",
              providerStatus,
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "stopped",
          providerStatus,
          paymentStatus:
            deployment.paymentStatus ?? "pending",
          chargedGhs: Number(
            deployment.chargedGhs ?? 0
          ),
          deploymentId,
          serviceId,
          url: serviceUrl,
        });
      }

      return handleProviderStatus(
        db,
        user.id,
        deploymentId,
        deployment,
        providerStatus,
        serviceUrl
      );
    }

    // Railway deployments (Keith).
    if (
      deployment.provider === "railway" &&
      deployment.serviceId &&
      deployment.providerEnvironmentId &&
      deployment.providerProjectId
    ) {
      const serviceId = String(deployment.serviceId);
      const environmentId = String(
        deployment.providerEnvironmentId
      );
      const projectId = String(deployment.providerProjectId);

      const railway = await getRailwayServiceStatus(
        projectId,
        environmentId,
        serviceId
      );

      const providerStatus = String(
        railway?.status ?? "building"
      );

      let serviceUrl: string | null =
        deployment.url ?? null;

      // Recover the public domain if initial creation failed.
      if (!serviceUrl) {
        try {
          const domain = await createRailwayDomain(
            serviceId,
            environmentId
          );

          if (domain) {
            serviceUrl = domain.startsWith("http")
              ? domain
              : `https://${domain}`;
          }
        } catch (error) {
          console.error(
            "Railway domain recovery error:",
            error
          );
        }
      }

      await db.collection("bots").updateOne(
        {
          deploymentId,
          userId: user.id,
        },
        {
          $set: {
            providerStatus,
            ...(railway?.id
              ? { providerDeploymentId: String(railway.id) }
              : {}),
            ...(serviceUrl ? { url: serviceUrl } : {}),
            updatedAt: new Date(),
          },
        }
      );

      // Create the uptime monitor only after the bot is live.
      if (
        normalizeStatus(providerStatus) === "ready" &&
        serviceUrl &&
        !deployment.uptimeMonitorId
      ) {
        await retryUptimeRobot(
          db,
          deployment,
          user.id,
          deploymentId,
          serviceUrl
        );
      }

      return handleProviderStatus(
        db,
        user.id,
        deploymentId,
        deployment,
        providerStatus,
        serviceUrl
      );
    }

    // Existing Enzonic deployments.
    if (
      deployment.provider === "enzonic" &&
      deployment.providerProjectId
    ) {
      let providerDeployment:
        Record<string, unknown> = {};

      if (deployment.providerDeploymentId) {
        const result =
          await getEnzonicDeployment(
            String(deployment.providerDeploymentId)
          );

        providerDeployment = extractDeployment(result);
      } else {
        const result =
          await getEnzonicDeployments(
            String(deployment.providerProjectId)
          );

        const root = asObject(result);
        const data = asObject(root.data);

        const list = Array.isArray(result)
          ? result
          : Array.isArray(root.deployments)
            ? root.deployments
            : Array.isArray(data.deployments)
              ? data.deployments
              : [];

        if (list.length > 0) {
          providerDeployment = asObject(list[0]);
        }
      }

      if (!Object.keys(providerDeployment).length) {
        return NextResponse.json({
          success: true,
          status: deployment.status ?? "building",
          paymentStatus: deployment.paymentStatus ?? "pending",
          chargedGhs: Number(deployment.chargedGhs ?? 0),
          deploymentId,
          url: deployment.url ?? null,
        });
      }

      const providerStatus =
        extractStatus(providerDeployment);

      const providerUrl =
        extractUrl(providerDeployment);

      const providerDeploymentId =
        providerDeployment.id ??
        providerDeployment.deployment_id;

      if (providerDeploymentId) {
        await db.collection("bots").updateOne(
          {
            deploymentId,
            userId: user.id,
          },
          {
            $set: {
              providerDeploymentId: String(
                providerDeploymentId
              ),
            },
          }
        );
      }

      return handleProviderStatus(
        db,
        user.id,
        deploymentId,
        deployment,
        providerStatus,
        providerUrl
      );
    }

    return NextResponse.json({
      success: true,
      status: deployment.status ?? "unknown",
      paymentStatus: deployment.paymentStatus ?? "pending",
      chargedGhs: Number(deployment.chargedGhs ?? 0),
      serviceId: deployment.serviceId ?? null,
      url: deployment.url ?? null,
      deploymentId,
    });
  } catch (error) {
    console.error(
      "Deployment status error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to retrieve deployment status. Please try again.",
      },
      {
        status: 500,
      }
    );
  }
}
