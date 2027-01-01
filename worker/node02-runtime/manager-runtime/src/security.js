
const crypto = require("node:crypto");

function getKey() {
  const value = process.env.SESSION_ENCRYPTION_KEY;

  if (!value) {
    throw new Error("SESSION_ENCRYPTION_KEY is required");
  }

  const key = Buffer.from(value, "base64");

  if (key.length !== 32) {
    throw new Error(
      "SESSION_ENCRYPTION_KEY must decode to exactly 32 bytes"
    );
  }

  return key;
}

function encryptSession(session) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    getKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(session, "utf8"),
    cipher.final()
  ]);

  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: encrypted.toString("base64")
  };
}

function decryptSession(payload) {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(payload.iv, "base64")
  );

  decipher.setAuthTag(
    Buffer.from(payload.tag, "base64")
  );

  return Buffer.concat([
    decipher.update(Buffer.from(payload.data, "base64")),
    decipher.final()
  ]).toString("utf8");
}

function getWorkerEncryptionKey() {
  const value = process.env.AIC_QUEUE_ENCRYPTION_KEY || "";
  const key = Buffer.from(value, "base64");

  if (key.length !== 32) {
    throw new Error(
      "AIC_QUEUE_ENCRYPTION_KEY must decode to exactly 32 bytes"
    );
  }

  return key;
}

function encryptWorkerSecret(value) {
  if (typeof value !== "string" || !value) {
    throw new Error("Invalid worker secret");
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    getWorkerEncryptionKey(),
    iv
  );
  const data = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final()
  ]);

  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64")
  };
}

function decryptWorkerSecret(payload) {
  if (
    !payload ||
    typeof payload.iv !== "string" ||
    typeof payload.tag !== "string" ||
    typeof payload.data !== "string"
  ) {
    throw new Error("Invalid encrypted worker secret");
  }

  const iv = Buffer.from(payload.iv, "base64");
  const tag = Buffer.from(payload.tag, "base64");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted worker secret");
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getWorkerEncryptionKey(),
    iv
  );
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(Buffer.from(payload.data, "base64")),
    decipher.final()
  ]).toString("utf8");
}

module.exports = {
  encryptSession,
  decryptSession,
  encryptWorkerSecret,
  decryptWorkerSecret
};
