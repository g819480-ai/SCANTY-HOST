
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const { getDatabase } = require("./database");
const {
  decryptSession,
  decryptWorkerSecret
} = require("./security");
const OWNER_ENV_KEYS = ["OWNER_NUMBER", "OWNER_NUMBERS", "NUMERO_OWNER"];
const { getTemplate } = require("./catalogue");

const execFileAsync = promisify(execFile);

const ROOT = "/opt/scanty/bots";
const ENV_ROOT = "/opt/scanty/worker/tmp-env";
const SOCKET_HOOK_FILE = ".scanty-host-socket-hook.cjs";
const PROVIDER = String(process.env.HOSTING_PROVIDER || "aic").toLowerCase();

const starting = new Set();
const stopping = new Set();
const startTasks = new Map();
const deleting = new Set();

let shuttingDown = false;

function safeId(id) {
  const value = String(id || "");

  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(value)) {
    throw new Error("Invalid deployment ID");
  }

  return value;
}

function filter(id) {
  return {
    deploymentId: safeId(id),
    hostingProvider: PROVIDER
  };
}

function containerName(id) {
  return `scanty-${safeId(id)}`;
}

function imageName(id) {
  return `scanty-host/${safeId(id)}:production`;
}

async function docker(args, options = {}) {
  return execFileAsync("/usr/bin/docker", args, {
    timeout: options.timeout || 1200000,
    maxBuffer: 12 * 1024 * 1024,
    windowsHide: true
  });
}

async function log(id, message) {
  await getDatabase().collection("managed_bots").updateOne(
    filter(id),
    {
      $push: {
        logs: {
          $each: [{
            time: new Date(),
            message: String(message).slice(0, 4000)
          }],
          $slice: -500
        }
      }
    }
  );
}

async function setStatus(id, value, extra = {}) {
  await getDatabase().collection("managed_bots").updateOne(
    filter(id),
    {
      $set: {
        status: value,
        ...extra,
        updatedAt: new Date()
      }
    }
  );
}

async function getRecord(id) {
  const record = await getDatabase()
    .collection("managed_bots")
    .findOne(filter(id));

  if (!record) {
    throw new Error("Bot deployment not found");
  }

  return record;
}

function parseCommand(value) {
  const parts = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.trim().split(/\s+/)
      : [];

  if (!parts.length || !parts[0]) {
    throw new Error("Command is missing");
  }

  const [command, ...args] = parts;

  if (
    typeof command !== "string" ||
    !/^[a-zA-Z0-9_.-]+$/.test(command) ||
    args.some(arg =>
      typeof arg !== "string" ||
      !arg.length ||
      /[;&|$<>`\\\n\r]/.test(arg)
    )
  ) {
    throw new Error("Invalid command");
  }

  return [command, args];
}

function getTemplateConfig(record) {
  const template =
    record.templateConfig || getTemplate(record.botId);

  if (
    !template ||
    !template.repository ||
    !template.startCommand ||
    !(template.sessionVariable || template.sessionEnvVar)
  ) {
    throw new Error("Bot deployment configuration is unavailable");
  }

  return template;
}

async function inspectContainer(id) {
  try {
    const result = await docker([
      "inspect",
      "--format",
      "{{.State.Status}}",
      containerName(id)
    ], { timeout: 15000 });

    return result.stdout.trim();
  } catch (error) {
    const message = String(error.stderr || error.message || "");

    if (/No such (object|container)/i.test(message)) {
      return "missing";
    }

    throw error;
  }
}

async function removeContainer(id) {
  try {
    await docker(
      ["rm", "-f", containerName(id)],
      { timeout: 30000 }
    );
  } catch (error) {
    const message = String(error.stderr || error.message || "");

    if (/No such (object|container)/i.test(message)) {
      return;
    }

    const state = await inspectContainer(id);

    if (state !== "missing") {
      throw error;
    }
  }
}

async function prepareSource(record, template, directory) {
  fs.mkdirSync(ROOT, {
    recursive: true,
    mode: 0o700
  });

  fs.rmSync(directory, {
    recursive: true,
    force: true
  });

  fs.mkdirSync(directory, {
    recursive: true,
    mode: 0o700
  });

  if (
    typeof template.repository !== "string" ||
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(template.repository)
  ) {
    throw new Error("Invalid bot repository");
  }

  const branch = template.branch || "main";

  if (!/^[A-Za-z0-9_./-]{1,100}$/.test(branch)) {
    throw new Error("Invalid repository branch");
  }

  await docker([
    "run",
    "--rm",
    "--network", "bridge",
    "--volume", `${directory}:/source`,
    "alpine/git",
    "clone",
    "--depth", "1",
    "--branch", branch,
    `https://github.com/${template.repository}.git`,
    "/source"
  ], { timeout: 300000 });

  if (!fs.existsSync(path.join(directory, "package.json"))) {
    throw new Error("Bot repository has no package.json");
  }

  fs.writeFileSync(
    path.join(directory, ".dockerignore"),
    [
      ".git",
      "node_modules",
      ".env",
      ".env.*",
      "*.log",
      "npm-debug.log*",
      "Dockerfile",
      ".dockerignore",
      ""
    ].join("\n"),
    { mode: 0o600 }
  );


  );

  const ownerAdapterSource = path.resolve(
    __dirname,
    "../../../../lib/owner-number-adapter.cjs"
  );
  const ownerAdapterTarget = path.join(
    directory,
    ".scanty-host-owner-adapter.cjs"
  );
  if (!fs.existsSync(ownerAdapterSource)) {
    throw new Error("Owner detection adapter is unavailable");
  }
  if (fs.existsSync(ownerAdapterTarget)) {
    throw new Error("Bot source uses a reserved SCANTY HOST adapter path");
  }
  fs.copyFileSync(ownerAdapterSource, ownerAdapterTarget, {
    mode: 0o600
  });

  const socketHookTarget = path.join(directory, SOCKET_HOOK_FILE);
  if (fs.existsSync(socketHookTarget)) {
    throw new Error("Bot source uses a reserved SCANTY HOST hook path");
  }
  fs.copyFileSync(
    path.resolve(__dirname, "../../../../lib/owner-socket-hook.cjs"),
    socketHookTarget
  );

  await log(
    record.deploymentId,
    "Repository downloaded for container build"
  );
}

