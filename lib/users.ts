import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { getDatabase } from "./mongodb";

export type UserRole = "customer" | "admin";

export type UserRecord = {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  balanceGhs: number;
  createdAt?: Date;
};

export type PublicUser = {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  balanceGhs: number;
};

type MongoUser = {
  _id: string;
  email: string;
  name?: string;
  passwordHash: string;
  githubId?: string;
  googleId?: string;
  role: UserRole;
  balanceGhs?: number;
  referredBy?: string;
  createdAt?: Date;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function normalizeBalance(value: unknown): number {
  const balance =
    typeof value === "number"
      ? value
      : Number(value ?? 0);

  if (!Number.isFinite(balance) || balance < 0) {
    return 0;
  }

  return Math.round(balance * 100) / 100;
}

export async function ensureUsersIndexes() {
  const db = await getDatabase();

  await db.collection("users").createIndex(
    { email: 1 },
    { unique: true }
  );

  await db.collection("users").createIndex(
    { githubId: 1 },
    { unique: true, sparse: true }
  );

  await db.collection("users").createIndex(
    { googleId: 1 },
    { unique: true, sparse: true }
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
    throw new Error(
      "An account with this email already exists"
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const document: MongoUser = {
    _id: crypto.randomUUID(),
    email: normalizedEmail,
    name: name?.trim() || undefined,
    passwordHash,
    role: "customer",
    balanceGhs: 0,
    createdAt: new Date(),
  };

  await db
    .collection<MongoUser>("users")
    .insertOne(document);

  return toPublicUser(document);
}

export async function findUserByEmail(email: string) {
  const db = await getDatabase();

  const user = await db
    .collection<MongoUser>("users")
    .findOne({
      email: normalizeEmail(email),
    });

  if (!user) {
    return null;
  }

  return {
    id: String(user._id),
    email: String(user.email),
    name: user.name,
    role: user.role,
    passwordHash: String(user.passwordHash),
    balanceGhs: normalizeBalance(
      user.balanceGhs
    ),
    createdAt: user.createdAt,
  };
}

export async function linkOrCreateGithubUser(input: {
  githubId: string;
  email: string;
  name?: string;
  referralCode?: string;
}) {
  const db = await getDatabase();
  const users = db.collection<MongoUser>("users");

  await ensureUsersIndexes();

  const existingByGithub = await users.findOne({
    githubId: input.githubId,
  });

  if (existingByGithub) {
    return toPublicUser(existingByGithub);
  }

  const normalizedEmail = normalizeEmail(input.email);
  const existingByEmail = await users.findOne({
    email: normalizedEmail,
  });

  if (existingByEmail) {
    if (
      existingByEmail.githubId &&
      existingByEmail.githubId !== input.githubId
    ) {
      throw new Error(
        "This email is already linked to another GitHub account."
      );
    }

    await users.updateOne(
      {
        _id: existingByEmail._id,
        $or: [
          { githubId: { $exists: false } },
          { githubId: input.githubId },
        ],
      },
      {
        $set: {
          githubId: input.githubId,
        },
      }
    );

    return toPublicUser(existingByEmail);
  }

  let referredBy: string | undefined;
  const referralCode = input.referralCode?.trim().toUpperCase();

  if (referralCode) {
    const referrer = await users.findOne({
      referralCode,
    });

    if (referrer) {
      referredBy = String(referrer._id);
    }
  }

  const document: MongoUser = {
    _id: crypto.randomUUID(),
    email: normalizedEmail,
    name: input.name?.trim() || undefined,
    passwordHash: await bcrypt.hash(
      randomBytes(32).toString("hex"),
      12
    ),
    githubId: input.githubId,
    role: "customer",
    balanceGhs: 0,
    ...(referredBy ? { referredBy } : {}),
    createdAt: new Date(),
  };

  try {
    await users.insertOne(document);
    return toPublicUser(document);
  } catch (error) {
    const duplicate = error as { code?: number };

    if (duplicate.code === 11000) {
      const linkedUser = await users.findOne({
        $or: [
          { githubId: input.githubId },
          { email: normalizedEmail },
        ],
      });

      if (linkedUser) {
        return toPublicUser(linkedUser);
      }
    }

    throw error;
  }
}

export async function linkOrCreateGoogleUser(input: {
  googleId: string;
  email: string;
  name?: string;
  referralCode?: string;
}) {
  const db = await getDatabase();
  const users = db.collection<MongoUser>("users");

  await ensureUsersIndexes();

  const existingByGoogle = await users.findOne({
    googleId: input.googleId,
  });

  if (existingByGoogle) {
    if (existingByGoogle.role === "admin") {
      throw new Error("Administrator accounts must use administrator authentication.");
    }
    return toPublicUser(existingByGoogle);
  }

  const normalizedEmail = normalizeEmail(input.email);
  const existingByEmail = await users.findOne({
    email: normalizedEmail,
  });

  if (existingByEmail) {
    if (existingByEmail.role === "admin") {
      throw new Error("Administrator accounts must use administrator authentication.");
    }

    if (existingByEmail.googleId && existingByEmail.googleId !== input.googleId) {
      throw new Error("This email is already linked to another Google account.");
    }

    await users.updateOne(
      {
        _id: existingByEmail._id,
        $or: [
          { googleId: { $exists: false } },
          { googleId: input.googleId },
        ],
      },
      { $set: { googleId: input.googleId } }
    );

    return toPublicUser(existingByEmail);
  }

  let referredBy: string | undefined;
  const referralCode = input.referralCode?.trim().toUpperCase();

  if (referralCode) {
    const referrer = await users.findOne({ referralCode });
    if (referrer) {
      referredBy = String(referrer._id);
    }
  }

  const document: MongoUser = {
    _id: crypto.randomUUID(),
    email: normalizedEmail,
    name: input.name?.trim() || undefined,
    passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
    googleId: input.googleId,
    role: "customer",
    balanceGhs: 0,
    ...(referredBy ? { referredBy } : {}),
    createdAt: new Date(),
  };

  try {
    await users.insertOne(document);
    return toPublicUser(document);
  } catch (error) {
    const duplicate = error as { code?: number };

    if (duplicate.code === 11000) {
      const linkedUser = await users.findOne({
        $or: [{ googleId: input.googleId }, { email: normalizedEmail }],
      });

      if (linkedUser) {
        if (linkedUser.googleId && linkedUser.googleId !== input.googleId) {
          throw new Error("This email is already linked to another Google account.");
        }
        return toPublicUser(linkedUser);
      }
    }

    throw error;
  }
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
    balanceGhs: user.balanceGhs,
  };
}

export async function getUserById(
  userId: string
): Promise<UserRecord | null> {
  const db = await getDatabase();

  const user = await db
    .collection<MongoUser>("users")
    .findOne({
      _id: userId,
    });

  if (!user) {
    return null;
  }

  return {
    id: String(user._id),
    email: String(user.email),
    name: user.name,
    role: user.role,
    balanceGhs: normalizeBalance(
      user.balanceGhs
    ),
    createdAt: user.createdAt,
  };
}

export async function getUserBalance(
  userId: string
): Promise<number> {
  const db = await getDatabase();

  const user = await db
    .collection<MongoUser>("users")
    .findOne(
      { _id: userId },
      { projection: { balanceGhs: 1 } }
    );

  if (!user) {
    throw new Error("Account not found.");
  }

  return normalizeBalance(
    user.balanceGhs
  );
}

export async function creditUserBalance(
  userId: string,
  amountGhs: number
): Promise<number> {
  const amount = normalizeBalance(
    amountGhs
  );

  if (amount <= 0) {
    throw new Error(
      "Credit amount must be greater than zero."
    );
  }

  const db = await getDatabase();

  const result = await db
    .collection<MongoUser>("users")
    .findOneAndUpdate(
      {
        _id: userId,
      },
      {
        $inc: {
          balanceGhs: amount,
        },
      },
      {
        returnDocument: "after",
      }
    );

  if (!result) {
    throw new Error("Account not found.");
  }

  return normalizeBalance(
    result.balanceGhs
  );
}

export async function debitUserBalance(
  userId: string,
  amountGhs: number
): Promise<number> {
  const amount = normalizeBalance(
    amountGhs
  );

  if (amount <= 0) {
    throw new Error(
      "Debit amount must be greater than zero."
    );
  }

  const db = await getDatabase();

  const result = await db
    .collection<MongoUser>("users")
    .findOneAndUpdate(
      {
        _id: userId,
        $expr: {
          $gte: [
            {
              $ifNull: [
                "$balanceGhs",
                0,
              ],
            },
            amount,
          ],
        },
      },
      {
        $inc: {
          balanceGhs: -amount,
        },
      },
      {
        returnDocument: "after",
      }
    );

  if (!result) {
    throw new Error(
      "Insufficient SCANTY HOST balance."
    );
  }

  return normalizeBalance(
    result.balanceGhs
  );
}

export async function refundUserBalance(
  userId: string,
  amountGhs: number
): Promise<number> {
  return creditUserBalance(
    userId,
    amountGhs
  );
}

export function toPublicUser(user: {
  _id?: string;
  id?: string;
  email: string;
  name?: string;
  role?: UserRole;
  balanceGhs?: number;
  createdAt?: Date;
}): PublicUser {
  return {
    id: String(
      user.id ??
        user._id ??
        ""
    ),
    email: String(
      user.email
    ),
    name: user.name,
    role:
      user.role ??
      "customer",
    balanceGhs:
      normalizeBalance(
        user.balanceGhs
      ),
  };
}
