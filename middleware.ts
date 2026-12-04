
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAME = "scanty_session";

export async function middleware(request: NextRequest) {
  const loginUrl = new URL("/login", request.url);
  const homeUrl = new URL("/", request.url);

  const token = request.cookies.get(COOKIE_NAME)?.value;

  if (!token) {
    return NextResponse.redirect(loginUrl);
  }

  try {
    const secret = process.env.AUTH_SECRET;
    const adminEmail = String(process.env.ADMIN_EMAIL || "")
      .trim()
      .toLowerCase();

    if (!secret || secret.length < 32 || !adminEmail) {
      return NextResponse.redirect(loginUrl);
    }

    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ["HS256"] }
    );

    const sessionEmail = String(payload.email || "")
      .trim()
      .toLowerCase();

    if (
      typeof payload.sub !== "string" ||
      payload.role !== "admin" ||
      !sessionEmail ||
      sessionEmail !== adminEmail
    ) {
      return NextResponse.redirect(homeUrl);
    }

    return NextResponse.next({
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete(COOKIE_NAME);
    return response;
  }
}

export const config = {
  matcher: ["/admin/:path*"],
};
