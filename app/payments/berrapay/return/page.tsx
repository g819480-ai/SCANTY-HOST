
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function BerrapayReturnPage() {
  const router = useRouter();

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
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;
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
          throw new Error(
            data.error || "Unable to verify payment."
          );
        }

        setAmount(Number(data.amountGhs || 0));

        if (data.credited === true) {
          setStatus("success");
          setBalance(Number(data.balanceGhs || 0));
          setMessage(
            "Payment confirmed! Your SCANTY HOST wallet has been credited."
          );

          redirectTimer = setTimeout(() => {
            if (!cancelled) {
              router.replace("/deposit?payment=success");
            }
          }, 4000);

          return;
        }

        if (
          ["failed", "cancelled", "expired"].includes(
            data.status
          )
        ) {
          setStatus("error");
          setMessage(
            "Payment was not completed. You can return to your wallet and try again."
          );
          return;
        }

        attempts += 1;
        setStatus("waiting");
        setMessage(
          "Payment is being confirmed. Please wait..."
        );

        if (attempts < 60) {
          timer = setTimeout(checkPayment, 3000);
        } else {
          setMessage(
            "Confirmation is taking longer than expected. Your wallet will only be credited after verified payment."
          );
        }
      } catch (error) {
        if (cancelled) return;

        attempts += 1;
        setStatus("waiting");
        setMessage(
          error instanceof Error
            ? error.message
            : "Checking payment. Please wait..."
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
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [router]);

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
        <div style={{ fontSize: 42, marginBottom: 12 }}>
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
            Deposit amount:{" "}
            <strong>GHS {amount.toFixed(2)}</strong>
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
            <p>Redirecting you to your wallet...</p>
          </div>
        )}

        {status === "error" && (
          <button
            onClick={() => router.replace("/deposit")}
            style={{
              marginTop: 18,
              padding: "12px 22px",
              border: 0,
              borderRadius: 9,
              background: "#102b25",
              color: "#fff",
              fontWeight: 700,
            }}
          >
            Return to Wallet
          </button>
        )}
      </section>
    </main>
  );
}
