
"use strict";

// Attaches SCANTY HOST owner detection to Baileys-family socket factories.
// The bot's own source code does not need to be modified.

const fs = require("node:fs");
const path = require("node:path");

const FACTORY_LINES = [
  // Baileys ES module
  [
    /^export default makeWASocket;$/m,
    adapter =>
      `import __scantyHost from ${adapter};\n` +
      `export default __scantyHost.wrapSocketFactory(makeWASocket);`
  ],

  // CommonJS compiled TypeScript
  [
    /^exports\.default = makeWASocket;$/m,
    adapter =>
      `exports.default = require(${adapter}).wrapSocketFactory(makeWASocket);`
  ],

  // CommonJS bundled with esbuild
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

    // Keep the named CommonJS export pointing to the wrapped factory.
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

  for (
    const entry of fs.readdirSync(nodeModules, {
      withFileTypes: true
    })
  ) {
    if (
      !entry.isDirectory() ||
      entry.name.startsWith(".")
    ) {
      continue;
    }

    const directory = path.join(
      nodeModules,
      entry.name
    );

    if (entry.name.startsWith("@")) {
      const scopedPackages = fs.readdirSync(
        directory,
        { withFileTypes: true }
      );

      for (const child of scopedPackages) {
        if (!child.isDirectory()) continue;

        const packagePath = path.join(
          directory,
          child.name
        );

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

    const result = patchSource(
      source,
      adapterPath
    );

    if (result === null) continue;

    try {
      fs.writeFileSync(file, result, "utf8");

      patched.push(
        path.relative(root, directory)
      );
    } catch {
      // A package that cannot be patched must not stop bot startup.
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

    if (patched.length > 0) {
      console.log(
        "SCANTY HOST owner detection attached to: " +
        patched.join(", ")
      );
    } else {
      console.log(
        "SCANTY HOST owner detection could not find a supported " +
        "Baileys socket factory. Bot startup will continue."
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
