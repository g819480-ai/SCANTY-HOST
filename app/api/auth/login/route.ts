
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  findUserByEmail,
  verifyUserPassword,
  toPublicUser
} from "@/lib/users";
import { createSessionToken } from "@/lib/auth";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Enter a valid email and password." },
        { status: 400 }
      );
    }

    const user = await findUserByEmail(parsed.data.email);

    if (
      !user ||
      !(await verifyUserPassword(parsed.data.password, user.passwordHash))
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 }
      );
    }

    const publicUser = toPublicUser(user);

    const token = await createSessionToken({
      userId: publicUser.id,
      email: publicUser.email,
      role: publicUser.role
    });

    const response = NextResponse.json({
      success: true,
      user: publicUser
    });

    response.cookies.set("scanty_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      { success: false, message: "Login failed. Please try again." },
      { status: 500 }
    );
  }
}
