import { NextRequest, NextResponse } from "next/server";
import {
  exchangeGoogleCode,
  getVerifiedGoogleProfile,
  GOOGLE_STATE_COOKIE,
  readGoogleState,
  statesMatch,
} from "@/lib/google-oauth";
import { createSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { linkOrCreateGoogleUser } from "@/lib/users";

export const runtime = "nodejs";

function redirectToLogin(error: string) {
  const url = new URL("/login", "https://scanty-host.vercel.app");
  url.searchParams.set("error", error);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const receivedState = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");
  const storedCookie = request.cookies.get(GOOGLE_STATE_COOKIE)?.value;

  if (oauthError === "access_denied") {
    return redirectToLogin("google_cancelled");
  }

  if (!code || !receivedState || !storedCookie) {
    return redirectToLogin("google_invalid_request");
  }

  const storedState = readGoogleState(storedCookie);

  if (!storedState || !statesMatch(storedState.state, receivedState)) {
    return redirectToLogin("google_invalid_state");
  }

  try {
    const { accessToken, idToken } = await exchangeGoogleCode(code);
    const profile = await getVerifiedGoogleProfile(
      idToken,
      accessToken,
      storedState.nonce
    );
    const user = await linkOrCreateGoogleUser({
      ...profile,
      referralCode: storedState.referralCode,
    });
    const token = await createSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    const destination = user.role === "admin" ? "/admin/deposits" : "/";
    const response = NextResponse.redirect(
      new URL(destination, "https://scanty-host.vercel.app")
    );

    response.cookies.delete(GOOGLE_STATE_COOKIE);
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    console.error("Google authentication error:", error);
    return redirectToLogin("google_failed");
  }
}
