"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { getTemplate } = require("./catalogue");
const { buildContainerEnvironment } = require("./docker-runtime");
const { encryptWorkerSecret } = require("./security");

const originalQueueKey = process.env.AIC_QUEUE_ENCRYPTION_KEY;
const originalWebsiteUrl = process.env.WEBSITE_URL;

test.afterEach(() => {
  if (originalQueueKey === undefined) {
    delete process.env.AIC_QUEUE_ENCRYPTION_KEY;
  } else {
    process.env.AIC_QUEUE_ENCRYPTION_KEY = originalQueueKey;
  }
  if (originalWebsiteUrl === undefined) {
    delete process.env.WEBSITE_URL;
  } else {
    process.env.WEBSITE_URL = originalWebsiteUrl;
  }
});

test("shared worker catalogue preserves each bot's session variable and commands", () => {
  const expected = {
    "keith-md": { sessionVariable: "SESSION", startCommand: ["node", "index.js"] },
    "bwm-xmd": { sessionVariable: "SESSION", startCommand: ["node", "index.js"] },
    "gaaju-md-ultra": { sessionVariable: "SESSION_ID", startCommand: ["node", "index.js"] },
    "dullah-xmd": { sessionVariable: "SESSION", startCommand: ["node", "dullahxmd.js"] },
    "cypherx": { sessionVariable: "SESSION_ID", startCommand: ["node", "index.js"] },
    "toxic-md": { sessionVariable: "SESSION", startCommand: ["node", "index.js"] },
    "shehbaz-md": { sessionVariable: "SESSION_ID", startCommand: ["node", "index.js"] },
    "atassa-md": { sessionVariable: "SESSION_ID", startCommand: ["node", "index.js"] },
    "mega-md": { sessionVariable: "SESSION_ID", startCommand: ["node", "index.js"] },
    "scanty-md": { sessionVariable: "SESSION_ID", startCommand: ["node", "bot.js"] },
    "malonex": { sessionVariable: "SESSION", startCommand: ["node", "index.js"] },
    "wolf-bot": { sessionVariable: "SESSION_ID", startCommand: ["yarn", "start"] },
    "tesla-md": { sessionVariable: "SESSION", startCommand: ["yarn", "start"] },
    "light-md": { sessionVariable: "SESSION_ID", startCommand: ["npm", "start"] },
    "apex-md": { sessionVariable: "SESSION_ID", startCommand: ["yarn", "start"] },
    "asena": { sessionVariable: "SESSION_ID", startCommand: ["bun", "src/index.ts"] },
    "bmedia-md": { sessionVariable: "SESSION_ID", startCommand: ["npm", "start"] },
    "ultra-guru": { sessionVariable: "SESSION", startCommand: ["node", "index.js"] },
  };

  for (const [id, config] of Object.entries(expected)) {
    const template = getTemplate(id);
    assert.ok(template, `${id} must be available to the shared worker`);
    assert.equal(template.sessionVariable, config.sessionVariable, id);
    assert.deepEqual(template.startCommand, config.startCommand, id);
    assert.ok(template.repository, `${id} must have its own source repository`);
  }
});

test("retains per-bot install commands and environment configuration", () => {
  assert.equal(getTemplate("ultra-guru").buildCommand, "yarn install");
  assert.equal(getTemplate("asena").buildCommand, "bun install");
  assert.equal(getTemplate("bwm-xmd").extraEnv.MODE, "public");
  assert.equal(
    getTemplate("apex-md").extraEnv.SESSION_API,
    "https://pairing.drexapp.space",
  );
});

test("shared Docker environment passes each configured session variable", () => {
  process.env.AIC_QUEUE_ENCRYPTION_KEY =
    Buffer.alloc(32, 7).toString("base64");
  process.env.WEBSITE_URL = "https://scanty.example/";
  const session = "test-session-value";
  const token = "deployment-callback-token";

  for (const id of [
    "keith-md",
    "bwm-xmd",
    "gaaju-md-ultra",
    "asena",
  ]) {
    const template = getTemplate(id);
    const environment = buildContainerEnvironment(
      "deployment-123",
      {
        encryptedOwnerCallbackToken: encryptWorkerSecret(token),
      },
      template,
      session,
    );

    assert.equal(environment[template.sessionVariable], session, id);
    assert.equal(environment.SCANTY_HOST_DEPLOYMENT_ID, "deployment-123");
    assert.equal(
      environment.SCANTY_HOST_OWNER_CALLBACK_URL,
      "https://scanty.example/api/aic/owner-number",
    );
    assert.equal(environment.SCANTY_HOST_OWNER_CALLBACK_TOKEN, token);
  }
});
