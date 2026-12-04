
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { Document } from "mongodb";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById, type UserRole } from "@/lib/users";
import { getDatabase } from "@/lib/mongodb";
import { createNotification } from "@/lib/engagement";

export const dynamic = "force-dynamic";

type SupportMessage = {
  id: string;
  senderId: string;
  senderRole: UserRole;
  message: string;
  createdAt: Date;
};

type SupportTicket = Document & {
  id: string;
  userId: string;
  customerEmail: string;
  subject: string;
  category: string;
  status: "open" | "answered" | "closed";
  messages: SupportMessage[];
  createdAt: Date;
  updatedAt: Date;
};

async function currentUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (!token) {
    throw new Error("UNAUTHORIZED");
  }

  const session = await verifySessionToken(token);
  const user = await getUserById(session.sub);

  if (!user) {
    throw new Error("UNAUTHORIZED");
  }

  return user;
}

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser(request);
    const db = await getDatabase();
    const ticketsCollection =
      db.collection<SupportTicket>("supportTickets");

    const filter =
      user.role === "admin"
        ? {}
        : { userId: user.id };

    const tickets = await ticketsCollection
      .find(filter)
      .sort({ updatedAt: -1 })
      .limit(200)
      .toArray();

    return NextResponse.json(
      {
        success: true,
        tickets: tickets.map((ticket) => ({
          id: ticket.id,
          subject: ticket.subject,
          category: ticket.category,
          status: ticket.status,
          messages: ticket.messages || [],
          customerEmail:
            user.role === "admin"
              ? ticket.customerEmail
              : undefined,
          createdAt: ticket.createdAt,
          updatedAt: ticket.updatedAt,
        })),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    const unauthorized =
      error instanceof Error &&
      error.message === "UNAUTHORIZED";

    return NextResponse.json(
      {
        success: false,
        error: unauthorized
          ? "Please sign in."
          : "Unable to load tickets.",
      },
      { status: unauthorized ? 401 : 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await currentUser(request);
    const body = await request.json();
    const db = await getDatabase();

    const ticketsCollection =
      db.collection<SupportTicket>("supportTickets");

    const action = String(body.action || "create");

    // Create a new support ticket
    if (action === "create") {
      const subject = String(body.subject || "")
        .trim()
        .slice(0, 120);

      const message = String(body.message || "")
        .trim()
        .slice(0, 5000);

      const category = String(body.category || "General")
        .slice(0, 40);

      if (!subject || message.length < 5) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Enter a subject and a message of at least 5 characters.",
          },
          { status: 400 }
        );
      }

      const id = randomUUID();
      const now = new Date();

      await ticketsCollection.insertOne({
        id,
        userId: user.id,
        customerEmail: user.email,
        subject,
        category,
        status: "open",
        messages: [
          {
            id: randomUUID(),
            senderId: user.id,
            senderRole: user.role,
            message,
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      });

      const admins = await db
        .collection("users")
        .find(
          { role: "admin" },
          { projection: { _id: 1 } }
        )
        .toArray();

      await Promise.all(
        admins.map((admin) =>
          createNotification({
            userId: String(admin._id),
            type: "support_ticket",
            title: "New support ticket",
            message: `${user.email} opened: ${subject}`,
            eventKey: `support-ticket:${id}`,
            href: "/support",
          })
        )
      );

      return NextResponse.json({
        success: true,
        ticketId: id,
      });
    }

    // Reply to an existing ticket
    const ticketId = String(body.ticketId || "");

    const message = String(body.message || "")
      .trim()
      .slice(0, 5000);

    if (!ticketId || message.length < 2) {
      return NextResponse.json(
        {
          success: false,
          error: "Ticket and message are required.",
        },
        { status: 400 }
      );
    }

    const ticket = await ticketsCollection.findOne({
      id: ticketId,
      ...(user.role === "admin"
        ? {}
        : { userId: user.id }),
    });

    if (!ticket) {
      return NextResponse.json(
        {
          success: false,
          error: "Ticket not found.",
        },
        { status: 404 }
      );
    }

    if (
      ticket.status === "closed" &&
      user.role !== "admin"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "This ticket is closed.",
        },
        { status: 409 }
      );
    }

    const newMessage: SupportMessage = {
      id: randomUUID(),
      senderId: user.id,
      senderRole: user.role,
      message,
      createdAt: new Date(),
    };

    await ticketsCollection.updateOne(
      { id: ticketId },
      {
        $push: {
          messages: newMessage,
        },
        $set: {
          updatedAt: new Date(),
          status:
            user.role === "admin"
              ? "answered"
              : "open",
        },
      } as any
    );

    // Notify the customer when an admin replies
    if (user.role === "admin") {
      await createNotification({
        userId: String(ticket.userId),
        type: "support_reply",
        title: "Support replied",
        message: `There is a new reply to your ticket: ${ticket.subject}`,
        eventKey: `support-reply:${ticketId}:${newMessage.id}`,
        href: "/support",
      });
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    const unauthorized =
      error instanceof Error &&
      error.message === "UNAUTHORIZED";

    console.error("Support API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: unauthorized
          ? "Please sign in."
          : "Unable to update ticket.",
      },
      { status: unauthorized ? 401 : 500 }
    );
  }
}
