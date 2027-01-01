import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);

// Fake libraries in the three shapes real Baileys forks ship. No WhatsApp.
const SHAPES = {
  esm: ['{"type":"module"}', "const makeWASocket = (c) => c.socket;\nexport default makeWASocket;\n",
    'const m = await import("./node_modules/lib-x/lib/Socket/index.js"); const make = m.default;'],
  cjs: ["{}", "const makeWASocket = (c) => c.socket;\nexports.default = makeWASocket;\nexports.makeWASocket = makeWASocket;\n",
    'const { makeWASocket: make } = (await import("./node_modules/lib-x/lib/Socket/index.js")).default;'],
  bundled: ["{}", "module.exports = { get default() { return Socket_default; } };\nconst makeWASocket = (c) => c.socket;\nvar Socket_default = makeWASocket;\n",
    'const make = (await import("./node_modules/lib-x/lib/Socket/index.js")).default.default;'],
};

for (const [shape, [manifest, library, loader]] of Object.entries(SHAPES)) {
  test(`hook attaches owner detection to an authenticated socket event (${shape})`, () => {
    const root = mkdtempSync(path.join(tmpdir(), "hook-"));
    const socketDir = path.join(root, "node_modules/lib-x/lib/Socket");
    mkdirSync(socketDir, { recursive: true });
    writeFileSync(path.join(root, "node_modules/lib-x/package.json"), manifest);
    writeFileSync(path.join(socketDir, "index.js"), library);
    copyFileSync("lib/owner-number-adapter.cjs", path.join(root, ".scanty-host-owner-adapter.cjs"));
    cpSync("lib/owner-socket-hook.cjs", path.join(root, ".scanty-host-socket-hook.cjs"));
    execFileSync("node", [".scanty-host-socket-hook.cjs"], { cwd: root });
    writeFileSync(path.join(root, "run.mjs"), `${loader}
      import { EventEmitter } from "node:events";
      const sent = [];
      globalThis.fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return { ok: true, status: 200,
        json: async () => ({ success: true, accepted: true, ownerNumber: "233241234567" }) }; };
      const socket = { ev: new EventEmitter(), user: { id: "233241234567:1@s.whatsapp.net" } };
      make({ socket });
      for (let i = 0; i < 2; i++) { socket.ev.emit("connection.update", { connection: "open" }); await new Promise((r) => setTimeout(r, 20)); }
      console.log(JSON.stringify([sent.length, process.env.OWNER_NUMBER]));`);
    const output = execFileSync("node", ["run.mjs"], { cwd: root, encoding: "utf8", env: {
      PATH: process.env.PATH, SCANTY_HOST_OWNER_DEPLOYMENT_ID: "deployment-1",
      SCANTY_HOST_OWNER_CALLBACK_URL: "https://x.test/cb", SCANTY_HOST_OWNER_CALLBACK_TOKEN: "t" } });
    assert.deepEqual(JSON.parse(output.trim()), [1, "233241234567"]);
    rmSync(root, { recursive: true, force: true });
  });
}

test("worker applies a detected number only when no owner is configured", () => {
  process.env.AIC_QUEUE_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString("base64");
  const { applyDetectedOwner } = require("../worker/node02-runtime/manager-runtime/src/docker-runtime.js");
  const { encryptWorkerSecret } = require("../worker/node02-runtime/manager-runtime/src/security.js");
  const record = { encryptedOwnerNumber: encryptWorkerSecret("233241234567") };
  assert.equal(applyDetectedOwner({}, record).OWNER_NUMBER, "233241234567");
  assert.deepEqual(applyDetectedOwner({ OWNER_NUMBER: "111" }, record), { OWNER_NUMBER: "111" });
});
