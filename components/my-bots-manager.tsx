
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

  function copyDeploymentId(id: string) {
    navigator.clipboard.writeText(id);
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

  return (
    <div className="scanty-my-bots">
      <style jsx>{`
        .scanty-my-bots {
          color: #edf3ff;
          min-height: 100vh;
          padding: 28px;
          background: #080f1d;
        }

        .topline {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          margin-bottom: 28px;
        }

        .eyebrow {
          color: #7795c2;
          font-size: 11px;
          letter-spacing: 2px;
          font-weight: 800;
        }

        h1 {
          font-size: 30px;
          margin: 8px 0 5px;
        }

        .subtitle {
          color: #91a3bd;
          font-size: 13px;
        }

        .balance {
          background: #101e34;
          border: 1px solid #263d60;
          border-radius: 10px;
          padding: 13px 17px;
          font-size: 13px;
        }

        .balance strong {
          display: block;
          color: #64a0ff;
          font-size: 18px;
          margin-top: 5px;
        }

        .toolbar {
          display: flex;
          gap: 10px;
          margin-bottom: 22px;
        }

        .search {
          flex: 1;
          min-width: 0;
          background: #101b2d;
          color: white;
          border: 1px solid #263a57;
          border-radius: 9px;
          padding: 14px;
          outline: none;
        }

        .refresh {
          border: 1px solid #3478e8;
          background: #173e78;
          color: white;
          border-radius: 9px;
          padding: 0 18px;
          cursor: pointer;
        }

        .bot-list {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }

        .bot-card {
          background: #101b2d;
          border: 1px solid #253a59;
          border-radius: 13px;
          padding: 19px;
          min-width: 0;
        }

        .card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
        }

        .bot-name {
          font-size: 19px;
          font-weight: 800;
          margin: 0 0 6px;
        }

        .bot-type {
          font-size: 12px;
          color: #8296b4;
        }

        .status {
          font-size: 10px;
          font-weight: 900;
          padding: 6px 9px;
          border-radius: 20px;
          white-space: nowrap;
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
          margin-top: 17px;
          padding: 12px;
          border-radius: 8px;
          background: #0a1424;
          border: 1px solid #203451;
        }

        .deployment small {
          color: #8197b8;
          display: block;
          font-size: 10px;
          margin-bottom: 7px;
        }

        .deployment-line {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 11px;
          overflow-wrap: anywhere;
        }

        .copy {
          flex-shrink: 0;
          background: #1b3c68;
          border: 0;
          color: white;
          padding: 7px 10px;
          border-radius: 6px;
          cursor: pointer;
        }

        .metadata {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin: 16px 0;
        }

        .metadata small {
          display: block;
          color: #8197b8;
          font-size: 10px;
          margin-bottom: 6px;
        }

        .metadata strong {
          font-size: 12px;
          font-weight: 600;
        }

        .actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
          margin-top: 15px;
        }

        .action {
          display: block;
          text-align: center;
          border: 1px solid #31527d;
          background: #172d4b;
          color: #e9f1ff;
          padding: 11px 7px;
          border-radius: 7px;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
          text-decoration: none;
        }

        .action.primary {
          background: #2466c9;
          border-color: #3478e8;
          color: white;
        }

        .action.danger {
          background: #42232c;
          border-color: #773744;
          color: #ff9ba5;
        }

        .empty {
          padding: 45px 20px;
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

        @media (max-width: 800px) {
          .scanty-my-bots {
            padding: 18px 13px;
          }

          .bot-list {
            grid-template-columns: 1fr;
          }

          .topline {
            align-items: flex-start;
            flex-direction: column;
          }

          .balance {
            width: 100%;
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
                  <span>{bot.deploymentId}</span>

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
                  onClick={async () => {
                    if (!window.confirm("Restart this bot?")) return;

                    const response = await fetch("/api/bots/restart", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        deploymentId: bot.deploymentId,
                      }),
                    });

                    const data = await response.json();

                    alert(
                      response.ok
                        ? "Restart request submitted."
                        : data.error || "Restart failed."
                    );
                  }}
                >
                  Restart
                </button>

                <button
                  className="action danger"
                  type="button"
                  onClick={async () => {
                    if (!window.confirm("Stop this bot?")) return;

                    const response = await fetch("/api/bots/stop", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify({
                        deploymentId: bot.deploymentId,
                      }),
                    });

                    const data = await response.json();

                    alert(
                      response.ok
                        ? "Stop request submitted."
                        : data.error || "Stop failed."
                    );

                    if (response.ok) window.location.reload();
                  }}
                >
                  Stop Bot
                </button>

                <div className="action" style={{ padding: 0 }}>
                  <AddDaysButton botId={bot.id} />
                </div>

                <Link className="action" href="/support">
                  Support
                </Link>
              </div>

              {bot.url && (
                <a
                  className="action primary"
                  style={{ marginTop: 10 }}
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
