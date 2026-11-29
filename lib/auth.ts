import { SignJWT, jwtVerify } from "jose";

export type SessionPayload = {
  sub: string;
  email: string;
  role: "customer" | "admin";
};

export const SESSION_COOKIE = "scanty_session";

function getSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be at least 32 characters");
  }

  return new TextEncoder().encode(secret);
}

export async function createSessionToken(
  payload: SessionPayload
) {
  return new SignJWT(payload)
    .setProtectedHeader({
      alg: "HS256",
    })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

export async function createSession(
  payload: SessionPayload
) {
  return createSessionToken(payload);
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload> {
  const { payload } = await jwtVerify(
    token,
    getSecret(),
    {
      algorithms: ["HS256"],
    }
  );

  if (
    typeof payload.sub !== "string" ||
    typeof payload.email !== "string" ||
    (payload.role !== "customer" &&
      payload.role !== "admin")
  ) {
    throw new Error("Invalid session payload");
  }

  return {
    sub: payload.sub,
    email: payload.email,
    role: payload.role,
  };
}

export async function verifySession(
  token: string
): Promise<SessionPayload> {
  return verifySessionToken(token);
}
