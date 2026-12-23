import { randomBytes } from "node:crypto";

export const GITHUB_STATE_COOKIE = "scanty_github_oauth_state";
export const GITHUB_CALLBACK_URL =
  "https://scanty-host.vercel.app/api/auth/github/callback";

const GITHUB_CLIENT_ID =
  process.env.AUTH_GITHUB_ID || "Ov23liWKhZwLoCDugOHT";

function getGithubSecret() {
  const secret = process.env.AUTH_GITHUB_SECRET;

  if (!secret) {
    throw new Error("AUTH_GITHUB_SECRET is missing");
  }

  return secret;
}

export function createGithubState(referralCode?: string) {
  const state = randomBytes(32).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({
      state,
      referralCode: referralCode?.trim().toUpperCase() || undefined,
    })
  ).toString("base64url");

  return { state, cookieValue: payload };
}

export function readGithubState(cookieValue: string) {
  try {
    const parsed = JSON.parse(
      Buffer.from(cookieValue, "base64url").toString("utf8")
    ) as {
      state?: unknown;
      referralCode?: unknown;
    };

    if (typeof parsed.state !== "string" || parsed.state.length < 32) {
      return null;
    }

    return {
      state: parsed.state,
      referralCode:
        typeof parsed.referralCode === "string"
          ? parsed.referralCode
          : undefined,
    };
  } catch {
    return null;
  }
}

export function getGithubAuthorizationUrl(state: string) {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", GITHUB_CLIENT_ID);
  url.searchParams.set("redirect_uri", GITHUB_CALLBACK_URL);
  url.searchParams.set("scope", "read:user user:email");
  url.searchParams.set("state", state);
  return url;
}

type GithubProfile = {
  id?: unknown;
  name?: unknown;
  login?: unknown;
};

type GithubEmail = {
  email?: unknown;
  primary?: unknown;
  verified?: unknown;
};

async function githubFetch<T>(url: string, init: RequestInit) {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function exchangeGithubCode(code: string) {
  const response = await fetch(
    "https://github.com/login/oauth/access_token",
    {
      method: "POST",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: getGithubSecret(),
        code,
        redirect_uri: GITHUB_CALLBACK_URL,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `GitHub token exchange failed with status ${response.status}`
    );
  }

  const payload = (await response.json()) as {
    access_token?: unknown;
    error?: unknown;
  };

  if (typeof payload.access_token !== "string") {
    throw new Error(
      typeof payload.error === "string"
        ? `GitHub authorization failed: ${payload.error}`
        : "GitHub did not return an access token"
    );
  }

  return payload.access_token;
}

export async function getVerifiedGithubProfile(accessToken: string) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  const profile = await githubFetch<GithubProfile>(
    "https://api.github.com/user",
    { headers }
  );

  const emails = await githubFetch<GithubEmail[]>(
    "https://api.github.com/user/emails",
    { headers }
  );

  const verifiedEmail = emails.find(
    (entry) => entry.verified === true && entry.primary === true
  ) || emails.find((entry) => entry.verified === true);

  if (
    typeof profile.id !== "number" &&
    typeof profile.id !== "string"
  ) {
    throw new Error("GitHub profile did not include a valid ID");
  }

  if (!verifiedEmail || typeof verifiedEmail.email !== "string") {
    throw new Error(
      "A verified GitHub email address is required to continue"
    );
  }

  return {
    githubId: String(profile.id),
    email: verifiedEmail.email,
    name:
      typeof profile.name === "string" && profile.name.trim()
        ? profile.name
        : typeof profile.login === "string"
          ? profile.login
          : undefined,
  };
}
