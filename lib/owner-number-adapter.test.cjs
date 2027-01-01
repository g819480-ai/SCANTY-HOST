"use strict";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const {
  attachOwnerNumberDetection,
  detectOwnerNumber,
  normalizeWhatsAppNumber,
} = require("./owner-number-adapter.cjs");

const originalFetch = global.fetch;
const originalEnvironment = {
  deployment: process.env.SCANTY_HOST_OWNER_DEPLOYMENT_ID,
  url: process.env.SCANTY_HOST_OWNER_CALLBACK_URL,
  token: process.env.SCANTY_HOST_OWNER_CALLBACK_TOKEN,
  owner: process.env.OWNER_NUMBER,
};

function configure() {
  process.env.SCANTY_HOST_OWNER_DEPLOYMENT_ID = "deployment-123";
  process.env.SCANTY_HOST_OWNER_CALLBACK_URL =
    "https://scanty.example/api/aic/owner-number";
  process.env.SCANTY_HOST_OWNER_CALLBACK_TOKEN = "private-callback-token";
  delete process.env.OWNER_NUMBER;
}

afterEach(() => {
  global.fetch = originalFetch;
  for (const [key, value] of Object.entries({
    SCANTY_HOST_OWNER_DEPLOYMENT_ID: originalEnvironment.deployment,
    SCANTY_HOST_OWNER_CALLBACK_URL: originalEnvironment.url,
    SCANTY_HOST_OWNER_CALLBACK_TOKEN: originalEnvironment.token,
    OWNER_NUMBER: originalEnvironment.owner,
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("normalizes WhatsApp phone JIDs and rejects non-phone identities", () => {
  assert.equal(
    normalizeWhatsAppNumber("233241234567:4@s.whatsapp.net"),
    "233241234567",
  );
  assert.equal(
    normalizeWhatsAppNumber("15551234567@c.us"),
    "15551234567",
  );
  assert.equal(normalizeWhatsAppNumber("12345@lid"), null);
  assert.equal(normalizeWhatsAppNumber("1555@s.whatsapp.net"), null);
});

test("reports the authenticated socket identity and updates runtime owner config", async () => {
  configure();
  let request;
  let requestCount = 0;
  let updatedOwner;
  global.fetch = async (url, options) => {
    requestCount++;
    request = { url, options };
    return {
      ok: true,
      json: async () => ({
        success: true,
        accepted: true,
        ownerNumber: "233241234568",
      }),
    };
  };

  const socket = {
    user: { id: "233241234568:12@s.whatsapp.net" },
  };
  const ownerNumber = await detectOwnerNumber(socket, {
    onOwnerNumber: async (number) => {
      updatedOwner = number;
    },
  });
  const repeatedOwnerNumber = await detectOwnerNumber(socket, {
    onOwnerNumber: async () => {
      updatedOwner = "duplicate";
    },
  });

  assert.equal(ownerNumber, "233241234568");
  assert.equal(repeatedOwnerNumber, "233241234568");
  assert.equal(requestCount, 1);
  assert.equal(updatedOwner, "233241234568");
  assert.equal(process.env.OWNER_NUMBER, "233241234568");
  assert.equal(request.url, process.env.SCANTY_HOST_OWNER_CALLBACK_URL);
  assert.equal(
    request.options.headers.authorization,
    "Bearer private-callback-token",
  );
  assert.deepEqual(JSON.parse(request.options.body), {
    deploymentId: "deployment-123",
    jid: socket.user.id,
  });
});

test("attaches to open connection events and safely ignores callback failures", async () => {
  configure();
  const listeners = new Map();
  const socket = {
    user: { id: "233241234569@s.whatsapp.net" },
    ev: {
      on: (name, listener) => listeners.set(name, listener),
      off: (name) => listeners.delete(name),
    },
  };
  global.fetch = async () => {
    throw new Error("unavailable");
  };

  const detach = attachOwnerNumberDetection(socket);
  assert.equal(listeners.has("connection.update"), true);
  listeners.get("connection.update")({ connection: "open" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(process.env.OWNER_NUMBER, undefined);
  detach();
  assert.equal(listeners.has("connection.update"), false);
});

test("keeps an explicit owner number untouched", async () => {
  configure();
  process.env.OWNER_NUMBER = "manual-owner";
  let updated = false;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      success: true,
      accepted: false,
    }),
  });

  const result = await detectOwnerNumber(
    { user: { id: "233241234570@s.whatsapp.net" } },
    { onOwnerNumber: () => { updated = true; } },
  );

  assert.equal(result, null);
  assert.equal(process.env.OWNER_NUMBER, "manual-owner");
  assert.equal(updated, false);
});
