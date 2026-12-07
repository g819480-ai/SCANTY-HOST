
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
          onClick={() => setConfirming(true)}
          style={{
            width: "100%",
            padding: "11px 14px",
            border: "1px solid #e05262",
            borderRadius: "9px",
            background: "transparent",
            color: "#ff7373",
            fontWeight: 800,
            cursor: "pointer",
          }}
        >
          Delete Bot
        </button>
      ) : (
        <div
          style={{
            padding: "12px",
            border: "1px solid #e0526255",
            borderRadius: "9px",
            background: "#e0526210",
          }}
        >
          <p
            style={{
              margin: "0 0 12px",
              color: "#fff",
              fontSize: "13px",
              lineHeight: 1.5,
            }}
          >
            Permanently delete <strong>{botName}</strong> and its
            hosted service and stored credentials? This cannot be undone.
          </p>

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirming(false)}
              style={{
                flex: 1,
                padding: "10px",
                border: "1px solid #49617f",
                borderRadius: "8px",
                background: "transparent",
                color: "#dce8fa",
                fontWeight: 700,
                cursor: deleting ? "not-allowed" : "pointer",
              }}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              style={{
                flex: 1,
                padding: "10px",
                border: "none",
                borderRadius: "8px",
                background: "#d94355",
                color: "#fff",
                fontWeight: 800,
                cursor: deleting ? "not-allowed" : "pointer",
                opacity: deleting ? 0.7 : 1,
              }}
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
