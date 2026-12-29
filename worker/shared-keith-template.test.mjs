import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { SharedKeithTemplateManager } from "./shared-keith-template.mjs";

const execFile = promisify(execFileCallback);
const tempRoots = [];

async function tempRoot() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "scanty-keith-template-test-"));
  tempRoots.push(directory);
  return directory;
}

async function makeKeithRepo(directory) {
  await mkdir(directory, { recursive: true });
  await execFile("git", ["init", "-b", "main", directory]);
  await execFile("git", ["-C", directory, "config", "user.email", "test@example.invalid"]);
  await execFile("git", ["-C", directory, "config", "user.name", "Fixture"]);
  await writeFile(path.join(directory, "package.json"), JSON.stringify({ scripts: { start: "node index.js" } }));
  await writeFile(path.join(directory, "Dockerfile"), "FROM node:24-bookworm\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nCMD [\"pm2-runtime\",\"start\",\"index.js\"]\n");
  await writeFile(path.join(directory, "settings.js"), "const session = process.env.SESSION || '';\n");
  await writeFile(path.join(directory, "index.js"), "console.log('fixture bot');\n");
  await writeFile(path.join(directory, "set.env"), "SESSION=DO_NOT_BAKE_THIS_CREDENTIAL\n");
  await writeFile(path.join(directory, ".env.production"), "SESSION=DO_NOT_BAKE_THIS_EITHER\n");
  await execFile("git", ["-C", directory, "add", "."]);
  await execFile("git", ["-C", directory, "commit", "-m", "fixture v1"]);
  return directory;
}

class FakeDocker {
  constructor() {
    this.images = new Map();
    this.containers = new Map();
    this.networks = new Set();
    this.networkConflicts = new Map();
    this.builds = [];
    this.containerConfigs = [];
    this.removedImages = [];
  }
  async inspectImage(tag) { return this.images.get(tag) || null; }
  async buildImage(context, tag, commit) {
    this.builds.push({ context, tag, commit });
    this.images.set(tag, { Id: `sha256:${commit}`, RepoTags: [tag], Labels: { "org.scanty.template.commit": commit }, Size: 500_000_000 });
  }
  async createNetwork(name, labels) {
    if (this.networkConflicts.has(name)) {
      const error = new Error("network already exists");
      error.statusCode = 409;
      throw error;
    }
    this.networks.add(name);
    this.networkConflicts.set(name, labels);
    return { Id: name, Labels: labels };
  }
  async inspectNetwork(name) { return this.networks.has(name) ? { Name: name, Labels: this.networkConflicts.get(name) } : null; }
  async inspectContainer(name) { return this.containers.get(name) || null; }
  async createContainer(name, config) {
    const id = `container-${name}`;
    const result = { Id: id, Name: name, Config: config, State: { Running: false }, Image: config.Image };
    this.containers.set(name, result);
    this.containerConfigs.push({ name, config });
    return { Id: id };
  }
  async startContainer(id) {
    const container = [...this.containers.values()].find((item) => item.Id === id);
    container.State.Running = true;
    container.State.Status = "running";
  }
  async waitForRunning(id) {
    const container = [...this.containers.values()].find((item) => item.Id === id);
    return { ...container, State: { ...container.State } };
  }
  async listContainers() {
    return [...this.containers.values()].map((item) => ({
      Id: item.Id,
      Image: item.Image,
      ImageID: `sha256:${item.Config.Labels["org.scanty.template.commit"]}`,
      State: item.State.Running ? "running" : "exited",
      Labels: item.Config.Labels,
    }));
  }
  async listManagedImages() { return [...this.images.values()]; }
  async removeImage(id) {
    this.removedImages.push(id);
    for (const [tag, image] of this.images) if (image.Id === id) this.images.delete(tag);
  }
}

async function managerFor(root, repo, docker) {
  return new SharedKeithTemplateManager({
    templateRoot: path.join(root, "templates", "keith"),
    customerRoot: path.join(root, "customers"),
    stateRoot: path.join(root, "state"),
    repositoryUrl: `file://${repo}`,
    docker,
    minBuildFreeBytes: 0,
    minDeployFreeBytes: 0,
    sharedSessionDatabaseUrl: "postgres://shared-session-db.invalid/read-only",
  });
}

afterEach(async () => {
  for (const root of tempRoots.splice(0)) {
    // Immutable templates are deliberately read-only; reopen only this test's temp tree for teardown.
    const visit = async (directory) => {
      let entries;
      try { entries = await (await import("node:fs/promises")).readdir(directory, { withFileTypes: true }); }
      catch { return; }
      await chmod(directory, 0o700).catch(() => {});
      for (const entry of entries) if (entry.isDirectory()) await visit(path.join(directory, entry.name));
      for (const entry of entries) if (entry.isFile()) await chmod(path.join(directory, entry.name), 0o600).catch(() => {});
    };
    await visit(root);
    await rm(root, { recursive: true, force: true });
  }
});

