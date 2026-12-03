
import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getUserById } from "@/lib/users";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { deleteRenderService } from "@/lib/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const session = await verifySessionToken(token);
    const user = await getUserById(session.sub);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Account not found." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const deploymentId = String(body.deploymentId ?? "").trim();

    if (!deploymentId) {
      return NextResponse.json(
        { success: false, error: "Deployment ID is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    // Only find a Render service owned by the signed-in customer.
    const bot = await db.collection("bots").findOne({
      deploymentId,
      userId: user.id,
      provider: "render",
      serviceId: { $type: "string", $ne: "" },
      status: { $ne: "deleted" },
    });

    if (!bot) {
      return NextResponse.json(
        { success: false, error: "Your deployment was not found." },
        { status: 404 }
      );
    }

    // Delete the actual service from Render first.
    await deleteRenderService(String(bot.serviceId));

    // Preserve the record for history and billing records.
    // Remove its active service details so it no longer appears in My Bots.
    await db.collection("bots").updateOne(
      {
        _id: bot._id,
        userId: user.id,
        deploymentId,
      },
      {
        $set: {
          status: "deleted",
          providerStatus: "deleted",
          serviceId: null,
          url: null,
          deletedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      message: "Bot deleted successfully.",
    });
  } catch (error) {
    console.error("Customer bot deletion error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Could not delete this bot. Please try again.",
      },
      { status: 502 }
    );
  }
}
