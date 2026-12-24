
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import AddDaysButton from "@/components/add-days-button";
import DeleteBotButton from "@/components/delete-bot-button";

type Bot = {
  id: string;
  deploymentId: string;
  name: string;
  type: string;
  status: string;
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

    if (value === "legacy_unmanaged") return "UNMANAGED";
    if (["ready", "live", "running", "online"].includes(value)) return "LIVE";
    if (["stopped", "suspended"].includes(value)) return "STOPPED";
    if (["failed", "error"].includes(value)) return "FAILED";
    if (value === "deleting") return "DELETING";

    return "BUILDING";
  }

  function statusClass(status: string) {
    const value = status.toLowerCase();

    if (value === "legacy_unmanaged") return "failed";
    if (["ready", "live", "running", "online"].includes(value)) return "live";
    if (["stopped", "suspended"].includes(value)) return "stopped";
    if (["failed", "error"].includes(value)) return "failed";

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
          headers: { "Content-Type": "application/json" },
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
          color: #edf4ff;
          background: #070b13;
          font-family: inherit;
        }

        .heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-bottom: 20px;
        }

        .heading h1 {
          margin: 0;
          color: #f4f8ff;
          font-size: 29px;
          font-weight: 900;
          letter-spacing: -1.1px;
          text-shadow: 0 2px 18px #398cff35;
        }

        .balance {
          padding: 8px 11px;
          border: 1px solid #244c7b;
          border-radius: 20px;
          background: linear-gradient(135deg, #102746, #0b1b31);
          color: #a9bddc;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
        }

        .balance strong {
          color: #78b5ff;
          text-shadow: 0 0 12px #398cff55;
        }

        .toolbar {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-bottom: 20px;
        }

        .search {
          display: flex;
          align-items: center;
          gap: 11px;
          flex: 1;
          min-width: 0;
          height: 48px;
          padding: 0 14px;
          border: 1px solid #243750;
          border-radius: 14px;
          background: #101a29;
        }

        .search span {
          color: #80b9ff;
          font-size: 23px;
        }

        .search input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: #f2f7ff;
          font-size: 13px;
        }

        .search input::placeholder {
          color: #8496ae;
        }

        .refresh {
          width: 43px;
          height: 43px;
          border: 1px solid #263e5c;
          border-radius: 12px;
          background: #10213a;
          color: #8fc3ff;
          font-size: 25px;
          cursor: pointer;
        }

        .refresh:hover {
          background: #19375d;
        }

        .bot-list {
          display: flex;
          flex-direction: column;
          gap: 13px;
        }

        .bot-card {
          display: grid;
          grid-template-columns: 35px minmax(0, 1fr);
          align-items: start;
          gap: 7px;
          width: 100%;
          max-width: 630px;
          margin: 0 auto;
          padding: 5px 10px !important;
          border: 1px solid #21436b;
          border-radius: 15px;
          background: linear-gradient(145deg, #10243d, #0b192c);
          box-shadow: 0 5px 17px #0004;
        }

        .bot-symbol {
          display: flex;
          justify-content: center;
          align-items: flex-start;
          padding-top: 3px;
          color: #65b0ff;
          font-size: 23px;
          text-shadow: 0 0 13px #398cff88;
        }

        .bot-content {
          min-width: 0;
        }

        .id-row {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }

        .deployment-id {
          min-width: 0;
          overflow: hidden;
          color: #c5dcf8;
          font-family: monospace;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: .25px;
          text-overflow: ellipsis;
          white-space: nowrap;
          text-shadow: 0 0 10px #438de933;
        }

        .copy {
          flex: 0 0 30px;
          width: 30px;
          height: 30px;
          border: 1px solid #29496d;
          border-radius: 8px;
          background: #132b48;
          color: #a9d0ff;
          font-size: 21px;
          cursor: pointer;
        }

        .created {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 2px;
          color: #91a8c4;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: .15px;
        }

        .bot-name {
          margin-top: 4px;
          color: #f3f7ff;
          font-size: 16px;
          font-weight: 900;
          letter-spacing: -.35px;
          text-shadow: 0 2px 12px #398cff25;
        }

        .status {
          display: inline-flex;
          align-items: center;
          margin-top: 4px;
          padding: 3px 8px;
          border: 1px solid transparent;
          border-radius: 20px;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .status.live {
          color: #65e6b3;
          border-color: #246c55;
          background: #103b32;
        }

        .status.stopped {
          color: #ffb47c;
          border-color: #80502f;
          background: #382619;
        }

        .status.failed {
          color: #ff9999;
          border-color: #813e4b;
          background: #3b1d29;
        }

        .status.building {
          color: #8fc4ff;
          border-color: #315b8a;
          background: #142f4d;
        }

        .days {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          margin-top: 5px;
          color: #a9c6e8;
          font-size: 11px;
          font-weight: 750;
          letter-spacing: .1px;
        }

        .actions {
          display: flex !important;
          flex-flow: row wrap !important;
          align-items: center !important;
          justify-content: flex-start !important;
          gap: 5px !important;
          width: fit-content !important;
          max-width: 100% !important;
          height: auto !important;
          min-height: 0 !important;
          padding: 0 !important;
          margin-top: 6px !important;
          background: transparent !important;
          border: 0 !important;
          box-shadow: none !important;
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
          border: 1px solid rgba(178, 213, 255, .18) !important;
          border-radius: 12px !important;
          background: linear-gradient(145deg, rgba(31, 71, 115, .88), rgba(15, 37, 63, .94)) !important;
          color: #dceaff !important;
          font-family: inherit !important;
          font-size: 12px !important;
          font-weight: 800 !important;
          letter-spacing: .1px !important;
          line-height: 1.2 !important;
          text-align: center !important;
          text-decoration: none !important;
          white-space: nowrap !important;
          box-shadow: inset 0 1px rgba(255, 255, 255, .07), 0 5px 14px rgba(0, 0, 0, .16) !important;
          transition: background .18s ease, border-color .18s ease, transform .18s ease !important;
          cursor: pointer !important;
          appearance: none !important;
          -webkit-appearance: none !important;
        }

        .scanty-bots .actions :global(a:hover),
        .scanty-bots .actions :global(button:hover) {
          background: linear-gradient(145deg, rgba(46, 101, 160, .94), rgba(20, 52, 88, .98)) !important;
          border-color: rgba(150, 198, 255, .38) !important;
        }

        .scanty-bots .actions :global(a:link),
        .scanty-bots .actions :global(a:visited),
        .scanty-bots .actions :global(a:active) {
          color: #dceaff !important;
          text-decoration: none !important;
        }

        .scanty-bots .actions :global(.restart) {
          color: #ffd477 !important;
        }

        .scanty-bots .actions :global(.stop) {
          color: #ff9b86 !important;
        }

        .scanty-bots .actions :global(.add-days button) {
          min-height: 45px !important;
          padding: 0 13px !important;
          background: linear-gradient(135deg, #087c53, #075b43) !important;
          border-color: #16845e !important;
          color: #eafff5 !important;
        }

        .scanty-bots .actions :global(.add-days button:hover) {
          background: #0b9965 !important;
        }

        .action-icon {
          margin-right: 6px;
          font-size: 17px;
          line-height: 1;
        }

        .live-link {
          display: inline-flex;
          margin-top: 7px;
          padding: 8px 12px;
          border: 1px solid #285486;
          border-radius: 11px;
          background: #102b4a;
          color: #9fcaff;
          font-size: 12px;
          font-weight: 800;
          text-decoration: none;
        }

        .empty {
          padding: 30px 15px;
          border: 1px dashed #29496d;
          border-radius: 15px;
          color: #a3b5cc;
          text-align: center;
        }

        .empty strong {
          display: block;
          margin-bottom: 8px;
          color: #f1f6ff;
          font-size: 16px;
          font-weight: 900;
        }

        .empty a {
          color: #83baff;
          font-weight: 800;
          text-decoration: none;
        }

        @media (min-width: 650px) {
          .scanty-bots {
            max-width: 900px;
            margin: auto;
          }

          .bot-card {
            grid-template-columns: 43px minmax(0, 1fr);
            padding: 5px 12px !important;
          }
        }

        @media (max-width: 380px) {
          .scanty-bots {
            padding-left: 10px;
            padding-right: 10px;
          }

          .bot-card {
            grid-template-columns: 30px minmax(0, 1fr);
            gap: 6px;
            padding: 5px 8px !important;
          }

          .deployment-id {
            font-size: 12px;
          }

          .scanty-bots .actions :global(a),
          .scanty-bots .actions :global(button) {
            min-height: 42px !important;
            padding: 0 9px !important;
            font-size: 11px !important;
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
          <p>
            <Link href="/#marketplace">Deploy a bot →</Link>
          </p>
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

                <DeleteBotButton
                  deploymentId={bot.deploymentId}
                  botName={bot.name}
                />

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
