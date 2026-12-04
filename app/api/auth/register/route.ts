
import { NextRequest, NextResponse } from "next/server";
import { createUser } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import {
  createSessionToken,
  SESSION_COOKIE,
} from "@/lib/auth";

type ReferralUser = {
  _id: string;
  referralCode?: string;
  referredBy?: string;
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const email = String(body.email ?? "").trim();
    const password = String(body.password ?? "");
    const name = String(body.name ?? "").trim();
    const referralCode = String(body.referralCode ?? "")
      .trim()
      .toUpperCase();

    if (!email || !password) {
      return NextResponse.json(
        {
          success: false,
          error: "Email and password are required",
        },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        {
          success: false,
          error: "Password must be at least 6 characters",
        },
        { status: 400 }
      );
    }

    let referrerId = "";

    const db = await getDatabase();
    const users = db.collection<ReferralUser>("users");

    if (referralCode) {
      const referrer = await users.findOne({
        referralCode,
      });

      if (referrer) {
        referrerId = String(referrer._id);
      }
    }

    const user = await createUser(
      email,
      password,
      name || undefined
    );

    if (referrerId && referrerId !== user.id) {
      await users.updateOne(
        { _id: user.id },
        {
          $set: {
            referredBy: referrerId,
          },
        }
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
    console.error("Registration error:", error);

    const err = error as {
      message?: string;
      code?: number;
      name?: string;
    };

    const message = String(err?.message ?? "");
    const errorName = String(err?.name ?? "");

    if (
      err.code === 11000 ||
      message.toLowerCase().includes("already exists") ||
      message.toLowerCase().includes("duplicate")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "An account with this email already exists",
          diagnostic: "DUPLICATE_EMAIL",
        },
        { status: 409 }
      );
    }

    if (
      message.includes(
        "AUTH_SECRET must be at least 32 characters"
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Session creation failed. AUTH_SECRET must contain at least 32 characters.",
          diagnostic: "AUTH_SECRET_INVALID",
        },
        { status: 500 }
      );
    }

    if (message.includes("MONGODB_URI is missing")) {
      return NextResponse.json(
        {
          success: false,
          error: "MONGODB_URI is missing.",
          diagnostic: "MONGODB_URI_MISSING",
        },
        { status: 500 }
      );
    }

    if (
      errorName.includes("Mongo") ||
      message.toLowerCase().includes("mongo")
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Database connection failed. Check MongoDB network access.",
          diagnostic: errorName || "MONGODB_ERROR",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error:
          "Registration failed due to an internal server error.",
        diagnostic: errorName || "UNKNOWN_ERROR",
      },
      { status: 500 }
    );
  }
}
