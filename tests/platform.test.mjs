
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";
import { collection, load, store } from "./app-harness.mjs";

process.env.AIC_QUEUE_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64");
process.env.MONGODB_URI = "mongodb://host-secret/db";
process.env.MONGO_URI = "mongodb://scanty-secret/db";

const require = createRequire(import.meta.url);
const { templates, getTemplate } = require("../worker/node02-runtime/manager-runtime/src/catalogue.js");
const { NextRequest } = await load("node_modules/next/server.js");
const { BOTS } = await load("lib/bots.ts");
const rules = await load("lib/deployment-config.ts");
const deploy = await load("app/api/deploy/route.ts");
const catalogue = await load("app/api/bwm/catalog/route.ts");
const developer = await load("lib/developer-api.ts");
const developerRoute = await load("app/api/v1/deployments/route.ts");
const owner = await load("app/api/aic/owner-number/route.ts");

const INTENDED = [
  "keith-md",
  "bwm-xmd",
  "cypherx",
  "toxic-md",
  "atassa-md",
  "mega-md",
  "ultra-guru",
  "scanty-md",
  "malonex",
  "wolf-bot",
  "tesla-md",
  "light-md",
  "bmedia-md",
];

const MAINTENANCE = ["scanty-md"];

await collection("users").insertOne({ _id: "user-1" });

await collection("developer_api_keys").insertOne({
  _id: "key-1",
  userId: "user-1",
  keyHash: createHash("sha256").update("test-key").digest("hex"),
});

const session = (id) =>
  id === "scanty-md" ? `SCANTY-MD~${"a".repeat(43)}` : "test-session";

