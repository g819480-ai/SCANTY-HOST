
const ENZONIC_API =
  process.env.ENZONIC_API_URL ||
  "https://panel.enzonic.com/api/cloud/v1";

type EnzonicProject = {
  id?: string;
  project_id?: string;
  name?: string;
  status?: string;
  url?: string;
  [key: string]: unknown;
};

type EnzonicDeployment = {
  id?: string;
  deployment_id?: string;
  status?: string;
  state?: string;
  url?: string;
  [key: string]: unknown;
};

async function enzonicRequest<T>(
  path: string,
  options: RequestInit = {},
  idempotencyKey?: string
): Promise<T> {
  const token = process.env.ENZONIC_TOKEN;

  if (!token) {
    throw new Error("ENZONIC_TOKEN is missing from environment variables.");
  }

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Content-Type", "application/json");

  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }

  const response = await fetch(`${ENZONIC_API}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const responseText = await response.text();

  let data: unknown = {};

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    data = { raw: responseText };
  }

  if (!response.ok) {
    throw new Error(
      `Enzonic API ${response.status}: ${JSON.stringify(data)}`
    );
  }

  return data as T;
}

export async function importEnzonicProject(
  payload: Record<string, unknown>,
  idempotencyKey: string
) {
  return enzonicRequest<EnzonicProject>(
    "/projects/import",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    idempotencyKey
  );
}

export async function createEnzonicProject(
  payload: Record<string, unknown>,
  idempotencyKey: string
) {
  return enzonicRequest<EnzonicProject>(
    "/projects",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    idempotencyKey
  );
}

export async function getEnzonicProject(projectId: string) {
  return enzonicRequest<EnzonicProject>(
    `/projects/${encodeURIComponent(projectId)}`
  );
}

export async function getEnzonicDeployment(deploymentId: string) {
  return enzonicRequest<EnzonicDeployment>(
    `/deployments/${encodeURIComponent(deploymentId)}`
  );
}

export async function getEnzonicDeployments(projectId: string) {
  return enzonicRequest<EnzonicDeployment[]>(
    `/projects/${encodeURIComponent(projectId)}/deployments`
  );
}

export async function deleteEnzonicProject(projectId: string) {
  return enzonicRequest<Record<string, unknown>>(
    `/projects/${encodeURIComponent(projectId)}`,
    {
      method: "DELETE",
    }
  );
}
