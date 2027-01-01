
require("dotenv").config();

const crypto = require("node:crypto");

const {
  getDatabase
} = require("./manager-runtime/src/database");

const {
  encryptSession,
  decryptSession,
  encryptWorkerSecret
} = require("./manager-runtime/src/security");

const {
  getTemplate,
  isUnderMaintenance
} = require("./manager-runtime/src/catalogue");

const runtime = require("./manager-runtime/src/docker-runtime");

const WEBSITE_URL = String(process.env.WEBSITE_URL || "").replace(/\/+$/, "");
const WORKER_TOKEN = process.env.AIC_WORKER_TOKEN || "";

const QUEUE_KEY = Buffer.from(
  process.env.AIC_QUEUE_ENCRYPTION_KEY || "",
  "base64"
);

const WORKER_ID = process.env.WORKER_ID || "";
const PROVIDER = String(process.env.HOSTING_PROVIDER || "aic").toLowerCase();

const POLL_INTERVAL = 4000;
const HEARTBEAT_INTERVAL = 20000;
const REQUEST_TIMEOUT = 65000;

let activeJobs = 0;
let stopped = false;
let heartbeatTimer = null;
let pollPromise = null;

const activeTasks = new Set();
const activeJobIds = new Set();

function validateConfig() {
  if (!WEBSITE_URL.startsWith("https://")) {
    throw new Error("WEBSITE_URL must use HTTPS");
  }

  if (!WORKER_TOKEN || !WORKER_ID) {
    throw new Error("Missing worker configuration");
  }

  if (QUEUE_KEY.length !== 32) {
    throw new Error("AIC_QUEUE_ENCRYPTION_KEY must decode to 32 bytes");
  }
}

function encryptPayload(value) {
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    QUEUE_KEY,
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final()
  ]);

  return {
    iv: iv.toString("base64"),
    data: encrypted.toString("base64"),
    tag: cipher.getAuthTag().toString("base64")
  };
}

function decryptPayload(payload) {
  if (
    !payload ||
    typeof payload.iv !== "string" ||
    typeof payload.data !== "string" ||
    typeof payload.tag !== "string"
  ) {
    throw new Error("Invalid encrypted payload");
  }

  const iv = Buffer.from(payload.iv, "base64");
  const data = Buffer.from(payload.data, "base64");
  const tag = Buffer.from(payload.tag, "base64");

  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted payload format");
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    QUEUE_KEY,
    iv
  );

  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(data),
    decipher.final()
  ]);

  return JSON.parse(decrypted.toString("utf8"));
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    headers: {
      "content-type": "application/json",
      ...(options.headers || {})
    }
  });

  const responseText = await response.text();

  let data = {};

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error(
      `Invalid response from ${new URL(url).hostname}`
    );
  }

  if (!response.ok) {
    throw new Error(
      data.error ||
      data.message ||
      `Request failed (${response.status})`
    );
  }

  return data;
}

async function websitePost(path, body) {
  return requestJson(`${WEBSITE_URL}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${WORKER_TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

function validId(value) {
  return (
    typeof value === "string" &&
    /^[a-zA-Z0-9_-]{8,100}$/.test(value)
  );
}

function normalizeCommand(value) {
  if (Array.isArray(value)) {
    if (
      value.length === 0 ||
      value.length > 20 ||
      value.some(part =>
        typeof part !== "string" ||
        !part.length ||
        part.length > 100
      )
    ) {
      return "";
    }

    return value.join(" ");
  }

  return typeof value === "string"
    ? value.trim()
    : "";
}

function validCommand(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 200 &&
    !/[;&|$<>`\\\n\r]/.test(value)
  );
}

