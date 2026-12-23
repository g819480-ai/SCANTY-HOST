import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  exchangeGithubCode,
  GITHUB_STATE_COOKIE,
  getVerifiedGithubProfile,
  readGithubState,
} from "@/lib/github-oauth";
import { createSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { linkOrCreateGithubUser } from "@/lib/users";

export const runtime = "nodejs";

function redirectToLogin(error: string) {
  const url = new URL("/login", "https://scanty-host.vercel.app");
  url.searchParams.set("error", error);
  const response = NextResponse.redirect(url);

  response.cookies.delete(GITHUB_STATE_COOKIE);
  return response;
}

function statesMatch(expected: string, received: string) {
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);

  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  );
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const receivedState = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");
  const storedCookie = request.cookies.get(GITHUB_STATE_COOKIE)?.value;

  if (oauthError === "access_denied") {
    return redirectToLogin("github_cancelled");
  }

  if (!code || !receivedState || !storedCookie) {
    return redirectToLogin("github_invalid_request");
  }

  const storedState = readGithubState(storedCookie);

  if (!storedState || !statesMatch(storedState.state, receivedState)) {
    return redirectToLogin("github_invalid_state");
  }

  try {
    const accessToken = await exchangeGithubCode(code);
    const profile = await getVerifiedGithubProfile(accessToken);
    const user = await linkOrCreateGithubUser({
      ...profile,
      referralCode: storedState.referralCode,
    });
    const token = await createSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    const destination =
      user.role === "admin" ? "/admin/deposits" : "/";
    const response = NextResponse.redirect(
      new URL(destination, "https://scanty-host.vercel.app")
    );

    response.cookies.delete(GITHUB_STATE_COOKIE);
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    console.error("GitHub authentication error:", error);
    return redirectToLogin("github_failed");
  }
}
