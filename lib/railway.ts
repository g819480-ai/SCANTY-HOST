const RAILWAY_API =
  "https://backboard.railway.com/graphql/v2";

type RailwayResponse<T = any> = {
  data?: T;
  errors?: Array<{
    message?: string;
  }>;
};

function getToken() {
  const token = process.env.RAILWAY_TOKEN;

  if (!token) {
    throw new Error("RAILWAY_TOKEN is not configured.");
  }

  return token;
}

async function railwayRequest<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const response = await fetch(RAILWAY_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      variables,
    }),
    cache: "no-store",
  });

  const json =
    (await response.json()) as RailwayResponse<T>;

  if (!response.ok) {
    throw new Error(
      `Railway API ${response.status}`
    );
  }

  if (json.errors?.length) {
    throw new Error(
      json.errors
        .map((item) => item.message)
        .filter(Boolean)
        .join("; ")
    );
  }

  if (!json.data) {
    throw new Error("Railway returned no data.");
  }

  return json.data;
}

export async function createRailwayProject(
  name: string
) {
  const result = await railwayRequest<{
    projectCreate: {
      id: string;
      name: string;
    };
  }>(
    `
      mutation projectCreate(
        $input: ProjectCreateInput!
      ) {
        projectCreate(input: $input) {
          id
          name
        }
      }
    `,
    {
      input: {
        name,
      },
    }
  );

  return result.projectCreate;
}

export async function getRailwayProject(
  projectId: string
) {
  const result = await railwayRequest<{
    project: {
      id: string;
      name: string;
      environments: {
        edges: Array<{
          node: {
            id: string;
            name: string;
          };
        }>;
      };
    };
  }>(
    `
      query project($id: String!) {
        project(id: $id) {
          id
          name
          environments {
            edges {
              node {
                id
                name
              }
            }
          }
        }
      }
    `,
    { id: projectId }
  );

  return result.project;
}

export async function createRailwayService(
  projectId: string,
  name: string,
  repository: string
) {
  const result = await railwayRequest<{
    serviceCreate: {
      id: string;
      name: string;
    };
  }>(
    `
      mutation serviceCreate(
        $input: ServiceCreateInput!
      ) {
        serviceCreate(input: $input) {
          id
          name
        }
      }
    `,
    {
      input: {
        projectId,
        name,
        source: {
          repo: repository,
        },
      },
    }
  );

  return result.serviceCreate;
}

export async function connectRailwayService(
  serviceId: string,
  repository: string,
  branch: string
) {
  await railwayRequest(
    `
      mutation serviceConnect(
        $id: String!
        $input: ServiceConnectInput!
      ) {
        serviceConnect(
          id: $id
          input: $input
        ) {
          id
        }
      }
    `,
    {
      id: serviceId,
      input: {
        repo: repository,
        branch,
      },
    }
  );
}

export async function updateRailwayService(
  serviceId: string,
  environmentId: string,
  settings: {
    startCommand?: string;
    buildCommand?: string;
  }
) {
  await railwayRequest(
    `
      mutation serviceInstanceUpdate(
        $serviceId: String!
        $environmentId: String!
        $input: ServiceInstanceUpdateInput!
      ) {
        serviceInstanceUpdate(
          serviceId: $serviceId
          environmentId: $environmentId
          input: $input
        )
      }
    `,
    {
      serviceId,
      environmentId,
      input: settings,
    }
  );
}

export async function setRailwayVariables(
  projectId: string,
  environmentId: string,
  serviceId: string,
  variables: Record<string, string>
) {
  await railwayRequest(
    `
      mutation variableCollectionUpsert(
        $input: VariableCollectionUpsertInput!
      ) {
        variableCollectionUpsert(input: $input)
      }
    `,
    {
      input: {
        projectId,
        environmentId,
        serviceId,
        variables,
      },
    }
  );
}

export async function commitRailwayChanges(
  environmentId: string
) {
  await railwayRequest(
    `
      mutation environmentPatchCommitStaged(
        $environmentId: String!
      ) {
        environmentPatchCommitStaged(
          environmentId: $environmentId
        )
      }
    `,
    {
      environmentId,
    }
  );
}

export async function deployRailwayService(
  serviceId: string,
  environmentId: string
) {
  const result = await railwayRequest<{
    serviceInstanceDeployV2: string;
  }>(
    `
      mutation serviceInstanceDeployV2(
        $serviceId: String!
        $environmentId: String!
      ) {
        serviceInstanceDeployV2(
          serviceId: $serviceId
          environmentId: $environmentId
        )
      }
    `,
    {
      serviceId,
      environmentId,
    }
  );

  return result.serviceInstanceDeployV2;
}

export async function createRailwayDomain(
  serviceId: string,
  environmentId: string
) {
  const result = await railwayRequest<{
    serviceDomainCreate: {
      domain: string;
    };
  }>(
    `
      mutation serviceDomainCreate(
        $input: ServiceDomainCreateInput!
      ) {
        serviceDomainCreate(input: $input) {
          domain
        }
      }
    `,
    {
      input: {
        serviceId,
        environmentId,
      },
    }
  );

  return result.serviceDomainCreate.domain;
}

export async function getRailwayServiceStatus(
  projectId: string,
  environmentId: string,
  serviceId: string
) {
  const result = await railwayRequest<{
    serviceInstance: {
      latestDeployment?: {
        id: string;
        status: string;
        createdAt: string;
      } | null;
    };
  }>(
    `
      query serviceInstance(
        $serviceId: String!
        $environmentId: String!
      ) {
        serviceInstance(
          serviceId: $serviceId
          environmentId: $environmentId
        ) {
          latestDeployment {
            id
            status
            createdAt
          }
        }
      }
    `,
    {
      serviceId,
      environmentId,
    }
  );

  return result.serviceInstance.latestDeployment;
}

export async function getRailwayDeploymentLogs(
  deploymentId: string,
  limit = 100
) {
  const result = await railwayRequest<{
    deploymentLogs: Array<{
      timestamp: string;
      message: string;
      severity: string;
    }>;
  }>(
    `
      query deploymentLogs(
        $deploymentId: String!
        $limit: Int
      ) {
        deploymentLogs(
          deploymentId: $deploymentId
          limit: $limit
        ) {
          timestamp
          message
          severity
        }
      }
    `,
    {
      deploymentId,
      limit,
    }
  );

  return result.deploymentLogs;
}

export async function deleteRailwayService(
  serviceId: string
) {
  await railwayRequest(
    `
      mutation serviceDelete(
        $id: String!
      ) {
        serviceDelete(id: $id)
      }
    `,
    {
      id: serviceId,
    }
  );
}

export async function deleteRailwayProject(
  projectId: string
) {
  await railwayRequest(
    `
      mutation projectDelete(
        $id: String!
      ) {
        projectDelete(id: $id)
      }
    `,
    {
      id: projectId,
    }
  );
}
