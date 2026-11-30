const ENZONIC_API =
  process.env.ENZONIC_API_URL ||
  "https://panel.enzonic.com/api/cloud/v1";

const ENZONIC_TOKEN = process.env.ENZONIC_TOKEN;

if (!ENZONIC_TOKEN) {
  throw new Error("ENZONIC_TOKEN is missing");
}

type EnzonicProject = {
  id?: string;
  project_id?: string;
  name?: string;
  status?: string;
  [key: string]: unknown;
};

async function enzonicRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${ENZONIC_API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ENZONIC_TOKEN}`,
      ...(options.headers || {}),
    },
  });

  const text = await response.text();

  let data: unknown;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    throw new Error(
      `Enzonic API ${response.status}: ${JSON.stringify(data)}`
    );
  }

  return data as T;
}

export async function createEnzonicProject(
  payload: Record<string, unknown>
) {
  return enzonicRequest<EnzonicProject>("/projects", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function importEnzonicProject(
  payload: Record<string, unknown>
) {
  return enzonicRequest<EnzonicProject>("/projects/import", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getEnzonicProject(projectId: string) {
  return enzonicRequest<EnzonicProject>(
    `/projects/${encodeURIComponent(projectId)}`
  );
}

export async function deleteEnzonicProject(projectId: string) {
  return enzonicRequest(
    `/projects/${encodeURIComponent(projectId)}`,
    {
      method: "DELETE",
    }
  );
}
