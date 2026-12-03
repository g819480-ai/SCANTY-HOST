
// lib/render.ts

const RENDER_API_URL = "https://api.render.com/v1";

function getRenderApiKey(): string {
  const key = process.env.RENDER_API_KEY?.trim();

  if (!key) {
    throw new Error("RENDER_API_KEY is not configured.");
  }

  return key;
}

function getRenderOwnerId(): string {
  const ownerId = process.env.RENDER_OWNER_ID?.trim();

  if (!ownerId) {
    throw new Error("RENDER_OWNER_ID is not configured.");
  }

  return ownerId;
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

  const responseText = await response.text();
  let data: any = null;

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = responseText;
    }
  }

  if (!response.ok) {
    const message =
      data &&
      typeof data === "object" &&
      typeof data.message === "string"
        ? data.message
        : typeof data === "string"
          ? data
          : `Render API request failed (${response.status}).`;

    throw new Error(message);
  }

  return data as T;
}

function asObject(value: unknown): Record<string, any> {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    return value as Record<string, any>;
  }

  return {};
}

function unwrapService(value: unknown): RenderService {
  const root = asObject(value);
  const service = asObject(root.service);

  return (
    Object.keys(service).length > 0
      ? service
      : root
  ) as RenderService;
}

function unwrapDeployment(value: unknown): RenderDeployment {
  const root = asObject(value);
  const deployment = asObject(root.deploy);

  return (
    Object.keys(deployment).length > 0
      ? deployment
      : root
  ) as RenderDeployment;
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
  ownerId?: string;
  dashboardUrl?: string;
  url?: string;
  serviceDetails?: {
    url?: string;
    env?: string;
    plan?: string;
    region?: string;
  };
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

function getServiceUrl(
  service: RenderService
): string | null {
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

  const [githubOwner, githubRepo] =
    repoFullName.split("/");

  if (!githubOwner || !githubRepo) {
    throw new Error(
      "Invalid GitHub repository. Expected owner/repository."
    );
  }

  const body = {
    type: "web_service",
    name,
    ownerId: getRenderOwnerId(),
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
    envVars: envVars.map(({ key, value }) => ({
      key,
      value,
    })),
  };

  const response = await renderRequest<unknown>(
    "/services",
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );

  const service = unwrapService(response);

  if (!service.id) {
    throw new Error(
      "Render response did not contain a service ID."
    );
  }

  return service;
}

/**
 * Update environment variables on a Render service.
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
        envVars.map(({ key, value }) => ({
          key,
          value,
        }))
      ),
    }
  );
}

/**
 * Trigger a deployment manually.
 */
export async function triggerRenderDeployment(
  serviceId: string
): Promise<RenderDeployment> {
  const response = await renderRequest<unknown>(
    `/services/${encodeURIComponent(serviceId)}/deploys`,
    {
      method: "POST",
      body: JSON.stringify({
        clearCache: "do_not_clear",
      }),
    }
  );

  return unwrapDeployment(response);
}

/**
 * Get the latest deployment for a Render service.
 */
export async function getLatestRenderDeployment(
  serviceId: string
): Promise<RenderDeployment | null> {
  const response = await renderRequest<unknown>(
    `/services/${encodeURIComponent(serviceId)}/deploys?limit=1`,
    { method: "GET" }
  );

  if (Array.isArray(response)) {
    if (!response.length) return null;
    return unwrapDeployment(response[0]);
  }

  const root = asObject(response);

  const deployments = Array.isArray(root.deployments)
    ? root.deployments
    : [];

  if (!deployments.length) return null;

  return unwrapDeployment(deployments[0]);
}

/**
 * Retrieve one Render deployment.
 */
export async function getRenderDeployment(
  deploymentId: string
): Promise<RenderDeployment> {
  const response = await renderRequest<unknown>(
    `/deploys/${encodeURIComponent(deploymentId)}`,
    { method: "GET" }
  );

  return unwrapDeployment(response);
}

/**
 * Retrieve one Render service.
 */
export async function getRenderService(
  serviceId: string
): Promise<RenderService> {
  const response = await renderRequest<unknown>(
    `/services/${encodeURIComponent(serviceId)}`,
    { method: "GET" }
  );

  return unwrapService(response);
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
 * Normalize Render deployment statuses.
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
 * Create the Render service.
 *
 * Render starts the initial deployment when the service
 * is created, so this function does not trigger a second one.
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
      "Render created a response without a service ID."
    );
  }

  const latestDeployment =
    await getLatestRenderDeployment(serviceId).catch(
      () => null
    );

  const deploymentId =
    typeof latestDeployment?.id === "string"
      ? latestDeployment.id
      : null;

  return {
    service,
    serviceId,
    deployment: latestDeployment,
    deploymentId,
    url: getServiceUrl(service),
  };
}

/**
 * Delete a Render service.
 */
export async function deleteRenderService(
  serviceId: string
): Promise<void> {
  await renderRequest(
    `/services/${encodeURIComponent(serviceId)}`,
    { method: "DELETE" }
  );
}
