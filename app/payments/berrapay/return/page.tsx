
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function BerrapayReturnPage() {
  const [message, setMessage] = useState(
    "Checking your payment securely..."
  );
  const [status, setStatus] = useState("checking");

  useEffect(() => {
    const reference = new URLSearchParams(
      window.location.search
    ).get("reference");

    if (!reference) {
      setStatus("error");
      setMessage("Payment reference is missing.");
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    async function checkPayment() {
      try {
        const response = await fetch(
          `/api/payments/berrapay/status?reference=${encodeURIComponent(reference!)}`,
          {
            credentials: "include",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (cancelled) return;

        if (
          response.ok &&
          data.success &&
          data.status === "queued" &&
          data.deploymentId
        ) {
          setStatus("success");
          setMessage(
            "Payment confirmed! Your deployment has entered the AIC queue."
          );

          timer = setTimeout(() => {
            if (!cancelled) {
              window.location.assign(
                `/deploy/live/${encodeURIComponent(data.deploymentId)}`
              );
            }
          }, 1200);

          return;
        }

        if (
          response.ok &&
          data.success &&
          ["failed", "cancelled", "expired"].includes(data.status)
        ) {
          setStatus("error");
          setMessage(
            "Payment was not completed. Return to SCANTY HOST and try again."
          );
          return;
        }

        attempts += 1;
        setStatus("waiting");
        setMessage(
          "Waiting for Berrapay to confirm your payment. Please keep this page open."
        );

        if (attempts < 60) {
          timer = setTimeout(checkPayment, 3000);
        } else {
          setMessage(
            "Confirmation is taking longer than expected. Your payment status has not been assumed. Please check again shortly."
          );
        }
      } catch {
        if (cancelled) return;

        attempts += 1;
        setStatus("waiting");
        setMessage("Unable to check right now. Retrying...");

        if (attempts < 60) {
          timer = setTimeout(checkPayment, 4000);
        }
      }
    }

    checkPayment();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#f5f7fb",
        color: "#172033",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 460,
          padding: 30,
          borderRadius: 18,
          background: "#fff",
          border: "1px solid #e4e8ef",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 36, marginBottom: 12 }}>
          {status === "success"
            ? "✓"
            : status === "error"
              ? "!"
              : "◌"}
        </div>

        <h1>Berrapay payment</h1>

        <p style={{ color: "#667085", lineHeight: 1.7 }}>
          {message}
        </p>

        {status === "error" && (
          <Link href="/bots">Return to SCANTY HOST</Link>
        )}
      </section>
    </main>
  );
}
