import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import {
  getRailwayServiceStatus,
} from "@/lib/railway";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;

function normalizeStatus(
  value: unknown
): string {
  const status =
    String(value ?? "")
      .toLowerCase();

  if (
    status.includes("success") ||
    status.includes("complete") ||
    status.includes("running") ||
    status.includes("ready")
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
    status.includes("build") ||
    status.includes("deploy") ||
    status.includes("initial") ||
    status.includes("queue") ||
    status.includes("provision")
  ) {
    return "building";
  }

  if (
    status.includes("sleep") ||
    status.includes("stop")
  ) {
    return "stopped";
  }

  return "building";
}

async function chargeDeploymentOnce(
  db: Awaited<
    ReturnType<typeof getDatabase>
  >,
  userId: string,
  deploymentId: string,
  price: number
): Promise<
  "paid" | "insufficient"
> {
  const users =
    db.collection<{
      _id: string;
      balanceGhs?: number;
      chargedDeploymentIds?: string[];
      [key: string]: any;
    }>("users");

  const debit =
    await users.updateOne(
      {
        _id: userId,

        chargedDeploymentIds: {
          $ne: deploymentId,
        },

        $expr: {
          $gte: [
            {
              $ifNull: [
                "$balanceGhs",
                0,
              ],
            },
            price,
          ],
        },
      },
      {
        $inc: {
          balanceGhs:
            -price,
        },

        $addToSet: {
          chargedDeploymentIds:
            deploymentId,
        },
      }
    );

  if (
    debit.modifiedCount === 1
  ) {
    return "paid";
  }

  const wallet =
    await users.findOne(
      { _id: userId },
      {
        projection: {
          balanceGhs: 1,
          chargedDeploymentIds: 1,
        },
      }
    );

  const charged =
    Array.isArray(
      wallet?.chargedDeploymentIds
    )
      ? wallet.chargedDeploymentIds
          .map(String)
      : [];

  return charged.includes(
    deploymentId
  )
    ? "paid"
    : "insufficient";
}

export async function GET(
  request: NextRequest
) {
  try {
    const token =
      request.cookies.get(
        SESSION_COOKIE
      )?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Unauthorized",
        },
        { status: 401 }
      );
    }

    const session =
      await verifySessionToken(
        token
      );

    const user =
      await getUserById(
        session.sub
      );

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Account not found.",
        },
        { status: 401 }
      );
    }

    const deploymentId =
      request.nextUrl
        .searchParams
        .get(
          "deploymentId"
        );

    if (!deploymentId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Deployment ID is required.",
        },
        { status: 400 }
      );
    }

    const db =
      await getDatabase();

    const deployment =
      await db
        .collection("bots")
        .findOne({
          deploymentId,
          userId:
            user.id,
        });

    if (!deployment) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Deployment not found.",
        },
        { status: 404 }
      );
    }

    if (
      deployment.provider ===
        "railway" &&
      deployment.serviceId &&
      deployment.providerEnvironmentId &&
      deployment.providerProjectId
    ) {
      const railway =
        await getRailwayServiceStatus(
          String(
            deployment.providerProjectId
          ),
          String(
            deployment.providerEnvironmentId
          ),
          String(
            deployment.serviceId
          )
        );

      const providerStatus =
        String(
          railway?.status ??
            "building"
        );

      const status =
        normalizeStatus(
          providerStatus
        );

      if (
        status ===
        "failed"
      ) {
        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId:
                user.id,
            },
            {
              $set: {
                status:
                  "failed",

                paymentStatus:
                  deployment.paymentStatus ===
                  "paid"
                    ? "paid"
                    : "not_charged",

                providerStatus,

                updatedAt:
                  new Date(),
              },
            }
          );

        return NextResponse.json({
          success:
            true,
          status:
            "failed",
          paymentStatus:
            deployment.paymentStatus ===
            "paid"
              ? "paid"
              : "not_charged",
          chargedGhs:
            deployment.paymentStatus ===
            "paid"
              ? Number(
                  deployment.chargedGhs ??
                    BOT_PRICE_GHS
                )
              : 0,
          serviceId:
            deployment.serviceId,
          deploymentId,
        });
      }

      if (
        status ===
        "ready"
      ) {
        const price =
          Number(
            deployment.priceGhs ??
              BOT_PRICE_GHS
          );

        const payment =
          deployment.paymentStatus ===
          "paid"
            ? "paid"
            : await chargeDeploymentOnce(
                db,
                user.id,
                deploymentId,
                price
              );

        if (
          payment ===
          "insufficient"
        ) {
          await db
            .collection("bots")
            .updateOne(
              {
                deploymentId,
                userId:
                  user.id,
              },
              {
                $set: {
                  status:
                    "payment_required",

                  paymentStatus:
                    "payment_required",

                  chargedGhs:
                    0,

                  providerStatus,

                  updatedAt:
                    new Date(),
                },
              }
            );

          return NextResponse.json({
            success:
              true,
            status:
              "payment_required",
            paymentStatus:
              "payment_required",
            chargedGhs:
              0,
            serviceId:
              deployment.serviceId,
            deploymentId,
            error:
              "Your bot is ready, but your wallet needs GHS 10.00 before activation.",
          });
        }

        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId:
                user.id,
            },
            {
              $set: {
                status:
                  "ready",

                paymentStatus:
                  "paid",

                chargedGhs:
                  price,

                providerStatus,

                updatedAt:
                  new Date(),
              },
            }
          );

        return NextResponse.json({
          success:
            true,
          status:
            "ready",
          paymentStatus:
            "paid",
          chargedGhs:
            price,
          serviceId:
            deployment.serviceId,
          url:
            deployment.url ??
            null,
          deploymentId,
        });
      }

      await db
        .collection("bots")
        .updateOne(
          {
            deploymentId,
            userId:
              user.id,
          },
          {
            $set: {
              status,
              providerStatus,
              updatedAt:
                new Date(),
            },
          }
        );

      return NextResponse.json({
        success:
          true,
        status,
        paymentStatus:
          deployment.paymentStatus ??
          "pending",
        chargedGhs:
          deployment.paymentStatus ===
          "paid"
            ? Number(
                deployment.chargedGhs ??
                  BOT_PRICE_GHS
              )
            : 0,
        serviceId:
          deployment.serviceId,
        url:
          deployment.url ??
          null,
        deploymentId,
      });
    }

    return NextResponse.json({
      success:
        true,
      status:
        deployment.status ??
        "unknown",
      serviceId:
        deployment.serviceId ??
        null,
      url:
        deployment.url ??
        null,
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
      { status: 500 }
    );
  }
}
