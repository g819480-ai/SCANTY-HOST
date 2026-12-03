
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DeleteBotButton({
  deploymentId,
  botName,
}: {
  deploymentId: string;
  botName: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    setDeleting(true);
    setError("");

    try {
      const response = await fetch("/api/bots/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deploymentId }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Deletion failed.");
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deletion failed.");
      setDeleting(false);
    }
  }

  return (
    <div style={{ marginTop: 10 }}>
      {!confirming ? (
        <button
          onClick={() => setConfirming(true)}
          style={{
            width: "100%",
            padding: 12,
            borderRadius: 10,
            border: "1px solid #713b50",
            background: "#351c2b",
            color: "#ff8ca7",
            fontWeight: 700,
          }}
        >
          Delete Bot
        </button>
      ) : (
        <div>
          <p>Delete {botName}? This permanently removes the hosted service.</p>
          <button disabled={deleting} onClick={() => setConfirming(false)}>
            Cancel
          </button>
          <button disabled={deleting} onClick={handleDelete}>
            {deleting ? "Deleting..." : "Confirm Delete"}
          </button>
          {error && <p style={{ color: "#ff7373" }}>{error}</p>}
        </div>
      )}
    </div>
  );
}
