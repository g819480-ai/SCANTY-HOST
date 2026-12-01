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
const DEFAULT_DAYS = 35;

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
     * Every new bot deployment costs GHS 10.
     * BWM-XMD's own XD charge remains separate.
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
              {
                $ifNull: [
                  "$balanceGhs",
                  0,
                ],
              },
              BOT_PRICE_GHS,
            ],
          },
        },
        {
          $inc: {
            balanceGhs:
              -BOT_PRICE_GHS,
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

    const isBwm =
      bot.id === "bwm-xmd";

    const provider =
      isBwm
        ? "bwm"
        : "enzonic";

    const createdAt = new Date();

    const expiresAt =
      new Date(
        createdAt.getTime() +
          DEFAULT_DAYS *
            24 *
            60 *
            60 *
            1000
      );

    try {
      await db
        .collection("bots")
        .insertOne({
          deploymentId,
          userId: user.id,
          botId: bot.id,
          name: projectName,
          type: bot.name,
          status: "provisioning",
          provider,
          priceGhs:
            BOT_PRICE_GHS,

          createdAt,
          expiresAt,

          updatedAt:
            new Date(),
        });
    } catch (error) {
      /*
       * Deployment record failed,
       * so refund GHS 10.
       */
      await db
        .collection<{
          _id: string;
          balanceGhs?: number;
        }>("users")
        .updateOne(
          {
            _id: user.id,
          },
          {
            $inc: {
              balanceGhs:
                BOT_PRICE_GHS,
            },
          }
        );

      balanceCharged =
        false;

      throw error;
    }

    /*
     * BWM-XMD deployment.
     *
     * Customer pays SCANTY HOST GHS 10.
     * BWM provider billing remains separate.
     */
    if (isBwm) {
      const appName =
        createBwmAppName(
          projectName
        );

      if (appName.length < 3) {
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
                updatedAt:
                  new Date(),
              },
            }
          );

        await db
          .collection<{
            _id: string;
            balanceGhs?: number;
          }>("users")
          .updateOne(
            {
              _id:
                user.id,
            },
            {
              $inc: {
                balanceGhs:
                  BOT_PRICE_GHS,
              },
            }
          );

        balanceCharged =
          false;

        return NextResponse.json(
          {
            success:
              false,
            error:
              "Service name must produce at least 3 valid characters.",
          },
          {
            status:
              400,
          }
        );
      }

      const requestedDays =
        Number(
          body.days ??
            bot.durationDays
        );

      if (
        !Number.isSafeInteger(
          requestedDays
        ) ||
        requestedDays <= 0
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
                updatedAt:
                  new Date(),
              },
            }
          );

        await db
          .collection<{
            _id: string;
            balanceGhs?: number;
          }>("users")
          .updateOne(
            {
              _id:
                user.id,
            },
            {
              $inc: {
                balanceGhs:
                  BOT_PRICE_GHS,
              },
            }
          );

        balanceCharged =
          false;

        return NextResponse.json(
          {
            success:
              false,
            error:
              "A valid BWM-XMD hosting duration is required.",
          },
          {
            status:
              400,
          }
        );
      }

      try {
        const result =
          await deployBwmBot({
            app_name:
              appName,

            session_id:
              sessionId.trim(),

            days:
              requestedDays,

            custom_name:
              projectName,
          });

        const bwmDeploymentId =
          result.data?.id;

        if (
          bwmDeploymentId ===
            undefined ||
          bwmDeploymentId ===
            null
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
                    "deployment_unknown",
                  providerResponseReceived:
                    true,
                  updatedAt:
                    new Date(),
                },
              }
            );

          return NextResponse.json(
            {
              success:
                false,
              deploymentId,
              status:
                "deployment_unknown",
              error:
                "BWM accepted a response without a deployment ID. Check your BWM dashboard before trying again.",
            },
            {
              status:
                502,
            }
          );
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
          success:
            true,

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

          expiresAt:
            expiresAt.toISOString(),

          days:
            DEFAULT_DAYS,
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
              userId:
                user.id,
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

        if (
          !uncertain &&
          balanceCharged
        ) {
          await db
            .collection<{
              _id: string;
              balanceGhs?: number;
            }>("users")
            .updateOne(
              {
                _id:
                  user.id,
              },
              {
                $inc: {
                  balanceGhs:
                    BOT_PRICE_GHS,
                },
              }
            );

          balanceCharged =
            false;
        }

        return NextResponse.json(
          {
            success:
              false,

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
     * Enzonic deployment.
     */
    const installationValue =
      bot.enzonic
        ?.installationId ||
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
            userId:
              user.id,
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
        .collection<{
          _id: string;
          balanceGhs?: number;
        }>("users")
        .updateOne(
          {
            _id:
              user.id,
          },
          {
            $inc: {
              balanceGhs:
                BOT_PRICE_GHS,
            },
          }
        );

      balanceCharged =
        false;

      return NextResponse.json(
        {
          success:
            false,
          error:
            "A valid Enzonic GitHub installation ID is required.",
        },
        {
          status:
            500,
        }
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

          start_command:
            bot.enzonic
              ?.startCommand ||
            "npm start",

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
            userId:
              user.id,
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
        success:
          true,

        deploymentId,

        serviceId:
          providerProjectId,

        status:
          "provisioning",

        provider:
          "enzonic",

        chargedGhs:
          BOT_PRICE_GHS,

        expiresAt:
          expiresAt.toISOString(),

        days:
          DEFAULT_DAYS,
      });
    } catch (error) {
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
              updatedAt:
                new Date(),
            },
          }
        );

      if (
        balanceCharged
      ) {
        await db
          .collection<{
            _id: string;
            balanceGhs?: number;
          }>("users")
          .updateOne(
            {
              _id:
                user.id,
            },
            {
              $inc: {
                balanceGhs:
                  BOT_PRICE_GHS,
              },
            }
          );

        balanceCharged =
          false;
      }

      throw error;
    }
  } catch (error) {
    console.error(
      "Deployment error:",
      error
    );

    if (
      db &&
      userId &&
      balanceCharged
    ) {
      try {
        await db
          .collection<{
            _id: string;
            balanceGhs?: number;
          }>("users")
          .updateOne(
            {
              _id:
                userId,
            },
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
        success:
          false,
        error:
          error instanceof Error
            ? error.message
            : "Deployment failed.",
      },
      {
        status:
          500,
      }
    );
  }
}
