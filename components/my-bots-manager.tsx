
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
          padding: 10px 20px 30px;
          color: #f0f3fa;
          background: #0b0c10;
        }

        .page-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin: 0 0 22px;
        }

        h1 {
          margin: 0;
          font-size: 30px;
          line-height: 1.2;
          font-weight: 800;
          color: #f7f8fc;
        }

        .balance {
          padding: 8px 12px;
          border: 1px solid #293b61;
          border-radius: 20px;
          background: #172237;
          color: #aab9d0;
          font-size: 11px;
          white-space: nowrap;
        }

        .balance strong {
          color: #70a7ff;
          margin-left: 4px;
        }

        .toolbar {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 25px;
        }

        .search-wrap {
          display: flex;
          align-items: center;
          gap: 12px;
          flex: 1;
          min-width: 0;
          height: 52px;
          padding: 0 15px;
          border-radius: 17px;
          background: #1c1e27;
          color: #9ca8ba;
        }

        .search-wrap input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: none;
          background: transparent;
          color: #fff;
          font-size: 14px;
        }

        .search-wrap input::placeholder {
          color: #9ba4b3;
        }

        .search-icon {
          font-size: 25px;
          line-height: 1;
        }

        .refresh {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex: 0 0 48px;
          width: 48px;
          height: 48px;
          border: 0;
          border-radius: 13px;
          background: transparent;
          color: #e4e9f2;
          font-size: 26px;
          cursor: pointer;
        }

        .refresh:hover {
          background: #1b2435;
        }

        .refresh:disabled {
          opacity: 0.5;
          cursor: wait;
        }

        .bot-list {
          display: flex;
          flex-direction: column;
          gap: 17px;
        }

        .bot-card {
          display: grid;
          grid-template-columns: 65px minmax(0, 1fr);
          gap: 12px;
          min-width: 0;
          padding: 23px 19px;
          border: 1px solid rgba(55, 76, 112, 0.16);
          border-radius: 30px;
          background: #192438;
        }

        .bot-icon {
          display: flex;
          justify-content: center;
          align-items: flex-start;
          padding-top: 50px;
          color: #39e65e;
          font-size: 26px;
          line-height: 1;
        }

        .bot-content {
          min-width: 0;
        }

        .bot-id-row {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }

        .bot-id {
          min-width: 0;
          overflow: hidden;
          color: #f0f2f8;
          font-family: monospace;
          font-size: 18px;
          font-weight: 800;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .copy-id {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex: 0 0 35px;
          width: 35px;
          height: 35px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: #e5eaf3;
          font-size: 25px;
          cursor: pointer;
        }

        .copy-id:hover {
          background: #293852;
        }

        .created {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-top: 4px;
          color: #9da9bc;
          font-size: 14px;
        }

        .bot-name {
          margin-top: 13px;
          color: #51df79;
          font-size: 17px;
          font-weight: 700;
        }

        .bot-type {
          display: none;
        }

        .status {
          display: inline-flex;
          align-items: center;
          margin-top: 9px;
          padding: 5px 10px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.5px;
        }

        .status.live {
          color: #53e48a;
          background: #123b2a;
        }

        .status.building {
          color: #83b6ff;
          background: #1b3456;
        }

        .status.stopped {
          color: #ff9999;
          background: #49252d;
        }

        .days-badge {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          min-height: 43px;
          margin-top: 15px;
          padding: 0 15px;
          border: 1px solid #294b9d;
          border-radius: 25px;
          background: #19263e;
          box-shadow: 0 0 13px rgba(38, 107, 255, 0.28);
          color: #f5f7ff;
          font-size: 14px;
          font-weight: 800;
          white-space: nowrap;
        }

        .actions {
          display: flex !important;
          flex-direction: row !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          justify-content: flex-start !important;
          gap: 9px !important;
          margin-top: 17px;
          width: 100%;
        }

        .scanty-my-bots .actions a.action,
        .scanty-my-bots .actions button.action {
          display: inline-flex !important;
          flex: 0 0 auto !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 10px !important;
          width: auto !important;
          min-width: 0 !important;
          min-height: 49px !important;
          margin: 0 !important;
          padding: 0 15px !important;
          border: 1px solid transparent !important;
          border-radius: 17px !important;
          background: #0d0e12 !important;
          color: #e8ebf2 !important;
          font-family: inherit !important;
          font-size: 14px !important;
          font-weight: 600 !important;
          line-height: 1.2 !important;
          text-align: center !important;
          text-decoration: none !important;
          white-space: nowrap !important;
          cursor: pointer !important;
          appearance: none !important;
          -webkit-appearance: none !important;
          box-shadow: none !important;
        }

        .scanty-my-bots .actions a.action:link,
        .scanty-my-bots .actions a.action:visited,
        .scanty-my-bots .actions a.action:hover,
        .scanty-my-bots .actions a.action:active {
          color: #e8ebf2 !important;
          text-decoration: none !important;
        }

        .scanty-my-bots .actions a.action:hover,
        .scanty-my-bots .actions button.action:hover {
          background: #252b38 !important;
          transform: translateY(-1px);
        }

        .scanty-my-bots .actions button.action:disabled {
          opacity: 0.5;
          cursor: wait !important;
        }

        .scanty-my-bots .actions .action.restart {
          color: #ffc52f !important;
        }

        .scanty-my-bots .actions .action.stop {
          color: #ff702b !important;
        }

        .scanty-my-bots .actions .add-days :global(button) {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 9px !important;
          width: auto !important;
          min-width: 0 !important;
          min-height: 49px !important;
          margin: 0 !important;
          padding: 0 15px !important;
          border: 0 !important;
          border-radius: 17px !important;
          background: #43a34e !important;
          color: #fff !important;
          font-family: inherit !important;
          font-size: 14px !important;
          font-weight: 600 !important;
          white-space: nowrap !important;
          cursor: pointer !important;
          box-shadow: none !important;
        }

        .scanty-my-bots .actions .add-days :global(button:hover) {
          background: #368b42 !important;
        }

        .action-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 21px;
          line-height: 1;
        }

        .scanty-my-bots .live-link {
          display: inline-flex !important;
          width: auto !important;
          margin-top: 10px !important;
          padding: 0 15px !important;
          background: #153b68 !important;
          color: #9fc9ff !important;
          text-decoration: none !important;
        }

        .empty {
          padding: 38px 18px;
          border: 1px dashed #34435d;
          border-radius: 17px;
          color: #a4b1c5;
          text-align: center;
        }

        .empty strong {
          display: block;
          margin-bottom: 9px;
          color: white;
        }

        .empty a {
          color: #76aaff;
          text-decoration: none;
        }

        @media (min-width: 900px) {
          .scanty-my-bots {
            max-width: 1050px;
            margin: 0 auto;
          }

          .bot-card {
            grid-template-columns: 76px minmax(0, 1fr);
            padding: 25px 24px;
          }
        }

        @media (max-width: 600px) {
          .scanty-my-bots {
            padding: 10px 12px 25px;
          }

          .page-heading {
            align-items: center;
            margin-bottom: 20px;
          }

          h1 {
            font-size: 29px;
          }

          .balance {
            font-size: 9px;
            padding: 7px 9px;
          }

          .toolbar {
            gap: 7px;
            margin-bottom: 25px;
          }

          .search-wrap {
            height: 52px;
            border-radius: 17px;
            padding: 0 12px;
          }

          .search-wrap input {
            font-size: 13px;
          }

          .bot-card {
            grid-template-columns: 43px minmax(0, 1fr);
            gap: 9px;
            padding: 19px 12px;
            border-radius: 27px;
          }

          .bot-icon {
            padding-top: 48px;
          }

          .bot-id {
            font-size: 15px;
          }

          .created {
            font-size: 12px;
            gap: 7px;
          }

          .bot-name {
            font-size: 15px;
            margin-top: 12px;
          }

          .days-badge {
            min-height: 43px;
            font-size: 13px;
            margin-top: 16px;
          }

          .actions {
            gap: 8px !important;
            margin-top: 16px;
          }

          .scanty-my-bots .actions a.action,
          .scanty-my-bots .actions button.action {
            min-height: 49px !important;
            padding: 0 12px !important;
            border-radius: 17px !important;
            font-size: 13px !important;
          }

          .scanty-my-bots .actions .add-days :global(button) {
            min-height: 49px !important;
            padding: 0 12px !important;
            font-size: 13px !important;
          }
        }

        @media (max-width: 370px) {
          .bot-card {
            grid-template-columns: 34px minmax(0, 1fr);
            padding: 16px 9px;
          }

          .bot-id {
            font-size: 13px;
          }

          .scanty-my-bots .actions a.action,
          .scanty-my-bots .actions button.action {
            min-height: 44px !important;
            padding: 0 9px !important;
            font-size: 12px !important;
          }

          .scanty-my-bots .actions .add-days :global(button) {
            min-height: 44px !important;
            padding: 0 9px !important;
            font-size: 12px !important;
          }
        }
      `}</style>

      <div className="page-heading">
        <h1>My Bots</h1>

        <div className="balance">
          WALLET <strong>GHS {walletBalance.toFixed(2)}</strong>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-wrap">
          <span className="search-icon">⌕</span>

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by app name or deployment ID"
          />
        </div>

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
              <div className="bot-icon">▦</div>

              <div className="bot-content">
                <div className="bot-id-row">
                  <span className="bot-id" title={bot.deploymentId}>
                    {bot.deploymentId}
                  </span>

                  <button
                    type="button"
                    className="copy-id"
                    onClick={() => copyDeploymentId(bot.deploymentId)}
                    aria-label="Copy deployment ID"
                    title="Copy deployment ID"
                  >
                    ▢
                  </button>
                </div>

                <div className="created">
                  <span className="action-icon">◷</span>
                  {formatDate(bot.createdAt)}
                </div>

                <div className="bot-name">{bot.name}</div>

                <div className={`status ${statusClass(bot.status)}`}>
                  {statusLabel(bot.status)}
                </div>

                <div>
                  <span className="days-badge">
                    <span className="action-icon">◷</span>
                    {daysRemaining(bot.expiresAt)}
                  </span>
                </div>

                <div className="actions">
                  <Link
                    className="action"
                    href={`/bots/${encodeURIComponent(bot.deploymentId)}/logs`}
                  >
                    <span className="action-icon">▣</span>
                    View Logs
                  </Link>

                  <Link
                    className="action"
                    href={`/bots/${encodeURIComponent(bot.deploymentId)}/manage`}
                  >
                    <span className="action-icon">⚙</span>
                    Change Session &amp; Vars
                  </Link>

                  <button
                    className="action restart"
                    type="button"
                    disabled={working !== null}
                    onClick={() => runAction(bot.deploymentId, "restart")}
                  >
                    <span className="action-icon">↻</span>
                    {working === `restart-${bot.deploymentId}`
                      ? "Restarting..."
                      : "Restart"}
                  </button>

                  <button
                    className="action stop"
                    type="button"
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

                  <Link className="action" href="/support">
                    <span className="action-icon">↗</span>
                    Support
                  </Link>
                </div>

                {bot.url && (
                  <a
                    className="action live-link"
                    href={bot.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="action-icon">↗</span>
                    Open Live Bot
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
