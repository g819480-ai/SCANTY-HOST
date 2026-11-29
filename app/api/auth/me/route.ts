
import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/auth";
import { findUserByEmail, toPublicUser } from "@/lib/users";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get("scanty_session")?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, user: null },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);

    if (!session) {
      return NextResponse.json(
        { success: false, user: null },
        { status: 401 }
      );
    }

    const user = await findUserByEmail(session.email);

    if (!user || user._id.toString() !== session.userId) {
      return NextResponse.json(
        { success: false, user: null },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      user: toPublicUser(user)
    });
  } catch (error) {
    console.error("Session check failed:", error);

    return NextResponse.json(
      { success: false, message: "Unable to verify session." },
      { status: 500 }
    );
  }
}