function readPackageManifest(directory) {
  const filename = path.join(directory, "package.json");

  try {
    return JSON.parse(fs.readFileSync(filename, "utf8"));
  } catch {
    throw new Error("Bot package.json could not be read");
  }
}

function getPackageManager(template, manifest, buildCommand) {
  const compatibility = template.compatibility || {};

  const configured = String(
    compatibility.packageManager ||
    template.packageManager ||
    manifest.packageManager?.split("@")[0] ||
    buildCommand
  ).toLowerCase();

  if (!["npm", "yarn", "pnpm", "bun"].includes(configured)) {
    throw new Error(`Unsupported package manager: ${configured}`);
  }

  if (configured !== buildCommand) {
    throw new Error(
      `Package manager mismatch: template requires ${configured}, but build command uses ${buildCommand}`
    );
  }

  return configured;
}

function getNodeMajor(requirement) {
  const value = String(requirement || "").trim();

  if (!value) {
    return 24;
  }

  const exact = value.match(
    /^(?:v)?(20|22|24)(?:\.x|(?:\.\d+){0,2})?$/
  );

  if (exact) {
    return Number(exact[1]);
  }

  const minimum = value.match(
    /^(?:>=|>|~|\^)?\s*(\d{1,2})(?:\.\d+)?/
  );

  if (!minimum) {
    throw new Error(
      `Unsupported Node.js version requirement: ${value}`
    );
  }

  const minimumMajor = Number(minimum[1]);

  if (minimumMajor <= 20) {
    return 24;
  }

  if (minimumMajor <= 22) {
    return 22;
  }

  if (minimumMajor <= 24) {
    return 24;
  }

  throw new Error(
    `This worker does not support Node.js ${minimumMajor}`
  );
}

