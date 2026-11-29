
const API_BASE = "https://api.northflank.com/v1";

export function getProjectPath(suffix = "") {
  const projectId = process.env.NORTHFLANK_PROJECT_ID;
  const teamId = process.env.NORTHFLANK_TEAM_ID;

  if (!projectId) {
    throw new Error("NORTHFLANK_PROJECT_ID is missing");
  }

  const prefix = teamId
    ? `/teams/${encodeURIComponent(teamId)}/projects`
    : "/projects";

  return `${prefix}/${encodeURIComponent(projectId)}${suffix}`;
}

export async function northflankRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = process.env.NORTHFLANK_API_TOKEN;

  if (!token) {
    throw new Error("NORTHFLANK_API_TOKEN is missing");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers
    }
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message || `Northflank API error: ${response.status}`
    );
  }

  return result as T;
}

export function isNorthflankConfigured() {
  return Boolean(
    process.env.NORTHFLANK_API_TOKEN &&
    process.env.NORTHFLANK_PROJECT_ID
  );
}