test("builds a versioned source template once and shares one immutable image across customers", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);

  const [releaseA, releaseB] = await Promise.all([
    manager.updateTemplate({ ref: "main" }),
    manager.updateTemplate({ ref: "main" }),
  ]);
  assert.equal(releaseA.commit, releaseB.commit);
  assert.equal(docker.builds.length, 1, "concurrent template checks must not build duplicate images");
  assert.equal(releaseA.imageTag, `scanty/keith-md:${releaseA.commit.slice(0, 16)}`);

  const source = path.join(root, "templates", "keith", "versions", releaseA.commit, "source");
  const files = await (await import("node:fs/promises")).readdir(source);
  assert.ok(!files.includes("set.env"));
  assert.ok(!files.includes(".env.production"));
  assert.equal((await readFile(path.join(source, ".dockerignore"), "utf8")).includes("set.env"), true);
  await assert.rejects(() => writeFile(path.join(source, "mutate.txt"), "not allowed"));
});

test("creates isolated customer containers and SQLite/session paths with private SESSION values", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  await manager.updateTemplate({ ref: "main" });

  const [alpha, beta] = await Promise.all([
    manager.deploy({ deploymentId: "cust-alpha", sessionValue: "ALPHA123" }),
    manager.deploy({ deploymentId: "cust-beta", sessionValue: "BETA4567" }),
  ]);
  assert.notEqual(alpha.containerId, beta.containerId);
  assert.equal(alpha.imageTag, beta.imageTag, "both customers reuse the exact same image tag");
  assert.equal(alpha.runtimeHealth, "health_check_required", "a running process is not automatically declared healthy");

  const configured = docker.containerConfigs.map(({ config }) => ({
    config,
    env: Object.fromEntries(config.Env.map((entry) => [entry.slice(0, entry.indexOf("=")), entry.slice(entry.indexOf("=") + 1)])),
  }));
  const { config: alphaConfig, env: envA } = configured.find(({ env }) => env.SESSION === "ALPHA123");
  const { config: betaConfig, env: envB } = configured.find(({ env }) => env.SESSION === "BETA4567");
  assert.equal(envA.SESSION, "ALPHA123");
  assert.equal(envB.SESSION, "BETA4567");
  assert.equal(Object.hasOwn(envA, "MONGODB_URI"), false);
  assert.equal(Object.hasOwn(envA, "MONGODB_DB"), false);
  assert.notEqual(envA.BOT_SESSION_NAME, envB.BOT_SESSION_NAME);
  assert.notEqual(alphaConfig.HostConfig.Mounts[0].Source, betaConfig.HostConfig.Mounts[0].Source);
  assert.notEqual(alphaConfig.HostConfig.Mounts[1].Source, betaConfig.HostConfig.Mounts[1].Source);
  assert.notEqual(alphaConfig.HostConfig.NetworkMode, betaConfig.HostConfig.NetworkMode);
  for (const id of ["cust-alpha", "cust-beta"]) {
    const record = await readFile(path.join(root, "customers", (await import("node:crypto")).createHash("sha256").update(id).digest("hex").slice(0, 24), "deployment.json"), "utf8");
    assert.ok(!record.includes("ALPHA123") && !record.includes("BETA4567"), "session values are not persisted to deployment metadata");
  }
});

test("rejects unsupported session variables and invalid Keith session codes before container creation", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  await manager.updateTemplate({ ref: "main" });

  await assert.rejects(() => manager.deploy({ deploymentId: "bad-env", sessionValue: "ABCDE123", sessionEnvVar: "SESSION_ID" }), /requires SESSION/);
  await assert.rejects(() => manager.deploy({ deploymentId: "bad-code", sessionValue: "not valid!" }), /Invalid Keith SESSION/);
  assert.equal(docker.containerConfigs.length, 0);
});

test("pins existing deployments to their original commit and never prunes images used by stopped containers", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  const first = await manager.updateTemplate({ ref: "main" });
  const existing = await manager.deploy({ deploymentId: "pinned-customer", sessionValue: "PINNED12" });
  const customerKey = (await import("node:crypto")).createHash("sha256").update("pinned-customer").digest("hex").slice(0, 24);
  docker.containers.get(`keith-${customerKey}`).State.Running = false;

  await writeFile(path.join(repo, "index.js"), "console.log('fixture bot v2');\n");
  await execFile("git", ["-C", repo, "add", "index.js"]);
  await execFile("git", ["-C", repo, "commit", "-m", "fixture v2"]);
  const second = await manager.updateTemplate({ ref: "main" });
  assert.notEqual(first.commit, second.commit);

  const retry = await manager.deploy({ deploymentId: "pinned-customer", sessionValue: "PINNED12" });
  assert.equal(retry.templateCommit, first.commit, "retry remains pinned to deployment's original version");
  const result = await manager.cleanupUnusedImages();
  assert.equal(result.customerDataDeleted, false);
  assert.deepEqual(docker.removedImages, [], "the original image remains referenced by a stopped/running customer container");
  assert.equal(existing.templateCommit, first.commit);
});

