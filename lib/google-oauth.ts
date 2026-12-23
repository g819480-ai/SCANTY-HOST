import { randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";

export const GOOGLE_STATE_COOKIE = "scanty_google_oauth_state";
export const GOOGLE_CALLBACK_URL =
  "https://scanty-host.vercel.app/api/auth/callback/google";

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

type GoogleState = {
  state: string;
  nonce: string;
  referralCode?: string;
};

function getGoogleClientId() {
  const clientId = process.env.AUTH_GOOGLE_ID;

  if (!clientId) {
    throw new Error("AUTH_GOOGLE_ID is missing");
  }

  return clientId;
}

function getGoogleClientSecret() {
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;

  if (!clientSecret) {
    throw new Error("AUTH_GOOGLE_SECRET is missing");
  }

  return clientSecret;
}

export function createGoogleState(referralCode?: string) {
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const payload: GoogleState = {
    state,
    nonce,
    referralCode: referralCode?.trim().toUpperCase() || undefined,
  };

  return {
    state,
    nonce,
    cookieValue: Buffer.from(JSON.stringify(payload)).toString("base64url"),
  };
}

export function readGoogleState(cookieValue: string) {
  try {
    const parsed = JSON.parse(
      Buffer.from(cookieValue, "base64url").toString("utf8")
    ) as Partial<GoogleState>;

    if (
      typeof parsed.state !== "string" ||
      parsed.state.length < 32 ||
      typeof parsed.nonce !== "string" ||
      parsed.nonce.length < 32
    ) {
      return null;
    }

    return {
      state: parsed.state,
      nonce: parsed.nonce,
      referralCode:
        typeof parsed.referralCode === "string"
          ? parsed.referralCode
          : undefined,
    };
  } catch {
    return null;
  }
}

export function statesMatch(expected: string, received: string) {
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);

  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  );
}

export function getGoogleAuthorizationUrl(state: string, nonce: string) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", getGoogleClientId());
  url.searchParams.set("redirect_uri", GOOGLE_CALLBACK_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("prompt", "select_account");
  return url;
}

export async function exchangeGoogleCode(code: string) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: getGoogleClientId(),
      client_secret: getGoogleClientSecret(),
      redirect_uri: GOOGLE_CALLBACK_URL,
      grant_type: "authorization_code",
    }),
  });

  const payload = (await response.json()) as {
    access_token?: unknown;
    id_token?: unknown;
    error?: unknown;
  };

  if (!response.ok || typeof payload.access_token !== "string" || typeof payload.id_token !== "string") {
    throw new Error(
      typeof payload.error === "string"
        ? `Google authorization failed: ${payload.error}`
        : "Google did not return the required authorization tokens"
    );
  }

  return {
    accessToken: payload.access_token,
    idToken: payload.id_token,
  };
}

type GoogleClaims = {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  nonce?: unknown;
  iss?: unknown;
  aud?: unknown;
};

type GoogleUserInfo = {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
};

export async function getVerifiedGoogleProfile(
  idToken: string,
  accessToken: string,
  expectedNonce: string
) {
  const { payload } = await jwtVerify<GoogleClaims>(idToken, GOOGLE_JWKS, {
    issuer: GOOGLE_ISSUERS,
    audience: getGoogleClientId(),
  });

  if (payload.nonce !== expectedNonce) {
    throw new Error("Google nonce validation failed");
  }

  const userInfoResponse = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!userInfoResponse.ok) {
    throw new Error("Google profile request failed");
  }

  const claims = payload as GoogleClaims;
  const userInfo = (await userInfoResponse.json()) as GoogleUserInfo;
  const subject = typeof claims.sub === "string" ? claims.sub : userInfo.sub;
  const email = typeof claims.email === "string" ? claims.email : userInfo.email;
  const verified = claims.email_verified === true || userInfo.email_verified === true;

  if (
    !subject ||
    !email ||
    !verified ||
    (typeof claims.sub === "string" &&
      typeof userInfo.sub === "string" &&
      claims.sub !== userInfo.sub)
  ) {
    throw new Error("A verified Google email address is required to continue");
  }

  return {
    googleId: String(subject),
    email: String(email),
    name:
      typeof userInfo.name === "string" && userInfo.name.trim()
        ? userInfo.name
        : typeof claims.name === "string" && claims.name.trim()
          ? claims.name
          : undefined,
  };
}
