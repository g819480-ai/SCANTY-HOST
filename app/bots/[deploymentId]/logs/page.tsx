
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Log = {
  id?: string;
  timestamp?: string;
  message?: string;
  level?: string;
};

type Filter = "all" | "error" | "warning";

export default function BotLogsPage() {
  const params = useParams<{ deploymentId: string }>();
  const deploymentId = decodeURIComponent(params.deploymentId);

  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState("");

  const loadLogs = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch(
        `/api/bots/logs?deploymentId=${encodeURIComponent(deploymentId)}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not load logs.");
      }

      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setError("");
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load logs."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [deploymentId]);

  useEffect(() => {
    loadLogs();

    if (!autoRefresh) return;

    const interval = window.setInterval(() => {
      // Do not poll for logs from a hidden/background tab.
      if (document.visibilityState === "visible") {
        loadLogs(true);
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [loadLogs, autoRefresh]);

  const getLevel = (log: Log) => {
    const value = `${log.level || ""} ${log.message || ""}`.toLowerCase();

    if (
      value.includes("error") ||
      value.includes("failed") ||
      value.includes("exception") ||
      value.includes("fatal") ||
      value.includes("crash")
    ) {
      return "error";
    }

    if (
      value.includes("warning") ||
      value.includes("warn") ||
      value.includes("deprecated")
    ) {
      return "warning";
    }

    return "info";
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const level = getLevel(log);
      const text = `${log.message || ""} ${log.level || ""}`.toLowerCase();

      const matchesFilter =
        filter === "all" ||
        (filter === "error" && level === "error") ||
        (filter === "warning" && level === "warning");

      return matchesFilter && text.includes(search.toLowerCase());
    });
  }, [logs, filter, search]);

  const errorCount = logs.filter(
    (log) => getLevel(log) === "error"
  ).length;

  const warningCount = logs.filter(
    (log) => getLevel(log) === "warning"
  ).length;

  return (
    <main className="logs-page">
      <style jsx>{`
        .logs-page {
          min-height: 100vh;
          background: #080d18;
          color: #edf3ff;
          padding: 24px 14px 50px;
          font-family: Arial, sans-serif;
        }
        .wrap { max-width: 1050px; margin: auto; }
        .back {
          color: #8abaff;
          text-decoration: none;
          font-size: 13px;
          font-weight: 700;
        }
        .top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          margin-top: 25px;
        }
        h1 { font-size: clamp(25px, 4vw, 34px); margin: 0 0 8px; }
        .muted { color: #8fa3c0; font-size: 12px; overflow-wrap: anywhere; }
        .actions { display: flex; flex-wrap: wrap; gap: 8px; }
        button {
          border: 1px solid #304765;
          border-radius: 8px;
          background: #14243a;
          color: #eaf2ff;
          padding: 10px 12px;
          font-weight: 700;
          font-size: 12px;
          cursor: pointer;
        }
        button.primary { background: #1768db; border-color: #1768db; }
        button.active { border-color: #448fff; background: #1c3c65; }
        button:disabled { opacity: .55; cursor: wait; }
        .stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
          margin: 23px 0 15px;
        }
        .stat {
          background: #101b2d;
          border: 1px solid #263b59;
          border-radius: 10px;
          padding: 13px;
        }
        .stat span { color: #91a6c4; font-size: 11px; }
        .stat strong { display: block; font-size: 23px; margin-top: 6px; }
        .errorstat { border-color: #85414c; }
        .warningstat { border-color: #856a3c; }
        .toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          background: #101b2d;
          border: 1px solid #263b59;
          border-radius: 11px;
          padding: 12px;
          margin-bottom: 12px;
        }
        .filters { display: flex; gap: 6px; flex-wrap: wrap; }
        .search {
          flex: 1;
          min-width: 160px;
          max-width: 310px;
          padding: 10px;
          border: 1px solid #304765;
          border-radius: 8px;
          color: #eef4ff;
          background: #0a1423;
          outline: none;
        }
        .logbox {
          background: #0d1727;
          border: 1px solid #293d5a;
          border-radius: 11px;
          overflow: hidden;
        }
        .loghead {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 13px;
          background: #142238;
          border-bottom: 1px solid #293d5a;
          color: #b7c9e3;
          font-size: 12px;
        }
        .entry {
          padding: 13px;
          border-bottom: 1px solid #1d3049;
          border-left: 3px solid transparent;
        }
        .entry:last-child { border-bottom: 0; }
        .entry.error { border-left-color: #f05b69; background: #24151e; }
        .entry.warning { border-left-color: #e9ad49; background: #211d16; }
        .entry.info { border-left-color: #4389e9; }
        .meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 9px;
          margin-bottom: 8px;
          color: #8da5c7;
          font-size: 10px;
        }
        .tag {
          border-radius: 20px;
          padding: 3px 7px;
          background: #20344e;
          color: #bcd7ff;
          font-weight: 800;
        }
        .error .tag { background: #5a2631; color: #ffb4bd; }
        .warning .tag { background: #5a4524; color: #ffda98; }
        pre {
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          margin: 0;
          font: 12px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace;
          color: #e0eaff;
        }
        .empty, .alert {
          padding: 18px;
          color: #9eb0ca;
          font-size: 13px;
        }
        .alert { color: #ffb4bd; background: #351c25; border-radius: 9px; margin: 12px 0; }
        @media(max-width: 520px) {
          .stats { gap: 7px; }
          .stat { padding: 10px; }
          .stat strong { font-size: 20px; }
          .toolbar { align-items: stretch; }
          .search { max-width: none; width: 100%; }
        }
      `}</style>

      <div className="wrap">
        <Link href="/bots" className="back">
          ← Back to My Bots
        </Link>

        <div className="top">
          <div>
            <h1>Live Deployment Logs</h1>
            <p className="muted">Deployment ID: {deploymentId}</p>
            <p className="muted">
              {autoRefresh ? "Automatic refresh every 10 seconds" : "Automatic refresh paused"}
              {lastUpdated ? ` · Last updated ${lastUpdated}` : ""}
            </p>
          </div>

          <div className="actions">
            <button onClick={() => setAutoRefresh((value) => !value)}>
              {autoRefresh ? "Pause auto refresh" : "Resume auto refresh"}
            </button>
            <button className="primary" onClick={() => loadLogs()} disabled={loading || refreshing}>
              {refreshing || loading ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>
        </div>

        <section className="stats">
          <div className="stat">
            <span>Total log entries</span>
            <strong>{logs.length}</strong>
          </div>
          <div className="stat errorstat">
            <span>Errors detected</span>
            <strong>{errorCount}</strong>
          </div>
          <div className="stat warningstat">
            <span>Warnings detected</span>
            <strong>{warningCount}</strong>
          </div>
        </section>

        {error && <div className="alert">{error}</div>}

        <section className="toolbar">
          <div className="filters">
            <button
              className={filter === "all" ? "active" : ""}
              onClick={() => setFilter("all")}
            >
              All logs
            </button>
            <button
              className={filter === "error" ? "active" : ""}
              onClick={() => setFilter("error")}
            >
              Errors
            </button>
            <button
              className={filter === "warning" ? "active" : ""}
              onClick={() => setFilter("warning")}
            >
              Warnings
            </button>
          </div>

          <input
            className="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search logs..."
          />
        </section>

        <section className="logbox">
          <div className="loghead">
            <strong>Deployment output</strong>
            <span>{filteredLogs.length} entries shown</span>
          </div>

          {loading && logs.length === 0 ? (
            <div className="empty">Loading deployment logs...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="empty">
              {logs.length === 0
                ? "No logs were returned for this deployment in the last 24 hours."
                : "No log entries match your search or filter."}
            </div>
          ) : (
            filteredLogs.map((log, index) => {
              const level = getLevel(log);

              return (
                <article
                  className={`entry ${level}`}
                  key={log.id || `${log.timestamp || "log"}-${index}`}
                >
                  <div className="meta">
                    <span className="tag">{level.toUpperCase()}</span>
                    <span>
                      {log.timestamp
                        ? new Date(log.timestamp).toLocaleString()
                        : "Time unavailable"}
                    </span>
                  </div>
                  <pre>{log.message || "Empty log entry"}</pre>
                </article>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
}
