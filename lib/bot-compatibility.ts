import type { Bot } from "@/lib/bots";

const GITHUB_API = "https://api.github.com";
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_SOURCE_FILES = 24;
const MAX_SOURCE_BYTES = 96_000;

export type BotCompatibility = {
  version: 1;
  repository: string;
  branch: string;
  sessionEnvVar: string;
  supportedSessionEnvVars: string[];
  nodeVersion: string | null;
  packageManager: "npm" | "yarn" | "pnpm" | "bun";
  installCommand: string;
  startCommand: string;
  detectedFrom: string[];
};

type GithubTreeEntry = { path: string; type: string; size?: number };

function pathIsSource(path: string) {
  return /\.(?:js|cjs|mjs|ts|cts|mts|json|ya?ml|toml)$/i.test(path) &&
    !/(?:^|\/)(?:node_modules|vendor|dist|build|\.git)(?:\/|$)/i.test(path);
}

function isEnvExample(path: string) {
  return /(?:^|\/)(?:\.env(?:\.[\w.-]+)?(?:\.example|\.sample|\.template)?|env(?:\.example|\.sample|\.template)?|example\.env)$/i.test(path);
}

function sessionNamesFromText(text: string): string[] {
  const names = new Set<string>();
  const patterns = [
    /(?:process\s*\.\s*env|import\.meta\.env|Bun\.env)\s*(?:\.\s*([A-Z][A-Z0-9_]*)|\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\])/g,
    /^\s*([A-Z][A-Z0-9_]*)\s*=/gm,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const name = (match[1] || match[2] || "").toUpperCase();
      if (/^(?:WHATSAPP_)?SESSION(?:_ID)?$/.test(name)) names.add(name);
    }
  }
  return [...names];
}

function detectPackageManager(paths: Set<string>, manifest: Record<string, any>) {
  const declared = String(manifest.packageManager || "").toLowerCase();
  if (declared.startsWith("pnpm@") || paths.has("pnpm-lock.yaml")) return "pnpm" as const;
  if (declared.startsWith("yarn@") || paths.has("yarn.lock")) return "yarn" as const;
  if (declared.startsWith("bun@") || paths.has("bun.lock") || paths.has("bun.lockb")) return "bun" as const;
  return "npm" as const;
}

function installCommand(manager: BotCompatibility["packageManager"], paths: Set<string>) {
  if (manager === "npm") return paths.has("package-lock.json") ? "npm ci" : "npm install";
  if (manager === "yarn") return "yarn install --immutable";
  if (manager === "pnpm") return "pnpm install --frozen-lockfile";
  return "bun install --frozen-lockfile";
}

function startCommand(manifest: Record<string, any>, files: Set<string>) {
  const start = manifest.scripts?.start;
  if (typeof start === "string" && start.trim()) {
    const manager = typeof manifest.packageManager === "string"
      ? manifest.packageManager.split("@")[0].toLowerCase()
      : "npm";
    return `${manager === "yarn" ? "yarn" : manager === "pnpm" ? "pnpm" : manager === "bun" ? "bun" : "npm"} start`;
  }
  for (const entry of ["index.js", "bot.js", "main.js", "src/index.js", "src/bot.js", "index.ts", "src/index.ts"]) {
    if (files.has(entry)) return entry.endsWith(".ts") ? `node ${entry}` : `node ${entry}`;
  }
  return "";
}

