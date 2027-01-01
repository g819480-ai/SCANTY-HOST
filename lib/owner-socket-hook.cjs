"use strict";

// Runs inside the bot image after dependencies are installed. It wraps the
// socket factory of every Baileys-family package, so detection attaches without
// editing the bot's own (often obfuscated or downloaded at runtime) source.

const fs = require("node:fs");
const path = require("node:path");

const FACTORY_LINES = [
  // ES modules
  [/^export default makeWASocket;$/m, (adapter) =>
    `import __scantyHost from ${adapter};\nexport default __scantyHost.wrapSocketFactory(makeWASocket);`],
  // CommonJS (compiled TypeScript)
  [/^exports\.default = makeWASocket;$/m, (adapter) =>
    `exports.default = require(${adapter}).wrapSocketFactory(makeWASocket);`],
  // CommonJS (bundled with esbuild)
  [/^var Socket_default = makeWASocket;$/m, (adapter) =>
    `var Socket_default = require(${adapter}).wrapSocketFactory(makeWASocket);`],
];

function patchSource(source, adapterPath) {
  const adapter = JSON.stringify(adapterPath);
  for (const [pattern, replacement] of FACTORY_LINES) {
    if (!pattern.test(source)) continue;
    let patched = source.replace(pattern, () => replacement(adapter));
    patched = patched.replace(
      /^exports\.makeWASocket = makeWASocket;$/m,
      "exports.makeWASocket = exports.default;",
    );
    return patched;
  }
  return null;
}

function packageDirectories(nodeModules) {
  if (!fs.existsSync(nodeModules)) return [];
  const found = [];
  for (const entry of fs.readdirSync(nodeModules, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const directory = path.join(nodeModules, entry.name);
    const packages = entry.name.startsWith("@")
      ? fs.readdirSync(directory, { withFileTypes: true })
          .filter((child) => child.isDirectory())
          .map((child) => path.join(directory, child.name))
      : [directory];
    for (const item of packages) {
      found.push(item, ...packageDirectories(path.join(item, "node_modules")));
    }
  }
  return found;
}

function patchSocketFactories(root, adapterPath) {
  const patched = [];
  for (const directory of packageDirectories(path.join(root, "node_modules"))) {
    const file = path.join(directory, "lib", "Socket", "index.js");
    if (!fs.existsSync(file)) continue;
    const result = patchSource(fs.readFileSync(file, "utf8"), adapterPath);
    if (result === null) continue;
    fs.writeFileSync(file, result);
    patched.push(path.relative(root, directory));
  }
  return patched;
}

if (require.main === module) {
  try {
    const patched = patchSocketFactories(
      __dirname,
      path.join(__dirname, ".scanty-host-owner-adapter.cjs"),
    );
    console.log(
      patched.length
        ? `SCANTY HOST owner detection attached to: ${patched.join(", ")}`
        : "SCANTY HOST owner detection unavailable for this bot; set OWNER_NUMBER manually.",
    );
  } catch (error) {
    console.log(`SCANTY HOST owner detection not attached: ${error.message}`);
  }
}

module.exports = { patchSource, patchSocketFactories };
