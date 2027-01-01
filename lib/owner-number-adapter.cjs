
"use strict";

const OWNER_JID_PATTERN =
  /^([0-9]{7,15})(?::[0-9]+)?@(s\.whatsapp\.net|c\.us)$/i;

const OWNER_ENV_KEYS = [
  "OWNER_NUMBER",
  "OWNER_NUMBERS",
  "NUMERO_OWNER"
];

let lastReportedNumber = null;
let pendingReport = null;

function normalizeWhatsAppNumber(jid) {
  if (typeof jid !== "string") return null;

  const match = OWNER_JID_PATTERN.exec(jid.trim());
  return match ? match[1] : null;
}

async function detectOwnerNumber(socket, options = {}) {
  const jid = socket?.user?.id;
  const phoneNumber = normalizeWhatsAppNumber(jid);

  const deploymentId =
    process.env.SCANTY_HOST_OWNER_DEPLOYMENT_ID || "";

  const callbackUrl =
    process.env.SCANTY_HOST_OWNER_CALLBACK_URL || "";

  const callbackToken =
    process.env.SCANTY_HOST_OWNER_CALLBACK_TOKEN || "";

  if (
    !phoneNumber ||
    !deploymentId ||
    !callbackUrl ||
    !callbackToken
  ) {
    return null;
  }

  // Only the first successfully authenticated WhatsApp account
  // can become the deployment owner.
  if (lastReportedNumber) {
    return lastReportedNumber === phoneNumber
      ? phoneNumber
      : null;
  }

  if (pendingReport) return pendingReport;

  const retryDelays =
    options.retryDelays || [2000, 10000, 30000];

  pendingReport = (async () => {
    try {
      for (
        let attempt = 0;
        attempt <= retryDelays.length;
        attempt++
      ) {
        if (attempt > 0) {
          await new Promise(resolve =>
            setTimeout(resolve, retryDelays[attempt - 1])
          );
        }

        try {
          const response = await fetch(callbackUrl, {
            method: "POST",
            headers: {
              authorization: `Bearer ${callbackToken}`,
              "content-type": "application/json"
            },
            body: JSON.stringify({
              deploymentId,
              jid
            }),
            signal: AbortSignal.timeout(8000)
          });

          // Retry temporary server failures.
          if (response.status >= 500) continue;

          if (!response.ok) return null;

          const result = await response.json();

          if (
            result?.success !== true ||
            result?.accepted !== true ||
            result?.ownerNumber !== phoneNumber
          ) {
            return null;
          }

          lastReportedNumber = phoneNumber;

          // Do not overwrite an owner number explicitly configured
          // by the customer.
          if (
            !OWNER_ENV_KEYS.some(key =>
              String(process.env[key] || "").trim()
            )
          ) {
            for (const key of OWNER_ENV_KEYS) {
              process.env[key] = phoneNumber;
            }
          }

          if (typeof options.onOwnerNumber === "function") {
            await options.onOwnerNumber(phoneNumber);
          }

          return phoneNumber;
        } catch {
          // Network failures are retried.
        }
      }

      return null;
    } finally {
      pendingReport = null;
    }
  })();

  return pendingReport;
}

function attachOwnerNumberDetection(socket, options = {}) {
  const emitter = socket?.ev;

  if (
    !emitter ||
    typeof emitter.on !== "function"
  ) {
    return () => {};
  }

  const onConnectionUpdate = update => {
    if (update?.connection === "open") {
      void detectOwnerNumber(socket, options);
    }
  };

  emitter.on("connection.update", onConnectionUpdate);

  return () => {
    if (typeof emitter.off === "function") {
      emitter.off(
        "connection.update",
        onConnectionUpdate
      );
    } else if (
      typeof emitter.removeListener === "function"
    ) {
      emitter.removeListener(
        "connection.update",
        onConnectionUpdate
      );
    }
  };
}

function wrapSocketFactory(factory) {
  if (
    typeof factory !== "function" ||
    factory.scantyHostWrapped
  ) {
    return factory;
  }

  const wrapped = function (...args) {
    const socket = factory.apply(this, args);

    try {
      attachOwnerNumberDetection(socket);
    } catch {
      // Owner detection must never prevent the bot from starting.
    }

    return socket;
  };

  Object.assign(wrapped, factory);
  wrapped.scantyHostWrapped = true;

  return wrapped;
}

module.exports = {
  wrapSocketFactory,
  attachOwnerNumberDetection,
  detectOwnerNumber,
  normalizeWhatsAppNumber
};
