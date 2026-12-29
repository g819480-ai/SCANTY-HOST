import { createHash, randomUUID } from "node:crypto";
import { execFile as execFileCallback, spawn } from "node:child_process";
import { promisify } from "node:util";
import {
  chmod,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import http from "node:http";

const execFile = promisify(execFileCallback);
const REPOSITORY = "g819480-ai/Keith";
const REPOSITORY_URL = "https://github.com/g819480-ai/Keith.git";
const IMAGE_NAMESPACE = "scanty/keith-md";
const SESSION_CODE = /^[A-Za-z0-9]{6,32}$/;
const SESSION_ENV = "SESSION";
const DOCKER_LABEL = "org.scanty.template";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function idHash(value) {
  return createHash("sha256").update(String(value)).digest("hex").slice(0, 24);
}

function validateDeploymentId(value) {
  const id = String(value ?? "").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(id)) {
    throw new Error("Invalid deployment identifier.");
  }
  return id;
}

function assertEnvObject(value) {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid runtime environment configuration.");
  const output = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!/^[A-Z][A-Z0-9_]{0,127}$/.test(key) || typeof raw !== "string" || raw.length > 200_000) {
      throw new Error("Invalid runtime environment configuration.");
    }
    if (["SESSION", "SESSION_ID", "DATABASE_URL", "BOT_SESSION_NAME", "KEITH_SESSION_DATABASE_URL"].includes(key)) {
      throw new Error("Protected Keith runtime variables must be set by the template manager.");
    }
    output[key] = raw;
  }
  return output;
}

async function atomicJson(filePath, value, mode = 0o600) {
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, { mode });
  await rename(tempPath, filePath);
  await chmod(filePath, mode);
}

async function runGit(args, { cwd, maxBuffer = 16 * 1024 * 1024 } = {}) {
  try {
    const result = await execFile("git", args, { cwd, maxBuffer, timeout: 120_000, windowsHide: true });
    return result.stdout.trim();
  } catch {
    throw new Error("Keith template Git operation failed.");
  }
}

async function archiveCommit(mirrorPath, commit, targetDirectory) {
  await mkdir(targetDirectory, { recursive: true, mode: 0o700 });
  const git = spawn("git", [`--git-dir=${mirrorPath}`, "archive", "--format=tar", commit], { stdio: ["ignore", "pipe", "ignore"] });
  const tar = spawn("tar", ["-xf", "-", "-C", targetDirectory], { stdio: ["pipe", "ignore", "ignore"] });
  git.stdout.pipe(tar.stdin);
  const waitExit = (child) => new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error("archive extraction failed")));
  });
  try {
    await Promise.all([waitExit(git), waitExit(tar)]);
  } catch {
    git.kill();
    tar.kill();
    throw new Error("Unable to extract the pinned Keith source.");
  }
}

async function sanitizeBuildContext(root) {
  const excludedNames = new Set([".env", "set.env", ".npmrc"]);
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (
        excludedNames.has(entry.name) ||
        entry.name.startsWith(".env.") ||
        entry.name.endsWith(".pem") ||
        entry.name.endsWith(".key") ||
        entry.name === "node_modules" ||
        entry.name === ".git"
      ) {
        await rm(fullPath, { recursive: true, force: true });
      } else if (entry.isDirectory()) {
        await visit(fullPath);
      }
    }
  }
  await visit(root);
  await writeFile(path.join(root, ".dockerignore"), [
    ".env", ".env.*", "set.env", ".npmrc", ".git", "node_modules", "*.pem", "*.key", "",
  ].join("\n"), { mode: 0o444 });
}

async function makeReadOnly(root) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const fullPath = path.join(root, entry.name);
    if (entry.isDirectory()) await makeReadOnly(fullPath);
    else if (entry.isFile()) await chmod(fullPath, 0o444);
  }
  await chmod(root, 0o555);
}

async function makeWritable(root) {
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); }
  catch { return; }
  await chmod(root, 0o700).catch(() => {});
  for (const entry of entries) {
    const fullPath = path.join(root, entry.name);
    if (entry.isDirectory()) await makeWritable(fullPath);
    else if (entry.isFile()) await chmod(fullPath, 0o600).catch(() => {});
  }
}

async function availableDiskBytes(directory) {
  const stats = await statfs(directory);
  return Number(stats.bavail) * Number(stats.bsize);
}

