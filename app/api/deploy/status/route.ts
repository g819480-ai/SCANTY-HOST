
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getEnzonicProject } from "@/lib/enzonic";
import { getBwmBot } from "@/lib/bwm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getNestedValue(value: unknown, keys: string[]): unknown {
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

  if (status.includes("stop") || status.includes("suspend")) {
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
    status.includes("queue") ||
    status.includes("create")
  ) {
    return "building";
  }

  return status || "building";
}

async function chargeAfterReady(
  db: Awaited<ReturnType<typeof getDatabase>>,
  deployment: Record<string, any>,
  userId: string
) {
  const deploymentId = String(deployment.deploymentId);
  const price = Number(deployment.priceGhs ?? 10);
  const paymentStatus = String(deployment.paymentStatus ?? "pending");

  if (paymentStatus === "paid") {
    return { paymentStatus: "paid", status: "ready" };
  }

  if (!["pending", "payment_required"].includes(paymentStatus)) {
    return { paymentStatus, status: "ready" };
  }

  // Claim the one-time charge. Only one poll can claim it.
  const claim = await db.collection("bots").updateOne(
    {
      deploymentId,
      userId,
      paymentStatus: { $in: ["pending", "payment_required"] },
    },
    {
      $set: {
        paymentStatus: "charging",
        updatedAt: new Date(),
      },
    }
  );

  if (claim.modifiedCount !== 1) {
    const latest = await db.collection("bots").findOne(
      { deploymentId, userId },
      { projection: { paymentStatus: 1 } }
    );

    return {
      paymentStatus: String(latest?.paymentStatus ?? "charging"),
      status: "ready",
    };
  }

  const debit = await db.collection("users").updateOne(
    {
      _id: userId,
      $expr: {
        $gte: [
          { $ifNull: ["$balanceGhs", 0] },
          price,
        ],
      },
    },
    {
      $inc: { balanceGhs: -price },
    }
  );

  if (debit.modifiedCount !== 1) {
    await db.collection("bots").updateOne(
      { deploymentId, userId, paymentStatus: "charging" },
      {
        $set: {
          status: "payment_required",
          paymentStatus: "payment_required",
          chargedGhs: 0,
          updatedAt: new Date(),
        },
      }
    );

    return {
      paymentStatus: "payment_required",
      status: "payment_required",
    };
  }

  await db.collection("bots").updateOne(
    { deploymentId, userId, paymentStatus: "charging" },
    {
      $set: {
        paymentStatus: "paid",
        chargedGhs: price,
        status: "ready",
        updatedAt: new Date(),
      },
    }
  );

  return { paymentStatus: "paid", status: "ready" };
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
        { success: false, error: "Deployment ID is required." },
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
        { success: false, error: "Deployment not found." },
        { status: 404 }
      );
    }

    // Check BWM deployment status.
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

      if (nextStatus === "failed") {
        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "failed",
              paymentStatus:
                deployment.paymentStatus === "paid"
                  ? "paid"
                  : "not_charged",
              chargedGhs:
                deployment.paymentStatus === "paid"
                  ? Number(deployment.chargedGhs ?? deployment.priceGhs ?? 10)
                  : 0,
              providerStatus: providerStatus || null,
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "failed",
          paymentStatus:
            deployment.paymentStatus === "paid"
              ? "paid"
              : "not_charged",
          chargedGhs:
            deployment.paymentStatus === "paid"
              ? Number(deployment.chargedGhs ?? deployment.priceGhs ?? 10)
              : 0,
          serviceId: String(deployment.serviceId),
          deploymentId,
        });
      }

      if (nextStatus === "ready") {
        const payment = await chargeAfterReady(
          db,
          deployment as Record<string, any>,
          user.id
        );

        if (payment.paymentStatus === "payment_required") {
          return NextResponse.json({
            success: true,
            status: "payment_required",
            paymentStatus: "payment_required",
            chargedGhs: 0,
            serviceId: String(deployment.serviceId),
            deploymentId,
            error: "The bot is ready, but your wallet needs GHS 10.00 before it can be activated.",
          });
        }

        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "ready",
              providerStatus: providerStatus || null,
              paymentStatus: "paid",
              ...(providerUrl ? { url: providerUrl } : {}),
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "ready",
          paymentStatus: "paid",
          chargedGhs: Number(deployment.priceGhs ?? 10),
          serviceId: String(deployment.serviceId),
          url: providerUrl ?? deployment.url ?? null,
          deploymentId,
        });
      }

      await db.collection("bots").updateOne(
        { deploymentId, userId: user.id },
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
        paymentStatus: deployment.paymentStatus ?? "pending",
        chargedGhs: 0,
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
        { deploymentId, userId: user.id },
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