test("reports ready only when an explicit runtime health check succeeds", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  await manager.updateTemplate({ ref: "main" });
  const result = await manager.deploy({
    deploymentId: "healthy-customer",
    sessionValue: "HEALTHY12",
    healthCheck: async ({ containerId }) => containerId.startsWith("container-"),
  });
  assert.equal(result.status, "ready");
  assert.equal(result.healthVerified, true);
  assert.equal(result.runtimeHealth, "healthy");
});

test("cleans an unreferenced old image and source only after a new version is current", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  const first = await manager.updateTemplate({ ref: "main" });
  await writeFile(path.join(repo, "index.js"), "console.log('fixture bot v2');\n");
  await execFile("git", ["-C", repo, "add", "index.js"]);
  await execFile("git", ["-C", repo, "commit", "-m", "fixture v2"]);
  const second = await manager.updateTemplate({ ref: "main" });

  const result = await manager.cleanupUnusedImages();
  assert.equal(result.customerDataDeleted, false);
  assert.deepEqual(result.removedSources, [first.commit]);
  assert.equal(docker.images.has(first.imageTag), false);
  assert.equal(docker.images.has(second.imageTag), true, "current image remains installed");
});

test("keeps image and source versions referenced only by pending deployment metadata", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  const first = await manager.updateTemplate({ ref: "main" });
  await writeFile(path.join(repo, "index.js"), "console.log('fixture bot v2');\n");
  await execFile("git", ["-C", repo, "add", "index.js"]);
  await execFile("git", ["-C", repo, "commit", "-m", "fixture v2"]);
  const second = await manager.updateTemplate({ ref: "main" });

  const pendingDirectory = path.join(root, "customers", "0123456789abcdef01234567");
  await mkdir(pendingDirectory, { recursive: true });
  await writeFile(path.join(pendingDirectory, "deployment.json"), JSON.stringify({ deploymentId: "pending", templateCommit: first.commit }));
  const result = await manager.cleanupUnusedImages();
  assert.deepEqual(result.removedSources, []);
  assert.equal(docker.images.has(first.imageTag), true, "image is protected by deployment metadata");
  assert.equal(docker.images.has(second.imageTag), true, "current version is protected");
});

test("skips all artifact cleanup if any deployment record cannot be verified", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  const first = await manager.updateTemplate({ ref: "main" });
  await writeFile(path.join(repo, "index.js"), "console.log('fixture bot v2');\n");
  await execFile("git", ["-C", repo, "add", "index.js"]);
  await execFile("git", ["-C", repo, "commit", "-m", "fixture v2"]);
  await manager.updateTemplate({ ref: "main" });
  const uncertainDirectory = path.join(root, "customers", "fedcba9876543210fedcba98");
  await mkdir(uncertainDirectory, { recursive: true });
  await writeFile(path.join(uncertainDirectory, "deployment.json"), "not-json");

  const result = await manager.cleanupUnusedImages();
  assert.equal(result.cleanupSkipped, "unverified-deployment-reference");
  assert.deepEqual(docker.removedImages, []);
  assert.equal(docker.images.has(first.imageTag), true);
  assert.ok(await readFile(path.join(root, "templates", "keith", "versions", first.commit, "template.json"), "utf8"));
});

test("refuses to reuse a conflicting Docker network owned by another deployment", async () => {
  const root = await tempRoot();
  const repo = await makeKeithRepo(path.join(root, "keith-source"));
  const docker = new FakeDocker();
  const manager = await managerFor(root, repo, docker);
  await manager.updateTemplate({ ref: "main" });
  const networkName = `keith-net-${(await import("node:crypto")).createHash("sha256").update("network-customer").digest("hex").slice(0, 24)}`;
  docker.networks.add(networkName);
  docker.networkConflicts.set(networkName, { "org.scanty.template": "other-app", "org.scanty.deployment-id": "other-customer" });
  await assert.rejects(() => manager.deploy({ deploymentId: "network-customer", sessionValue: "NETWORK12" }), /network-name conflict/);
  assert.equal(docker.containerConfigs.length, 0, "no container is created on a foreign network");
  assert.equal(docker.networkConflicts.get(networkName)["org.scanty.deployment-id"], "other-customer", "the existing network is not modified");
});
