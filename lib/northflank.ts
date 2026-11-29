const NORTHFLANK_API = "https://api.northflank.com/v1";

function getToken() {
  const token = process.env.NORTHFLANK_API_TOKEN;

  if (!token) {
    throw new Error("NORTHFLANK_API_TOKEN is not configured");
  }

  return token;
}

async function northflankRequest(
  path: string,
  options: RequestInit = {}
) {
  const response = await fetch(`${NORTHFLANK_API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
      ...(options.headers || {}),
    },
    cache: "no-store",
  });

  const text = await response.text();

  let data: unknown;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {
      raw: text,
    };
  }

  if (!response.ok) {
    throw new Error(
      `Northflank API ${response.status}: ${JSON.stringify(data)}`
    );
  }

  return data;
}

export async function listNorthflankProjects() {
  return northflankRequest("/projects");
}

export async function findNorthflankProject(
  projectName = "My Harnesses"
) {
  const result = (await listNorthflankProjects()) as {
    data?: {
      projects?: Array<{
        id: string;
        uid: string;
        name: string;
      }>;
    };
  };

  const projects = result.data?.projects || [];

  const project = projects.find(
    (item) =>
      item.name.trim().toLowerCase() ===
      projectName.trim().toLowerCase()
  );

  if (!project) {
    throw new Error(
      `Northflank project "${projectName}" was not found`
    );
  }

  return project;
}

export async function getNorthflankProject() {
  const configuredProjectId =
    process.env.NORTHFLANK_PROJECT_ID?.trim();

  if (configuredProjectId) {
    return {
      id: configuredProjectId,
      uid: "",
      name: "Configured Project",
    };
  }

  return findNorthflankProject("My Harnesses");
}
