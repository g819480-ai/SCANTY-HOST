
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";

export const store = {};

function matchesValue(actual, condition, exists) {
  if (
    condition &&
    typeof condition === "object" &&
    !Array.isArray(condition) &&
    !(condition instanceof Date)
  ) {
    for (const [operator, expected] of Object.entries(condition)) {
      if (operator === "$exists") {
        if (exists !== expected) return false;
      } else if (operator === "$ne") {
        if (Array.isArray(actual)
          ? actual.includes(expected)
          : actual === expected) return false;
      } else if (operator === "$nin") {
        if (expected.includes(actual)) return false;
      } else if (operator === "$in") {
        if (!expected.includes(actual)) return false;
      } else {
        return false;
      }
    }
    return true;
  }

  if (Array.isArray(actual)) return actual.includes(condition);
  return actual === condition;
}

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === "$expr") return true;

    if (key === "$or") {
      return condition.some((branch) => matches(doc, branch));
    }

    if (key === "$and") {
      return condition.every((branch) => matches(doc, branch));
    }

    if (key === "$nor") {
      return !condition.some((branch) => matches(doc, branch));
    }

    const exists = Object.prototype.hasOwnProperty.call(doc, key);

    return matchesValue(doc[key], condition, exists);
  });
}

export function collection(name) {
  const docs = (store[name] ||= []);

  return {
    countDocuments: async (filter = {}) =>
      docs.filter((doc) => matches(doc, filter)).length,

    findOne: async (filter = {}) =>
      docs.find((doc) => matches(doc, filter)) || null,

    insertOne: async (doc) => {
      docs.push({ ...doc });
      return { acknowledged: true, insertedId: doc._id };
    },

    updateOne: async (filter, update) => {
      const doc = docs.find((item) => matches(item, filter));

      if (!doc) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };

      Object.assign(doc, update.$set || {});

      for (const key of Object.keys(update.$unset || {})) {
        delete doc[key];
      }

      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    },

    deleteOne: async (filter) => {
      const index = docs.findIndex((doc) => matches(doc, filter));

      if (index === -1) {
        return { acknowledged: true, deletedCount: 0 };
      }

      docs.splice(index, 1);
      return { acknowledged: true, deletedCount: 1 };
    },

    find: (filter = {}) => ({
      toArray: async () => docs.filter((doc) => matches(doc, filter)),
    }),
  };
}

globalThis.__scantyFake = {
  db: { collection },
  client: {
    startSession: () => ({
      withTransaction: (fn) => fn(),
      endSession: async () => {},
    }),
  },
};

const fakes = {
  "@/lib/mongodb":
    "export const getDatabase = async () => globalThis.__scantyFake.db; export const getMongoClient = async () => globalThis.__scantyFake.client;",
  "@/lib/auth":
    "export const SESSION_COOKIE = 'scanty_session'; export const verifySessionToken = async () => ({ sub: 'user-1' });",
  "@/lib/users":
    "export const getUserById = async () => ({ id: 'user-1' });",
};

const root = new URL("../", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (fakes[specifier]) {
      return {
        url: `data:text/javascript,${encodeURIComponent(fakes[specifier])}`,
        shortCircuit: true,
      };
    }

    if (specifier === "next/server") {
      return next("next/server.js", context);
    }

    const local = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), root)
      : specifier.startsWith("./") &&
          context.parentURL?.startsWith(root.href) &&
          !context.parentURL.includes("node_modules")
        ? new URL(specifier, context.parentURL)
        : null;

    if (local && existsSync(new URL(`${local.href}.ts`))) {
      return { url: `${local.href}.ts`, shortCircuit: true };
    }

    return next(specifier, context);
  },
});

export const load = (path) =>
  import(pathToFileURL(new URL(path, root).pathname).href);
