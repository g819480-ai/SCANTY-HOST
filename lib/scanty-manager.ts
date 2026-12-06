type ManagerProvider = "render" | "aic";

type ManagerResponse = Record<string, any>;

function managerConfig(provider: ManagerProvider) {
  const suffix = provider.toUpperCase();
  const legacy = provider === "render";

  const url =
    process.env[`SCANTY_MANAGER_${suffix}_URL`]?.trim() ||
    (legacy ? process.env.SCANTY_MANAGER_URL?.trim() : "");

  const apiKey =
    process.env[`SCANTY_MANAGER_${suffix}_API_KEY`]?.trim() ||
    (legacy ? process.env.SCANTY_MANAGER_API_KEY?.trim() : "");

  return {
    url: url?.replace(/\/+$/, ""),
    apiKey,
  };
}

export async function managerRequest<
  T extends ManagerResponse = ManagerResponse
>(
  endpoint: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    body?: Record<string, unknown>;
  } = {},
  provider: ManagerProvider = "render"
): Promise<T> {
  if (provider === "aic") {
    throw new Error(
      "AIC manager is private. Requests must go through the worker queue."
    );
  }

  const config = managerConfig(provider);

  if (!config.url || !config.apiKey) {
    throw new Error("SCANTY HOST manager configuration is missing.");
  }

  const response = await fetch(`${config.url}${endpoint}`, {
    method: options.method || "GET",
    headers: {
      "x-manager-key": config.apiKey,
      ...(options.body ? { "content-type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || payload?.success === false) {
    throw new Error(
      typeof payload?.error === "string"
        ? payload.error
        : `Manager request failed (${response.status}).`
    );
  }

  return payload as T;
}