async function githubJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Unable to inspect bot repository (GitHub returned ${response.status}).`);
  return response.json() as Promise<T>;
}

async function githubText(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), cache: "no-store" });
  if (!response.ok) throw new Error(`Unable to inspect bot configuration (GitHub returned ${response.status}).`);
  return (await response.text()).slice(0, MAX_SOURCE_BYTES);
}

export async function inspectBotCompatibility(bot: Bot, repository: string): Promise<BotCompatibility> {
  const [owner, repo] = repository.split("/");
  if (!owner || !repo || repository.split("/").length !== 2) {
    throw new Error("Unsupported repository structure: expected an owner/repository GitHub source.");
  }
  const branch = bot.branch?.trim() || "main";
  const tree = await githubJson<{ tree?: GithubTreeEntry[]; truncated?: boolean }>(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );
  if (!Array.isArray(tree.tree) || !tree.tree.some((entry) => entry.path === "package.json" && entry.type === "blob")) {
    throw new Error("Unsupported repository structure: a Node.js package.json was not found.");
  }

  const paths = new Set(tree.tree.filter((entry) => entry.type === "blob").map((entry) => entry.path));
  const packageText = await githubText(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/package.json`);
  let manifest: Record<string, any>;
  try {
    manifest = JSON.parse(packageText);
  } catch {
    throw new Error("Unsupported repository structure: package.json is invalid.");
  }

  const examples = tree.tree
    .filter((entry) => entry.type === "blob" && isEnvExample(entry.path) && (entry.size ?? 0) <= MAX_SOURCE_BYTES)
    .slice(0, 8);
  const sourceFiles = tree.tree
    .filter((entry) => entry.type === "blob" && pathIsSource(entry.path) && !isEnvExample(entry.path) && entry.path !== "package.json" && (entry.size ?? 0) <= MAX_SOURCE_BYTES)
    .sort((a, b) => {
      const rank = (path: string) => /^(?:index|bot|main)\.(?:[cm]?[jt]s)$/.test(path) ? 0 : /(?:config|auth|session|env|settings)/i.test(path) ? 1 : 2;
      return rank(a.path) - rank(b.path) || a.path.localeCompare(b.path);
    })
    .slice(0, MAX_SOURCE_FILES);
  const detectedNames = new Set<string>();
  const evidence: string[] = ["package.json"];
  let dockerfileNodeVersion: string | null = null;
  if (paths.has("Dockerfile")) {
    try {
      const dockerfile = await githubText(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/Dockerfile`);
      const base = dockerfile.match(/^\s*FROM\s+(?:--platform=\S+\s+)?(?:\S+\/)?node:(\d+)(?:[.-][^\s]+)?/im);
      if (base) {
        dockerfileNodeVersion = base[1];
        evidence.push("Dockerfile");
      }
    } catch {
      // package.json runtime metadata remains authoritative when Dockerfile is unavailable.
    }
  }
  const scanResults = await Promise.all([...examples, ...sourceFiles].map(async (entry) => {
    try {
      const content = await githubText(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${entry.path.split("/").map(encodeURIComponent).join("/")}`);
      return { path: entry.path, names: sessionNamesFromText(content) };
    } catch {
      // A nonessential source file may disappear between reading the tree and fetching it.
      return { path: entry.path, names: [] as string[] };
    }
  }));
  for (const result of scanResults) {
    if (result.names.length) {
      result.names.forEach((name) => detectedNames.add(name));
      evidence.push(result.path);
    }
  }

  const supportedSessionEnvVars = [...detectedNames];
  if (!supportedSessionEnvVars.length && bot.sessionEnvVar && /^(?:WHATSAPP_)?SESSION(?:_ID)?$/.test(bot.sessionEnvVar)) {
    supportedSessionEnvVars.push(bot.sessionEnvVar);
    evidence.push("explicit bot compatibility configuration");
  }
  if (!supportedSessionEnvVars.length) {
    throw new Error("Unable to determine the bot's required session variable from its configuration or source code.");
  }

  const preferred = bot.sessionEnvVar;
  const sessionEnvVar = preferred && supportedSessionEnvVars.includes(preferred)
    ? preferred
    : supportedSessionEnvVars[0];
  const packageManager = detectPackageManager(paths, manifest);
  const start = startCommand(manifest, paths);
  if (!start) throw new Error("Missing start command: package.json has no start script and no supported Node.js entry file was found.");

  return {
    version: 1,
    repository,
    branch,
    sessionEnvVar,
    supportedSessionEnvVars,
    nodeVersion: typeof manifest.engines?.node === "string" ? manifest.engines.node : dockerfileNodeVersion,
    packageManager,
    installCommand: installCommand(packageManager, paths),
    startCommand: start,
    detectedFrom: [...new Set(evidence)],
  };
}
