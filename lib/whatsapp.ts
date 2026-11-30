
import { randomUUID } from "node:crypto";
import { WhatsMulti } from "whatsmulti";
import { mongoStorage, mongoLock } from "whatsmulti/mongo";
import type { Db } from "mongodb";
import { getDatabase } from "./mongodb";

type SessionRecord = {
  sessionId: string;
  userId: string;
  status: string;
  qr?: string;
  pairingCode?: string;
  expiresAt?: number;
  createdAt: Date;
  updatedAt: Date;
};

type PairingState = {
  qr?: string;
  code?: string;
  status: string;
  expiresAt?: number;
};

type WhatsAppRuntime = {
  client: WhatsMulti;
  db: Db;
  states: Map<string, PairingState>;
};

declare global {
  // eslint-disable-next-line no-var
  var scantyWhatsAppRuntime: Promise<WhatsAppRuntime> | undefined;
}

async function getRuntime(): Promise<WhatsAppRuntime> {
  if (!global.scantyWhatsAppRuntime) {
    global.scantyWhatsAppRuntime = (async () => {
      const db = await getDatabase();

      const client = new WhatsMulti({
        storage: mongoStorage({ db }),
        lockProvider: mongoLock({ db }),
        pairing: { enabled: true },
        qr: { print: false },
        driverLogLevel: "warn",
        load: { autoStart: true }
      });

      const states = new Map<string, PairingState>();

      // Save genuine QR codes in memory and MongoDB.
      client.on("qr", ({ qr, expiresAt }, { sessionId }) => {
        states.set(sessionId, {
          ...states.get(sessionId),
          qr,
          status: "awaiting_scan",
          expiresAt
        });

        console.info("WhatsApp QR generated:", sessionId);

        void db.collection<SessionRecord>("whatsapp_sessions").updateOne(
          { sessionId },
          {
            $set: {
              qr,
              status: "awaiting_scan",
              expiresAt,
              updatedAt: new Date()
            }
          }
        ).catch(error => {
          console.error("Could not save WhatsApp QR:", error);
        });
      });

      // Save genuine pairing codes in memory and MongoDB.
      client.on("pairing.code", ({ code, expiresAt }, { sessionId }) => {
        states.set(sessionId, {
          ...states.get(sessionId),
          code,
          status: "awaiting_pairing",
          expiresAt
        });

        console.info("WhatsApp pairing code generated:", sessionId);

        void db.collection<SessionRecord>("whatsapp_sessions").updateOne(
          { sessionId },
          {
            $set: {
              pairingCode: code,
              status: "awaiting_pairing",
              expiresAt,
              updatedAt: new Date()
            }
          }
        ).catch(error => {
          console.error("Could not save WhatsApp pairing code:", error);
        });
      });

      // Track connection state.
      client.on("session.state", ({ from, to, reason }, { sessionId }) => {
        states.set(sessionId, {
          ...states.get(sessionId),
          status: to
        });

        console.info("WhatsApp session state:", sessionId, {
          from,
          to,
          reason
        });

        void db.collection<SessionRecord>("whatsapp_sessions").updateOne(
          { sessionId },
          {
            $set: {
              status: to,
              updatedAt: new Date()
            },
            ...(to === "open" || to === "connected"
              ? {
                  $unset: {
                    qr: "",
                    pairingCode: "",
                    expiresAt: ""
                  }
                }
              : {})
          }
        ).catch(error => {
          console.error("Could not update WhatsApp session state:", error);
        });
      });

      client.on(
        "session.reconnecting",
        ({ attempt, delayMs, cause }, { sessionId }) => {
          console.warn("WhatsApp session reconnecting:", sessionId, {
            attempt,
            delayMs,
            cause
          });
        }
      );

      client.on("session.error", ({ code, message }, { sessionId }) => {
        states.set(sessionId, {
          ...states.get(sessionId),
          status: "error"
        });

        console.error("WhatsApp session error:", sessionId, {
          code,
          message
        });

        void db.collection<SessionRecord>("whatsapp_sessions").updateOne(
          { sessionId },
          {
            $set: {
              status: "error",
              updatedAt: new Date()
            }
          }
        ).catch(error => {
          console.error("Could not save WhatsApp session error:", error);
        });
      });

      return { client, db, states };
    })();
  }

  return global.scantyWhatsAppRuntime;
}

// Create a new independent WhatsApp session.
export async function createWhatsAppSession(userId: string) {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const { client, db, states } = await getRuntime();

  const sessionId = `scanty_${randomUUID().replace(/-/g, "")}`;

  await client.createSession(sessionId);

  await db.collection<SessionRecord>("whatsapp_sessions").insertOne({
    sessionId,
    userId,
    status: "created",
    createdAt: new Date(),
    updatedAt: new Date()
  });

  states.set(sessionId, {
    status: "created"
  });

  await client.start(sessionId);

  return {
    sessionId,
    status: "starting"
  };
}

// Retrieve session data from MongoDB, with in-memory state as a fallback.
export async function getWhatsAppSession(
  userId: string,
  sessionId: string
) {
  const { db, states } = await getRuntime();

  const record = await db.collection<SessionRecord>(
    "whatsapp_sessions"
  ).findOne({
    userId,
    sessionId
  });

  if (!record) {
    throw new Error("Session not found");
  }

  const state = states.get(sessionId);

  return {
    sessionId,
    status: state?.status ?? record.status,
    qr: state?.qr ?? record.qr ?? null,
    pairingCode: state?.code ?? record.pairingCode ?? null,
    expiresAt: state?.expiresAt ?? record.expiresAt ?? null
  };
}

// Generate a genuine WhatsApp phone-number pairing code.
export async function requestWhatsAppPairingCode(
  userId: string,
  sessionId: string,
  phoneNumber: string
) {
  const { client, db, states } = await getRuntime();

  const record = await db.collection<SessionRecord>(
    "whatsapp_sessions"
  ).findOne({
    userId,
    sessionId
  });

  if (!record) {
    throw new Error("Session not found");
  }

  const phone = phoneNumber.replace(/\D/g, "");

  if (phone.length < 8 || phone.length > 15) {
    throw new Error(
      "Enter a valid phone number with country code"
    );
  }

  await client.start(sessionId);

  const startedAt = Date.now();

  while (!states.get(sessionId)?.qr) {
    if (Date.now() - startedAt > 30000) {
      throw new Error(
        "WhatsApp is not ready for pairing yet. Try again shortly."
      );
    }

    await new Promise(resolve => setTimeout(resolve, 300));
  }

  const code = await client.requestPairingCode(sessionId, phone);

  return {
    sessionId,
    pairingCode: code
  };
}