function normalizeBotConfig(botConfig, botId) {
  const source =
    botConfig && typeof botConfig === "object"
      ? botConfig
      : getTemplate(botId);

  if (!source || typeof source !== "object") {
    throw new Error("Bot template is unavailable");
  }

  if (source.enabled === false) {
    throw new Error("This bot template is disabled");
  }

  const compatibility =
    source.compatibility &&
    typeof source.compatibility === "object"
      ? source.compatibility
      : {};

  const config = {
    name: String(source.name || botId).slice(0, 80),

    repository: String(source.repository || ""),

    branch: String(source.branch || "main"),

    buildCommand: normalizeCommand(
      source.buildCommand ||
      compatibility.installCommand ||
      "npm install"
    ),

    startCommand: normalizeCommand(
      source.startCommand ||
      compatibility.startCommand ||
      ""
    ),

    sessionVariable: String(
      source.sessionEnvVar ||
      source.sessionVariable ||
      compatibility.sessionEnvVar ||
      "SESSION_ID"
    ),

    nodeVersion:
      compatibility.nodeVersion ||
      source.nodeVersion ||
      null,

    bunVersion:
      compatibility.bunVersion ||
      source.bunVersion ||
      null,

    packageManager:
      compatibility.packageManager ||
      source.packageManager ||
      null,

    compatibility: {
      ...compatibility
    },

    extraEnv: source.extraEnv || {}
  };

  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(
      config.repository
    )
  ) {
    throw new Error("Invalid repository");
  }

  if (
    !/^[A-Za-z0-9_./-]{1,100}$/.test(config.branch)
  ) {
    throw new Error("Invalid repository branch");
  }

  if (
    !validCommand(config.buildCommand) ||
    !validCommand(config.startCommand)
  ) {
    throw new Error("Invalid build or start command");
  }

  if (
    !/^[A-Za-z_][A-Za-z0-9_]*$/.test(
      config.sessionVariable
    )
  ) {
    throw new Error("Invalid session environment variable");
  }

  if (
    config.packageManager !== null &&
    !["npm", "yarn", "pnpm", "bun"].includes(
      String(config.packageManager).toLowerCase()
    )
  ) {
    throw new Error("Unsupported package manager");
  }

  if (
    !config.extraEnv ||
    typeof config.extraEnv !== "object" ||
    Array.isArray(config.extraEnv)
  ) {
    throw new Error("Invalid environment variables");
  }

  for (const [key, value] of Object.entries(config.extraEnv)) {
    if (
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ||
      typeof value !== "string" ||
      value.length > 20000
    ) {
      throw new Error("Invalid environment variable");
    }
  }

  return config;
}

async function createDeployment(payload) {
  const {
    deploymentId,
    userId,
    botId,
    sessionId,
    botConfig,
    ownerCallbackToken
  } = payload || {};

  if (
    !validId(deploymentId) ||
    typeof userId !== "string" ||
    !userId.trim() ||
    typeof botId !== "string" ||
    !botId.trim() ||
    typeof sessionId !== "string" ||
    !sessionId.trim() ||
    sessionId.length > 20000
  ) {
    throw new Error("Invalid deployment details");
  }

  if (!getTemplate(botId)) {
    throw new Error("Unsupported bot");
  }

  const template = normalizeBotConfig(
    botConfig,
    botId
  );

  if (
    ownerCallbackToken !== undefined &&
    (typeof ownerCallbackToken !== "string" ||
      !/^[A-Za-z0-9_-]{40,60}$/.test(ownerCallbackToken))
  ) {
    throw new Error("Invalid owner callback configuration");
  }

  if (!template.repository) {
    throw new Error("Bot template is unavailable");
  }

  const collection = getDatabase().collection("managed_bots");

  const existing = await collection.findOne({
    deploymentId,
    hostingProvider: PROVIDER
  });

  if (existing) {
    if (
      existing.userId !== userId ||
      existing.botId !== botId
    ) {
      throw new Error("Deployment ID already exists");
    }

    if (existing.status === "deleted") {
      throw new Error("This deployment has already been deleted");
    }

    if (
      ownerCallbackToken &&
      !existing.encryptedOwnerCallbackToken
    ) {
      await collection.updateOne(
        {
          deploymentId,
          hostingProvider: PROVIDER,
          userId,
          botId
        },
        {
          $set: {
            encryptedOwnerCallbackToken:
              encryptWorkerSecret(ownerCallbackToken),
            updatedAt: new Date()
          }
        }
      );
    }

    if (existing.desiredState === "running") {
      const resumed = await runtime.startBot(deploymentId);

      return {
        success: true,
        deploymentId,
        status: resumed.status || "starting",
        message: "Existing deployment resumed"
      };
    }

    return {
      success: true,
      deploymentId,
      status: existing.status || "stopped",
      message: "Existing deployment is not configured to run"
    };
  }

  // Checked after the existing-deployment path, which stays as it was.
  if (isUnderMaintenance(botId, template.repository)) {
    throw new Error(
      "This bot is under maintenance and cannot be deployed"
    );
  }

  const now = new Date();

  await collection.insertOne({
    deploymentId,
    userId,
    botId,
    hostingProvider: PROVIDER,
    botName: template.name,
    repository: template.repository,
    branch: template.branch,

    templateConfig: {
      name: template.name,
      repository: template.repository,
      branch: template.branch,
      buildCommand: template.buildCommand,
      startCommand: template.startCommand,
      sessionVariable: template.sessionVariable,
      nodeVersion: template.nodeVersion,
      bunVersion: template.bunVersion,
      packageManager: template.packageManager,
      compatibility: template.compatibility,
      extraEnv: template.extraEnv
    },

    encryptedSession: encryptSession(sessionId.trim()),
    ...(ownerCallbackToken
      ? {
          encryptedOwnerCallbackToken:
            encryptWorkerSecret(ownerCallbackToken)
        }
      : {}),

    desiredState: "running",
    status: "queued",
    restartAttempts: 0,
    logs: [],
    createdAt: now,
    updatedAt: now
  });

  const started = await runtime.startBot(deploymentId);

  return {
    success: true,
    deploymentId,
    status: started.status || "starting"
  };
}

