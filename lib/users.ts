import bcrypt from "bcryptjs";
import { getDatabase } from "./mongodb";

export type UserRole = "customer" | "admin";

export type UserRecord = {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  createdAt?: Date;
};

export type PublicUser = {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
};

type MongoUser = {
  _id: string;
  email: string;
  name?: string;
  passwordHash: string;
  role: UserRole;
  createdAt?: Date;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function ensureUsersIndexes() {
  const db = await getDatabase();

  await db.collection("users").createIndex(
    { email: 1 },
    { unique: true }
  );
}

export async function createUser(
  email: string,
  password: string,
  name?: string
) {
  const db = await getDatabase();

  await ensureUsersIndexes();

  const normalizedEmail = normalizeEmail(email);

  const existing = await db.collection("users").findOne({
    email: normalizedEmail,
  });

  if (existing) {
    throw new Error("An account with this email already exists");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const document: MongoUser = {
    _id: crypto.randomUUID(),
    email: normalizedEmail,
    name: name?.trim() || undefined,
    passwordHash,
    role: "customer",
    createdAt: new Date(),
  };

  await db.collection("users").insertOne(document);

  return toPublicUser(document);
}

export async function findUserByEmail(email: string) {
  const db = await getDatabase();

  const user = await db.collection("users").findOne({
    email: normalizeEmail(email),
  });

  if (!user) {
    return null;
  }

  return {
    id: String(user._id),
    email: String(user.email),
    name: user.name ? String(user.name) : undefined,
    role: (user.role || "customer") as UserRole,
    passwordHash: String(user.passwordHash),
    createdAt: user.createdAt,
  };
}

export async function verifyUserPassword(
  password: string,
  passwordHash: string
) {
  return bcrypt.compare(password, passwordHash);
}

export async function authenticateUser(
  email: string,
  password: string
) {
  const user = await findUserByEmail(email);

  if (!user) {
    return null;
  }

  const valid = await verifyUserPassword(
    password,
    user.passwordHash
  );

  if (!valid) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export async function getUserById(
  userId: string
): Promise<UserRecord | null> {
  const db = await getDatabase();

  const user = await db.collection("users").findOne({
    _id: userId,
  });

  if (!user) {
    return null;
  }

  return {
    id: String(user._id),
    email: String(user.email),
    name: user.name ? String(user.name) : undefined,
    role: (user.role || "customer") as UserRole,
    createdAt: user.createdAt,
  };
}

export function toPublicUser(user: {
  _id?: string;
  id?: string;
  email: string;
  name?: string;
  role?: UserRole;
  createdAt?: Date;
}): PublicUser {
  return {
    id: String(user.id ?? user._id ?? ""),
    email: String(user.email),
    name: user.name,
    role: user.role ?? "customer",
  };
}
