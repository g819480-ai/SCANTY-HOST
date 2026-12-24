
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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ deploymentId }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Deletion failed.");
      }

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Deletion failed."
      );
      setDeleting(false);
    }
  }

  return (
    <div style={{ marginTop: "10px" }}>
      {!confirming ? (
        <button
          type="button"
          className="delete-bot-trigger"
          onClick={() => setConfirming(true)}
        >
          Delete Bot
        </button>
      ) : (
        <div className="delete-bot-confirm">
          <p className="delete-bot-confirm-copy">
            Permanently delete <strong>{botName}</strong> and its
            hosted service and stored credentials? This cannot be undone.
          </p>

          <div className="delete-bot-confirm-actions">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? "Deleting..." : "Confirm Delete"}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              style={{
                margin: "10px 0 0",
                color: "#ff8585",
                fontSize: "12px",
              }}
            >
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
