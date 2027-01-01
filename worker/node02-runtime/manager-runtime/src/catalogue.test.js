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

const expected = {
  "keith-md": {
    sessionVariable: "SESSION",
    startCommand: ["node", "index.js"],
    buildCommand: "npm install"
  },
  "bwm-xmd": {
    sessionVariable: "SESSION",
    startCommand: ["node", "index.js"],
    buildCommand: "npm install"
  },
  "cypherx": {
    sessionVariable: "SESSION_ID",
    startCommand: ["node", "index.js"],
    buildCommand: "npm install"
  },
  "toxic-md": {
    sessionVariable: "SESSION",
    startCommand: ["npm", "start"],
    buildCommand: "npm install"
  },
  "atassa-md": {
    sessionVariable: "SESSION_ID",
    startCommand: ["node", "index.js"],
    buildCommand: "npm install"
  },
  "mega-md": {
    sessionVariable: "SESSION_ID",
    startCommand: ["node", "index.js"],
    buildCommand: "npm install"
  },
  "ultra-guru": {
    sessionVariable: "SESSION",
    startCommand: ["node", "index.js"],
    buildCommand: "yarn install"
  },
  "scanty-md": {
    sessionVariable: "SESSION_ID",
    startCommand: ["node", "bot.js"],
    buildCommand: "npm install"
  },
  "malonex": {
    sessionVariable: "SESSION",
    startCommand: ["npm", "start"],
    buildCommand: "npm install"
  },
  "wolf-bot": {
    sessionVariable: "SESSION_ID",
    startCommand: ["yarn", "start"],
    buildCommand: "yarn install"
  },
  "tesla-md": {
    sessionVariable: "SESSION",
    startCommand: ["yarn", "start"],
    buildCommand: "yarn install"
  },
  "light-md": {
    sessionVariable: "SESSION_ID",
    startCommand: ["npm", "start"],
    buildCommand: "npm install"
  },
  "bmedia-md": {
    sessionVariable: "SESSION_ID",
    startCommand: ["npm", "start"],
    buildCommand: "npm install"
  }
};

test("worker catalogue contains exactly the supported bots", () => {
  const catalogue = require("./catalogue").templates;

  assert.deepEqual(
    Object.keys(catalogue).sort(),
    Object.keys(expected).sort()
  );
});

test("shared worker catalogue preserves each bot's configuration", () => {
  for (const [id, config] of Object.entries(expected)) {
    const template = getTemplate(id);

    assert.ok(template, `${id} must be available`);
    assert.equal(template.sessionVariable, config.sessionVariable, id);
    assert.deepEqual(template.startCommand, config.startCommand, id);
    assert.equal(
      template.buildCommand || "npm install",
      config.buildCommand,
      id
    );
    assert.ok(template.repository, `${id} must have its own source repository`);
  }
});

test("retains per-bot environment configuration", () => {
  assert.equal(getTemplate("bwm-xmd").extraEnv.MODE, "public");
  assert.equal(getTemplate("ultra-guru").extraEnv.MODE, "public");
  assert.equal(getTemplate("bmedia-md").extraEnv.SESSION_DB_NAME, "bmedia_sessions");
});

test("shared Docker environment passes each configured session variable", () => {
  process.env.AIC_QUEUE_ENCRYPTION_KEY =
    Buffer.alloc(32, 7).toString("base64");

  process.env.WEBSITE_URL = "https://scanty.example/";

  const session = "test-session-value";
  const token = "deployment-callback-token";

  for (const id of Object.keys(expected)) {
    const template = getTemplate(id);

    const environment = buildContainerEnvironment(
      "deployment-123",
      {
        encryptedOwnerCallbackToken: encryptWorkerSecret(token)
      },
      template,
      session
    );

    assert.equal(environment[template.sessionVariable], session, id);
    assert.equal(
      environment.SCANTY_HOST_DEPLOYMENT_ID,
      "deployment-123"
    );
    assert.equal(
      environment.SCANTY_HOST_OWNER_CALLBACK_URL,
      "https://scanty.example/api/aic/owner-number"
    );
    assert.equal(
      environment.SCANTY_HOST_OWNER_CALLBACK_TOKEN,
      token
    );
  }
});
