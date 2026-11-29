
import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/users";
import { createSessionToken, SESSION_COOKIE } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const email = String(body.email ?? "").trim();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    const user = await authenticateUser(email, password);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const token = await createSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });

    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);

    const err = error as { message?: string; name?: string };
    const message = String(err?.message ?? "");
    const errorName = String(err?.name ?? "");

    if (message.includes("AUTH_SECRET")) {
      return NextResponse.json(
        { success: false, error: "Session configuration error: AUTH_SECRET is invalid." },
        { status: 500 }
      );
    }

    if (message.includes("MONGODB_URI")) {
      return NextResponse.json(
        { success: false, error: "Database configuration error: MONGODB_URI is missing." },
        { status: 500 }
      );
    }

    if (errorName.includes("Mongo") || message.toLowerCase().includes("mongo")) {
      return NextResponse.json(
        { success: false, error: "MongoDB connection or query failed." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: false, error: "Login failed: " + (errorName || "Internal server error") },
      { status: 500 }
    );
  }
}