async function assertFreeSpace(directory, minimumBytes) {
  const freeBytes = await availableDiskBytes(directory);
  if (freeBytes < minimumBytes) {
    throw new Error(`Insufficient free disk space for a safe Keith operation (${freeBytes} bytes available).`);
  }
  return freeBytes;
}

async function acquireLock(lockPath, ready, timeoutMs = 30 * 60_000) {
  const deadline = Date.now() + timeoutMs;
  await mkdir(path.dirname(lockPath), { recursive: true, mode: 0o700 });
  while (Date.now() < deadline) {
    try {
      const handle = await open(lockPath, "wx", 0o600);
      await handle.writeFile(JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }));
      return async () => {
        await handle.close().catch(() => {});
        await rm(lockPath, { force: true });
      };
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      try {
        const info = await stat(lockPath);
        if (Date.now() - info.mtimeMs > timeoutMs * 2) {
          await rm(lockPath, { force: true });
          continue;
        }
      } catch {
        continue;
      }
      if (ready && await ready()) return null;
      await sleep(250);
    }
  }
  throw new Error("Timed out waiting for another Keith template operation.");
}

export class DockerEngine {
  constructor(socketPath = process.env.DOCKER_SOCKET_PATH || "/var/run/docker.sock") {
    this.socketPath = socketPath;
    this.apiPrefixPromise = null;
  }

  async apiPrefix() {
    if (!this.apiPrefixPromise) this.apiPrefixPromise = this.request("GET", "/version").then((value) => `/v${value.ApiVersion}`);
    return this.apiPrefixPromise;
  }

  request(method, route, body) {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const request = http.request({
        socketPath: this.socketPath,
        path: route,
        method,
        headers: payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {},
        timeout: 30_000,
      }, (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const code = response.statusCode || 500;
          if (code < 200 || code >= 300) {
            const error = new Error(`Docker Engine request failed (${code}).`);
            error.statusCode = code;
            reject(error);
            return;
          }
          if (!text) return resolve(null);
          try { resolve(JSON.parse(text)); }
          catch { resolve(text); }
        });
      });
      request.on("timeout", () => request.destroy(new Error("Docker Engine request timed out.")));
      request.on("error", () => reject(new Error("Unable to communicate with Docker Engine.")));
      if (payload) request.write(payload);
      request.end();
    });
  }

  async requestApi(method, route, body) {
    const prefix = await this.apiPrefix();
    return this.request(method, `${prefix}${route}`, body);
  }

  async inspectImage(tag) {
    try { return await this.requestApi("GET", `/images/${encodeURIComponent(tag)}/json`); }
    catch (error) { if (error.statusCode === 404) return null; throw error; }
  }

  async buildImage(context, tag, commit) {
    try {
      await execFile("docker", [
        "--host", `unix://${this.socketPath}`, "build", "--pull=false", "--tag", tag,
        "--label", `${DOCKER_LABEL}=keith-md`,
        "--label", `org.scanty.template.repository=${REPOSITORY}`,
        "--label", `org.scanty.template.commit=${commit}`,
        "--file", path.join(context, "Dockerfile"), context,
      ], { timeout: 60 * 60_000, maxBuffer: 24 * 1024 * 1024, windowsHide: true });
    } catch {
      // Do not surface untrusted build output or any values emitted by build scripts.
      throw new Error(`Keith image build failed for source commit ${commit}.`);
    }
  }

  async createNetwork(name, labels) {
    return this.requestApi("POST", "/networks/create", { Name: name, Driver: "bridge", Labels: labels });
  }

  async inspectNetwork(name) {
    try { return await this.requestApi("GET", `/networks/${encodeURIComponent(name)}`); }
    catch (error) { if (error.statusCode === 404) return null; throw error; }
  }

  async inspectContainer(name) {
    try { return await this.requestApi("GET", `/containers/${encodeURIComponent(name)}/json`); }
    catch (error) { if (error.statusCode === 404) return null; throw error; }
  }

  async createContainer(name, config) {
    return this.requestApi("POST", `/containers/create?name=${encodeURIComponent(name)}`, config);
  }

  async startContainer(id) {
    try { await this.requestApi("POST", `/containers/${encodeURIComponent(id)}/start`); }
    catch (error) { if (error.statusCode !== 304) throw error; }
  }

  async inspectById(id) {
    return this.requestApi("GET", `/containers/${encodeURIComponent(id)}/json`);
  }

  async waitForRunning(id, timeoutMs = 20_000) {
    const deadline = Date.now() + timeoutMs;
    let last;
    while (Date.now() < deadline) {
      last = await this.inspectById(id);
      if (last?.State?.Running) return last;
      if (last?.State?.Status === "exited" || last?.State?.Status === "dead") {
        throw new Error("Keith container exited during startup; customer data was preserved.");
      }
      await sleep(500);
    }
    throw new Error("Keith container did not reach the running state; customer data was preserved.");
  }

  async listContainers() {
    return this.requestApi("GET", "/containers/json?all=1");
  }

  async listManagedImages() {
    const filters = encodeURIComponent(JSON.stringify({ label: [`${DOCKER_LABEL}=keith-md`] }));
    return this.requestApi("GET", `/images/json?all=1&filters=${filters}`);
  }

  async removeImage(id) {
    return this.requestApi("DELETE", `/images/${encodeURIComponent(id)}?force=false&noprune=true`);
  }
}

