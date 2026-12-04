"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Log = {
  id?: string;
  timestamp?: string;
  message?: string;
};

export default function BotLogsPage() {
  const params = useParams<{ deploymentId: string }>();
  const deploymentId = decodeURIComponent(params.deploymentId);

  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadLogs() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/bots/logs?deploymentId=${encodeURIComponent(deploymentId)}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load logs.");
      }

      setLogs(data.logs || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load logs."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs();
  }, [deploymentId]);

  return (
    <main style={{
      minHeight: "100vh",
      background: "#080f1d",
      color: "#edf3ff",
      padding: "25px 14px",
    }}>
      <div style={{ maxWidth: 900, margin: "auto" }}>
        <Link href="/bots" style={{ color: "#83b2ff" }}>
          ← Back to My Bots
        </Link>

        <h1 style={{ marginTop: 25 }}>Bot Logs</h1>

        <p style={{ color: "#91a3bd", fontSize: 12 }}>
          Deployment: {deploymentId}
        </p>

        <button
          onClick={loadLogs}
          style={{
            padding: "10px 15px",
            background: "#2466c9",
            color: "white",
            border: 0,
            borderRadius: 7,
            cursor: "pointer",
            margin: "12px 0",
          }}
        >
          ↻ Refresh Logs
        </button>

        {loading && <p>Loading logs...</p>}

        {error && (
          <p style={{ color: "#ff8585" }}>{error}</p>
        )}

        {!loading && !error && logs.length === 0 && (
          <p style={{ color: "#91a3bd" }}>
            No logs were returned for this bot in the last 24 hours.
          </p>
        )}

        <div style={{
          background: "#101b2d",
          border: "1px solid #29405f",
          borderRadius: 10,
          padding: 14,
          overflowX: "auto",
        }}>
          {logs.map((log, index) => (
            <div
              key={log.id || index}
              style={{
                borderBottom: "1px solid #263a57",
                padding: "12px 0",
                fontFamily: "monospace",
                fontSize: 12,
                overflowWrap: "anywhere",
              }}
            >
              <div style={{ color: "#779bc9", marginBottom: 6 }}>
                {log.timestamp
                  ? new Date(log.timestamp).toLocaleString()
                  : "Unknown time"}
              </div>

              <div style={{ whiteSpace: "pre-wrap" }}>
                {log.message || "Empty log entry"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