async function manageGet(deploymentId) {
  const record = await getDatabase()
    .collection("managed_bots")
    .findOne({
      deploymentId,
      hostingProvider: PROVIDER
    });

  if (!record || record.status === "deleted") {
    throw new Error("Deployment not found");
  }

  const config = record.templateConfig || {};

  const sessionVariable =
    config.sessionVariable || "SESSION_ID";

  const session = decryptSession(
    record.encryptedSession
  );

  const envVars = [
    ...Object.entries(config.extraEnv || {}).map(
      ([key, value]) => ({
        key,
        value
      })
    ),
    {
      key: sessionVariable,
      value: session
    }
  ];

  return {
    success: true,
    deploymentId,
    name: record.botName,
    sessionKey: sessionVariable,
    envVars
  };
}

async function manageUpdate(deploymentId, payload) {
  const { envVars } = payload || {};

  if (!Array.isArray(envVars) || envVars.length > 100) {
    throw new Error("Invalid management request");
  }

  if (
    envVars.some(item =>
      !item ||
      typeof item.key !== "string" ||
      typeof item.value !== "string" ||
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(item.key) ||
      item.value.length > 20000
    )
  ) {
    throw new Error("Invalid environment variables");
  }

  const keys = envVars.map(item => item.key);

  if (new Set(keys).size !== keys.length) {
    throw new Error("Duplicate environment variable keys");
  }

  const collection = getDatabase().collection("managed_bots");

  const record = await collection.findOne({
    deploymentId,
    hostingProvider: PROVIDER
  });

  if (!record || record.status === "deleted") {
    throw new Error("Deployment not found");
  }

  if (
    ["queued", "provisioning", "stopping"].includes(
      record.status
    )
  ) {
    throw new Error(
      "Wait until the current deployment operation finishes"
    );
  }

  const config = record.templateConfig || {};

  const sessionVariable =
    config.sessionVariable || "SESSION_ID";

  const sessionEntry = envVars.find(
    item => item.key === sessionVariable
  );

  if (!sessionEntry || !sessionEntry.value.trim()) {
    throw new Error(`${sessionVariable} is required`);
  }

  const extraEnv = {};

  for (const item of envVars) {
    if (item.key !== sessionVariable) {
      extraEnv[item.key] = item.value;
    }
  }

  await runtime.stopBot(deploymentId);

  // A different session can belong to a different number.
  const sessionChanged =
    !record.encryptedSession ||
    decryptSession(record.encryptedSession) !== sessionEntry.value.trim();

  await collection.updateOne(
    { deploymentId, hostingProvider: PROVIDER },
    ownerNumberUpdate(sessionChanged ? null : payload.ownerNumber)
  );

  await collection.updateOne(
    {
      deploymentId,
      hostingProvider: PROVIDER
    },
    {
      $set: {
        encryptedSession: encryptSession(
          sessionEntry.value.trim()
        ),
        "templateConfig.extraEnv": extraEnv,
        desiredState: "running",
        status: "queued",
        updatedAt: new Date()
      }
    }
  );

  const configuredOwner =
    extraEnv.OWNER_NUMBER || extraEnv.OWNER_NUMBERS || extraEnv.NUMERO_OWNER;
  await getDatabase().collection("bots").updateOne(
    {
      deploymentId,
      provider: "scanty-manager",
      managerProvider: "aic"
    },
    configuredOwner
      ? {
          $set: {
            ownerNumberExplicit: true,
            updatedAt: new Date()
          }
        }
      : {
          $set: {
            ownerNumberExplicit: false,
            updatedAt: new Date()
          }
        }
  );

  const started = await runtime.startBot(deploymentId);

  return {
    success: true,
    deploymentId,
    status: started.status || "restarting"
  };
}

