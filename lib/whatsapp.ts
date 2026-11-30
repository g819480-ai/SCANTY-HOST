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
  var scantyWhatsAppRuntime: Promise<WhatsAppRuntime> | undefined;
}

function updateSession(
  db: Db,
  sessionId: string,
  update: Record<string, unknown>
) {
  return db
    .collection<SessionRecord>("whatsapp_sessions")
    .updateOne(
      { sessionId },
      {
        $set: {
          ...update,
          updatedAt: new Date()
        }
      }
    )
    .catch(error => {
      console.error(
        "Could not update WhatsApp session:",
        error?.message || error
      );
    });
}

async function getRuntime(): Promise<WhatsAppRuntime> {
  if (!global.scantyWhatsAppRuntime) {
    global.scantyWhatsAppRuntime = (async () => {
      const db = await getDatabase();

      /*
       * QR and phone-number pairing must both be enabled.
       *
       * IMPORTANT:
       * This uses the existing WhatsMulti Mongo storage.
       * Existing MongoDB data is NOT deleted.
       */
      const client = new WhatsMulti({
        storage: mongoStorage({ db }),
        lockProvider: mongoLock({ db }),

        pairing: {
          enabled: true
        },

        qr: {
          print: false
        },

        driverLogLevel: "warn",

        load: {
          autoStart: true
        }
      });

      const states = new Map<string, PairingState>();

      client.on(
        "qr",
        ({ qr, expiresAt }, { sessionId }) => {
          const current = states.get(sessionId) || {
            status: "awaiting_scan"
          };

          states.set(sessionId, {
            ...current,
            qr,
            expiresAt,
            status: "awaiting_scan"
          });

          void updateSession(db, sessionId, {
            qr,
            expiresAt,
            status: "awaiting_scan"
          });
        }
      );

      client.on(
        "pairing.code",
        ({ code, expiresAt }, { sessionId }) => {
          const current = states.get(sessionId) || {
            status: "awaiting_pairing"
          };

          states.set(sessionId, {
            ...current,
            code,
            expiresAt,
            status: "awaiting_pairing"
          });

          void updateSession(db, sessionId, {
            pairingCode: code,
            expiresAt,
            status: "awaiting_pairing"
          });
        }
      );

      client.on(
        "session.state",
        ({ from, to, reason }, { sessionId }) => {
          console.log(
            "WhatsApp session state:",
            sessionId,
            {
              from,
              to,
              reason
            }
          );

          const current = states.get(sessionId) || {
            status: to
          };

          states.set(sessionId, {
            ...current,
            status: to
          });

          const update: Record<string, unknown> = {
            status: to
          };

          if (to === "open") {
            update.$unset = {
              qr: "",
              pairingCode: "",
              expiresAt: ""
            };
          }

          if (to === "open") {
            void db
              .collection<SessionRecord>("whatsapp_sessions")
              .updateOne(
                { sessionId },
                {
                  $set: {
                    status: "open",
                    updatedAt: new Date()
                  },
                  $unset: {
                    qr: "",
                    pairingCode: "",
                    expiresAt: ""
                  }
                }
              )
              .catch(error => {
                console.error(
                  "Could not save connected WhatsApp session:",
                  error?.message || error
                );
              });
          } else {
            void updateSession(db, sessionId, update);
          }
        }
      );

      client.on(
        "session.reconnecting",
        ({ attempt, delayMs, cause }, { sessionId }) => {
          console.warn(
            "WhatsApp session reconnecting:",
            sessionId,
            {
              attempt,
              delayMs,
              cause
            }
          );

          void updateSession(db, sessionId, {
            status: "reconnecting"
          });
        }
      );

      client.on(
        "session.error",
        ({ code, message }, { sessionId }) => {
          console.error(
            "WhatsApp session error:",
            sessionId,
            {
              code,
              message
            }
          );

          const current = states.get(sessionId) || {
            status: "error"
          };

          states.set(sessionId, {
            ...current,
            status: "error"
          });

          void updateSession(db, sessionId, {
            status: "error"
          });
        }
      );

      return {
        client,
        db,
        states
      };
    })();
  }

  return global.scantyWhatsAppRuntime;
}

