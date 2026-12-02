// lib/render.ts

const RENDER_API_URL = "https://api.render.com/v1";

function getRenderApiKey(): string {
  const key = process.env.RENDER_API_KEY?.trim();

  if (!key) {
    throw new Error("RENDER_API_KEY is not configured.");
  }

  return key;
}

function renderHeaders() {
  return {
    Authorization: `Bearer ${getRenderApiKey()}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function renderRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${RENDER_API_URL}${path}`, {
    ...options,
    headers: {
      ...renderHeaders(),
      ...(options.headers || {}),
    },
    cache: "no-store",
  });

  const text = await response.text();

  let data: unknown = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof (data as { message?: unknown }).message === "string"
        ? String((data as { message: string }).message)
        : typeof data === "string"
          ? data
          : `Render API request failed with status ${response.status}.`;

    throw new Error(message);
  }

  return data as T;
}

export type RenderEnvironmentVariable = {
  key: string;
  value: string;
};

export type CreateRenderServiceOptions = {
  name: string;
  repoFullName: string;
  branch?: string;

  buildCommand?: string;
  startCommand?: string;

  envVars?: RenderEnvironmentVariable[];

  autoDeploy?: boolean;
  plan?: string;
  region?: string;
};

export type RenderService = {
  id?: string;
  name?: string;
  slug?: string;
  serviceDetails?: {
    url?: string;
    env?: string;
    plan?: string;
    region?: string;
  };
  url?: string;
  dashboardUrl?: string;
};

export type RenderDeployment = {
  id?: string;
  status?: string;
  commit?: {
    id?: string;
    message?: string;
  };
  finishedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

function getServiceUrl(service: RenderService): string | null {
  if (typeof service.url === "string" && service.url) {
    return service.url;
  }

  const details = service.serviceDetails;

  if (
    details &&
    typeof details.url === "string" &&
    details.url
  ) {
    return details.url;
  }

  return null;
}

/**
 * Create a Render Web Service.
 *
 * The GitHub repository remains hidden from the customer.
 * SCANTY HOST sends it directly to Render.
 */
export async function createRenderService(
  options: CreateRenderServiceOptions
): Promise<RenderService> {
  const {
    name,
    repoFullName,
    branch = "main",
    buildCommand = "npm install",
    startCommand = "npm start",
    envVars = [],
    autoDeploy = true,
    plan = "free",
    region = "oregon",
  } = options;

  const githubOwner = repoFullName.split("/")[0];
  const githubRepo = repoFullName.split("/")[1];

  if (!githubOwner || !githubRepo) {
    throw new Error(
      "Invalid GitHub repository. Expected owner/repository."
    );
  }

  const body = {
    type: "web_service",

    name,

    repo: `https://github.com/${githubOwner}/${githubRepo}`,

    branch,

    autoDeployTrigger: autoDeploy ? "commit" : "off",

    serviceDetails: {
      env: "node",
      plan,
      region,
      buildCommand,
      startCommand,
    },

    envVars: envVars.map((item) => ({
      key: item.key,
      value: item.value,
    })),
  };

  return renderRequest<RenderService>("/services", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * Add or update environment variables on an existing Render service.
 */
export async function updateRenderEnvironment(
  serviceId: string,
  envVars: RenderEnvironmentVariable[]
): Promise<void> {
  await renderRequest(
    `/services/${encodeURIComponent(serviceId)}/env-vars`,
    {
      method: "PUT",
      body: JSON.stringify(
        envVars.map((item) => ({
          key: item.key,
          value: item.value,
        }))
      ),
    }
  );
}

/**
 * Trigger a new Render deployment.
 */
export async function triggerRenderDeployment(
  serviceId: string
): Promise<RenderDeployment> {
  return renderRequest<RenderDeployment>(
    `/services/${encodeURIComponent(serviceId)}/deploys`,
    {
      method: "POST",
      body: JSON.stringify({
        clearCache: "do_not_clear",
      }),
    }
  );
}

/**
 * Get the latest deployment for a Render service.
 */
export async function getLatestRenderDeployment(
  serviceId: string
): Promise<RenderDeployment | null> {
  const deployments = await renderRequest<
    Array<RenderDeployment> | {
      deployments?: RenderDeployment[];
    }
  >(
    `/services/${encodeURIComponent(serviceId)}/deploys?limit=1`,
    {
      method: "GET",
    }
  );

  if (Array.isArray(deployments)) {
    return deployments[0] ?? null;
  }

  return deployments.deployments?.[0] ?? null;
}

/**
 * Get one specific Render deployment.
 */
export async function getRenderDeployment(
  deploymentId: string
): Promise<RenderDeployment> {
  return renderRequest<RenderDeployment>(
    `/deploys/${encodeURIComponent(deploymentId)}`,
    {
      method: "GET",
    }
  );
}

/**
 * Get Render service information.
 */
export async function getRenderService(
  serviceId: string
): Promise<RenderService> {
  return renderRequest<RenderService>(
    `/services/${encodeURIComponent(serviceId)}`,
    {
      method: "GET",
    }
  );
}

/**
 * Get the public URL of a Render service.
 */
export async function getRenderServiceUrl(
  serviceId: string
): Promise<string | null> {
  const service = await getRenderService(serviceId);

  return getServiceUrl(service);
}

/**
 * Normalize Render deployment statuses into the statuses
 * used by SCANTY HOST.
 */
export function normalizeRenderDeploymentStatus(
  value: unknown
): "building" | "ready" | "failed" | "stopped" {
  const status = String(value ?? "").toLowerCase();

  if (
    [
      "live",
      "ready",
      "running",
      "success",
      "succeeded",
      "successful",
    ].some((item) => status.includes(item))
  ) {
    return "ready";
  }

  if (
    [
      "failed",
      "failure",
      "canceled",
      "cancelled",
      "error",
    ].some((item) => status.includes(item))
  ) {
    return "failed";
  }

  if (
    [
      "stopped",
      "suspended",
    ].some((item) => status.includes(item))
  ) {
    return "stopped";
  }

  return "building";
}

/**
 * Convenience helper:
 * create the Render service and return the important IDs.
 */
export async function deployToRender(
  options: CreateRenderServiceOptions
) {
  const service = await createRenderService(options);

  const serviceId =
    typeof service.id === "string"
      ? service.id
      : null;

  if (!serviceId) {
    throw new Error(
      "Render created the service but did not return a service ID."
    );
  }

  const deployment = await triggerRenderDeployment(
    serviceId
  );

  const deploymentId =
    typeof deployment.id === "string"
      ? deployment.id
      : null;

  const url = getServiceUrl(service);

  return {
    service,
    serviceId,
    deployment,
    deploymentId,
    url,
  };
}

/**
 * Delete a Render service.
 *
 * Kept for future SCANTY HOST stop/delete management.
 */
export async function deleteRenderService(
  serviceId: string
): Promise<void> {
  await renderRequest(
    `/services/${encodeURIComponent(serviceId)}`,
    {
      method: "DELETE",
    }
  );
}