function detectBuildRuntime(directory, template, buildCommand) {
  const manifest = readPackageManifest(directory);
  const compatibility = template.compatibility || {};

  const manager = getPackageManager(
    template,
    manifest,
    buildCommand
  );

  if (manager === "bun") {
    const bunRequirement = String(
      compatibility.bunVersion ||
      template.bunVersion ||
      manifest.engines?.bun ||
      manifest.packageManager?.match(/^bun@(.+)$/)?.[1] ||
      "1.4.0"
    );

    const bunVersion = bunRequirement.match(
      /(\d+\.\d+\.\d+)/
    )?.[1] || bunRequirement.match(
      /(\d+\.\d+)/
    )?.[1];

    if (!bunVersion) {
      throw new Error(
        `Unsupported Bun version requirement: ${bunRequirement}`
      );
    }

    return {
      image: `oven/bun:${bunVersion}`,
      manager,
      version: bunVersion,
      manifest
    };
  }

  const nodeRequirement =
    compatibility.nodeVersion ||
    template.nodeVersion ||
    manifest.engines?.node ||
    "";

  const major = getNodeMajor(nodeRequirement);

  return {
    image: `node:${major}-bookworm-slim`,
    manager,
    version: String(major),
    manifest
  };
}

function getCorepackSetup(manager, manifest) {
  if (manager === "npm" || manager === "bun") {
    return [];
  }

  const declared = String(manifest.packageManager || "");

  const match = declared.match(
    /^(yarn|pnpm)@([0-9][A-Za-z0-9.+-]*)/
  );

  if (match && match[1] === manager) {
    return [
      "RUN corepack enable",
      `RUN corepack prepare ${manager}@${match[2]} --activate`
    ];
  }

  return [
    "RUN corepack enable",
    `RUN corepack prepare ${manager}@latest --activate`
  ];
}

async function buildImage(id, directory, template) {
  const [buildCommand, buildArgs] = parseCommand(
    template.buildCommand || "npm install"
  );

  if (
    !["npm", "yarn", "pnpm", "bun"].includes(buildCommand) ||
    !buildArgs.length ||
    !["install", "ci"].includes(buildArgs[0]) ||
    (buildCommand !== "npm" && buildArgs[0] !== "install")
  ) {
    throw new Error(
      "Supported builds: npm install, npm ci, yarn install, pnpm install or bun install"
    );
  }

  const [command, args] = parseCommand(template.startCommand);

  const runtime = detectBuildRuntime(
    directory,
    template,
    buildCommand
  );

  if (runtime.manager === "bun" && command !== "bun") {
    throw new Error(
      "Bun applications must use a bun start command"
    );
  }

  if (runtime.manager !== "bun" && command === "bun") {
    throw new Error(
      "Bun start command requires a Bun runtime"
    );
  }

  const installCommand = [
    buildCommand,
    ...buildArgs
  ];

  if (
    buildCommand === "npm" &&
    !buildArgs.includes("--no-audit")
  ) {
    installCommand.push("--no-audit");
  }

  if (
    buildCommand === "npm" &&
    !buildArgs.includes("--no-fund")
  ) {
    installCommand.push("--no-fund");
  }

  const setup = getCorepackSetup(
    runtime.manager,
    runtime.manifest
  );

  const scripts = runtime.manifest.scripts || {};

  if (["npm", "yarn", "pnpm"].includes(command)) {
    const packageScript = command;
    const scriptName =
      args[0] === "run" ? args[1] :
      args[0] === "start" ? "start" :
      args[0];

    if (
      !scriptName ||
      !Object.prototype.hasOwnProperty.call(scripts, scriptName) ||
      typeof scripts[scriptName] !== "string" ||
      !scripts[scriptName].trim()
    ) {
      throw new Error(
        `Start command "${template.startCommand}" is not defined in package.json scripts`
      );
    }

    if (packageScript !== runtime.manager) {
      throw new Error(
        `Start command uses ${packageScript}, but this application is configured for ${runtime.manager}`
      );
    }
  } else if (command === "node" || command === "bun") {
    const entryFile = args[0];

    if (
      !entryFile ||
      entryFile.startsWith("-") ||
      path.isAbsolute(entryFile)
    ) {
      throw new Error("Invalid bot entry file in start command");
    }

    const resolvedEntry = path.resolve(directory, entryFile);
    const relativeEntry = path.relative(directory, resolvedEntry);

    if (
      relativeEntry.startsWith("..") ||
      path.isAbsolute(relativeEntry) ||
      !fs.existsSync(resolvedEntry) ||
      !fs.statSync(resolvedEntry).isFile()
    ) {
      throw new Error(
        `Bot start file was not found: ${entryFile}`
      );
    }
  } else {
    throw new Error(
      `Unsupported bot start command: ${command}`
    );
  }

  const dockerfile = [
    `FROM ${runtime.image}`,
    "WORKDIR /app",
    "COPY . .",
    "ENV NODE_ENV=production",
    "ENV TZ=Africa/Accra",
    "RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*",
    ...setup,
    `RUN ${JSON.stringify(installCommand)}`,
    `RUN ${JSON.stringify([runtime.manager === "bun" ? "bun" : "node", SOCKET_HOOK_FILE])}`,
    `CMD ${JSON.stringify([command, ...args])}`,
    ""
  ].join("\n");

  fs.writeFileSync(
    path.join(directory, "Dockerfile"),
    dockerfile,
    { mode: 0o600 }
  );

  await log(
    id,
    `Building with ${runtime.manager} on ${runtime.image}`
  );

  try {
    const result = await docker(
      [
        "build",
        "--tag",
        imageName(id),
        directory
      ],
      { timeout: 1200000 }
    );

    const output =
      `${result.stdout || ""}\n${result.stderr || ""}`;

    if (output.trim()) {
      await log(id, output.slice(-10000));
    }
  } catch (error) {
    const output =
      `${error.stdout || ""}\n${error.stderr || ""}`;

    if (output.trim()) {
      await log(id, `Docker build error:\n${output.slice(-10000)}`);
    }

    throw new Error(
      `Docker image build failed: ${String(
        error.message || "Unknown build error"
      ).slice(0, 1500)}`
    );
  }

  await log(id, "Docker image build completed");
}

