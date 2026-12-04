
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import AddDaysButton from "@/components/add-days-button";

type Bot = {
  id: string;
  deploymentId: string;
  name: string;
  type: string;
  status: string;
  provider: string;
  serviceId: string;
  url: string;
  createdAt: string | null;
  expiresAt: string | null;
};

export default function MyBotsManager({
  bots,
  walletBalance,
}: {
  bots: Bot[];
  walletBalance: number;
}) {
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [working, setWorking] = useState<string | null>(null);

  const filteredBots = useMemo(() => {
    const query = search.toLowerCase().trim();

    if (!query) return bots;

    return bots.filter((bot) =>
      [bot.name, bot.type, bot.deploymentId].some((value) =>
        value.toLowerCase().includes(query)
      )
    );
  }, [bots, search]);

  function refreshBots() {
    setRefreshing(true);
    window.location.reload();
  }

  async function copyDeploymentId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      alert("Deployment ID copied.");
    } catch {
      alert("Could not copy the Deployment ID.");
    }
  }

  function formatDate(value: string | null) {
    if (!value) return "Unavailable";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Unavailable"
      : date.toLocaleString();
  }

  function daysRemaining(value: string | null) {
    if (!value) return "Expiry unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Expiry unavailable";
    }

    const days = Math.ceil(
      (date.getTime() - Date.now()) / 86400000
    );

    return days <= 0
      ? "Expired"
      : `${days} day${days === 1 ? "" : "s"} left`;
  }

  function statusLabel(status: string) {
    const value = status.toLowerCase();

    if (["ready", "live", "running", "online"].includes(value)) {
      return "LIVE";
    }

    if (["stopped", "suspended"].includes(value)) {
      return "STOPPED";
    }

    if (["failed", "error"].includes(value)) {
      return "FAILED";
    }

    return "BUILDING";
  }

  function statusClass(status: string) {
    const value = status.toLowerCase();

    if (["ready", "live", "running", "online"].includes(value)) {
      return "live";
    }

    if (["stopped", "suspended", "failed", "error"].includes(value)) {
      return "stopped";
    }

    return "building";
  }

  async function runAction(
    deploymentId: string,
    action: "restart" | "stop"
  ) {
    const isRestart = action === "restart";

    if (
      !window.confirm(
        isRestart ? "Restart this bot?" : "Stop this bot?"
      )
    ) {
      return;
    }

    setWorking(`${action}-${deploymentId}`);

    try {
      const response = await fetch(
        isRestart ? "/api/bots/restart" : "/api/bots/stop",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ deploymentId }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.error || `${isRestart ? "Restart" : "Stop"} failed.`);
        return;
      }

      alert(
        isRestart
          ? "Restart request submitted."
          : "Stop request submitted."
      );

      window.location.reload();
    } catch {
      alert("Request failed. Please try again.");
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="scanty-my-bots">
      <style jsx>{`
        .scanty-my-bots {
          min-height: 100vh;
          padding: 22px;
          color: #edf3ff;
          background: #080f1d;
        }

        .topline {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          margin-bottom: 20px;
        }

        .eyebrow {
          color: #7795c2;
          font-size: 10px;
          letter-spacing: 2px;
          font-weight: 800;
        }

        h1 {
          font-size: 27px;
          margin: 7px 0 5px;
        }

        .subtitle {
          color: #91a3bd;
          font-size: 12px;
        }

        .balance {
          background: #101e34;
          border: 1px solid #263d60;
          border-radius: 10px;
          padding: 11px 15px;
          font-size: 11px;
          white-space: nowrap;
        }

        .balance strong {
          display: block;
          color: #64a0ff;
          font-size: 17px;
          margin-top: 5px;
        }

        .toolbar {
          display: flex;
          gap: 9px;
          margin-bottom: 17px;
        }

        .search {
          flex: 1;
          min-width: 0;
          background: #101b2d;
          color: white;
          border: 1px solid #263a57;
          border-radius: 8px;
          padding: 12px;
          outline: none;
          font-size: 13px;
        }

        .search:focus {
          border-color: #3985ef;
        }

        .refresh {
          width: 43px;
          min-width: 43px;
          border: 1px solid #3478e8;
          background: #173e78;
          color: white;
          border-radius: 8px;
          font-size: 20px;
          cursor: pointer;
        }

        .refresh:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        .bot-list {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 13px;
        }

        .bot-card {
          min-width: 0;
          background: #101b2d;
          border: 1px solid #253a59;
          border-radius: 11px;
          padding: 15px;
        }

        .card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
        }

        .bot-name {
          font-size: 17px;
          font-weight: 800;
          margin: 0 0 5px;
          overflow-wrap: anywhere;
        }

        .bot-type {
          font-size: 11px;
          color: #8296b4;
        }

        .status {
          flex-shrink: 0;
          font-size: 9px;
          font-weight: 900;
          padding: 5px 8px;
          border-radius: 20px;
        }

        .status.live {
          color: #4de0ae;
          background: #123d35;
        }

        .status.building {
          color: #76aaff;
          background: #172f53;
        }

        .status.stopped {
          color: #ff8585;
          background: #49252d;
        }

        .deployment {
          margin-top: 13px;
          padding: 9px 10px;
          border-radius: 8px;
          background: #0a1424;
          border: 1px solid #203451;
          min-width: 0;
        }

        .deployment small {
          color: #8197b8;
          display: block;
          font-size: 9px;
          margin-bottom: 6px;
          letter-spacing: 0.5px;
        }

        .deployment-line {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .deployment-id {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: #d8e6ff;
          font-family: monospace;
          font-size: 11px;
        }

        .copy {
          flex: 0 0 auto;
          min-width: 54px;
          padding: 7px 10px;
          border: 1px solid #3478e8;
          border-radius: 7px;
          background: #2466c9;
          color: #fff;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }

        .metadata {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin: 13px 0;
        }

        .metadata small {
          display: block;
          color: #8197b8;
          font-size: 9px;
          margin-bottom: 5px;
        }

        .metadata strong {
          font-size: 11px;
          font-weight: 600;
          overflow-wrap: anywhere;
        }

        .actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          margin-top: 13px;
        }

        .action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          min-height: 39px;
          padding: 9px 8px;
          border: 1px solid #31527d;
          border-radius: 8px;
          background: #172d4b;
          color: #e9f1ff !important;
          font-family: inherit;
          font-size: 11px;
          font-weight: 700;
          line-height: 1.3;
          text-align: center;
          text-decoration: none !important;
          cursor: pointer;
          appearance: none;
          -webkit-appearance: none;
          transition: background 0.15s ease, border-color 0.15s ease;
        }

        .action:hover {
          background: #23446e;
          border-color: #4b83c8;
          text-decoration: none !important;
        }

        .action:disabled {
          opacity: 0.55;
          cursor: wait;
        }

        .action.primary {
          background: #1675e9;
          border-color: #3188f5;
          color: #fff !important;
        }

        .action.primary:hover {
          background: #0863d0;
        }

        .action.danger {
          background: #42232c;
          border-color: #773744;
          color: #ff9ba5 !important;
        }

        .action.danger:hover {
          background: #5a2935;
        }

        .add-days {
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 0;
          width: 100%;
        }

        .add-days :global(button) {
          width: 100%;
          min-height: 39px;
          padding: 8px;
          border: 1px solid #31527d;
          border-radius: 8px;
          background: #172d4b;
          color: #e9f1ff;
          font-family: inherit;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }

        .add-days :global(button:hover) {
          background: #23446e;
          border-color: #4b83c8;
        }

        .live-link {
          margin-top: 9px;
        }

        .empty {
          padding: 35px 18px;
          text-align: center;
          border: 1px dashed #314665;
          border-radius: 12px;
          color: #91a3bd;
        }

        .empty strong {
          display: block;
          color: white;
          margin-bottom: 9px;
        }

        .empty a {
          color: #76aaff;
          text-decoration: none;
        }

        @media (max-width: 800px) {
          .scanty-my-bots {
            padding: 12px 10px;
          }

          .bot-list {
            grid-template-columns: 1fr;
            gap: 11px;
          }

          .topline {
            align-items: flex-start;
            flex-direction: column;
            gap: 12px;
            margin-bottom: 15px;
          }

          .balance {
            width: 100%;
            box-sizing: border-box;
          }

          .bot-card {
            padding: 13px;
          }

          .actions {
            gap: 8px;
          }

          .metadata {
            gap: 8px;
          }
        }
      `}</style>

      <div className="topline">
        <div>
          <div className="eyebrow">SCANTY HOST / MANAGEMENT</div>
          <h1>My Bots</h1>
          <div className="subtitle">
            Manage your deployed WhatsApp bots.
          </div>
        </div>

        <div className="balance">
          WALLET BALANCE
          <strong>GHS {walletBalance.toFixed(2)}</strong>
        </div>
      </div>

      <div className="toolbar">
        <input
          className="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by app name or deployment ID"
        />

        <button
          type="button"
          className="refresh"
          onClick={refreshBots}
          disabled={refreshing}
          aria-label="Refresh bots"
        >
          ↻
        </button>
      </div>

      {filteredBots.length === 0 ? (
        <div className="empty">
          <strong>
            {bots.length === 0
              ? "No bots deployed yet"
              : "No matching bots"}
          </strong>

          {bots.length === 0
            ? "Your deployed bots will appear here."
            : "Try another search."}

          <p>
            <Link href="/#marketplace">Deploy a bot →</Link>
          </p>
        </div>
      ) : (
        <div className="bot-list">
          {filteredBots.map((bot) => (
            <article className="bot-card" key={bot.deploymentId}>
              <div className="card-top">
                <div>
                  <h2 className="bot-name">{bot.name}</h2>
                  <div className="bot-type">{bot.type}</div>
                </div>

                <span className={`status ${statusClass(bot.status)}`}>
                  {statusLabel(bot.status)}
                </span>
              </div>

              <div className="deployment">
                <small>DEPLOYMENT ID</small>

                <div className="deployment-line">
                  <span className="deployment-id" title={bot.deploymentId}>
                    {bot.deploymentId}
                  </span>

                  <button
                    type="button"
                    className="copy"
                    onClick={() => copyDeploymentId(bot.deploymentId)}
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="metadata">
                <div>
                  <small>CREATED</small>
                  <strong>{formatDate(bot.createdAt)}</strong>
                </div>

                <div>
                  <small>SUBSCRIPTION</small>
                  <strong>{daysRemaining(bot.expiresAt)}</strong>
                </div>
              </div>

              <div className="actions">
                <Link
                  className="action"
                  href={`/bots/${encodeURIComponent(bot.deploymentId)}/logs`}
                >
                  View Logs
                </Link>

                <Link
                  className="action primary"
                  href={`/bots/${encodeURIComponent(bot.deploymentId)}/manage`}
                >
                  Change Session &amp; Vars
                </Link>

                <button
                  className="action"
                  type="button"
                  disabled={working !== null}
                  onClick={() => runAction(bot.deploymentId, "restart")}
                >
                  {working === `restart-${bot.deploymentId}`
                    ? "Restarting..."
                    : "Restart"}
                </button>

                <button
                  className="action danger"
                  type="button"
                  disabled={working !== null}
                  onClick={() => runAction(bot.deploymentId, "stop")}
                >
                  {working === `stop-${bot.deploymentId}`
                    ? "Stopping..."
                    : "Stop Bot"}
                </button>

                <div className="add-days">
                  <AddDaysButton botId={bot.id} />
                </div>

                <Link className="action" href="/support">
                  Support
                </Link>
              </div>

              {bot.url && (
                <a
                  className="action primary live-link"
                  href={bot.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open Live Bot ↗
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
