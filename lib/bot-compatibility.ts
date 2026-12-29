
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
  bunVersion: string | null;
  packageManager: "npm" | "yarn" | "pnpm" | "bun";
  installCommand: string;
  startCommand: string;
  detectedFrom: string[];
};

type GithubTreeEntry = {
  path: string;
  type: string;
  size?: number;
};

type PackageManager = BotCompatibility["packageManager"];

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

      if (/^(?:WHATSAPP_)?SESSION(?:_ID)?$/.test(name)) {
        names.add(name);
      }
    }
  }

  return [...names];
}

function managerFromCommand(command?: string): PackageManager | null {
  const executable = command?.trim().split(/\s+/, 1)[0].toLowerCase();

  if (executable === "npm") return "npm";
  if (executable === "yarn" || executable === "yarnpkg") return "yarn";
  if (executable === "pnpm") return "pnpm";
  if (executable === "bun") return "bun";

  return null;
}

function detectPackageManager(
  paths: Set<string>,
  manifest: Record<string, any>,
  configuredBuild?: string,
): PackageManager {
  // Explicit catalogue configuration takes priority.
  const configured = managerFromCommand(configuredBuild);
  if (configured) return configured;

  const declared = String(manifest.packageManager || "").toLowerCase();

  if (declared.startsWith("pnpm@") || paths.has("pnpm-lock.yaml")) {
    return "pnpm";
  }

  if (declared.startsWith("yarn@") || paths.has("yarn.lock")) {
    return "yarn";
  }

  if (
    declared.startsWith("bun@") ||
    paths.has("bun.lock") ||
    paths.has("bun.lockb")
  ) {
    return "bun";
  }

  return "npm";
}

function defaultInstallCommand(
  manager: PackageManager,
  paths: Set<string>,
) {
  if (manager === "npm") {
    return paths.has("package-lock.json")
      ? "npm ci"
      : "npm install";
  }

  if (manager === "yarn") return "yarn install";
  if (manager === "pnpm") return "pnpm install --frozen-lockfile";

  return "bun install";
}

function startCommand(
  bot: Bot,
  manifest: Record<string, any>,
  manager: PackageManager,
  files: Set<string>,
) {
  const configured = bot.startCommand?.trim();

  const hasStart =
    typeof manifest.scripts?.start === "string" &&
    manifest.scripts.start.trim().length > 0;

  // Preserve lifecycle scripts such as ULTRA GURU and MALONEX prestart.
  if (
    hasStart &&
    typeof manifest.scripts?.prestart === "string" &&
    manifest.scripts.prestart.trim()
  ) {
    return `${manager} start`;
  }

  if (configured) return configured;

  if (hasStart) return `${manager} start`;

  const entries = [
    "index.js",
    "bot.js",
    "main.js",
    "start.js",
    "src/index.js",
    "src/bot.js",
    "index.ts",
    "src/index.ts",
  ];

  for (const entry of entries) {
    if (!files.has(entry)) continue;

    if (entry.endsWith(".ts")) {
      if (manager !== "bun") continue;
      return `bun ${entry}`;
    }

    return `node ${entry}`;
  }

  return "";
}

async function githubJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Unable to inspect bot repository (GitHub returned ${response.status}).`,
    );
  }

  return response.json() as Promise<T>;
}

async function githubText(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Unable to inspect bot configuration (GitHub returned ${response.status}).`,
    );
  }

  return (await response.text()).slice(0, MAX_SOURCE_BYTES);
}

