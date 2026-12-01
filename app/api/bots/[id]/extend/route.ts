import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import {
  getUserById,
  debitUserBalance,
} from "@/lib/users";
import { ObjectId } from "mongodb";

const EXTENSION_DAYS = 35;
const EXTENSION_PRICE_GHS = 10;

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: {
    params: Promise<{ id: string }>;
  }
) {
  try {
    const session = request.cookies.get("scanty_session")?.value;

    if (!session) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized.",
        },
        { status: 401 }
      );
    }

    const { id } = await context.params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid bot ID.",
        },
        { status: 400 }
      );
    }

    const db = await getDatabase();

    const bot = await db
      .collection("bots")
      .findOne({
        _id: new ObjectId(id),
      });

    if (!bot) {
      return NextResponse.json(
        {
          success: false,
          error: "Bot not found.",
        },
        { status: 404 }
      );
    }

    if (String(bot.userId) !== String(session)) {
      return NextResponse.json(
        {
          success: false,
          error: "You do not own this bot.",
        },
        { status: 403 }
      );
    }

    if (bot.status === "deleted") {
      return NextResponse.json(
        {
          success: false,
          error: "This bot has already been deleted.",
        },
        { status: 400 }
      );
    }

    const user = await getUserById(String(session));

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "User not found.",
        },
        { status: 404 }
      );
    }

    if (Number(user.balanceGhs ?? 0) < EXTENSION_PRICE_GHS) {
      return NextResponse.json(
        {
          success: false,
          error: "Insufficient balance. GHS 10 is required for 35 more days.",
          required: EXTENSION_PRICE_GHS,
          balance: Number(user.balanceGhs ?? 0),
        },
        { status: 400 }
      );
    }

    await debitUserBalance(
      String(session),
      EXTENSION_PRICE_GHS
    );

    const now = new Date();

    const currentExpiry = bot.expiresAt
      ? new Date(bot.expiresAt)
      : now;

    const baseDate =
      currentExpiry > now
        ? currentExpiry
        : now;

    const newExpiresAt = new Date(
      baseDate.getTime() +
        EXTENSION_DAYS *
          24 *
          60 *
          60 *
          1000
    );

    await db.collection("bots").updateOne(
      {
        _id: new ObjectId(id),
      },
      {
        $set: {
          expiresAt: newExpiresAt,
          updatedAt: now,
        },
      }
    );

    return NextResponse.json({
      success: true,
      message: "35 days added successfully.",
      daysAdded: EXTENSION_DAYS,
      amountChargedGhs: EXTENSION_PRICE_GHS,
      expiresAt: newExpiresAt.toISOString(),
      remainingBalanceGhs:
        Number(user.balanceGhs ?? 0) -
        EXTENSION_PRICE_GHS,
    });
  } catch (error) {
    console.error(
      "Failed to extend bot:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: "Failed to extend bot.",
      },
      { status: 500 }
    );
  }
}
