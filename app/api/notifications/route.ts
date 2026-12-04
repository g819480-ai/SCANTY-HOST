
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

async function getCurrentUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  return getUserById(session.sub);
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ success: false }, { status: 401 });
    }

    const db = await getDatabase();
    const notifications = await db.collection("notifications")
      .find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();

    return NextResponse.json({
      success: true,
      notifications: notifications.map((n) => ({
        id: String(n.id),
        type: n.type,
        title: n.title,
        message: n.message,
        href: n.href || null,
        read: Boolean(n.read),
        createdAt: n.createdAt,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ success: false }, { status: 401 });
    }

    const body = await request.json();
    const db = await getDatabase();

    if (body.all === true) {
      await db.collection("notifications").updateMany(
        { userId: user.id, read: false },
        { $set: { read: true, readAt: new Date() } }
      );
    } else if (typeof body.id === "string") {
      await db.collection("notifications").updateOne(
        { userId: user.id, id: body.id },
        { $set: { read: true, readAt: new Date() } }
      );
    } else {
      return NextResponse.json(
        { success: false, error: "Notification ID is required." },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to update notification." },
      { status: 500 }
    );
  }
}