function buildContainerEnvironment(id, record, template, session) {
  const sessionVariable =
    template.sessionVariable || template.sessionEnvVar;

  const env = {
    NODE_ENV: "production",
    TZ: "Africa/Accra",
    ...(template.extraEnv || {}),
    [sessionVariable]: session,
    SCANTY_HOST_DEPLOYMENT_ID: safeId(id)
  };

  if (record.encryptedOwnerCallbackToken) {
    const websiteUrl = String(process.env.WEBSITE_URL || "")
      .replace(/\/+$/, "");
    if (!websiteUrl.startsWith("https://")) {
      throw new Error("WEBSITE_URL must use HTTPS for owner callbacks");
    }

    env.SCANTY_HOST_OWNER_DEPLOYMENT_ID = safeId(id);
    env.SCANTY_HOST_OWNER_CALLBACK_URL =
      `${websiteUrl}/api/aic/owner-number`;
    env.SCANTY_HOST_OWNER_CALLBACK_TOKEN =
      decryptWorkerSecret(record.encryptedOwnerCallbackToken);
  }

  applyDetectedOwner(env, record);

  for (const [key, value] of Object.entries(env)) {
    if (
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ||
      typeof value !== "string" ||
      /[\0\r\n]/.test(value) ||
      value.length > 20000
    ) {
      throw new Error(`Invalid environment variable: ${key}`);
    }
  }

  return env;
}

// On rebuild or restart, give the bot the owner number detected earlier, unless
// an owner is already configured. Bots read it at startup.
function applyDetectedOwner(env, record) {
  if (
    !record.encryptedOwnerNumber ||
    OWNER_ENV_KEYS.some((key) => String(env[key] || "").trim())
  ) {
    return env;
  }

  const ownerNumber = decryptWorkerSecret(record.encryptedOwnerNumber);
  if (!/^[0-9]{7,15}$/.test(ownerNumber)) return env;

  for (const key of OWNER_ENV_KEYS) env[key] = ownerNumber;
  return env;
}