const request = (url, body, token) =>
  new NextRequest(url, {
    method: body ? "POST" : "GET",
    headers: {
      cookie: "scanty_session=x",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

test("app and worker list exactly the same supported bots with the same configuration", () => {
  assert.deepEqual(BOTS.map((b) => b.id).sort(), [...INTENDED].sort());
  assert.deepEqual(Object.keys(templates).sort(), [...INTENDED].sort());

  for (const bot of BOTS) {
    const worker = getTemplate(bot.id);

    assert.ok(worker, `missing worker template for ${bot.id}`);
    assert.equal(bot.repository, worker.repository, bot.id);
    assert.equal(bot.branch, worker.branch, bot.id);
    assert.equal(bot.sessionEnvVar, worker.sessionVariable, bot.id);
    assert.equal(bot.startCommand, worker.startCommand.join(" "), bot.id);
    assert.equal(
      bot.buildCommand || "npm install",
      worker.buildCommand || "npm install",
      bot.id
    );
    assert.deepEqual(bot.extraEnvVars || {}, worker.extraEnv, bot.id);
  }
});

test("BLACK-PANTHER is gone and only the known bots are in maintenance", () => {
  assert.equal(getTemplate("black-panther-md"), null);
  assert.ok(!BOTS.some((b) => b.id.includes("panther")));

  assert.deepEqual(
    BOTS.filter((b) => !rules.isBotDeployable(b)).map((b) => b.id).sort(),
    MAINTENANCE
  );
});

test("catalogue API, dashboard API and developer API agree for every bot", async () => {
  const listed = (
    await (
      await catalogue.GET(request("https://x.test/api/bwm/catalog"))
    ).json()
  ).templates;

  for (const id of INTENDED) {
    const expected = !MAINTENANCE.includes(id);

    assert.equal(
      listed.find((b) => b.id === id)?.availableForDeployment ?? false,
      expected,
      id
    );

    assert.equal(
      listed.some((b) => b.id === id),
      id !== "scanty-md",
      `listed ${id}`
    );

    const response = await deploy.POST(
      request("https://x.test/api/deploy", {
        bot_id: id,
        project_name: "demo",
        session_id: session(id),
        request_id: randomUUID(),
      })
    );

    assert.equal(response.status, expected ? 200 : 503, `dashboard ${id}`);

    const create = developer.createDeveloperDeployment(
      globalThis.__scantyFake.db,
      "user-1",
      {
        botId: id,
        projectName: "demo",
        sessionId: session(id),
        idempotencyKey: randomUUID(),
      }
    );

    if (expected) {
      assert.ok((await create).ownerCallbackTokenHash, `developer ${id}`);
    } else {
      await assert.rejects(create, /under maintenance/, id);
    }
  }

  assert.equal(store.aic_jobs.length, 24);
});

test("SCANTY-MD is refused by both APIs without a charge, job or MONGO_URI requirement", async () => {
  const saved = process.env.MONGO_URI;
  delete process.env.MONGO_URI;

  const count = () => [
    store.wallet_transactions.length,
    store.aic_jobs.length,
    store.bots.length,
  ];

  const before = count();

  const response = await deploy.POST(
    request("https://x.test/api/deploy", {
      bot_id: "scanty-md",
      project_name: "demo",
      session_id: session("scanty-md"),
      request_id: randomUUID(),
    })
  );

  const dashboard = await response.json();

  const api = await developerRoute.POST(
    new NextRequest("https://x.test/api/v1/deployments", {
      method: "POST",
      headers: {
        authorization: "Bearer test-key",
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify({
        botId: "scanty-md",
        projectName: "demo",
        sessionId: session("scanty-md"),
      }),
    })
  );

  const developerBody = await api.json();

  assert.equal(response.status, 503);
  assert.equal(api.status, 503);
  assert.equal(developerBody.error.code, "bot_maintenance");

  for (const message of [dashboard.error, developerBody.error.message]) {
    assert.match(message, /under maintenance/);
    assert.doesNotMatch(message, /MONGO/);
  }

  assert.deepEqual(count(), before);
  process.env.MONGO_URI = saved;
});

test("host database values are hidden from customers and restored on save", () => {
  const shown = rules.hideHostEnv("keith-md", [
    { key: "SESSION", value: "s" },
    { key: "MONGODB_URI", value: "secret" },
  ]);

  assert.deepEqual(shown, [{ key: "SESSION", value: "s" }]);

  const saved = rules.restoreHostEnv(
    "scanty-md",
    [
      { key: "SESSION_ID", value: session("scanty-md") },
      { key: "MONGO_URI", value: "customer-value" },
    ],
    "SESSION_ID"
  );

  assert.equal(
    saved.find((v) => v.key === "MONGO_URI").value,
    process.env.MONGO_URI
  );

  assert.equal(
    saved.find((v) => v.key === "MONGO_SESSION_ID").value,
    session("scanty-md")
  );
});

test("owner callback is authenticated, isolated per deployment and respects an explicit owner", async () => {
  const add = (deploymentId, token, explicit = false) =>
    collection("bots").insertOne({
      deploymentId,
      provider: "scanty-manager",
      managerProvider: "aic",
      status: "running",
      ownerNumberExplicit: explicit,
      ownerCallbackTokenHash: createHash("sha256")
        .update(token)
        .digest("hex"),
    });

  await add("deployment-aaa", "token-a");
  await add("deployment-bbb", "token-b");
  await add("deployment-ccc", "token-c", true);

  for (const deploymentId of [
    "deployment-aaa",
    "deployment-bbb",
    "deployment-ccc",
  ]) {
    await collection("managed_bots").insertOne({
      deploymentId,
      hostingProvider: "aic",
      status: "running",
    });
  }

  const call = async (
    deploymentId,
    token,
    jid = "233241234567:3@s.whatsapp.net"
  ) => {
    const response = await owner.POST(
      request(
        "https://x.test/api/aic/owner-number",
        { deploymentId, jid },
        token
      )
    );

    return [response.status, await response.json()];
  };

  assert.equal((await call("deployment-aaa"))[0], 400);
  assert.equal((await call("deployment-aaa", "wrong"))[0], 401);
  assert.equal((await call("deployment-bbb", "token-a"))[0], 401);

  assert.equal(
    (await call("deployment-aaa", "token-a"))[1].accepted,
    true
  );

  assert.equal(
    (
      await call(
        "deployment-aaa",
        "token-a",
        "233209999999@s.whatsapp.net"
      )
    )[1].accepted,
    false
  );

  assert.equal(
    (await call("deployment-ccc", "token-c"))[1].accepted,
    false
  );

  const docs = store.bots;

  assert.equal(
    docs.find((d) => d.deploymentId === "deployment-bbb").ownerNumberHash,
    undefined
  );

  assert.ok(
    !JSON.stringify(docs).includes("233241234567"),
    "number is stored encrypted"
  );
});
