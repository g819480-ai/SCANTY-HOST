// Loads the real route handlers with an in-memory database and a fake login.
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";

export const store = {};
const matches = (doc, filter) => Object.entries(filter).every(([key, value]) => {
  if (key === "$expr") return true;
  if (value && typeof value === "object" && "$ne" in value) return [].concat(doc[key] ?? []).every((v) => v !== value.$ne);
  if (value && typeof value === "object" && "$exists" in value) return (key in doc) === value.$exists;
  if (value && typeof value === "object" && "$nin" in value) return !value.$nin.includes(doc[key]);
  return [].concat(doc[key]).includes(value);
});
export function collection(name) {
  const docs = (store[name] ||= []);
  return {
    countDocuments: async () => 0,
    findOne: async (filter) => docs.find((doc) => matches(doc, filter)) || null,
    insertOne: async (doc) => { docs.push({ ...doc }); return { acknowledged: true }; },
    updateOne: async (filter, update) => {
      const doc = docs.find((item) => matches(item, filter));
      if (!doc) return { modifiedCount: 0 };
      Object.assign(doc, update.$set || {});
      for (const key of Object.keys(update.$unset || {})) delete doc[key];
      return { modifiedCount: 1 };
    },
  };
}
globalThis.__scantyFake = {
  db: { collection },
  client: { startSession: () => ({ withTransaction: (fn) => fn(), endSession: async () => {} }) },
};

const fakes = {
  "@/lib/mongodb": "export const getDatabase = async () => globalThis.__scantyFake.db; export const getMongoClient = async () => globalThis.__scantyFake.client;",
  "@/lib/auth": "export const SESSION_COOKIE = 'scanty_session'; export const verifySessionToken = async () => ({ sub: 'user-1' });",
  "@/lib/users": "export const getUserById = async () => ({ id: 'user-1' });",
};
const root = new URL("../", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (fakes[specifier]) return { url: `data:text/javascript,${encodeURIComponent(fakes[specifier])}`, shortCircuit: true };
    if (specifier === "next/server") return next("next/server.js", context);
    const local = specifier.startsWith("@/") ? new URL(specifier.slice(2), root)
      : specifier.startsWith("./") && context.parentURL?.startsWith(root.href) && !context.parentURL.includes("node_modules")
        ? new URL(specifier, context.parentURL) : null;
    if (local && existsSync(new URL(`${local.href}.ts`))) return { url: `${local.href}.ts`, shortCircuit: true };
    return next(specifier, context);
  },
});

export const load = (path) => import(pathToFileURL(new URL(path, root).pathname).href);
