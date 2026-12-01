import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { BOTS } from "@/lib/bots";
import { importEnzonicProject } from "@/lib/enzonic";
import { deployBwmBot } from "@/lib/bwm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;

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

    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function createBwmAppName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export async function POST(request: NextRequest) {
  let deploymentId: string | undefined;
  let db: Awaited<ReturnType<typeof getDatabase>> | undefined;
  let userId: string | undefined;
  let balanceCharged = false;

  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Please sign in first.",
        },
        { status: 401 }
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
          error:
            "Bot, service name and Session ID are required.",
        },
        { status: 400 }
      );
    }

    if (projectName.length > 40) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Service name must be 40 characters or fewer.",
        },
        { status: 400 }
      );
    }

    if (
      !sessionId.trim() ||
      sessionId.length > 20000
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Please provide a valid Session ID.",
        },
        { status: 400 }
      );
    }

    const bot = BOTS.find(
      (item) => item.id === botId
    );

    if (
      !bot ||
      bot.status !== "available" ||
      !bot.repository
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This bot is not available for deployment.",
        },
        { status: 400 }
      );
    }

    db = await getDatabase();

    /*
     * Every bot deployment costs the customer
     * GHS 10 from the SCANTY HOST balance.
     *
     * This is completely separate from BWM-XMD's
     * own XD provider charge.
     *
     * The debit is atomic, so two simultaneous
     * deployment requests cannot spend the same
     * GHS balance.
     */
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

    balanceCharged = true;

    deploymentId = randomUUID();

    const isBwm = bot.id === "bwm-xmd";

    const provider = isBwm
      ? "bwm"
      : "enzonic";

    try {
      await db.collection("bots").insertOne({
        deploymentId,
        userId: user.id,
        botId: bot.id,
        name: projectName,
        type: bot.name,
        status: "provisioning",
        provider,
        priceGhs: BOT_PRICE_GHS,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch (error) {
      /*
       * The GHS charge succeeded but the deployment
       * record could not be created, so refund it.
       */
      await db
        .collection<{
          _id: string;
          balanceGhs?: number;
        }>("users")
        .updateOne(
          { _id: user.id },
          {
            $inc: {
              balanceGhs: BOT_PRICE_GHS,
            },
          }
        );

      balanceCharged = false;

      throw error;
    }

    /*
     * BWM-XMD
     *
     * The customer's GHS 10 charge above is SCANTY HOST's
     * own hosting fee.
     *
     * BWM-XMD's charged_xd is completely separate.
     */
    if (isBwm) {
      const appName =
        createBwmAppName(projectName);

      if (appName.length < 3) {
        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId: user.id,
            },
            {
              $set: {
                status: "failed",
                updatedAt: new Date(),
              },
            }
          );

        await db
          .collection("users")
          .updateOne(
            { _id: user.id },
            {
              $inc: {
                balanceGhs: BOT_PRICE_GHS,
              },
            }
          );

        balanceCharged = false;

        return NextResponse.json(
          {
            success: false,
            error:
              "Service name must produce at least 3 valid characters.",
          },
          { status: 400 }
        );
      }

      const requestedDays = Number(
        body.days ?? bot.durationDays
      );

      if (
        !Number.isSafeInteger(requestedDays) ||
        requestedDays <= 0
      ) {
        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId: user.id,
            },
            {
              $set: {
                status: "failed",
                updatedAt: new Date(),
              },
            }
          );

        await db
          .collection("users")
          .updateOne(
            { _id: user.id },
            {
              $inc: {
                balanceGhs: BOT_PRICE_GHS,
              },
            }
          );

        balanceCharged = false;

        return NextResponse.json(
          {
            success: false,
            error:
              "A valid BWM-XMD hosting duration is required.",
          },
          { status: 400 }
        );
      }

      try {
        const result =
          await deployBwmBot({
            app_name: appName,
            session_id:
              sessionId.trim(),
            days: requestedDays,
            custom_name:
              projectName,
          });

        const bwmDeploymentId =
          result.data?.id;

        if (
          bwmDeploymentId ===
            undefined ||
          bwmDeploymentId === null
        ) {
          await db
            .collection("bots")
            .updateOne(
              {
                deploymentId,
                userId: user.id,
              },
              {
                $set: {
                  status:
                    "deployment_unknown",
                  providerResponseReceived:
                    true,
                  updatedAt:
                    new Date(),
                },
              }
            );

          /*
           * Do NOT refund here.
           *
           * BWM may have created the deployment even
           * though it did not return an ID.
           */
          return NextResponse.json(
            {
              success: false,
              deploymentId,
              status:
                "deployment_unknown",
              error:
                "BWM accepted a response without a deployment ID. Check your BWM dashboard before trying again.",
            },
            { status: 502 }
          );
        }

        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId: user.id,
            },
            {
              $set: {
                status:
                  result.data
                    ?.status ||
                  "deploying",

                serviceId:
                  String(
                    bwmDeploymentId
                  ),

                providerDeploymentId:
                  String(
                    bwmDeploymentId
                  ),

                appName:
                  result.data
                    ?.app_name ||
                  appName,

                templateId:
                  result.data
                    ?.template_id ||
                  null,

                chargedXd:
                  result
                    .charged_xd ??
                  null,

                updatedAt:
                  new Date(),
              },
            }
          );

        return NextResponse.json({
          success: true,
          deploymentId,
          serviceId:
            String(
              bwmDeploymentId
            ),
          appName:
            result.data
              ?.app_name ||
            appName,
          status:
            result.data
              ?.status ||
            "deploying",
          provider:
            "bwm",
          chargedXd:
            result
              .charged_xd ??
            null,
          chargedGhs:
            BOT_PRICE_GHS,
        });
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : "BWM deployment failed.";

        const uncertain =
          errorMessage.includes(
            "Could not reach BWM-XMD"
          );

        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId: user.id,
            },
            {
              $set: {
                status:
                  uncertain
                    ? "deployment_unknown"
                    : "failed",
                updatedAt:
                  new Date(),
              },
            }
          );

        /*
         * Only refund when we know BWM deployment
         * definitely failed.
         *
         * If the provider cannot be reached, keep
         * the charge because the deployment state
         * may be unknown.
         */
        if (
          !uncertain &&
          balanceCharged
        ) {
          await db
            .collection("users")
            .updateOne(
              { _id: user.id },
              {
                $inc: {
                  balanceGhs:
                    BOT_PRICE_GHS,
                },
              }
            );

          balanceCharged = false;
        }

        return NextResponse.json(
          {
            success: false,
            deploymentId,
            status:
              uncertain
                ? "deployment_unknown"
                : "failed",
            error:
              errorMessage,
          },
          {
            status:
              uncertain
                ? 502
                : 500,
          }
        );
      }
    }

    /*
     * Enzonic deployment
     *
     * The customer's GHS 10 SCANTY HOST charge has
     * already been applied above.
     */
    const installationValue =
      bot.enzonic?.installationId ||
      process.env
        .ENZONIC_INSTALLATION_ID;

    const installationId =
      Number(
        installationValue
      );

    if (
      !installationValue ||
      !Number.isSafeInteger(
        installationId
      ) ||
      installationId <= 0
    ) {
      await db
        .collection("bots")
        .updateOne(
          {
            deploymentId,
            userId: user.id,
          },
          {
            $set: {
              status:
                "failed",
              updatedAt:
                new Date(),
            },
          }
        );

      await db
        .collection("users")
        .updateOne(
          { _id: user.id },
          {
            $inc: {
              balanceGhs:
                BOT_PRICE_GHS,
            },
          }
        );

      balanceCharged = false;

      return NextResponse.json(
        {
          success: false,
          error:
            "A valid Enzonic GitHub installation ID is required.",
        },
        { status: 500 }
      );
    }

    try {
      const envVars: Record<
        string,
        string
      > = {
        ...(bot.enzonic
          ?.envVars ||
          {}),

        [
          bot.sessionEnvVar ||
            "SESSION_ID"
        ]:
          sessionId.trim(),
      };

      const env =
        Object.entries(
          envVars
        ).map(
          ([
            key,
            value,
          ]) => ({
            key,
            value,
          })
        );

      const result =
        await importEnzonicProject({
          installation_id:
            installationId,

          repo_full_name:
            bot.repository,

          branch:
            bot.branch ||
            "main",

          name:
            projectName,

          install_command:
            bot.enzonic
              ?.installCommand ||
            "npm install --no-audit --no-fund",

          build_command:
            bot.enzonic
              ?.buildCommand,

          output_directory:
            bot.enzonic
              ?.outputDirectory,

          env,
        });

      const providerProjectId =
        getProviderProjectId(
          result
        );

      if (
        !providerProjectId
      ) {
        throw new Error(
          "Enzonic accepted the import but did not return a project ID."
        );
      }

      await db
        .collection("bots")
        .updateOne(
          {
            deploymentId,
            userId: user.id,
          },
          {
            $set: {
              status:
                "provisioning",

              serviceId:
                providerProjectId,

              providerProjectId,

              updatedAt:
                new Date(),
            },
          }
        );

      return NextResponse.json({
        success: true,
        deploymentId,
        serviceId:
          providerProjectId,
        status:
          "provisioning",
        provider:
          "enzonic",
        chargedGhs:
          BOT_PRICE_GHS,
      });
    } catch (error) {
      await db
        .collection("bots")
        .updateOne(
          {
            deploymentId,
            userId: user.id,
          },
          {
            $set: {
              status:
                "failed",
              updatedAt:
                new Date(),
            },
          }
        );

      /*
       * Enzonic deployment definitely failed,
       * so return the customer's GHS 10.
       */
      if (balanceCharged) {
        await db
          .collection("users")
          .updateOne(
            { _id: user.id },
            {
              $inc: {
                balanceGhs:
                  BOT_PRICE_GHS,
              },
            }
          );

        balanceCharged = false;
      }

      throw error;
    }
  } catch (error) {
    console.error(
      "Deployment error:",
      error
    );

    /*
     * Safety net: if the request failed after charging
     * but before the deployment was marked uncertain,
     * refund the customer's GHS 10.
     */
    if (
      db &&
      userId &&
      balanceCharged
    ) {
      try {
        await db
          .collection("users")
          .updateOne(
            { _id: userId },
            {
              $inc: {
                balanceGhs:
                  BOT_PRICE_GHS,
              },
            }
          );
      } catch (refundError) {
        console.error(
          "Failed to refund deployment charge:",
          refundError
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Deployment failed.",
      },
      { status: 500 }
    );
  }
}
