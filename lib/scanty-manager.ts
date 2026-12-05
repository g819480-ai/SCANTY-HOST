type ManagerProvider = "render" | "northflank" | "aic";

type ManagerResponse = Record<string, any>;

function managerConfig(provider: ManagerProvider) {
  const suffix = provider.toUpperCase();
  const legacy = provider === "render";

  const url = process.env[`SCANTY_MANAGER_${suffix}_URL`]?.trim()
    || (legacy ? process.env.SCANTY_MANAGER_URL?.trim() : "");

  const apiKey = process.env[`SCANTY_MANAGER_${suffix}_API_KEY`]?.trim()
    || (legacy ? process.env.SCANTY_MANAGER_API_KEY?.trim() : "");

  return {
    url: url?.replace(/\/+$/, ""),
    apiKey,
  };
}

export async function managerRequest<T extends ManagerResponse = ManagerResponse>(
  endpoint: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    body?: Record<string, unknown>;
  } = {},
  provider: ManagerProvider = "render"
): Promise<T> {
  const config = managerConfig(provider);

  if (!config.url || !config.apiKey) {
    throw new Error(`SCANTY HOST manager configuration is missing.`);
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

export async function selectManagerProvider(db: any): Promise<ManagerProvider> {
  const providers: ManagerProvider[] = ["render", "northflank", "aic"];

  const defaults: Record<ManagerProvider, number> = {
    render: 8,
    northflank: 8,
    aic: 1,
  };

  const activeStatuses = [
    "provisioning",
    "building",
    "ready",
    "running",
    "online",
    "deployment_unknown",
  ];

  const candidates = await Promise.all(
    providers.map(async (provider) => {
      const config = managerConfig(provider);
      if (!config.url || !config.apiKey) return null;
      if (provider === "aic" && !config.url.startsWith("https://")) return null;

      try {
        const response = await fetch(`${config.url}/health`, {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) return null;

        const health = await response.json().catch(() => ({}));
        if (health?.success !== true || health?.status !== "online") {
          return null;
        }

        const maxEnv = Number(
          process.env[`SCANTY_MANAGER_${provider.toUpperCase()}_MAX_ACTIVE`]
        );
        const maxActive =
          Number.isFinite(maxEnv) && maxEnv > 0
            ? Math.floor(maxEnv)
            : defaults[provider];

        const ownershipFilter: any[] = [
          { managerProvider: provider },
        ];

        if (provider === "render") {
          ownershipFilter.push({ managerProvider: { $exists: false } });
        }

        const active = await db.collection("bots").countDocuments({
          provider: "scanty-manager",
          status: { $in: activeStatuses },
          $or: ownershipFilter,
        });

        if (active >= maxActive) return null;

        return {
          provider,
          load: active / maxActive,
          active,
        };
      } catch {
        return null;
      }
    })
  );

  const available = candidates
    .filter(Boolean)
    .sort((a: any, b: any) =>
      a.load - b.load ||
      providers.indexOf(a.provider) - providers.indexOf(b.provider)
    );

  if (!available.length) {
    throw new Error(
      "No SCANTY HOST deployment manager is currently available."
    );
  }

  return (available[0] as any).provider;
}

export function isManagerConfigured(): boolean {
  return (["render", "northflank", "aic"] as ManagerProvider[])
    .some((provider) => {
      const config = managerConfig(provider);
      return Boolean(config.url && config.apiKey);
    });
}
