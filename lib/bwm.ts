
const BWM_API_BASE =
  process.env.BWM_API_URL || "https://pro.bwmxmd.co.ke/api/v1";

type BwmResponse<T = unknown> = {
  success: boolean;
  data: T;
  balance_after?: number;
  charged_xd?: number;
  chargedXd?: number;
  message?: string;
  error?: string;
  errors?: unknown;
  [key: string]: unknown;
};

export type BwmBalance = {
  username?: string;
  wallet_balance_xd?: number;
  referral_balance_xd?: number;
  currency?: string;
  local_currency?: string;
  local_country?: string;
  local_symbol?: string;
  wallet_balance_local?: number;
  referral_balance_local?: number;
  api_usage?: {
    total_requests?: number;
    last_used_at?: string | null;
  };
};

export type BwmPricing = {
  [key: string]: unknown;
};

export type BwmTemplate = {
  id?: string;
  template_id?: string;
  name?: string;
  description?: string;
  [key: string]: unknown;
};

export type BwmDeployment = {
  id?: string | number;
  app_name?: string;
  status?: string;
  template_id?: string;
  expires_at?: string;
  [key: string]: unknown;
};

export type BwmDeployInput = {
  app_name: string;
  session_id: string;
  days: number;
  custom_name?: string;
  template_id?: string;
};

export type BwmRecoverInput = {
  recovery_app_name: string;
  session_id: string;
  template_id?: string;
  env_vars?: Record<string, string>;
};

export type BwmEnvironmentVariables = {
  env_vars?: Record<string, string>;
  [key: string]: unknown;
};

function getApiKey(): string {
  const key = process.env.BWM_API_KEY;

  if (!key) {
    throw new Error("Deployment service is not configured.");
  }

  return key;
}

function extractProviderError(
  value: unknown
): string | undefined {
  if (typeof value === "string") {
    return value.slice(0, 800);
  }

  if (!value || typeof value !== "object") {
    return undefined;
  }

  const data = value as Record<string, unknown>;

  for (const key of [
    "message",
    "error",
    "detail",
    "description",
    "errors",
  ]) {
    const item = data[key];

    if (typeof item === "string" && item.trim()) {
      return item.slice(0, 800);
    }

    if (item && typeof item === "object") {
      try {
        return JSON.stringify(item).slice(0, 800);
      } catch {
        // Continue checking other fields.
      }
    }
  }

  return undefined;
}