export class SharedKeithTemplateManager {
  constructor({
    templateRoot = process.env.SCANTY_KEITH_TEMPLATE_ROOT || "/opt/scanty-host/templates/keith",
    customerRoot = process.env.SCANTY_CUSTOMER_DATA_ROOT || "/var/lib/scanty-host/customers",
    stateRoot = process.env.SCANTY_KEITH_STATE_ROOT || "/var/lib/scanty-host/template-state/keith",
    repositoryUrl = REPOSITORY_URL,
    docker = new DockerEngine(),
    minBuildFreeBytes = Number(process.env.SCANTY_KEITH_MIN_BUILD_FREE_BYTES || 3 * 1024 ** 3),
    minDeployFreeBytes = Number(process.env.SCANTY_KEITH_MIN_DEPLOY_FREE_BYTES || 512 * 1024 ** 2),
    sharedSessionDatabaseUrl = process.env.KEITH_SESSION_DATABASE_URL || "",
  } = {}) {
    if (repositoryUrl !== REPOSITORY_URL && !repositoryUrl.startsWith("file://")) {
      throw new Error(`Only the approved ${REPOSITORY} source repository is supported.`);
    }
    this.templateRoot = path.resolve(templateRoot);
    this.customerRoot = path.resolve(customerRoot);
    this.stateRoot = path.resolve(stateRoot);
    this.repositoryUrl = repositoryUrl;
    this.docker = docker;
    this.minBuildFreeBytes = minBuildFreeBytes;
    this.minDeployFreeBytes = minDeployFreeBytes;
    this.sharedSessionDatabaseUrl = sharedSessionDatabaseUrl;
    this.mirrorPath = path.join(this.templateRoot, "repository.git");
    this.versionsPath = path.join(this.templateRoot, "versions");
    this.currentPath = path.join(this.stateRoot, "current.json");
    this.lockPath = path.join(this.stateRoot, "locks");
  }

  async initialize() {
    await Promise.all([
      mkdir(this.templateRoot, { recursive: true, mode: 0o755 }),
      mkdir(this.versionsPath, { recursive: true, mode: 0o755 }),
      mkdir(this.customerRoot, { recursive: true, mode: 0o700 }),
      mkdir(this.stateRoot, { recursive: true, mode: 0o700 }),
    ]);
  }

  async ensureMirror() {
    try {
      await stat(this.mirrorPath);
      await runGit([`--git-dir=${this.mirrorPath}`, "fetch", "--prune", "origin", "+refs/heads/*:refs/heads/*"]);
    } catch (error) {
      if (String(error?.message).includes("Git operation")) throw error;
      await rm(this.mirrorPath, { recursive: true, force: true });
      await runGit(["clone", "--mirror", this.repositoryUrl, this.mirrorPath]);
    }
  }