// Update operator for the owner number sent by the website.
function ownerNumberUpdate(ownerNumber) {
  return typeof ownerNumber === "string" && /^[0-9]{7,15}$/.test(ownerNumber)
    ? { $set: { encryptedOwnerNumber: encryptWorkerSecret(ownerNumber) } }
    : { $unset: { encryptedOwnerNumber: "" } };
}

async function runCommand(command) {
  const deploymentId = command.deploymentId;

  if (!validId(deploymentId)) {
    throw new Error("Invalid deployment ID");
  }

  const payload = command.encryptedPayload
    ? decryptPayload(command.encryptedPayload)
    : {};

  const collection = getDatabase().collection("managed_bots");

  switch (command.command) {
    case "logs": {
      const record = await collection.findOne(
        {
          deploymentId,
          hostingProvider: PROVIDER
        },
        {
          projection: {
            deploymentId: 1
          }
        }
      );

      if (!record) {
        throw new Error("Deployment not found");
      }

      return {
        success: true,
        deploymentId,
        logs: (
          await runtime.getBotLogs(deploymentId)
        ).map(message => ({
          message
        }))
      };
    }

    case "manage_get":
      return manageGet(deploymentId);

    case "manage_update":
      return manageUpdate(deploymentId, payload);

    case "stop":
      return {
        success: true,
        deploymentId,
        ...(await runtime.stopBot(deploymentId))
      };

    case "restart": {
      // Commands queued before this change carry no ownerNumber field.
      if (Object.hasOwn(payload, "ownerNumber")) {
        await collection.updateOne(
          { deploymentId, hostingProvider: PROVIDER },
          ownerNumberUpdate(payload.ownerNumber)
        );
      }

      const restarted = await runtime.restartBot(deploymentId);

      return {
        success: true,
        deploymentId,
        status: restarted.status || "restarting"
      };
    }

    case "delete":
      return {
        success: true,
        deploymentId,
        ...(await runtime.deleteBot(deploymentId))
      };

    case "status": {
      const record = await collection.findOne(
        {
          deploymentId,
          hostingProvider: PROVIDER
        },
        {
          projection: {
            encryptedSession: 0,
            logs: 0
          }
        }
      );

      if (!record) {
        throw new Error("Deployment not found");
      }

      const current = await runtime.getBotStatus(
        deploymentId
      );

      return {
        success: true,
        deploymentId,
        botId: record.botId,
        botName: record.botName,
        status: current.status,
        desiredState: current.desiredState,
        containerState: current.containerState,
        progress: current.progress,
        progressStage: current.progressStage,
        progressUpdatedAt: current.progressUpdatedAt,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        lastError: record.lastError || null
      };
    }

    default:
      throw new Error("Unsupported worker command");
  }
}

async function sendHeartbeat() {
  try {
    await websitePost(
      "/api/aic/worker/heartbeat",
      {
        workerId: WORKER_ID,
        nodeId: WORKER_ID,
        capacity: 1,
        activeJobs,
        activeJobIds: [...activeJobIds]
      }
    );
  } catch (error) {
    console.error(
      "Worker heartbeat failed:",
      error.message
    );
  }
}

async function reportJob(job, outcome, result) {
  return websitePost(
    "/api/aic/worker/jobs/report",
    {
      workerId: WORKER_ID,
      jobId: job.jobId,
      deploymentId: job.deploymentId,
      outcome,
      encryptedResult: encryptPayload(result)
    }
  );
}

async function reportCommand(command, outcome, result) {
  return websitePost(
    "/api/aic/worker/commands/report",
    {
      workerId: WORKER_ID,
      commandId: command.commandId,
      deploymentId: command.deploymentId,
      outcome,
      encryptedResult: encryptPayload(result)
    }
  );
}

