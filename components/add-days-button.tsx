"use client";

import { useState } from "react";

export default function AddDaysButton({
  botId,
}: {
  botId: string;
}) {
  const [loading, setLoading] = useState(false);

  async function addDays() {
    const confirmed = window.confirm(
      "Add 40 days to this bot for GHS 10?"
    );

    if (!confirmed) return;

    setLoading(true);

    try {
      const response = await fetch(
        `/api/bots/${botId}/extend`,
        {
          method: "POST",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.error || "Failed to add days.");
        return;
      }

      alert(
        `40 days added successfully.\nNew expiry: ${new Date(
          data.expiresAt
        ).toLocaleString()}`
      );

      window.location.reload();
    } catch {
      alert("Something went wrong while adding days.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={addDays}
      disabled={loading}
      style={{
        width: "100%",
        marginTop: "12px",
        padding: "11px 14px",
        border: "none",
        borderRadius: "8px",
        background: loading ? "#777" : "#36d6a1",
        color: "#071610",
        fontWeight: 800,
        cursor: loading ? "not-allowed" : "pointer",
      }}
    >
      {loading ? "Adding 40 Days..." : "＋ Add 40 Days — GHS 10"}
    </button>
  );
}
