"use client";

import { useState } from "react";

export default function RestartBotButton({
  deploymentId,
  disabled = false,
}: {
  deploymentId: string;
  disabled?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function restartBot() {
    const confirmed = window.confirm(
      "Restart this bot on Render?"
    );

    if (!confirmed) return;

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/bots/restart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ deploymentId }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Restart failed.");
        return;
      }

      setMessage("Restart accepted. Render is building your bot.");

      // Refresh the page so the latest saved status is displayed.
      window.setTimeout(() => {
        window.location.reload();
      }, 2500);
    } catch {
      setMessage("Could not contact SCANTY HOST. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={restartBot}
        disabled={loading || disabled}
        style={{
          width: "100%",
          padding: "11px 14px",
          border: "1px solid #3478f6",
          borderRadius: "9px",
          background: loading ? "#26364f" : "#3478f6",
          color: "#fff",
          fontWeight: 800,
          cursor: loading || disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.55 : 1,
        }}
      >
        {loading ? "Restarting on Render..." : "↻ Restart Bot"}
      </button>

      {message && (
        <p
          role="status"
          style={{
            marginTop: "9px",
            color: "#a9c8ff",
            fontSize: "12px",
          }}
        >
          {message}
        </p>
      )}
    </div>
  );
}
