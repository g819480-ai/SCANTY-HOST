
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export type UserRole = "customer" | "admin";

export type UserRecord = {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

async function getUsersCollection() {
  const db = await getDatabase();
  const users = db.collection<UserRecord>("users");

  await users.createIndex({ email: 1 }, { unique: true });

  return users;
}

export async function createUser(
  name: string,
  email: string,
  password: string
): Promise<PublicUser> {
  const users = await getUsersCollection();

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);

  const user: Omit<UserRecord, "_id"> = {
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "customer",
    createdAt: new Date()
  };

  const result = await users.insertOne(user as UserRecord);

  return {
    id: result.insertedId.toString(),
    name: user.name,
    email: user.email,
    role: user.role
  };
}

export async function findUserByEmail(
  email: string
): Promise<UserRecord | null> {
  const users = await getUsersCollection();

  return users.findOne({
    email: email.trim().toLowerCase()
  });
}

export async function verifyUserPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role
  };
}