  async updateTemplate({ ref = "main" } = {}) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,100}$/.test(ref) || ref.startsWith("-") || ref.includes("..")) {
      throw new Error("Invalid Keith template ref.");
    }
    await this.initialize();
    const release = await acquireLock(path.join(this.lockPath, "template-update.lock"));
    try {
      const freeBytesBefore = await assertFreeSpace(this.templateRoot, this.minBuildFreeBytes);
      await this.ensureMirror();
      const commit = await runGit([`--git-dir=${this.mirrorPath}`, "rev-parse", "--verify", `${ref}^{commit}`]);
      if (!/^[a-f0-9]{40}$/i.test(commit)) throw new Error("Keith repository did not resolve to a commit.");
      const imageTag = `${IMAGE_NAMESPACE}:${commit.slice(0, 16)}`;
      const versionDirectory = path.join(this.versionsPath, commit);
      const sourceDirectory = path.join(versionDirectory, "source");
      const imageRelease = await acquireLock(
        path.join(this.lockPath, `image-${commit}.lock`),
        async () => Boolean(await this.docker.inspectImage(imageTag)),
      );
      try {
        await mkdir(versionDirectory, { recursive: true, mode: 0o755 });
        try { await stat(sourceDirectory); }
        catch {
          await archiveCommit(this.mirrorPath, commit, sourceDirectory);
          await sanitizeBuildContext(sourceDirectory);
          const settings = await readFile(path.join(sourceDirectory, "settings.js"), "utf8").catch(() => "");
          const dockerfile = await readFile(path.join(sourceDirectory, "Dockerfile"), "utf8").catch(() => "");
          const packageJson = JSON.parse(await readFile(path.join(sourceDirectory, "package.json"), "utf8").catch(() => "{}"));
          if (!/process\.env\.SESSION\b/.test(settings)) {
            throw new Error("Keith template compatibility check failed: the pinned source no longer declares SESSION in settings.js.");
          }
          if (!/^\s*FROM\s+(?:--platform=\S+\s+)?(?:\S+\/)?node:\d+/im.test(dockerfile)) {
            throw new Error("Keith template compatibility check failed: its Dockerfile does not declare a Node.js base image.");
          }
          if (typeof packageJson.scripts?.start !== "string" || !packageJson.scripts.start.trim()) {
            throw new Error("Keith template compatibility check failed: package.json has no start command.");
          }
          await makeReadOnly(sourceDirectory);
        }

        if (!await this.docker.inspectImage(imageTag)) {
          await this.docker.buildImage(sourceDirectory, imageTag, commit);
        }
        const image = await this.docker.inspectImage(imageTag);
        if (!image) throw new Error(`Keith image was not available after build for commit ${commit}.`);
        const freeBytesAfter = await availableDiskBytes(this.templateRoot);
        const metadata = {
          repository: REPOSITORY,
          ref,
          commit,
          imageTag,
          imageSizeBytes: Number(image.Size || 0),
          diskFreeBytesBefore: freeBytesBefore,
          diskFreeBytesAfter: freeBytesAfter,
          diskFreeDeltaBytes: freeBytesAfter - freeBytesBefore,
          updatedAt: new Date().toISOString(),
        };
        await atomicJson(path.join(versionDirectory, "template.json"), metadata, 0o444);
        await atomicJson(this.currentPath, metadata, 0o600);
        return metadata;
      } finally {
        if (imageRelease) await imageRelease();
      }
    } finally {
      await release();
    }
  }

  async currentTemplate() {
    try {
      const value = JSON.parse(await readFile(this.currentPath, "utf8"));
      if (!/^[a-f0-9]{40}$/i.test(value.commit || "") || value.repository !== REPOSITORY || typeof value.imageTag !== "string") {
        throw new Error();
      }
      if (!await this.docker.inspectImage(value.imageTag)) throw new Error();
      return value;
    } catch {
      throw new Error("No verified Keith template is installed. Run the controlled template update operation first.");
    }
  }

  async deploymentMetadata(deploymentId) {
    const filePath = path.join(this.customerRoot, idHash(deploymentId), "deployment.json");
    try {
      const value = JSON.parse(await readFile(filePath, "utf8"));
      if (value.deploymentId !== deploymentId) return null;
      return value;
    } catch { return null; }
  }

  async deploy({ deploymentId: rawId, sessionValue, sessionEnvVar = SESSION_ENV, extraEnv = {}, healthCheck } = {}) {
    const deploymentId = validateDeploymentId(rawId);
    if (sessionEnvVar !== SESSION_ENV) {
      throw new Error("This Keith repository requires SESSION; SESSION_ID is not supported by its current source.");
    }
    if (typeof sessionValue !== "string" || !SESSION_CODE.test(sessionValue)) {
      throw new Error("Invalid Keith SESSION value. Expected a 6–32 character alphanumeric session code.");
    }
    const additionalEnv = assertEnvObject(extraEnv);
    // The checked-in Keith version uses isolated SQLite state, not the legacy
    // shared Mongo variables that older SCANTY HOST job payloads may carry.
    delete additionalEnv.MONGODB_URI;
    delete additionalEnv.MONGODB_DB;
    await this.initialize();
    const customerKey = idHash(deploymentId);
    const release = await acquireLock(path.join(this.lockPath, `deployment-${customerKey}.lock`));
    try {
      const freeBytesBefore = await assertFreeSpace(this.customerRoot, this.minDeployFreeBytes);
      const customerDirectory = path.join(this.customerRoot, customerKey);
      const sessionDirectory = path.join(customerDirectory, "session");
      const databaseFile = path.join(customerDirectory, "database.db");
      await mkdir(sessionDirectory, { recursive: true, mode: 0o700 });
      await chmod(customerDirectory, 0o700);
      await chmod(sessionDirectory, 0o700);
      try { await open(databaseFile, "wx", 0o600).then((handle) => handle.close()); }
      catch (error) { if (error?.code !== "EEXIST") throw error; }
      await chmod(databaseFile, 0o600);

      let record = await this.deploymentMetadata(deploymentId);
      if (!record) {
        const current = await this.currentTemplate();
        record = {
          deploymentId,
          templateCommit: current.commit,
          imageTag: current.imageTag,
          containerName: `keith-${customerKey}`,
          networkName: `keith-net-${customerKey}`,
          customerDataPath: customerDirectory,
          createdAt: new Date().toISOString(),
        };
        await atomicJson(path.join(customerDirectory, "deployment.json"), record, 0o600);
      }

      const existing = await this.docker.inspectContainer(record.containerName);
      if (existing) {
        if (existing.Config?.Labels?.["org.scanty.deployment-id"] !== deploymentId) {
          throw new Error("A container-name conflict was detected; existing containers were left unchanged.");
        }
        return {
          deploymentId,
          templateCommit: record.templateCommit,
          imageTag: record.imageTag,
          containerId: existing.Id,
          status: existing.State?.Running ? "running" : "stopped",
          runtimeHealth: existing.State?.Health?.Status || "health_check_required",
          diskFreeBytesBefore: freeBytesBefore,
          diskFreeBytesAfter: await availableDiskBytes(this.customerRoot),
          reusedExistingContainer: true,
        };
      }

      const networkLabels = { [DOCKER_LABEL]: "keith-md", "org.scanty.deployment-id": deploymentId };
      try {
        await this.docker.createNetwork(record.networkName, networkLabels);
      } catch (error) {
        if (error.statusCode !== 409) throw error;
        const network = await this.docker.inspectNetwork(record.networkName);
        if (network?.Labels?.["org.scanty.template"] !== "keith-md" || network?.Labels?.["org.scanty.deployment-id"] !== deploymentId) {
          throw new Error("A network-name conflict was detected; existing networks were left unchanged.");
        }
      }

      const environment = {
        ...additionalEnv,
        SESSION: sessionValue,
        BOT_SESSION_NAME: `keith-${customerKey}`,
        DATABASE_URL: "./database.db",
        NODE_ENV: "production",
        ...(this.sharedSessionDatabaseUrl ? { KEITH_SESSION_DATABASE_URL: this.sharedSessionDatabaseUrl } : {}),
      };
      const config = {
        Image: record.imageTag,
        Env: Object.entries(environment).map(([key, value]) => `${key}=${value}`),
        Labels: {
          [DOCKER_LABEL]: "keith-md",
          "org.scanty.template.repository": REPOSITORY,
          "org.scanty.template.commit": record.templateCommit,
          "org.scanty.deployment-id": deploymentId,
        },
        HostConfig: {
          NetworkMode: record.networkName,
          RestartPolicy: { Name: "unless-stopped" },
          ReadonlyRootfs: false,
          Mounts: [
            { Type: "bind", Source: databaseFile, Target: "/app/database.db", ReadOnly: false },
            { Type: "bind", Source: sessionDirectory, Target: "/app/session", ReadOnly: false },
          ],
        },
      };

      const created = await this.docker.createContainer(record.containerName, config);
      await this.docker.startContainer(created.Id);
      const running = await this.docker.waitForRunning(created.Id);
      let health = running.State?.Health?.Status || "health_check_required";
      if (typeof healthCheck === "function") {
        try { health = await healthCheck({ containerId: created.Id, container: running, imageTag: record.imageTag }) ? "healthy" : "unhealthy"; }
        catch { health = "unhealthy"; }
      }
      const freeBytesAfter = await availableDiskBytes(this.customerRoot);
      return {
        deploymentId,
        templateCommit: record.templateCommit,
        imageTag: record.imageTag,
        containerId: created.Id,
        status: health === "healthy" ? "ready" : "starting",
        providerStatus: health === "healthy" ? "running" : "starting",
        runtimeHealth: health,
        healthVerified: health === "healthy",
        diskFreeBytesBefore: freeBytesBefore,
        diskFreeBytesAfter: freeBytesAfter,
        diskFreeDeltaBytes: freeBytesAfter - freeBytesBefore,
        reusedExistingContainer: false,
      };
    } finally {
      await release();
    }
  }

  async cleanupUnusedImages() {
    await this.initialize();
    const release = await acquireLock(path.join(this.lockPath, "template-update.lock"));
    try {
      const current = await this.currentTemplate();
      const [containers, images] = await Promise.all([
        this.docker.listContainers(),
        this.docker.listManagedImages(),
      ]);
      const inUse = new Set((containers || []).map((item) => item.ImageID || item.Image).filter(Boolean));
      const protectedCommits = new Set([current.commit]);
      for (const container of containers || []) {
        const commit = container.Labels?.["org.scanty.template.commit"];
        if (/^[a-f0-9]{40}$/i.test(commit || "")) protectedCommits.add(commit);
      }
      let uncertainReferences = false;
      for (const entry of await readdir(this.customerRoot, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^[a-f0-9]{24}$/i.test(entry.name)) continue;
        try {
          const record = JSON.parse(await readFile(path.join(this.customerRoot, entry.name, "deployment.json"), "utf8"));
          if (!/^[a-f0-9]{40}$/i.test(record.templateCommit || "")) uncertainReferences = true;
          else protectedCommits.add(record.templateCommit);
        } catch (error) {
          if (error?.code !== "ENOENT") uncertainReferences = true;
        }
      }
      if (uncertainReferences) {
        return { removed: [], removedSources: [], cleanupSkipped: "unverified-deployment-reference", customerDataDeleted: false, customerContainersDeleted: false };
      }
      const removed = [];
      for (const image of images || []) {
        const tags = Array.isArray(image.RepoTags) ? image.RepoTags : [];
        const commit = String(image.Labels?.["org.scanty.template.commit"] || "");
        const protectsVersion = tags.includes(current.imageTag) || protectedCommits.has(commit);
        if (protectsVersion || inUse.has(image.Id)) continue;
        try {
          await this.docker.removeImage(image.Id);
          removed.push({ id: image.Id, tags });
        } catch (error) {
          if (error.statusCode !== 404 && error.statusCode !== 409) throw error;
        }
      }
      const removedSources = [];
      for (const entry of await readdir(this.versionsPath, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^[a-f0-9]{40}$/i.test(entry.name) || protectedCommits.has(entry.name)) continue;
        const versionDirectory = path.join(this.versionsPath, entry.name);
        await makeWritable(path.join(versionDirectory, "source"));
        await rm(versionDirectory, { recursive: true, force: true });
        removedSources.push(entry.name);
      }
      return { removed, removedSources, customerDataDeleted: false, customerContainersDeleted: false };
    } finally {
      await release();
    }
  }
}

async function main(args) {
  const [command, ref] = args;
  const manager = new SharedKeithTemplateManager();
  if (command === "update") {
    const result = await manager.updateTemplate({ ref: ref || "main" });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  if (command === "status") {
    const result = await manager.currentTemplate();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  if (command === "cleanup-images") {
    const result = await manager.cleanupUnusedImages();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  process.stderr.write("Usage: node worker/shared-keith-template.mjs <update [branch]|status|cleanup-images>\n");
  process.exitCode = 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Keith template operation failed."}\n`);
    process.exitCode = 1;
  });
}
