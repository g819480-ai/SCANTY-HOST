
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

  function formatDate(value: string | null) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return date.toLocaleString([], {
      hour: "numeric",
      minute: "2-digit",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function daysRemaining(value: string | null) {
    if (!value) return "Expiry unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Expiry unavailable";

    const days = Math.ceil(
      (date.getTime() - Date.now()) / 86400000
    );

    return days <= 0 ? "Expired" : `${days} days left`;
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

  async function copyDeploymentId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      alert("Deployment ID copied.");
    } catch {
      alert("Could not copy the Deployment ID.");
    }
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
    <main className="scanty-bots">
      <style jsx>{`
        .scanty-bots {
          min-height: 100vh;
          padding: 12px 16px 35px;
          color: #f4f7ff;
          background: #07090e;
        }

        .heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-bottom: 23px;
        }

        .heading h1 {
          margin: 0;
          font-size: 30px;
          font-weight: 800;
          color: #f7f9ff;
        }

        .balance {
          padding: 8px 11px;
          border: 1px solid #183d79;
          border-radius: 20px;
          background: #0b1c38;
          color: #a9bddc;
          font-size: 10px;
          white-space: nowrap;
        }

        .balance strong {
          color: #63a1ff;
        }

        .toolbar {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-bottom: 25px;
        }

        .search {
          display: flex;
          align-items: center;
          gap: 11px;
          flex: 1;
          min-width: 0;
          height: 52px;
          padding: 0 14px;
          border-radius: 16px;
          background: #151922;
          border: 1px solid #202838;
        }

        .search span {
          color: #a9b6ca;
          font-size: 23px;
        }

        .search input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: white;
          font-size: 13px;
        }

        .search input::placeholder {
          color: #929daf;
        }

        .refresh {
          width: 45px;
          height: 45px;
          border: 0;
          border-radius: 12px;
          background: transparent;
          color: white;
          font-size: 25px;
          cursor: pointer;
        }

        .refresh:hover {
          background: #14223a;
        }

        .bot-list {
          display: flex;
          flex-direction: column;
          gap: 17px;
        }

      .bot-card {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 6px;
  width: calc(100% - 30px);
  max-width: 480px;
  margin: 0 auto;
  padding: 12px 10px;
  border: 1px solid #172b4b;
  border-radius: 18px;
  background: #111d32;
  box-shadow: none;
}
.bot-card * {
  box-sizing: border-box;
}
        .bot-symbol {
          display: flex;
          justify-content: center;
          padding-top: 49px;
          color: #16e65c;
          font-size: 27px;
        }

        .bot-content {
          min-width: 0;
        }

        .id-row {
          display: flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
        }

        .deployment-id {
          min-width: 0;
          overflow: hidden;
          color: #f1f5ff;
          font-family: monospace;
          font-size: 15px;
          font-weight: 800;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .copy {
          flex: 0 0 33px;
          width: 33px;
          height: 33px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: #e6edfa;
          font-size: 24px;
          cursor: pointer;
        }

        .created {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 4px;
          color: #99a9c2;
          font-size: 13px;
        }

        .bot-name {
          margin-top: 12px;
          color: #38df72;
          font-size: 16px;
          font-weight: 750;
        }

        .status {
          display: inline-flex;
          margin-top: 9px;
          padding: 5px 10px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.4px;
        }

        .status.live {
          background: #063c29;
          color: #4cf59a;
        }

        .status.building {
          background: #102f57;
          color: #79b5ff;
        }

        .status.stopped {
          background: #451b25;
          color: #ff9696;
        }

        .days {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          min-height: 43px;
          margin-top: 16px;
          padding: 0 15px;
          border: 1px solid #174ca9;
          border-radius: 25px;
          background: #0c1b35;
          color: #f5f8ff;
          box-shadow: 0 0 13px rgba(20, 83, 190, 0.25);
          font-size: 14px;
          font-weight: 800;
          white-space: nowrap;
        }

        .actions {
          display: flex !important;
          flex-flow: row wrap !important;
          align-items: center !important;
          justify-content: flex-start !important;
          gap: 8px !important;
          width: 100% !important;
          margin-top: 17px !important;
        }

        .scanty-bots .actions :global(a),
        .scanty-bots .actions :global(button) {
          display: inline-flex !important;
          flex: 0 0 auto !important;
          align-items: center !important;
          justify-content: center !important;
          width: auto !important;
          min-width: 0 !important;
          min-height: 45px !important;
          margin: 0 !important;
          padding: 0 13px !important;
          border: 1px solid #080d17 !important;
          border-radius: 15px !important;
          background: #080d17 !important;
          color: #edf2fc !important;
          font-family: inherit !important;
          font-size: 13px !important;
          font-weight: 650 !important;
          line-height: 1.2 !important;
          text-align: center !important;
          text-decoration: none !important;
          white-space: nowrap !important;
          box-shadow: none !important;
          cursor: pointer !important;
          appearance: none !important;
          -webkit-appearance: none !important;
        }

        .scanty-bots .actions :global(a:hover),
        .scanty-bots .actions :global(button:hover) {
          background: #172640 !important;
          border-color: #244a83 !important;
        }

        .scanty-bots .actions :global(a:link),
        .scanty-bots .actions :global(a:visited),
        .scanty-bots .actions :global(a:active) {
          color: #edf2fc !important;
          text-decoration: none !important;
        }

        .scanty-bots .actions :global(.restart) {
          color: #ffc52f !important;
        }

        .scanty-bots .actions :global(.stop) {
          color: #ff702b !important;
        }

        .scanty-bots .actions :global(.add-days button) {
          min-height: 45px !important;
          padding: 0 13px !important;
          background: #087c45 !important;
          border-color: #087c45 !important;
          color: white !important;
        }

        .scanty-bots .actions :global(.add-days button:hover) {
          background: #069c54 !important;
        }

        .action-icon {
          margin-right: 7px;
          font-size: 18px;
          line-height: 1;
        }

        .live-link {
          display: inline-flex;
          margin-top: 9px;
          padding: 9px 13px;
          border-radius: 13px;
          background: #102e53;
          color: #9fc9ff;
          font-size: 13px;
          text-decoration: none;
        }

        .empty {
          padding: 35px 15px;
          border: 1px dashed #263a5a;
          border-radius: 17px;
          color: #9eacc2;
          text-align: center;
        }

        .empty strong {
          display: block;
          margin-bottom: 8px;
          color: white;
        }

        .empty a {
          color: #78aaff;
          text-decoration: none;
        }

        @media (min-width: 650px) {
          .scanty-bots {
            max-width: 900px;
            margin: auto;
          }

          .bot-card {
            grid-template-columns: 60px minmax(0, 1fr);
            padding: 23px;
          }
        }

        @media (max-width: 380px) {
          .scanty-bots {
            padding-left: 10px;
            padding-right: 10px;
          }

          .bot-card {
            grid-template-columns: 34px minmax(0, 1fr);
            gap: 7px;
            padding: 16px 9px;
          }

          .deployment-id {
            font-size: 13px;
          }

          .scanty-bots .actions :global(a),
          .scanty-bots .actions :global(button) {
            min-height: 42px !important;
            padding: 0 9px !important;
            font-size: 12px !important;
          }
        }
      `}</style>

      <div className="heading">
        <h1>My Bots</h1>
        <div className="balance">
          WALLET <strong>GHS {walletBalance.toFixed(2)}</strong>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <span>⌕</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by app name or deployment ID"
          />
        </div>

        <button
          className="refresh"
          type="button"
          onClick={() => window.location.reload()}
          aria-label="Refresh bots"
        >
          ↻
        </button>
      </div>

      {filteredBots.length === 0 ? (
        <div className="empty">
          <strong>
            {bots.length === 0 ? "No bots deployed yet" : "No matching bots"}
          </strong>
          {bots.length === 0
            ? "Your deployed bots will appear here."
            : "Try another search."}
          <p><Link href="/#marketplace">Deploy a bot →</Link></p>
        </div>
      ) : (
        <div className="bot-list">
          {filteredBots.map((bot) => (
            <article className="bot-card" key={bot.deploymentId}>
              <div className="bot-symbol">▦</div>

              <div className="bot-content">
                <div className="id-row">
                  <span className="deployment-id" title={bot.deploymentId}>
                    {bot.deploymentId}
                  </span>
                  <button
                    className="copy"
                    type="button"
                    onClick={() => copyDeploymentId(bot.deploymentId)}
                    aria-label="Copy deployment ID"
                  >
                    ▢
                  </button>
                </div>

                <div className="created">
                  <span>◷</span>
                  {formatDate(bot.createdAt)}
                </div>

                <div className="bot-name">{bot.name}</div>

                <div className={`status ${statusClass(bot.status)}`}>
                  {statusLabel(bot.status)}
                </div>

                <div>
                  <span className="days">
                    <span>◷</span>
                    {daysRemaining(bot.expiresAt)}
                  </span>
                </div>

                <div className="actions">
                  <Link
                    href={`/bots/${encodeURIComponent(bot.deploymentId)}/logs`}
                  >
                    <span className="action-icon">▣</span>
                    View Logs
                  </Link>

                  <Link
                    href={`/bots/${encodeURIComponent(bot.deploymentId)}/manage`}
                  >
                    <span className="action-icon">⚙</span>
                    Change Session &amp; Vars
                  </Link>

                  <button
                    type="button"
                    className="restart"
                    disabled={working !== null}
                    onClick={() => runAction(bot.deploymentId, "restart")}
                  >
                    <span className="action-icon">↻</span>
                    {working === `restart-${bot.deploymentId}`
                      ? "Restarting..."
                      : "Restart"}
                  </button>

                  <button
                    type="button"
                    className="stop"
                    disabled={working !== null}
                    onClick={() => runAction(bot.deploymentId, "stop")}
                  >
                    <span className="action-icon">□</span>
                    {working === `stop-${bot.deploymentId}`
                      ? "Stopping..."
                      : "Stop Bot"}
                  </button>

                  <div className="add-days">
                    <AddDaysButton botId={bot.id} />
                  </div>

                  <Link href="/support">
                    <span className="action-icon">↗</span>
                    Support
                  </Link>
                </div>

                {bot.url && (
                  <a
                    className="live-link"
                    href={bot.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ↗ Open Live Bot
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
