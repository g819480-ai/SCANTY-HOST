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
  var scantyWhatsAppRuntime:
    | Promise<WhatsAppRuntime>
    | undefined;
}

async function persistSession(
  db: Db,
  sessionId: string,
  data: Record<string, unknown>
) {
  await db
    .collection<SessionRecord>("whatsapp_sessions")
    .updateOne(
      { sessionId },
      {
        $set: {
          ...data,
          updatedAt: new Date()
        }
      }
    );
}

async function getRuntime(): Promise<WhatsAppRuntime> {
  if (!global.scantyWhatsAppRuntime) {
    global.scantyWhatsAppRuntime =
      (async () => {
        const db = await getDatabase();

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

        const states =
          new Map<string, PairingState>();

        /*
         * QR GENERATED
         */
        client.on(
          "qr",
          async (
            { qr, expiresAt },
            { sessionId }
          ) => {
            console.log(
              "WhatsApp QR generated:",
              sessionId
            );

            states.set(
              sessionId,
              {
                qr,
                expiresAt,
                status:
                  "awaiting_scan"
              }
            );

            try {
              await persistSession(
                db,
                sessionId,
                {
                  qr,
                  expiresAt,
                  status:
                    "awaiting_scan"
                }
              );

              console.log(
                "WhatsApp QR saved to MongoDB:",
                sessionId
              );
            } catch (error) {
              console.error(
                "Failed to save WhatsApp QR:",
                error
              );
            }
          }
        );

        /*
         * PAIRING CODE GENERATED
         */
        client.on(
          "pairing.code",
          async (
            { code, expiresAt },
            { sessionId }
          ) => {
            console.log(
              "WhatsApp pairing code generated:",
              sessionId
            );

            states.set(
              sessionId,
              {
                code,
                expiresAt,
                status:
                  "awaiting_pairing"
              }
            );

            try {
              await persistSession(
                db,
                sessionId,
                {
                  pairingCode:
                    code,
                  expiresAt,
                  status:
                    "awaiting_pairing"
                }
              );

              console.log(
                "WhatsApp pairing code saved to MongoDB:",
                sessionId
              );
            } catch (error) {
              console.error(
                "Failed to save pairing code:",
                error
              );
            }
          }
        );

        /*
         * SESSION STATE
         */
        client.on(
          "session.state",
          async (
            { from, to, reason },
            { sessionId }
          ) => {
            console.log(
              "WhatsApp session state:",
              sessionId,
              {
                from,
                to,
                reason
              }
            );

            const current =
              states.get(
                sessionId
              ) || {
                status: to
              };

            states.set(
              sessionId,
              {
                ...current,
                status: to
              }
            );

            try {
              if (to === "open") {
                await db
                  .collection<SessionRecord>(
                    "whatsapp_sessions"
                  )
                  .updateOne(
                    {
                      sessionId
                    },
                    {
                      $set: {
                        status:
                          "open",
                        updatedAt:
                          new Date()
                      },
                      $unset: {
                        qr: "",
                        pairingCode:
                          "",
                        expiresAt:
                          ""
                      }
                    }
                  );

                console.log(
                  "WhatsApp session connected:",
                  sessionId
                );
              } else {
                await persistSession(
                  db,
                  sessionId,
                  {
                    status:
                      to
                  }
                );
              }
            } catch (error) {
              console.error(
                "Failed to save WhatsApp session state:",
                error
              );
            }
          }
        );

        /*
         * RECONNECTING
         */
        client.on(
          "session.reconnecting",
          (
            {
              attempt,
              delayMs,
              cause
            },
            { sessionId }
          ) => {
            console.warn(
              "WhatsApp session reconnecting:",
              sessionId,
              {
                attempt,
                delayMs,
                cause
              }
            );

            void persistSession(
              db,
              sessionId,
              {
                status:
                  "reconnecting"
              }
            );
          }
        );

        /*
         * ERROR
         */
        client.on(
          "session.error",
          async (
            { code, message },
            { sessionId }
          ) => {
            console.error(
              "WhatsApp session error:",
              sessionId,
              {
                code,
                message
              }
            );

            states.set(
              sessionId,
              {
                ...states.get(
                  sessionId
                ),
                status:
                  "error"
              }
            );

            await persistSession(
              db,
              sessionId,
              {
                status:
                  "error"
              }
            );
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

export async function createWhatsAppSession(
  userId: string
) {
  if (!userId) {
    throw new Error(
      "User ID is required"
    );
  }

  const {
    client,
    db,
    states
  } = await getRuntime();

  const sessionId =
    `scanty_${randomUUID().replace(
      /-/g,
      ""
    )}`;

  await client.createSession(
    sessionId
  );

  await db
    .collection<SessionRecord>(
      "whatsapp_sessions"
    )
    .insertOne({
      sessionId,
      userId,
      status:
        "created",
      createdAt:
        new Date(),
      updatedAt:
        new Date()
    });

  states.set(
    sessionId,
    {
      status:
        "created"
    }
  );

  await client.start(
    sessionId
  );

  return {
    sessionId,
    status:
      "starting"
  };
}

export async function getWhatsAppSession(
  userId: string,
  sessionId: string
) {
  if (!userId || !sessionId) {
    throw new Error(
      "User ID and session ID are required"
    );
  }

  const {
    db,
    states
  } = await getRuntime();

  const record =
    await db
      .collection<SessionRecord>(
        "whatsapp_sessions"
      )
      .findOne({
        userId,
        sessionId
      });

  if (!record) {
    throw new Error(
      "Session not found"
    );
  }

  const memory =
    states.get(
      sessionId
    );

  /*
   * MongoDB is the source of truth.
   * Memory is only a fast fallback.
   */
  return {
    sessionId,

    status:
      record.status ??
      memory?.status ??
      "unknown",

    qr:
      record.qr ??
      memory?.qr ??
      null,

    pairingCode:
      record.pairingCode ??
      memory?.code ??
      null,

    expiresAt:
      record.expiresAt ??
      memory?.expiresAt ??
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
    await db
      .collection<SessionRecord>(
        "whatsapp_sessions"
      )
      .findOne({
        userId,
        sessionId
      });

  if (!record) {
    throw new Error(
      "Session not found"
    );
  }

  const phone =
    phoneNumber.replace(
      /\D/g,
      ""
    );

  if (
    phone.length < 8 ||
    phone.length > 15
  ) {
    throw new Error(
      "Enter a valid phone number with country code"
    );
  }

  await client.start(
    sessionId
  );

  const startedAt =
    Date.now();

  while (
    Date.now() -
      startedAt <
    30000
  ) {
    const state =
      states.get(
        sessionId
      );

    const mongoRecord =
      await db
        .collection<SessionRecord>(
          "whatsapp_sessions"
        )
        .findOne(
          {
            sessionId
          }
        );

    if (
      state?.status ===
        "open" ||
      mongoRecord?.status ===
        "open"
    ) {
      throw new Error(
        "This WhatsApp session is already connected."
      );
    }

    if (
      state?.qr ||
      state?.status ===
        "awaiting_scan" ||
      state?.status ===
        "awaiting_pairing" ||
      mongoRecord?.qr
    ) {
      break;
    }

    await new Promise(
      resolve =>
        setTimeout(
          resolve,
          300
        )
    );
  }

  const pairingCode =
    await client.requestPairingCode(
      sessionId,
      phone
    );

  if (
    !pairingCode ||
    typeof pairingCode !==
      "string"
  ) {
    throw new Error(
      "WhatsApp did not return a pairing code."
    );
  }

  states.set(
    sessionId,
    {
      ...states.get(
        sessionId
      ),
      code:
        pairingCode,
      status:
        "awaiting_pairing"
    }
  );

  await persistSession(
    db,
    sessionId,
    {
      pairingCode,
      status:
        "awaiting_pairing"
    }
  );

  return {
    sessionId,
    pairingCode
  };
}
