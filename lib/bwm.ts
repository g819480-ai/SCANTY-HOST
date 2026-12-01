
const BWM_API_BASE =
  process.env.BWM_API_URL || "https://pro.bwmxmd.co.ke/api/v1";

type BwmResponse<T = unknown> = {
  success: boolean;
  data: T;
  balance_after?: number;
  charged_xd?: number;
  message?: string;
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

function getApiKey(): string {
  const key = process.env.BWM_API_KEY;

  if (!key) {
    throw new Error("BWM_API_KEY is missing from the server environment.");
  }

  return key;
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
  } catch {
    throw new Error(
      "Could not reach BWM-XMD. Check the API connection before retrying a paid request."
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
    switch (response.status) {
      case 400:
        throw new Error("BWM-XMD rejected the request. Check the submitted details.");
      case 401:
        throw new Error("BWM-XMD API key is invalid or unauthorized.");
      case 402:
        throw new Error("Insufficient BWM-XMD wallet balance.");
      case 403:
        throw new Error("BWM-XMD API access is disabled or the account is blocked.");
      case 404:
        throw new Error("The requested BWM-XMD resource was not found.");
      case 502:
        throw new Error("BWM-XMD upstream service failed. Check deployment status before retrying.");
      default:
        throw new Error(
          `BWM-XMD API request failed (${response.status || "unknown status"}).`
        );
    }
  }

  if (!result) {
    throw new Error("BWM-XMD returned an invalid response.");
  }

  return result as T;
}

/**
 * Get BWM account wallet balance.
 * Read-only endpoint.
 */
export async function getBwmBalance(currency = "GHS") {
  const query = new URLSearchParams({ currency });

  return bwmRequest<BwmResponse<BwmBalance>>(
    `/account/balance?${query.toString()}`
  );
}

/**
 * Get recent BWM API account transactions.
 * Read-only endpoint.
 */
export async function getBwmOrders() {
  return bwmRequest<BwmResponse<unknown[]>>("/account/orders");
}

/**
 * Get live BWM bot hosting prices.
 * Read-only endpoint.
 */
export async function getBwmPricing(currency = "GHS") {
  const query = new URLSearchParams({ currency });

  return bwmRequest<BwmResponse<BwmPricing[]>>(
    `/bots/pricing?${query.toString()}`
  );
}

/**
 * Get available BWM deployment templates.
 * Read-only endpoint.
 */
export async function getBwmTemplates() {
  return bwmRequest<BwmResponse<BwmTemplate[]>>("/bots/templates");
}

/**
 * Deploy a bot through BWM-XMD.
 *
 * This is a paid operation. Do not automatically retry
 * if the request times out or the connection is interrupted.
 */
export async function deployBwmBot(input: BwmDeployInput) {
  const appName = input.app_name.trim().toLowerCase();
  const sessionId = input.session_id.trim();

  if (!/^[a-z0-9-]{3,40}$/.test(appName)) {
    throw new Error(
      "App name must contain 3–40 lowercase letters, numbers or hyphens."
    );
  }

  if (!sessionId || sessionId.length > 20000) {
    throw new Error("A valid WhatsApp session ID is required.");
  }

  if (!Number.isInteger(input.days) || input.days <= 0) {
    throw new Error("A valid BWM hosting duration is required.");
  }

  if (
    input.template_id !== undefined &&
    !input.template_id.trim()
  ) {
    throw new Error("Invalid BWM template ID.");
  }

  const payload: Record<string, unknown> = {
    app_name: appName,
    session_id: sessionId,
    days: input.days,
  };

  if (input.custom_name?.trim()) {
    payload.custom_name = input.custom_name.trim();
  }

  if (input.template_id) {
    payload.template_id = input.template_id.trim();
  }

  return bwmRequest<BwmResponse<BwmDeployment>>("/bots/deploy", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
