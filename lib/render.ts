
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
    Object.keys(service).length > 0 ? service : root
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
  initialDeployId?: string;
  serviceDetails?: {
    url?: string;
    runtime?: string;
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

  const url = service.serviceDetails?.url;

  return typeof url === "string" && url
    ? url
    : null;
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
      runtime: "node",
      envSpecificDetails: {
        buildCommand,
        startCommand,
      },
      plan,
      region,
      numInstances: 1,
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

  const root = asObject(response);
  const service = unwrapService(response);

  if (!service.id) {
    throw new Error(
      "Render response did not contain a service ID."
    );
  }

  return {
    ...service,
    initialDeployId:
      typeof root.deployId === "string"
        ? root.deployId
        : undefined,
  };
}

/**
 * Replace all environment variables on a Render service.
 * IMPORTANT: Render's PUT endpoint replaces the complete list.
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
 * Set or update one environment variable without replacing
 * the service's other variables.
 */
export async function setRenderEnvironmentVariable(
  serviceId: string,
  key: string,
  value: string
): Promise<void> {
  await renderRequest(
    `/services/${encodeURIComponent(serviceId)}/env-vars/${encodeURIComponent(key)}`,
    {
      method: "PUT",
      body: JSON.stringify({ value }),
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

  const deployments = Array.isArray(root.deploys)
    ? root.deploys
    : Array.isArray(root.deployments)
      ? root.deployments
      : [];

  if (!deployments.length) return null;

  return unwrapDeployment(deployments[0]);
}

/**
 * Retrieve one deployment belonging to a service.
 */
export async function getRenderDeployment(
  serviceId: string,
  deploymentId: string
): Promise<RenderDeployment> {
  const response = await renderRequest<unknown>(
    `/services/${encodeURIComponent(serviceId)}/deploys/${encodeURIComponent(deploymentId)}`,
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

  if (status === "live" || status === "succeeded") {
    return "ready";
  }

  if (
    [
      "build_failed",
      "update_failed",
      "failed",
      "failure",
      "canceled",
      "cancelled",
      "error",
    ].includes(status)
  ) {
    return "failed";
  }

  if (
    [
      "stopped",
      "suspended",
      "deactivated",
    ].includes(status)
  ) {
    return "stopped";
  }

  return "building";
}

/**
 * Create a Render service and retrieve its initial deployment.
 */
export async function deployToRender(
  options: CreateRenderServiceOptions
) {
  const service = await createRenderService(options);

  const serviceId = service.id;

  if (!serviceId) {
    throw new Error(
      "Render created a response without a service ID."
    );
  }

  let deployment: RenderDeployment | null = null;

  if (service.initialDeployId) {
    deployment = await getRenderDeployment(
      serviceId,
      service.initialDeployId
    ).catch(() => null);
  }

  if (!deployment) {
    deployment = await getLatestRenderDeployment(
      serviceId
    ).catch(() => null);
  }

  return {
    service,
    serviceId,
    deployment,
    deploymentId: deployment?.id || service.initialDeployId || null,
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

export async function getRenderEnvironmentVariables(
  serviceId: string
): Promise<RenderEnvironmentVariable[]> {
  const response = await renderRequest<unknown>(
    `/services/${encodeURIComponent(serviceId)}/env-vars?limit=100`,
    { method: "GET" }
  );

  if (!Array.isArray(response)) return [];

  return response
    .map((item: any) => item?.envVar)
    .filter(
      (item: any) =>
        item &&
        typeof item.key === "string" &&
        typeof item.value === "string"
    )
    .map((item: any) => ({
      key: item.key,
      value: item.value,
    }));
}

export async function suspendRenderService(
  serviceId: string
): Promise<void> {
  await renderRequest(
    `/services/${encodeURIComponent(serviceId)}/suspend`,
    { method: "POST" }
  );
}

export async function getRenderServiceLogs(
  serviceId: string
): Promise<any[]> {
  const params = new URLSearchParams({
    ownerId: getRenderOwnerId(),
    resource: serviceId,
    direction: "backward",
    limit: "100",
    startTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    endTime: new Date().toISOString(),
  });

  const response = await renderRequest<any>(
    `/logs?${params.toString()}`,
    { method: "GET" }
  );

  return Array.isArray(response?.logs) ? response.logs : [];
}
