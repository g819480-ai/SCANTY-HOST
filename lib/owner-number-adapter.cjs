"use strict";

const OWNER_JID_PATTERN =
  /^([0-9]{7,15})(?::[0-9]+)?@(s\.whatsapp\.net|c\.us)$/i;

function normalizeWhatsAppNumber(jid) {
  if (typeof jid !== "string") return null;

  const match = OWNER_JID_PATTERN.exec(jid.trim());
  return match ? match[1] : null;
}

let lastReportedNumber = null;
let pendingReport = null;

async function detectOwnerNumber(socket, options = {}) {
  const jid = socket?.user?.id;
  const phoneNumber = normalizeWhatsAppNumber(jid);
  const deploymentId =
    process.env.SCANTY_HOST_OWNER_DEPLOYMENT_ID || "";
  const callbackUrl =
    process.env.SCANTY_HOST_OWNER_CALLBACK_URL || "";
  const callbackToken =
    process.env.SCANTY_HOST_OWNER_CALLBACK_TOKEN || "";

  if (!phoneNumber || !deploymentId || !callbackUrl || !callbackToken) {
    return null;
  }

  if (phoneNumber === lastReportedNumber) {
    return phoneNumber;
  }

  if (pendingReport) return pendingReport;

  pendingReport = (async () => {
    try {
      const response = await fetch(callbackUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${callbackToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ deploymentId, jid }),
        signal: AbortSignal.timeout(8000),
      });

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
      if (!process.env.OWNER_NUMBER) {
        process.env.OWNER_NUMBER = phoneNumber;
      }
      if (typeof options.onOwnerNumber === "function") {
        await options.onOwnerNumber(phoneNumber);
      }

      return phoneNumber;
    } catch {
      return null;
    } finally {
      pendingReport = null;
    }
  })();

  return pendingReport;
}

function attachOwnerNumberDetection(socket, options = {}) {
  const emitter = socket?.ev;
  if (!emitter || typeof emitter.on !== "function") {
    return () => {};
  }

  const onConnectionUpdate = (update) => {
    if (update?.connection === "open") {
      void detectOwnerNumber(socket, options);
    }
  };
  emitter.on("connection.update", onConnectionUpdate);

  return () => {
    if (typeof emitter.off === "function") {
      emitter.off("connection.update", onConnectionUpdate);
    } else if (typeof emitter.removeListener === "function") {
      emitter.removeListener("connection.update", onConnectionUpdate);
    }
  };
}

module.exports = {
  attachOwnerNumberDetection,
  detectOwnerNumber,
  normalizeWhatsAppNumber,
};