function createEnvironmentFile(id, record, template, session) {
  fs.mkdirSync(ENV_ROOT, {
    recursive: true,
    mode: 0o700
  });

  const env = buildContainerEnvironment(
    id,
    record,
    template,
    session
  );
  const lines = Object.entries(env).map(
    ([key, value]) => `${key}=${value}`
  );
  const filename = path.join(
    ENV_ROOT,
    `${crypto.randomBytes(24).toString("hex")}.env`
  );

  fs.writeFileSync(
    filename,
    lines.join("\n") + "\n",
    {
      mode: 0o600,
      flag: "wx"
    }
  );

  return filename;
}

  const dockerfile = [
    `FROM ${runtime.image}`,
    "WORKDIR /app",
    "COPY . .",
    "ENV NODE_ENV=production",
    "ENV TZ=Africa/Accra",
    "RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*",
    ...setup,
    `RUN ${JSON.stringify(installCommand)}`,
    `RUN ${JSON.stringify([runtime.manager === "bun" ? "bun" : "node", SOCKET_HOOK_FILE])}`,
    `CMD ${JSON.stringify([command, ...args])}`,
    ""
  ].join("\n");

  fs.writeFileSync(
    path.join(directory, "Dockerfile"),
    dockerfile,
    { mode: 0o600 }
  );

  await log(
    id,
    `Building with ${runtime.manager} on ${runtime.image}`
  );

  const result = await docker(
    [
      "build",
      "--tag",
      imageName(id),
      directory
    ],
    { timeout: 1200000 }
  );

  const output =
    `${result.stdout || ""}\n${result.stderr || ""}`;

  if (output.trim()) {
    await log(id, output.slice(-10000));
  }

  await log(id, "Docker image build completed");
}

function buildContainerEnvironment(id, record, template, session) {
  const sessionVariable =
    template.sessionVariable || template.sessionEnvVar;

  const env = {
    NODE_ENV: "production",
    TZ: "Africa/Accra",
    ...(template.extraEnv || {}),
    [sessionVariable]: session,
    SCANTY_HOST_DEPLOYMENT_ID: safeId(id)
  };

  if (record.encryptedOwnerCallbackToken) {
    const websiteUrl = String(process.env.WEBSITE_URL || "")
      .replace(/\/+$/, "");

    if (!websiteUrl.startsWith("https://")) {
      throw new Error("WEBSITE_URL must use HTTPS for owner callbacks");
    }

    env.SCANTY_HOST_OWNER_DEPLOYMENT_ID = safeId(id);
    env.SCANTY_HOST_OWNER_CALLBACK_URL =
      `${websiteUrl}/api/aic/owner-number`;
    env.SCANTY_HOST_OWNER_CALLBACK_TOKEN =
      decryptWorkerSecret(record.encryptedOwnerCallbackToken);
  }

  applyDetectedOwner(env, record);

  for (const [key, value] of Object.entries(env)) {
    if (
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ||
      typeof value !== "string" ||
      /[\0\r\n]/.test(value) ||
      value.length > 20000
    ) {
      throw new Error(`Invalid environment variable: ${key}`);
    }
  }

  return env;
}

function applyDetectedOwner(env, record) {
  if (
    !record.encryptedOwnerNumber ||
    OWNER_ENV_KEYS.some(key => String(env[key] || "").trim())
  ) {
    return env;
  }

  const ownerNumber = decryptWorkerSecret(
    record.encryptedOwnerNumber
  );

  if (!/^[0-9]{7,15}$/.test(ownerNumber)) {
    return env;
  }

  for (const key of OWNER_ENV_KEYS) {
    env[key] = ownerNumber;
  }

  return env;
}

function createEnvironmentFile(id, record, template, session) {
  fs.mkdirSync(ENV_ROOT, {
    recursive: true,
    mode: 0o700
  });

  const env = buildContainerEnvironment(
    id,
    record,
    template,
    session
  );

  const lines = Object.entries(env).map(
    ([key, value]) => `${key}=${value}`
  );

  const filename = path.join(
    ENV_ROOT,
    `${crypto.randomBytes(24).toString("hex")}.env`
  );

  fs.writeFileSync(
    filename,
    lines.join("\n") + "\n",
    {
      mode: 0o600,
      flag: "wx"
    }
  );

  return filename;
}

async function createAndStartContainer(id, record, template, session) {
  const envFile = createEnvironmentFile(
    id,
    record,
    template,
    session
  );

  let created = false;

  try {
    const result = await docker([
      "create",
      "--name", containerName(id),
      "--label", "app=scanty-host",
      "--label", `scanty.deployment=${safeId(id)}`,
      "--label", `scanty.provider=${PROVIDER}`,
      "--restart", "unless-stopped",
      "--init",
      "--network", "bridge",
      "--security-opt", "no-new-privileges",
      "--cap-drop", "ALL",
      "--env-file", envFile,
      imageName(id)
    ], { timeout: 60000 });

    created = true;

    await log(
      id,
      `Docker container created: ${result.stdout.trim()}`
    );

    await docker(
      ["start", containerName(id)],
      { timeout: 60000 }
    );
  } catch (error) {
    if (created) {
      await removeContainer(id).catch(() => {});
    }

    throw error;
  } finally {
    fs.rmSync(envFile, { force: true });
  }
}

