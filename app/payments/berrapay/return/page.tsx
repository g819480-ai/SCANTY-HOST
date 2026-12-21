
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function BerrapayReturnPage() {
  const [message, setMessage] = useState(
    "Checking your payment securely..."
  );
  const [status, setStatus] = useState("checking");
  const [balance, setBalance] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(null);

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

        if (!response.ok || !data.success) {
          throw new Error(data.error || "Unable to verify payment.");
        }

        setAmount(Number(data.amountGhs || 0));

        if (data.credited === true) {
          setStatus("success");
          setBalance(Number(data.balanceGhs || 0));
          setMessage(
            "Your payment has been confirmed and your SCANTY HOST wallet has been credited."
          );
          return;
        }

        if (["failed", "cancelled", "expired"].includes(data.status)) {
          setStatus("error");
          setMessage(
            "This payment was not completed. You can return to your wallet and try again."
          );
          return;
        }

        attempts += 1;
        setStatus("waiting");
        setMessage(
          "We are waiting for Berrapay to confirm your payment. Please keep this page open."
        );

        if (attempts < 60) {
          timer = setTimeout(checkPayment, 3000);
        } else {
          setStatus("waiting");
          setMessage(
            "Confirmation is taking longer than expected. Your wallet has not been credited unless payment is verified. Please check your wallet again shortly."
          );
        }
      } catch (error) {
        if (cancelled) return;

        attempts += 1;
        setStatus("waiting");
        setMessage(
          error instanceof Error
            ? error.message
            : "Unable to check payment. Retrying..."
        );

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
          boxShadow: "0 12px 35px rgba(20,30,50,.07)",
        }}
      >
        <div style={{ fontSize: 38, marginBottom: 12 }}>
          {status === "success"
            ? "✓"
            : status === "error"
              ? "!"
              : "◌"}
        </div>

        <h1>Wallet deposit</h1>

        <p style={{ color: "#667085", lineHeight: 1.7 }}>
          {message}
        </p>

        {amount !== null && (
          <p>
            Deposit amount: <strong>GHS {amount.toFixed(2)}</strong>
          </p>
        )}

        {status === "success" && balance !== null && (
          <div
            style={{
              margin: "20px 0",
              padding: 18,
              borderRadius: 12,
              background: "#ecfdf5",
              color: "#047857",
            }}
          >
            <small>UPDATED WALLET BALANCE</small>
            <h2 style={{ margin: "8px 0", fontSize: 28 }}>
              GHS {balance.toFixed(2)}
            </h2>
          </div>
        )}

        <Link
          href="/deposit"
          style={{
            display: "inline-block",
            marginTop: 18,
            padding: "12px 22px",
            borderRadius: 9,
            background: "#102b25",
            color: "#fff",
            textDecoration: "none",
            fontWeight: 700,
          }}
        >
          Return to Wallet
        </Link>
      </section>
    </main>
  );
}
