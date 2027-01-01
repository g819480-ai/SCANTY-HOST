
"use strict";

// Universal SCANTY HOST Baileys socket-factory hook.
// Does not depend on bot names or repository names.

const fs = require("node:fs");
const path = require("node:path");

const FACTORY_LINES = [
  [
    /^export default makeWASocket;$/m,
    adapter =>
      `import __scantyHost from ${adapter};\n` +
      `export default __scantyHost.wrapSocketFactory(makeWASocket);`
  ],
  [
    /^exports\.default = makeWASocket;$/m,
    adapter =>
      `exports.default = require(${adapter}).wrapSocketFactory(makeWASocket);`
  ],
  [
    /^var Socket_default = makeWASocket;$/m,
    adapter =>
      `var Socket_default = require(${adapter}).wrapSocketFactory(makeWASocket);`
  ]
];

function patchSource(source, adapterPath) {
  if (
    typeof source !== "string" ||
    typeof adapterPath !== "string"
  ) {
    return null;
  }

  const adapter = JSON.stringify(adapterPath);

  for (const [pattern, replacement] of FACTORY_LINES) {
    if (!pattern.test(source)) continue;

    let patched = source.replace(
      pattern,
      () => replacement(adapter)
    );

    patched = patched.replace(
      /^exports\.makeWASocket = makeWASocket;$/m,
      "exports.makeWASocket = exports.default;"
    );

    return patched;
  }

  return null;
}

function packageDirectories(nodeModules) {
  if (!fs.existsSync(nodeModules)) return [];

  const found = [];

  for (const entry of fs.readdirSync(nodeModules, {
    withFileTypes: true
  })) {
    if (
      !entry.isDirectory() ||
      entry.name.startsWith(".")
    ) {
      continue;
    }

    const directory = path.join(nodeModules, entry.name);

    if (entry.name.startsWith("@")) {
      for (const child of fs.readdirSync(directory, {
        withFileTypes: true
      })) {
        if (!child.isDirectory()) continue;

        const packagePath = path.join(directory, child.name);

        found.push(packagePath);
        found.push(
          ...packageDirectories(
            path.join(packagePath, "node_modules")
          )
        );
      }

      continue;
    }

    found.push(directory);
    found.push(
      ...packageDirectories(
        path.join(directory, "node_modules")
      )
    );
  }

  return found;
}

function patchSocketFactories(root, adapterPath) {
  const patched = [];

  const directories = packageDirectories(
    path.join(root, "node_modules")
  );

  for (const directory of directories) {
    const file = path.join(
      directory,
      "lib",
      "Socket",
      "index.js"
    );

    if (!fs.existsSync(file)) continue;

    let source;

    try {
      source = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }

    const result = patchSource(source, adapterPath);

    if (result === null) continue;

    try {
      fs.writeFileSync(file, result, "utf8");
      patched.push(path.relative(root, directory));
    } catch {
      // Never prevent a bot from starting because of the hook.
    }
  }

  return patched;
}

if (require.main === module) {
  try {
    const patched = patchSocketFactories(
      __dirname,
      path.join(
        __dirname,
        ".scanty-host-owner-adapter.cjs"
      )
    );

    if (patched.length) {
      console.log(
        "SCANTY HOST owner detection attached to: " +
        patched.join(", ")
      );
    } else {
      console.log(
        "SCANTY HOST: no supported Baileys socket factory found. " +
        "Bot startup will continue normally."
      );
    }
  } catch (error) {
    console.log(
      "SCANTY HOST owner detection not attached: " +
      error.message
    );
  }
}

module.exports = {
  patchSource,
  patchSocketFactories
};