async function startBotTask(id) {
  if (shuttingDown) {
    throw new Error("Manager is shutting down");
  }

  if (deleting.has(id)) {
    throw new Error("Deployment is being deleted");
  }

  starting.add(id);

  try {
    const record = await getRecord(id);
    const template = getTemplateConfig(record);

    if (
      record.status === "deleted" ||
      record.desiredState !== "running"
    ) {
      await setStatus(id, "stopped");
      return { status: "stopped" };
    }

    const existingState = await inspectContainer(id);

    if (existingState === "running") {
      await setStatus(id, "running", {
        containerName: containerName(id)
      });

      return {
        status: "running",
        alreadyRunning: true
      };
    }

    if (existingState !== "missing") {
      await removeContainer(id);
    }

    await setStatus(id, "provisioning", {
      lastError: null,
      progress: 15,
      progressStage: "Preparing application",
      progressUpdatedAt: new Date()
    });

    const directory = path.join(ROOT, id);

    await prepareSource(record, template, directory);

    await setStatus(id, "building", {
      progress: 45,
      progressStage: "Building application",
      progressUpdatedAt: new Date()
    });

    await buildImage(id, directory, template);

    await setStatus(id, "building", {
      progress: 75,
      progressStage: "Application build complete",
      progressUpdatedAt: new Date()
    });

    const latest = await getRecord(id);

    if (
      latest.status === "deleted" ||
      latest.desiredState !== "running" ||
      shuttingDown ||
      deleting.has(id)
    ) {
      await setStatus(id, "stopped");
      return { status: "stopped" };
    }

    if (!latest.encryptedSession) {
      throw new Error("Encrypted bot session is missing");
    }

    const session = decryptSession(
      latest.encryptedSession
    );

    await setStatus(id, "starting", {
      progress: 90,
      progressStage: "Starting your bot",
      progressUpdatedAt: new Date()
    });

    await createAndStartContainer(
      id,
      latest,
      template,
      session
    );

    const finalState = await inspectContainer(id);

    if (finalState !== "running") {
      throw new Error(
        `Container did not reach running state (${finalState || "unknown"})`
      );
    }

    await setStatus(id, "running", {
      containerName: containerName(id),
      processStartedAt: new Date(),
      lastExitCode: null,
      lastError: null,
      restartAttempts: 0,
      progress: 100,
      progressStage: "Deployment successful",
      progressUpdatedAt: new Date()
    });

    await log(
      id,
      "Bot started inside its isolated Docker container"
    );

    return { status: "running" };
  } catch (error) {
    if (!deleting.has(id)) {
      await setStatus(id, "failed", {
        lastError: error.message
      }).catch(() => {});

      await log(
        id,
        `Container startup failed: ${error.message}`
      ).catch(() => {});
    }

    throw error;
  } finally {
    starting.delete(id);
  }
}

async function startBot(id) {
  id = safeId(id);

  if (shuttingDown) {
    throw new Error("Manager is shutting down");
  }

  if (deleting.has(id)) {
    throw new Error("Deployment is being deleted");
  }

  const existing = startTasks.get(id);

  if (existing) {
    return existing;
  }

  const task = startBotTask(id);
  startTasks.set(id, task);

  try {
    return await task;
  } finally {
    if (startTasks.get(id) === task) {
      startTasks.delete(id);
    }
  }
}

async function stopBot(id) {
  id = safeId(id);

  if (stopping.has(id)) {
    while (stopping.has(id)) {
      await new Promise(resolve =>
        setTimeout(resolve, 100)
      );
    }

    return { status: "stopped" };
  }

  stopping.add(id);

  try {
    await getDatabase().collection("managed_bots").updateOne(
      filter(id),
      {
        $set: {
          desiredState: "stopped",
          status: "stopping",
          updatedAt: new Date()
        }
      }
    );

    const activeStart = startTasks.get(id);

    if (activeStart) {
      await activeStart.catch(() => {});
    }

    const state = await inspectContainer(id);

    if (state === "running") {
      await docker([
        "stop",
        "--time", "15",
        containerName(id)
      ], { timeout: 30000 });
    }

    await setStatus(id, "stopped");
    await log(id, "Bot container stopped");

    return { status: "stopped" };
  } finally {
    stopping.delete(id);
  }
}

