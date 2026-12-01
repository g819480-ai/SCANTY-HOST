import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import {
  BOTS,
  getBotRepository,
} from "@/lib/bots";
import {
  createRailwayProject,
  createRailwayService,
  connectRailwayService,
  updateRailwayService,
  setRailwayVariables,
  commitRailwayChanges,
  deployRailwayService,
  createRailwayDomain,
  getRailwayProject,
} from "@/lib/railway";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BOT_PRICE_GHS = 10;
const DEPLOYMENT_DAYS = 35;

function createSafeName(
  projectName: string,
  deploymentId: string
) {
  const base = projectName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return `${(base || "scanty-bot").slice(
    0,
    36
  )}-${deploymentId.slice(0, 8)}`;
}

export async function POST(
  request: NextRequest
) {
  let deploymentId: string | undefined;
  let db:
    | Awaited<ReturnType<typeof getDatabase>>
    | undefined;
  let userId: string | undefined;

  try {
    const token =
      request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Please sign in first.",
        },
        { status: 401 }
      );
    }

    const session =
      await verifySessionToken(token);

    const user =
      await getUserById(session.sub);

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

    const body =
      await request.json();

    const botId =
      String(body.bot_id ?? "");

    const projectName =
      String(
        body.project_name ?? ""
      ).trim();

    const sessionId =
      body.session_id;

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

    if (
      projectName.length > 40 ||
      !/^[a-zA-Z0-9 _-]+$/.test(
        projectName
      )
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

    const bot =
      BOTS.find(
        (item) => item.id === botId
      );

    if (
      !bot ||
      bot.status !== "available"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This bot is not currently available for deployment.",
        },
        { status: 400 }
      );
    }

    const repository =
      getBotRepository(bot);

    if (!repository) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This bot is available in the catalogue but its Railway source repository has not been configured yet.",
        },
        { status: 503 }
      );
    }

    db =
      await getDatabase();

    const users =
      db.collection<{
        _id: string;
        balanceGhs?: number;
      }>("users");

    const wallet =
      await users.findOne(
        { _id: user.id },
        {
          projection: {
            balanceGhs: 1,
          },
        }
      );

    if (
      Number(
        wallet?.balanceGhs ?? 0
      ) < BOT_PRICE_GHS
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Insufficient SCANTY HOST balance. You need GHS 10.00 to deploy a bot.",
        },
        { status: 402 }
      );
    }

    deploymentId =
      randomUUID();

    const createdAt =
      new Date();

    const expiresAt =
      new Date(
        createdAt.getTime() +
          DEPLOYMENT_DAYS *
            24 *
            60 *
            60 *
            1000
      );

    const serviceName =
      createSafeName(
        projectName,
        deploymentId
      );

    await db
      .collection("bots")
      .insertOne({
        deploymentId,
        userId: user.id,
        botId: bot.id,
        name: projectName,
        type: bot.name,

        status:
          "provisioning",

        provider:
          "railway",

        providerProjectId:
          null,

        providerEnvironmentId:
          null,

        serviceId:
          null,

        providerDeploymentId:
          null,

        appName:
          serviceName,

        templateId:
          bot.id,

        repository,

        branch:
          bot.branch ||
          "main",

        priceGhs:
          BOT_PRICE_GHS,

        chargedGhs:
          0,

        paymentStatus:
          "pending",

        days:
          DEPLOYMENT_DAYS,

        createdAt,
        expiresAt,
        updatedAt:
          createdAt,
      });

    try {
      const project =
        await createRailwayProject(
          `SCANTY-${serviceName}`
        );

      const railwayProject =
        await getRailwayProject(
          project.id
        );

      const environment =
        railwayProject
          .environments
          .edges
          .find(
            (item) =>
              item.node.name ===
              "production"
          )?.node ||
        railwayProject
          .environments
          .edges[0]
          ?.node;

      if (!environment) {
        throw new Error(
          "Railway production environment was not created."
        );
      }

      const service =
        await createRailwayService(
          project.id,
          serviceName,
          repository
        );

      await connectRailwayService(
        service.id,
        repository,
        bot.branch ||
          "main"
      );

      await updateRailwayService(
        service.id,
        environment.id,
        {
          startCommand:
            bot.startCommand,
          buildCommand:
            bot.buildCommand,
        }
      );

      const variables: Record<
        string,
        string
      > = {
        [bot.sessionEnvVar ||
          "SESSION_ID"]:
          sessionId.trim(),

        ...(bot.railwayEnvVars ||
          {}),
      };

      await setRailwayVariables(
        project.id,
        environment.id,
        service.id,
        variables
      );

      await commitRailwayChanges(
        environment.id
      );

      const deployment =
        await deployRailwayService(
          service.id,
          environment.id
        );

      let url:
        | string
        | undefined;

      try {
        url =
          await createRailwayDomain(
            service.id,
            environment.id
          );
      } catch (domainError) {
        console.warn(
          "Railway domain creation was not immediately available:",
          domainError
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
                "building",

              provider:
                "railway",

              providerProjectId:
                project.id,

              providerEnvironmentId:
                environment.id,

              serviceId:
                service.id,

              providerDeploymentId:
                String(
                  deployment
                ),

              appName:
                serviceName,

              url:
                url ||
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
          service.id,
        providerProjectId:
          project.id,
        providerEnvironmentId:
          environment.id,
        appName:
          serviceName,
        status:
          "building",
        paymentStatus:
          "pending",
        chargedGhs:
          0,
        chargePending:
          true,
        days:
          DEPLOYMENT_DAYS,
        expiresAt:
          expiresAt.toISOString(),
        url:
          url || null,
      });
    } catch (error) {
      console.error(
        "Railway deployment error:",
        error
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
                "failed",

              paymentStatus:
                "not_charged",

              chargedGhs:
                0,

              deploymentError:
                error instanceof Error
                  ? error.message
                  : "Railway deployment failed.",

              updatedAt:
                new Date(),
            },
          }
        );

      return NextResponse.json(
        {
          success: false,
          deploymentId,
          status:
            "failed",
          chargedGhs:
            0,
          error:
            "The bot deployment failed. Your wallet was not charged.",
        },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error(
      "Deployment request error:",
      error
    );

    if (
      db &&
      deploymentId &&
      userId
    ) {
      try {
        await db
          .collection("bots")
          .updateOne(
            {
              deploymentId,
              userId,
            },
            {
              $set: {
                status:
                  "deployment_unknown",

                paymentStatus:
                  "not_charged",

                chargedGhs:
                  0,

                updatedAt:
                  new Date(),
              },
            }
          );
      } catch {}
    }

    return NextResponse.json(
      {
        success: false,
        deploymentId:
          deploymentId ??
          null,
        chargedGhs:
          0,
        error:
          "Unable to confirm the deployment request. Your wallet was not charged.",
      },
      { status: 500 }
    );
  }
}
