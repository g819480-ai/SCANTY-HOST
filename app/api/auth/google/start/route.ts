import { NextRequest, NextResponse } from "next/server";
import {
  createGoogleState,
  getGoogleAuthorizationUrl,
  GOOGLE_STATE_COOKIE,
} from "@/lib/google-oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const referralCode = request.nextUrl.searchParams.get("ref") || undefined;
    const { state, nonce, cookieValue } = createGoogleState(referralCode);
    const response = NextResponse.redirect(
      getGoogleAuthorizationUrl(state, nonce)
    );

    response.cookies.set(GOOGLE_STATE_COOKIE, cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 10,
    });

    return response;
  } catch (error) {
    console.error("Google OAuth start error:", error);
    return NextResponse.redirect(new URL("/login?error=google_failed", request.url));
  }
}

