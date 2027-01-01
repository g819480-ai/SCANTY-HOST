import assert from "node:assert/strict";
import { registerHooks, createRequire } from "node:module";
import test from "node:test";

// The real worker job handler, with a fake database and container runtime.
registerHooks({
  resolve: (specifier, context, next) => specifier === "dotenv"
    ? { url: new URL("./stubs/dotenv.cjs", import.meta.url).href, shortCircuit: true }
    : next(specifier, context),
});

const require = createRequire(import.meta.url);
const base = "../worker/node02-runtime";
const inserted = [];
const started = [];
let existing = null;

const database = require(`${base}/manager-runtime/src/database.js`);
database.getDatabase = () => ({
  collection: () => ({
    findOne: async () => existing,
    insertOne: async (doc) => { inserted.push(doc); },
  }),
});
const runtime = require(`${base}/manager-runtime/src/docker-runtime.js`);
runtime.startBot = async (id) => { started.push(id); return { status: "running" }; };

process.env.SESSION_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
const { createDeployment } = require(`${base}/queue-processor.js`);
const { templates } = require(`${base}/manager-runtime/src/catalogue.js`);

const job = (botId, botConfig) => ({
  deploymentId: "deployment-123", userId: "user-1", botId, sessionId: "session", botConfig,
});
const config = (id) => ({
  ...templates[id],
  startCommand: templates[id].startCommand.join(" "),
  maintenance: undefined,
});

test("worker refuses new SCANTY-MD jobs, including ones that bypass the website", async () => {
  await assert.rejects(createDeployment(job("scanty-md")), /under maintenance/);
  await assert.rejects(createDeployment(job("scanty-md", config("scanty-md"))), /under maintenance/);
  await assert.rejects(createDeployment(job("keith-md", config("scanty-md"))), /under maintenance/);
  assert.equal(inserted.length, 0);
  assert.equal(started.length, 0);
});

test("worker still accepts every other bot", async () => {
  const others = Object.keys(templates).filter((id) => id !== "scanty-md");
  for (const id of others) await createDeployment(job(id, config(id)));
  assert.equal(inserted.length, others.length);
});

test("worker leaves an existing SCANTY-MD deployment as it was", async () => {
  existing = { userId: "user-1", botId: "scanty-md", status: "running", desiredState: "running" };
  const result = await createDeployment(job("scanty-md", config("scanty-md")));
  assert.equal(result.message, "Existing deployment resumed");
});