export async function createWhatsAppSession(userId: string) {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const {
    client,
    db,
    states
  } = await getRuntime();

  const sessionId =
    `scanty_${randomUUID().replace(/-/g, "")}`;

  /*
   * Create the session before starting it.
   * MongoDB remains the persistent storage.
   */
  await client.createSession(sessionId);

  await db.collection<SessionRecord>(
    "whatsapp_sessions"
  ).insertOne({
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

export async function getWhatsAppSession(
  userId: string,
  sessionId: string
) {
  if (!userId || !sessionId) {
    throw new Error("User ID and session ID are required");
  }

  const {
    db,
    states
  } = await getRuntime();

  const record =
    await db.collection<SessionRecord>(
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

    status:
      state?.status ??
      record.status ??
      "unknown",

    qr:
      state?.qr ??
      record.qr ??
      null,

    pairingCode:
      state?.code ??
      record.pairingCode ??
      null,

    expiresAt:
      state?.expiresAt ??
      record.expiresAt ??
      null
  };
}

export async function requestWhatsAppPairingCode(
  userId: string,
  sessionId: string,
  phoneNumber: string
) {
  if (!userId || !sessionId) {
    throw new Error(
      "User ID and session ID are required"
    );
  }

  const {
    client,
    db,
    states
  } = await getRuntime();

  const record =
    await db.collection<SessionRecord>(
      "whatsapp_sessions"
    ).findOne({
      userId,
      sessionId
    });

  if (!record) {
    throw new Error("Session not found");
  }

  const phone =
    phoneNumber.replace(/\D/g, "");

  if (
    phone.length < 8 ||
    phone.length > 15
  ) {
    throw new Error(
      "Enter a valid phone number with country code"
    );
  }

  /*
   * Make sure the session is running.
   */
  await client.start(sessionId);

  /*
   * Wait for WhatsMulti to initialize the
   * pairing/QR transport.
   */
  const startedAt = Date.now();

  while (true) {
    const state = states.get(sessionId);

    if (
      state?.status === "open"
    ) {
      throw new Error(
        "This WhatsApp session is already connected."
      );
    }

    /*
     * Once QR transport has initialized,
     * WhatsMulti can request the phone pairing code.
     */
    if (
      state?.qr ||
      state?.status === "awaiting_scan" ||
      state?.status === "awaiting_pairing"
    ) {
      break;
    }

    if (
      Date.now() - startedAt >
      30000
    ) {
      throw new Error(
        "WhatsApp is not ready for pairing yet. Try again shortly."
      );
    }

    await new Promise(resolve =>
      setTimeout(resolve, 300)
    );
  }

  const result =
    await client.requestPairingCode(
      sessionId,
      phone
    );

  const code =
    typeof result === "string"
      ? result
      : result?.code;

  const expiresAt =
    typeof result === "object" &&
    result?.expiresAt
      ? result.expiresAt
      : undefined;

  if (!code) {
    throw new Error(
      "WhatsApp did not return a pairing code."
    );
  }

  states.set(sessionId, {
    ...states.get(sessionId),
    code,
    expiresAt,
    status: "awaiting_pairing"
  });

  await db.collection<SessionRecord>(
    "whatsapp_sessions"
  ).updateOne(
    { sessionId },
    {
      $set: {
        pairingCode: code,
        status: "awaiting_pairing",
        ...(expiresAt
          ? { expiresAt }
          : {}),
        updatedAt: new Date()
      }
    }
  );

  return {
    sessionId,
    pairingCode: code,
    ...(expiresAt
      ? { expiresAt }
      : {})
  };
}