export async function inspectBotCompatibility(
  bot: Bot,
  repository: string,
): Promise<BotCompatibility> {
  const [owner, repo] = repository.split("/");

  if (!owner || !repo || repository.split("/").length !== 2) {
    throw new Error(
      "Unsupported repository structure: expected owner/repository.",
    );
  }

  const branch = bot.branch?.trim() || "main";

  const tree = await githubJson<{
    tree?: GithubTreeEntry[];
    truncated?: boolean;
  }>(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );

  if (tree.truncated) {
    throw new Error(
      "Unable to safely inspect this bot: GitHub returned an incomplete repository file tree.",
    );
  }

  if (
    !Array.isArray(tree.tree) ||
    !tree.tree.some(
      (entry) =>
        entry.path === "package.json" &&
        entry.type === "blob",
    )
  ) {
    throw new Error(
      "Unsupported repository structure: package.json was not found.",
    );
  }

  const paths = new Set(
    tree.tree
      .filter((entry) => entry.type === "blob")
      .map((entry) => entry.path),
  );

  const packageText = await githubText(
    `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/package.json`,
  );

  let manifest: Record<string, any>;

  try {
    manifest = JSON.parse(packageText);
  } catch {
    throw new Error("Repository package.json is invalid.");
  }

  const examples = tree.tree
    .filter(
      (entry) =>
        entry.type === "blob" &&
        isEnvExample(entry.path) &&
        (entry.size ?? 0) <= MAX_SOURCE_BYTES,
    )
    .slice(0, 8);

  const sourceFiles = tree.tree
    .filter(
      (entry) =>
        entry.type === "blob" &&
        pathIsSource(entry.path) &&
        !isEnvExample(entry.path) &&
        entry.path !== "package.json" &&
        (entry.size ?? 0) <= MAX_SOURCE_BYTES,
    )
    .sort((a, b) => {
      const rank = (path: string) =>
        /^(?:index|bot|main|start)\.(?:[cm]?[jt]s)$/.test(path)
          ? 0
          : /(?:config|auth|session|env|settings)/i.test(path)
            ? 1
            : 2;

      return rank(a.path) - rank(b.path) ||
        a.path.localeCompare(b.path);
    })
    .slice(0, MAX_SOURCE_FILES);

  const detectedNames = new Set<string>();
  const evidence: string[] = ["package.json"];

  let dockerfileNodeVersion: string | null = null;

  if (paths.has("Dockerfile")) {
    try {
      const dockerfile = await githubText(
        `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/Dockerfile`,
      );

      const base = dockerfile.match(
        /^\s*FROM\s+(?:--platform=\S+\s+)?(?:\S+\/)?node:(\d+)(?:[.-][^\s]+)?/im,
      );

      if (base) {
        dockerfileNodeVersion = base[1];
        evidence.push("Dockerfile");
      }
    } catch {
      // Continue with package.json runtime metadata.
    }
  }

  const scanResults = await Promise.all(
    [...examples, ...sourceFiles].map(async (entry) => {
      try {
        const content = await githubText(
          `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${entry.path
            .split("/")
            .map(encodeURIComponent)
            .join("/")}`,
        );

        return {
          path: entry.path,
          names: sessionNamesFromText(content),
        };
      } catch {
        return {
          path: entry.path,
          names: [] as string[],
        };
      }
    }),
  );

  for (const result of scanResults) {
    if (result.names.length) {
      result.names.forEach((name) => detectedNames.add(name));
      evidence.push(result.path);
    }
  }

  const supportedSessionEnvVars = [...detectedNames];

  if (
    !supportedSessionEnvVars.length &&
    bot.sessionEnvVar &&
    /^(?:WHATSAPP_)?SESSION(?:_ID)?$/.test(bot.sessionEnvVar)
  ) {
    supportedSessionEnvVars.push(bot.sessionEnvVar);
    evidence.push("explicit bot compatibility configuration");
  }

  if (!supportedSessionEnvVars.length) {
    throw new Error(
      "Unable to determine the bot's required session variable from its source or configuration.",
    );
  }

  const preferred = bot.sessionEnvVar;

  const sessionEnvVar =
    preferred && supportedSessionEnvVars.includes(preferred)
      ? preferred
      : supportedSessionEnvVars[0];

  const packageManager = detectPackageManager(
    paths,
    manifest,
    bot.buildCommand,
  );

  const install = bot.buildCommand?.trim() ||
    defaultInstallCommand(packageManager, paths);

  if (!managerFromCommand(install)) {
    throw new Error(
      "Unsupported build command: use npm, yarn, pnpm, or bun.",
    );
  }

  const start = startCommand(
    bot,
    manifest,
    packageManager,
    paths,
  );

  if (!start) {
    throw new Error(
      "Missing start command: no supported start script or entry file was found.",
    );
  }

  return {
    version: 1,
    repository,
    branch,
    sessionEnvVar,
    supportedSessionEnvVars,
    nodeVersion:
      typeof manifest.engines?.node === "string"
        ? manifest.engines.node
        : dockerfileNodeVersion,
    bunVersion:
      typeof manifest.engines?.bun === "string"
        ? manifest.engines.bun
        : null,
    packageManager,
    installCommand: install,
    startCommand: start,
    detectedFrom: [...new Set(evidence)],
  };
}