async function bwmRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const apiKey = getApiKey();

  let response: Response;

  try {
    response = await fetch(`${BWM_API_BASE}${path}`, {
      ...options,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    console.error("BWM connection error:", error);

    throw new Error(
      "Deployment service is temporarily unreachable. Check deployment status before retrying."
    );
  }

  const responseText = await response.text();

  let result: BwmResponse<T> | null = null;

  try {
    result = responseText
      ? (JSON.parse(responseText) as BwmResponse<T>)
      : null;
  } catch {
    result = null;
  }

  if (!response.ok || result?.success === false) {
    const providerMessage = extractProviderError(result);

    const fallbackMessage =
      responseText &&
      !responseText.trim().startsWith("<")
        ? responseText.slice(0, 500)
        : "";

    const detail =
      providerMessage ||
      fallbackMessage ||
      `HTTP ${response.status}`;

    // Never log the API key or request payload/session ID.
    console.error("BWM API rejected request:", {
      path,
      status: response.status,
      details: detail,
    });

    throw new Error(
      detail || `Hosting provider rejected the request (HTTP ${response.status}).`
    );
  }

  if (!result) {
    console.error("BWM returned an invalid response:", {
      path,
      status: response.status,
      contentType: response.headers.get("content-type"),
    });

    throw new Error(
      "The hosting service returned an invalid response."
    );
  }

  return result as T;
}

function validateBotId(id: string): string {
  const value = String(id ?? "").trim();

  if (!value || value.length > 200) {
    throw new Error("A valid deployment ID is required.");
  }

  return encodeURIComponent(value);
}

/**
 * Account information.
 */
export async function getBwmBalance(currency = "GHS") {
  const query = new URLSearchParams({ currency });

  return bwmRequest<BwmResponse<BwmBalance>>(
    `/account/balance?${query.toString()}`
  );
}

export async function getBwmOrders() {
  return bwmRequest<BwmResponse<unknown[]>>(
    "/account/orders"
  );
}

/**
 * Read-only catalogue.
 */
export async function getBwmPricing(currency = "GHS") {
  const query = new URLSearchParams({ currency });

  return bwmRequest<BwmResponse<BwmPricing[]>>(
    `/bots/pricing?${query.toString()}`
  );
}

export async function getBwmTemplates() {
  return bwmRequest<BwmResponse<BwmTemplate[]>>(
    "/bots/templates"
  );
}

/**
 * Deploy a bot.
 * Do not automatically retry an uncertain request.
 */
export async function deployBwmBot(
  input: BwmDeployInput
) {
  const appName = input.app_name.trim().toLowerCase();
  const sessionId = input.session_id.trim();

  if (!/^[a-z0-9-]{3,40}$/.test(appName)) {
    throw new Error(
      "App name must contain 3–40 lowercase letters, numbers or hyphens."
    );
  }

  if (!sessionId || sessionId.length > 20000) {
    throw new Error(
      "A valid WhatsApp session ID is required."
    );
  }

  if (!Number.isInteger(input.days) || input.days <= 0) {
    throw new Error(
      "A valid hosting duration is required."
    );
  }

  if (
    input.template_id !== undefined &&
    !input.template_id.trim()
  ) {
    throw new Error("Invalid deployment template.");
  }

  const payload: Record<string, unknown> = {
    app_name: appName,
    session_id: sessionId,
    days: input.days,
  };

  if (input.custom_name?.trim()) {
    payload.custom_name = input.custom_name.trim();
  }

  if (input.template_id?.trim()) {
    payload.template_id = input.template_id.trim();
  }

  return bwmRequest<BwmResponse<BwmDeployment>>(
    "/bots/deploy",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

/**
 * Recover an existing deployment.
 */
export async function recoverBwmBot(
  input: BwmRecoverInput
) {
  const recoveryAppName =
    input.recovery_app_name.trim();

  const sessionId = input.session_id.trim();

  if (!recoveryAppName || recoveryAppName.length > 200) {
    throw new Error(
      "A valid recovery app name is required."
    );
  }

  if (!sessionId || sessionId.length > 20000) {
    throw new Error(
      "A valid WhatsApp session ID is required."
    );
  }

  return bwmRequest<BwmResponse<BwmDeployment>>(
    "/bots/recover",
    {
      method: "POST",
      body: JSON.stringify({
        recovery_app_name: recoveryAppName,
        session_id: sessionId,
        ...(input.template_id
          ? { template_id: input.template_id }
          : {}),
        ...(input.env_vars
          ? { env_vars: input.env_vars }
          : {}),
      }),
    }
  );
}

/**
 * List deployments.
 */
export async function getBwmBots() {
  return bwmRequest<BwmResponse<BwmDeployment[]>>(
    "/bots"
  );
}

/**
 * Get one deployment.
 */
export async function getBwmBot(id: string) {
  return bwmRequest<BwmResponse<BwmDeployment>>(
    `/bots/${validateBotId(id)}`
  );
}

/**
 * Start a deployment.
 */
export async function startBwmBot(id: string) {
  return bwmRequest<BwmResponse<BwmDeployment>>(
    `/bots/${validateBotId(id)}/start`,
    { method: "POST" }
  );
}

/**
 * Stop a deployment.
 */
export async function stopBwmBot(id: string) {
  return bwmRequest<BwmResponse<BwmDeployment>>(
    `/bots/${validateBotId(id)}/stop`,
    { method: "POST" }
  );
}

/**
 * Restart a deployment.
 */
export async function restartBwmBot(id: string) {
  return bwmRequest<BwmResponse<BwmDeployment>>(
    `/bots/${validateBotId(id)}/restart`,
    { method: "POST" }
  );
}

/**
 * Read deployment logs.
 */
export async function getBwmBotLogs(
  id: string,
  lines = 100,
  type: "app" | "build" = "app"
) {
  const safeLines = Math.min(
    500,
    Math.max(1, Math.floor(Number(lines) || 100))
  );

  const query = new URLSearchParams({
    lines: String(safeLines),
    type,
  });

  return bwmRequest<BwmResponse<unknown>>(
    `/bots/${validateBotId(id)}/logs?${query.toString()}`
  );
}

/**
 * Read deployment environment variables.
 */
export async function getBwmBotVars(id: string) {
  return bwmRequest<
    BwmResponse<BwmEnvironmentVariables>
  >(
    `/bots/${validateBotId(id)}/vars`
  );
}

/**
 * Update deployment environment variables.
 */
export async function updateBwmBotVars(
  id: string,
  envVars: Record<string, string>,
  triggerRebuild = false
) {
  if (
    !envVars ||
    typeof envVars !== "object" ||
    Array.isArray(envVars)
  ) {
    throw new Error(
      "Valid environment variables are required."
    );
  }

  return bwmRequest<BwmResponse<unknown>>(
    `/bots/${validateBotId(id)}/vars`,
    {
      method: "PUT",
      body: JSON.stringify({
        env_vars: envVars,
        trigger_rebuild: triggerRebuild,
      }),
    }
  );
}

/**
 * Extend hosting duration.
 */
export async function extendBwmBot(
  id: string,
  days: number
) {
  if (!Number.isInteger(days) || days <= 0) {
    throw new Error(
      "A valid extension duration is required."
    );
  }

  return bwmRequest<BwmResponse<BwmDeployment>>(
    `/bots/${validateBotId(id)}/extend`,
    {
      method: "POST",
      body: JSON.stringify({ days }),
    }
  );
}

/**
 * Delete a deployment.
 */
export async function deleteBwmBot(id: string) {
  return bwmRequest<BwmResponse<unknown>>(
    `/bots/${validateBotId(id)}`,
    { method: "DELETE" }
  );
}
