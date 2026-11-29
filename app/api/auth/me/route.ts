import { NextRequest, NextResponse } from "next/server";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Not authenticated",
        },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);

    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "User not found",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Auth me error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Invalid or expired session",
      },
      { status: 401 }
    );
  }
}
