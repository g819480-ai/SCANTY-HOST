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

async function saveSession(
  db: Db,
  sessionId: string,
  values: Record<string, unknown>
) {
  try {
    await db
      .collection<SessionRecord>("whatsapp_sessions")
      .updateOne(
        { sessionId },
        {
          $set: {
            ...values,
            updatedAt: new Date()
          }
        }
      );
  } catch (error) {
    console.error(
      "WhatsApp MongoDB session update failed:",
      error instanceof Error
        ? error.message
        : error
    );
  }
}

async function getRuntime(): Promise<WhatsAppRuntime> {
  if (!global.scantyWhatsAppRuntime) {
    global.scantyWhatsAppRuntime =
      (async () => {
        const db =
          await getDatabase();

        console.log(
          "SCANTY WhatsApp runtime initializing..."
        );

        const client =
          new WhatsMulti({
            storage:
              mongoStorage({
                db
              }),

            lockProvider:
              mongoLock({
                db
              }),

            pairing: {
              enabled: true
            },

            qr: {
              print: false
            },

            driverLogLevel:
              "warn",

            load: {
              autoStart:
                true
            }
          });

        const states =
          new Map<
            string,
            PairingState
          >();

        /*
         * =====================================================
         * QR EVENT
         * =====================================================
         *
         * WhatsMulti v2:
         *
         * client.on(
         *   "qr",
         *   ({ qr, attempt, expiresAt }, { sessionId }) => {}
         * )
         *
         * The QR string itself is stored in MongoDB.
         */
        client.on(
          "qr",
          async (
            {
              qr,
              attempt,
              expiresAt
            },
            {
              sessionId
            }
          ) => {
            console.log(
              "WhatsApp QR generated:",
              sessionId,
              {
                attempt,
                expiresAt,
                qrLength:
                  typeof qr ===
                  "string"
                    ? qr.length
                    : 0
              }
            );

            if (
              !sessionId ||
              !qr
            ) {
              console.error(
                "WhatsApp QR event missing sessionId or qr"
              );

              return;
            }

            const state: PairingState =
              {
                qr,
                expiresAt,
                status:
                  "awaiting_scan"
              };

            states.set(
              sessionId,
              state
            );

            try {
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
                      qr,
                      status:
                        "awaiting_scan",
                      ...(expiresAt
                        ? {
                            expiresAt
                          }
                        : {}),
                      updatedAt:
                        new Date()
                    }
                  }
                );

              console.log(
                "WhatsApp QR saved to MongoDB:",
                sessionId
              );
            } catch (error) {
              console.error(
                "WhatsApp QR MongoDB save failed:",
                error instanceof Error
                  ? error.message
                  : error
              );
            }
          }
        );

        /*
         * =====================================================
         * PAIRING CODE EVENT
         * =====================================================
         */
        client.on(
          "pairing.code",
          async (
            {
              code,
              expiresAt
            },
            {
              sessionId
            }
          ) => {
            console.log(
              "WhatsApp pairing code generated:",
              sessionId
            );

            if (
              !sessionId ||
              !code
            ) {
              console.error(
                "Pairing event missing sessionId or code"
              );

              return;
            }

            states.set(
              sessionId,
              {
                qr:
                  states.get(
                    sessionId
                  )?.qr,

                code,

                expiresAt,

                status:
                  "awaiting_pairing"
              }
            );

            try {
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
                      pairingCode:
                        code,

                      status:
                        "awaiting_pairing",

                      ...(expiresAt
                        ? {
                            expiresAt
                          }
                        : {}),

                      updatedAt:
                        new Date()
                    }
                  }
                );

              console.log(
                "WhatsApp pairing code saved to MongoDB:",
                sessionId
              );
            } catch (error) {
              console.error(
                "WhatsApp pairing code MongoDB save failed:",
                error instanceof Error
                  ? error.message
                  : error
              );
            }
          }
        );

        /*
         * =====================================================
         * SESSION STATE
         * =====================================================
         */
        client.on(
          "session.state",
          async (
            {
              from,
              to,
              reason
            },
            {
              sessionId
            }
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

            const previous =
              states.get(
                sessionId
              );

            states.set(
              sessionId,
              {
                ...previous,
                status:
                  to
              }
            );

            try {
              if (
                to ===
                "open"
              ) {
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

                /*
                 * Once connected, remove temporary
                 * QR/pairing information from memory too.
                 */
                states.set(
                  sessionId,
                  {
                    status:
                      "open"
                  }
                );

                console.log(
                  "WhatsApp session connected:",
                  sessionId
                );
              } else {
                await saveSession(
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
                "WhatsApp session state MongoDB update failed:",
                error instanceof Error
                  ? error.message
                  : error
              );
            }
          }
        );

        /*
         * =====================================================
         * RECONNECTING
         * =====================================================
         */
        client.on(
          "session.reconnecting",
          (
            {
              attempt,
              delayMs,
              cause
            },
            {
              sessionId
            }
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

            void saveSession(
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
         * =====================================================
         * ERROR
         * =====================================================
         */
        client.on(
          "session.error",
          async (
            {
              code,
              message
            },
            {
              sessionId
            }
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
                status:
                  "error"
              }
            );

            await saveSession(
              db,
              sessionId,
              {
                status:
                  "error"
              }
            );
          }
        );

        console.log(
          "SCANTY WhatsApp runtime initialized."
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

/*
 * ===========================================================
 * CREATE SESSION
 * ===========================================================
 */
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
  } =
    await getRuntime();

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

  /*
   * start() intentionally returns before
   * WhatsApp is paired.
   *
   * The qr event will subsequently populate
   * the QR in MongoDB.
   */
  await client.start(
    sessionId
  );

  return {
    sessionId,
    status:
      "starting"
  };
}

export async function clearWhatsAppRuntimeStates(sessionIds: string[]) {
  const runtimePromise = global.scantyWhatsAppRuntime;
  if (!runtimePromise || sessionIds.length === 0) return;

  const runtime = await runtimePromise;
  for (const sessionId of sessionIds) {
    runtime.states.delete(sessionId);
  }
}

/*
 * ===========================================================
 * GET SESSION
 * ===========================================================
 */
export async function getWhatsAppSession(
  userId: string,
  sessionId: string
) {
  if (
    !userId ||
    !sessionId
  ) {
    throw new Error(
      "User ID and session ID are required"
    );
  }

  const {
    db,
    states
  } =
    await getRuntime();

  /*
   * MongoDB is checked first because
   * it contains the durable QR.
   */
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

/*
 * ===========================================================
 * REQUEST PAIRING CODE
 * ===========================================================
 */
export async function requestWhatsAppPairingCode(
  userId: string,
  sessionId: string,
  phoneNumber: string
) {
  if (
    !userId ||
    !sessionId
  ) {
    throw new Error(
      "User ID and session ID are required"
    );
  }

  const {
    client,
    db,
    states
  } =
    await getRuntime();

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

  if (
    record.status ===
    "open"
  ) {
    throw new Error(
      "This WhatsApp session is already connected."
    );
  }

  const phone =
    phoneNumber.replace(
      /\D/g,
      ""
    );

  if (
    phone.length <
      8 ||
    phone.length >
      15
  ) {
    throw new Error(
      "Enter a valid phone number with country code"
    );
  }

  /*
   * Ensure the session is running.
   */
  await client.start(
    sessionId
  );

  /*
   * WhatsMulti documentation requires
   * the session to have produced a QR
   * before requesting a pairing code.
   */
  const startedAt =
    Date.now();

  while (
    Date.now() -
      startedAt <
    30000
  ) {
    const current =
      await db
        .collection<SessionRecord>(
          "whatsapp_sessions"
        )
        .findOne({
          sessionId
        });

    if (
      current?.status ===
      "open"
    ) {
      throw new Error(
        "This WhatsApp session is already connected."
      );
    }

    if (
      current?.qr ||
      current?.status ===
        "awaiting_scan" ||
      current?.status ===
        "awaiting_pairing"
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
    typeof pairingCode !==
      "string" ||
    !pairingCode
  ) {
    throw new Error(
      "WhatsApp did not return a pairing code."
    );
  }

  const current =
    states.get(
      sessionId
    );

  states.set(
    sessionId,
    {
      ...current,
      code:
        pairingCode,
      status:
        "awaiting_pairing"
    }
  );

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
          pairingCode,
          status:
            "awaiting_pairing",
          updatedAt:
            new Date()
        }
      }
    );

  console.log(
    "WhatsApp pairing code ready:",
    sessionId
  );

  return {
    sessionId,
    pairingCode
  };
}
