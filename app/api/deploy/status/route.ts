
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getEnzonicProject } from "@/lib/enzonic";
import { getBwmBot } from "@/lib/bwm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;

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

/**
 * Charges the customer exactly once.
 *
 * The wallet deduction and deployment ID ledger entry happen
 * together in one atomic MongoDB user-document update.
 */
async function chargeDeploymentOnce(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: string,
  deploymentId: string,
  price: number
): Promise<"paid" | "insufficient"> {
  // User IDs are strings in this application, not MongoDB ObjectIds.
  const users = db.collection<{
    _id: string;
    balanceGhs?: number;
    chargedDeploymentIds?: string[];
    [key: string]: any;
  }>("users");

  const debit = await users.updateOne(
    {
      _id: userId,
      chargedDeploymentIds: { $ne: deploymentId },
      $expr: {
        $gte: [
          { $ifNull: ["$balanceGhs", 0] },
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

  // Another status request may already have completed the charge.
  const wallet = await users.findOne(
    { _id: userId },
    { projection: { balanceGhs: 1, chargedDeploymentIds: 1 } }
  );

  const chargedIds = Array.isArray(wallet?.chargedDeploymentIds)
    ? wallet.chargedDeploymentIds.map(String)
    : [];

  if (chargedIds.includes(deploymentId)) {
    return "paid";
  }

  return "insufficient";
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

    // BWM deployments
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
        const wasPaid = deployment.paymentStatus === "paid";

        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "failed",
              paymentStatus: wasPaid ? "paid" : "not_charged",
              chargedGhs: wasPaid
                ? Number(deployment.chargedGhs ?? BOT_PRICE_GHS)
                : 0,
              providerStatus: providerStatus || null,
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "failed",
          paymentStatus: wasPaid ? "paid" : "not_charged",
          chargedGhs: wasPaid
            ? Number(deployment.chargedGhs ?? BOT_PRICE_GHS)
            : 0,
          serviceId: String(deployment.serviceId),
          deploymentId,
        });
      }

      if (nextStatus === "ready") {
        const price = Number(deployment.priceGhs ?? BOT_PRICE_GHS);

        const paymentResult =
          deployment.paymentStatus === "paid"
            ? "paid"
            : await chargeDeploymentOnce(
                db,
                user.id,
                deploymentId,
                price
              );

        if (paymentResult === "insufficient") {
          await db.collection("bots").updateOne(
            { deploymentId, userId: user.id },
            {
              $set: {
                status: "payment_required",
                paymentStatus: "payment_required",
                chargedGhs: 0,
                providerStatus: providerStatus || null,
                updatedAt: new Date(),
              },
            }
          );

          return NextResponse.json({
            success: true,
            status: "payment_required",
            paymentStatus: "payment_required",
            chargedGhs: 0,
            serviceId: String(deployment.serviceId),
            deploymentId,
            error:
              "Your bot is ready, but your wallet needs GHS 10.00 before activation.",
          });
        }

        await db.collection("bots").updateOne(
          { deploymentId, userId: user.id },
          {
            $set: {
              status: "ready",
              paymentStatus: "paid",
              chargedGhs: price,
              providerStatus: providerStatus || null,
              ...(providerUrl ? { url: providerUrl } : {}),
              updatedAt: new Date(),
            },
          }
        );

        return NextResponse.json({
          success: true,
          status: "ready",
          paymentStatus: "paid",
          chargedGhs: price,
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
        chargedGhs:
          deployment.paymentStatus === "paid"
            ? Number(deployment.chargedGhs ?? BOT_PRICE_GHS)
            : 0,
        serviceId: String(deployment.serviceId),
        url: providerUrl ?? deployment.url ?? null,
        deploymentId,
      });
    }

    // Preserve existing Enzonic deployments.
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