async function restartBot(id) {
  id = safeId(id);

  await getRecord(id);
  await removeContainer(id);

  await getDatabase().collection("managed_bots").updateOne(
    filter(id),
    {
      $set: {
        desiredState: "running",
        status: "queued",
        updatedAt: new Date()
      }
    }
  );

  return startBot(id);
}

async function deleteBot(id) {
  id = safeId(id);

  if (deleting.has(id)) {
    throw new Error("Deployment deletion is already in progress");
  }

  deleting.add(id);

  try {
    await getRecord(id);

    await getDatabase().collection("managed_bots").updateOne(
      filter(id),
      {
        $set: {
          desiredState: "stopped",
          status: "stopping",
          updatedAt: new Date()
        }
      }
    );

    const activeStart = startTasks.get(id);

    if (activeStart) {
      await activeStart.catch(() => {});
    }

    await removeContainer(id);

    try {
      await docker(
        ["image", "rm", imageName(id)],
        { timeout: 60000 }
      );
    } catch {
      // Image may already have been removed.
    }

    fs.rmSync(path.join(ROOT, id), {
      recursive: true,
      force: true
    });

    await getDatabase().collection("managed_bots").updateOne(
      filter(id),
      {
        $set: {
          desiredState: "stopped",
          status: "deleted",
          deletedAt: new Date(),
          updatedAt: new Date()
        },
        $unset: {
          encryptedSession: "",
          encryptedOwnerCallbackToken: "",
          encryptedOwnerNumber: "",
          containerName: ""
        }
      }
    );

    await log(
      id,
      "Bot container, image and workspace deleted"
    );

    return { status: "deleted" };
  } finally {
    deleting.delete(id);
  }
}

async function getBotStatus(id) {
  id = safeId(id);

  const record = await getRecord(id);
  const containerState = await inspectContainer(id);

  let status = record.status;

  if (containerState === "running") {
    status = "running";
  } else if (["exited", "dead"].includes(containerState)) {
    status = "stopped";
  } else if (["created", "restarting"].includes(containerState)) {
    status = "building";
  } else if (containerState === "missing") {
    if (record.status === "deleted") {
      status = "deleted";
    } else if (record.desiredState === "stopped") {
      status =
        record.status === "stopping"
          ? "stopping"
          : "stopped";
    } else if (
      !["queued", "building", "starting", "restarting"].includes(record.status)
    ) {
      status = "building";
    }
  }

  return {
    status,
    desiredState: record.desiredState,
    containerState,
    progress: Number.isFinite(Number(record.progress))
      ? Number(record.progress)
      : 0,
    progressStage: record.progressStage || "Request received",
    progressUpdatedAt:
      record.progressUpdatedAt ||
      record.updatedAt ||
      null
  };
}

async function getBotLogs(id, tail = 200) {
  id = safeId(id);

  const result = await docker([
    "logs",
    "--timestamps",
    "--tail",
    String(Math.min(Math.max(Number(tail) || 200, 1), 500)),
    containerName(id)
  ], { timeout: 30000 }).catch(error => ({
    stdout: "",
    stderr: error.stderr || error.message
  }));

  return [
    ...(result.stdout || "").split("\n"),
    ...(result.stderr || "").split("\n")
  ].filter(Boolean);
}

async function recoverBots() {
  const collection = getDatabase().collection("managed_bots");

  const cursor = collection.find({
    hostingProvider: PROVIDER,
    desiredState: "running",
    status: { $ne: "deleted" }
  });

  for await (const record of cursor) {
    const id = record.deploymentId;

    startBot(id).catch(error => {
      console.error(
        `Docker recovery failed for ${id}:`,
        error.message
      );
    });
  }
}

async function stopAllProcesses() {
  shuttingDown = true;

  // Customer containers deliberately remain running.
  // Docker's restart policy keeps them alive across manager restarts.
  await Promise.allSettled([...startTasks.values()]);
}

module.exports = {
  applyDetectedOwner,
  buildContainerEnvironment,
  startBot,
  stopBot,
  restartBot,
  deleteBot,
  getBotStatus,
  getBotLogs,
  recoverBots,
  stopAllProcesses
};
