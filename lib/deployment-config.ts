import type { Bot } from "./bots";

// One set of rules for the dashboard, the developer API and variable management.

export class DeploymentConfigError extends Error {}
export class BotMaintenanceError extends Error {}

export function isBotDeployable(bot: Bot | undefined): boolean {
  return Boolean(bot && bot.status === "available" && bot.repository);
}

// SCANTY MD is not ready: while it is in maintenance, customers do not see it.
export function isListedForCustomers(bot: Bot): boolean {
  return bot.id !== "scanty-md" || bot.status === "available";
}

export function maintenanceMessage(bot: Bot): string {
  return `${bot.name} is under maintenance and cannot be deployed yet.`;
}

// Values supplied by SCANTY HOST. Customers must never see or edit them.
const HOST_MANAGED_ENV: Record<string, string[]> = {
  "keith-md": ["MONGODB_URI", "MONGODB_DB"],
  "scanty-md": ["MONGO_URI", "MONGO_DB_NAME", "MONGO_SESSION_ID"],
};

type Env = Record<string, string | undefined>;

function hostEnv(botId: string, sessionId: string, env: Env): Record<string, string> {
  if (botId === "scanty-md") {
    if (!/^SCANTY-MD~[A-Za-z0-9_-]{40,}$/.test(sessionId)) {
      throw new DeploymentConfigError(
        "Invalid SCANTY MD Session ID. Generate a new one from the pairing site.",
      );
    }
    const uri = env.MONGO_URI?.trim();
    if (!uri) {
      throw new DeploymentConfigError("SCANTY MD is under maintenance. Please try again later.");
    }
    return {
      MONGO_URI: uri,
      MONGO_DB_NAME: env.MONGO_DB_NAME?.trim() || "scanty_md_bot",
      MONGO_SESSION_ID: sessionId,
    };
  }

  if (botId === "keith-md") {
    const uri = env.MONGODB_URI?.trim();
    if (!uri) {
      throw new DeploymentConfigError(
        "SCANTY HOST MONGODB_URI is not configured for KEITH deployment.",
      );
    }
    const database = env.MONGODB_DB?.trim();
    return { MONGODB_URI: uri, ...(database ? { MONGODB_DB: database } : {}) };
  }

  return {};
}

export function buildDeploymentExtraEnv(
  bot: Bot,
  sessionId: string,
  env: Env = process.env,
): Record<string, string> {
  return { ...(bot.extraEnvVars || {}), ...hostEnv(bot.id, sessionId, env) };
}

export function hideHostEnv<T extends { key: string }>(botId: string, envVars: T[]): T[] {
  const hidden = HOST_MANAGED_ENV[botId] || [];
  return envVars.filter((item) => !hidden.includes(item.key));
}

export function restoreHostEnv(
  botId: string,
  envVars: Array<{ key: string; value: string }>,
  sessionKey: string,
  env: Env = process.env,
) {
  if (!HOST_MANAGED_ENV[botId]) return envVars;
  const session = envVars.find((item) => item.key === sessionKey)?.value.trim() || "";
  return [
    ...hideHostEnv(botId, envVars),
    ...Object.entries(hostEnv(botId, session, env)).map(([key, value]) => ({ key, value })),
  ];
}
