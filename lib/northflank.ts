const NORTHFLANK_API = "https://api.northflank.com/v1";

function getToken() {
  const token = process.env.NORTHFLANK_API_TOKEN?.trim();

  if (!token) {
    throw new Error("NORTHFLANK_API_TOKEN is not configured");
  }

  return token;
}

function getProjectId() {
  const projectId = process.env.NORTHFLANK_PROJECT_ID?.trim();

  if (!projectId) {
    throw new Error("NORTHFLANK_PROJECT_ID is not configured");
  }

  return projectId;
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

/* ============================================================
   PROJECTS
============================================================ */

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

/* ============================================================
   CREATE SCANTY MD BOT SERVICE
============================================================ */

export type DeployScantyBotInput = {
  serviceName: string;
  sessionId: string;
  botName?: string;
};

export async function createScantyBotService({
  serviceName,
  sessionId,
  botName = "SCANTY MD BOT",
}: DeployScantyBotInput) {
  const projectId = getProjectId();

  const mongoUri = process.env.MONGO_URI?.trim();

  if (!mongoUri) {
    throw new Error(
      "MONGO_URI is not configured on SCANTY HOST"
    );
  }

  const mongoDbName =
    process.env.MONGO_DB_NAME?.trim() ||
    "scanty_md_bot";

  /*
   * Every deployed bot gets its own MongoDB session namespace.
   *
   * SCANTY HOST session:
   *   scanty_xxxxxxxxx
   *
   * Mizuki session:
   *   same value through MONGO_SESSION_ID
   *
   * This prevents different customers from sharing
   * WhatsApp authentication records.
   */

  const payload = {
    name: serviceName,

    description:
      `${botName} - ${sessionId}`,

    billing: {
      deploymentPlan:
        process.env.NORTHFLANK_DEPLOYMENT_PLAN ||
        "nf-compute-10",
    },

    buildSource: "git",

    vcsData: {
      projectUrl:
        "https://github.com/g819480-ai/Mizuki.git",

      projectType: "github",

      projectBranch: "master",
    },

    buildSettings: {
      dockerfile: {
        dockerFilePath: "/Dockerfile",
        dockerWorkDir: "/",
        buildEngine: "buildkit",
        useCache: true,
      },
    },

    runtimeEnvironment: {
      MONGO_URI: mongoUri,
      MONGO_DB_NAME: mongoDbName,
      MONGO_SESSION_ID: sessionId,

      BOT_NAME: botName,
      NODE_ENV: "production",

      /*
       * Keep the bot on public mode unless
       * the customer's selected configuration
       * changes this later.
       */
      WORK_TYPE: "public",
    },
  };

  return northflankRequest(
    `/projects/${encodeURIComponent(projectId)}/services/deployment`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

/* ============================================================
   GET SERVICE
============================================================ */

export async function getNorthflankService(
  serviceId: string
) {
  const projectId = getProjectId();

  return northflankRequest(
    `/projects/${encodeURIComponent(
      projectId
    )}/services/${encodeURIComponent(serviceId)}`
  );
}

/* ============================================================
   DEPLOY / REDEPLOY SERVICE
============================================================ */

export async function deployNorthflankService(
  serviceId: string
) {
  const projectId = getProjectId();

  return northflankRequest(
    `/projects/${encodeURIComponent(
      projectId
    )}/services/${encodeURIComponent(
      serviceId
    )}/deployment`,
    {
      method: "POST",

      body: JSON.stringify({
        external: {
          type: "git",
          projectUrl:
            "https://github.com/g819480-ai/Mizuki.git",
          projectBranch: "master",
        },
      }),
    }
  );
}

/* ============================================================
   SERVICE URL
============================================================ */

export function getNorthflankServiceUrl(
  service: any
) {
  const domains =
    service?.data?.service?.domains ||
    service?.data?.domains ||
    [];

  if (Array.isArray(domains) && domains.length > 0) {
    const domain = domains[0];

    if (typeof domain === "string") {
      return domain.startsWith("http")
        ? domain
        : `https://${domain}`;
    }

    if (domain?.name) {
      return domain.name.startsWith("http")
        ? domain.name
        : `https://${domain.name}`;
    }

    if (domain?.url) {
      return domain.url;
    }
  }

  return null;
}

/* ============================================================
   DELETE SERVICE
============================================================ */

export async function deleteNorthflankService(
  serviceId: string
) {
  const projectId = getProjectId();

  return northflankRequest(
    `/projects/${encodeURIComponent(
      projectId
    )}/services/${encodeURIComponent(
      serviceId
    )}`,
    {
      method: "DELETE",
    }
  );
}