async function processJob(job) {
  let payload;

  try {
    payload = decryptPayload(job.encryptedPayload);

    if (
      !payload.deploymentId ||
      payload.deploymentId !== job.deploymentId
    ) {
      throw new Error("Deployment job identity mismatch");
    }
  } catch (error) {
    console.error(
      "Invalid deployment job:",
      error.message
    );

    try {
      await reportJob(job, "failed", {
        success: false,
        status: "failed",
        lastError: error.message
      });
    } catch (reportError) {
      console.error(
        "Invalid deployment job report failed:",
        reportError.message
      );
    }

    return;
  }

  let result;

  try {
    result = await createDeployment(payload);
  } catch (error) {
    console.error(
      `Deployment failed (${job.deploymentId}):`,
      error.message
    );

    try {
      await reportJob(job, "failed", {
        success: false,
        status: "failed",
        lastError: String(
          error.message || "Deployment failed"
        ).slice(0, 500)
      });
    } catch (reportError) {
      console.error(
        "Deployment failure report failed:",
        reportError.message
      );
    }

    return;
  }

  try {
    await reportJob(job, "completed", result);

    console.log(
      `Deployment completed and reported: ${job.deploymentId}`
    );
  } catch (error) {
    console.error(
      `Deployment result report failed (${job.deploymentId}):`,
      error.message
    );
  }
}

async function processCommand(command) {
  let result;

  try {
    result = await runCommand(command);
  } catch (error) {
    console.error(
      `Command failed (${command.command} ${command.deploymentId}):`,
      error.message
    );

    try {
      await reportCommand(command, "failed", {
        success: false,
        status: "failed",
        lastError: String(
          error.message || "Command failed"
        ).slice(0, 500)
      });
    } catch (reportError) {
      console.error(
        "Command failure report failed:",
        reportError.message
      );
    }

    return;
  }

  try {
    await reportCommand(command, "completed", result);

    console.log(
      `Command completed: ${command.command} ${command.deploymentId}`
    );
  } catch (error) {
    console.error(
      `Command result report failed (${command.command} ${command.deploymentId}):`,
      error.message
    );
  }
}

async function claimAndProcess(path, field, processor) {
  const response = await websitePost(
    path,
    {
      workerId: WORKER_ID,
      nodeId: WORKER_ID
    }
  );

  const item = response[field];

  if (!item) {
    return false;
  }

  activeJobs++;

  const isJob =
    path === "/api/aic/worker/jobs/claim";

  if (isJob) {
    activeJobIds.add(String(item.jobId));
  }

  await sendHeartbeat();

  let task;

  task = Promise.resolve()
    .then(() => processor(item))
    .catch(error => {
      console.error(
        "Background processing error:",
        error.message
      );
    })
    .finally(() => {
      activeJobs--;

      if (isJob) {
        activeJobIds.delete(String(item.jobId));
      }

      activeTasks.delete(task);

      void sendHeartbeat();
    });

  activeTasks.add(task);

  return true;
}

async function poll() {
  while (!stopped) {
    try {
      // NODE-02 has one deployment slot.
      // Never claim another job while one operation is active.
      if (activeJobs === 0) {
        const gotJob = await claimAndProcess(
          "/api/aic/worker/jobs/claim",
          "job",
          processJob
        );

        if (!gotJob && activeJobs === 0) {
          await claimAndProcess(
            "/api/aic/worker/commands/claim",
            "command",
            processCommand
          );
        }
      }
    } catch (error) {
      console.error(
        "Queue polling error:",
        error.message
      );
    }

    await new Promise(resolve =>
      setTimeout(resolve, POLL_INTERVAL)
    );
  }

  await Promise.allSettled([...activeTasks]);
}

async function startQueueProcessor() {
  if (pollPromise) {
    return pollPromise;
  }

  stopped = false;

  validateConfig();

  console.log(
    `SCANTY HOST direct AIC worker starting (${WORKER_ID})`
  );

  await sendHeartbeat();

  heartbeatTimer = setInterval(
    () => {
      void sendHeartbeat();
    },
    HEARTBEAT_INTERVAL
  );

  console.log(
    "Direct Docker operations enabled; no manager HTTP calls."
  );

  pollPromise = poll();

  return pollPromise;
}

async function stopQueueProcessor() {
  stopped = true;

  if (pollPromise) {
    await pollPromise;
    pollPromise = null;
  }

  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

module.exports = {
  createDeployment,
  startQueueProcessor,
  stopQueueProcessor
};
