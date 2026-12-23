import { NextRequest, NextResponse } from "next/server";
import {
  createGithubState,
  GITHUB_STATE_COOKIE,
  getGithubAuthorizationUrl,
} from "@/lib/github-oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const referralCode = request.nextUrl.searchParams.get("ref") || undefined;
  const { state, cookieValue } = createGithubState(referralCode);
  const response = NextResponse.redirect(
    getGithubAuthorizationUrl(state)
  );

  response.cookies.set(GITHUB_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
