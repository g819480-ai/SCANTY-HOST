import { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { getUserById, UserRecord } from "@/lib/users";

export async function requireAdmin(
  request: NextRequest
): Promise<UserRecord> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (!token) throw new Error("UNAUTHORIZED");

  let session;

  try {
    session = await verifySessionToken(token);
  } catch {
    throw new Error("UNAUTHORIZED");
  }

  const user = await getUserById(session.sub);

  const allowedEmail = String(process.env.ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();

  if (
    !allowedEmail ||
    !user ||
    user.role !== "admin" ||
    user.email.trim().toLowerCase() !== allowedEmail
  ) {
    throw new Error("FORBIDDEN");
  }

  return user;
}
