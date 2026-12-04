
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Analytics = {
  generatedAt: string;
  overview: {
    totalCustomers: number;
    totalBots: number;
    activeBots: number;
    buildingBots: number;
    stoppedBots: number;
    failedBots: number;
    expiringBots: number;
    expiredBots: number;
    revenueGhs: number;
    paidDeployments: number;
    averageRevenuePerPaidDeployment: number;
  };
  deposits: {
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    pendingGhs: number;
    approvedGhs: number;
    rejectedGhs: number;
  };
  recentBots: Array<{
    deploymentId: string;
    name?: string;
    type?: string;
    status?: string;
    paymentStatus?: string;
    chargedGhs?: number;
    createdAt?: string;
    expiresAt?: string;
  }>;
  recentDeposits: Array<{
    id: string;
    amountGhs: number;
    status: string;
    createdAt?: string;
  }>;
};

const money = (value: number) =>
  `GHS ${Number(value || 0).toFixed(2)}`;

const date = (value?: string) => {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleDateString();
};

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string | number;
  note?: string;
}) {
  return (
    <article className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");

  const load = useCallback(async () => {
    setError("");

    try {
      const response = await fetch("/api/admin/analytics", {
        cache: "no-store",
      });

      const result = await response.json();

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (response.status === 403) {
        setError("Admin access required.");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not load analytics.");
      }

      setData(result);
      setUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load analytics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const o = data?.overview;
  const d = data?.deposits;

  return (
    <main className="analytics">
      <style jsx>{`
        .analytics {
          min-height: 100vh;
          background: #080d18;
          color: #eef3ff;
          padding: 26px 16px 60px;
          font-family: Arial, sans-serif;
        }
        .wrap {
          max-width: 1180px;
          margin: auto;
        }
        .top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          flex-wrap: wrap;
          margin-bottom: 30px;
        }
        .brand {
          font-weight: 900;
          letter-spacing: 1px;
          font-size: 19px;
        }
        .brand span { color: #3985ff; }
        .brand small {
          color: #9bb5d8;
          font-size: 10px;
          margin-left: 9px;
          border: 1px solid #344c70;
          border-radius: 5px;
          padding: 4px 6px;
        }
        .muted { color: #8fa2bf; font-size: 13px; }
        .actions { display: flex; gap: 9px; flex-wrap: wrap; }
        .action {
          text-decoration: none;
          border: 1px solid #304360;
          background: #142238;
          color: #eaf2ff;
          padding: 10px 13px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .primary { background: #1769df; border-color: #1769df; }
        h1 { font-size: clamp(25px, 4vw, 34px); margin: 0 0 8px; }
        h2 { font-size: 17px; margin: 0; }
        .eyebrow {
          color: #65a2ff;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.6px;
          display: block;
          margin-bottom: 9px;
        }
        .section { margin-top: 27px; }
        .sectionhead {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 13px;
        }
        .grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        .stat, .panel {
          background: #101b2d;
          border: 1px solid #263a57;
          border-radius: 13px;
          padding: 17px;
          min-width: 0;
        }
        .stat span {
          display: block;
          color: #9aacc5;
          font-size: 12px;
        }
        .stat strong {
          display: block;
          font-size: clamp(20px, 3vw, 27px);
          margin: 11px 0 5px;
          overflow-wrap: anywhere;
        }
        .stat small { color: #7890b0; font-size: 11px; }
        .blue { border-color: #24559a; }
        .warning { border-color: #8b6732; }
        .danger { border-color: #843f4a; }
        .columns {
          display: grid;
          grid-template-columns: 1.2fr 1fr;
          gap: 13px;
        }
        .panel h2 { margin-bottom: 15px; }
        .metricline {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          border-bottom: 1px solid #26374f;
          padding: 12px 0;
          font-size: 13px;
        }
        .metricline:last-child { border-bottom: 0; }
        .metricline span { color: #9aacc5; }
        .metricline strong { text-align: right; }
        .tablewrap { overflow-x: auto; }
        table { width: 100%; border-collapse: collapse; min-width: 570px; }
        th, td {
          text-align: left;
          border-bottom: 1px solid #26374f;
          padding: 12px 9px;
          font-size: 12px;
        }
        th { color: #8fa5c5; font-weight: 700; }
        td { color: #e4edfc; }
        .pill {
          display: inline-block;
          border-radius: 20px;
          padding: 5px 8px;
          background: #1b3555;
          color: #a9ceff;
          font-size: 10px;
          text-transform: uppercase;
        }
        .empty { color: #91a4c0; font-size: 13px; padding: 14px 0; }
        .alert {
          padding: 13px;
          background: #351d27;
          border: 1px solid #79404c;
          border-radius: 9px;
          color: #ffb7c1;
          margin: 15px 0;
        }
        @media (max-width: 850px) {
          .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .columns { grid-template-columns: 1fr; }
        }
        @media (max-width: 430px) {
          .analytics { padding: 20px 12px 45px; }
          .stat { padding: 13px; }
          .stat strong { font-size: 21px; }
        }
      `}</style>

      <div className="wrap">
        <header className="top">
          <div>
            <div className="brand">
              SCANTY<span>HOST</span>
              <small>ADMIN</small>
            </div>
            <p className="muted">Platform overview and performance</p>
          </div>

          <div className="actions">
            <Link href="/" className="action">Dashboard</Link>
            <Link href="/admin/deposits" className="action">Deposits</Link>
            <button className="action primary" onClick={load}>
              ↻ Refresh
            </button>
          </div>
        </header>

        <span className="eyebrow">ADMIN CONTROL CENTER</span>
        <h1>Platform Analytics</h1>
        <p className="muted">
          Monitor revenue, customers, deployments and payment activity.
          {updated ? ` Updated ${updated}` : ""}
        </p>

        {error && <div className="alert">{error}</div>}

        {loading && !data ? (
          <p className="muted">Loading platform analytics...</p>
        ) : data && o && d ? (
          <>
            <section className="section">
              <div className="sectionhead">
                <h2>Business overview</h2>
              </div>
              <div className="grid">
                <Stat label="Deployment revenue" value={money(o.revenueGhs)} note="Recorded bot hosting charges"/>
                <Stat label="Total customers" value={o.totalCustomers} note="Registered customer accounts"/>
                <Stat label="Total bots" value={o.totalBots} note="All recorded deployments"/>
                <Stat label="Paid deployments" value={o.paidDeployments} note={`Average ${money(o.averageRevenuePerPaidDeployment)} each`}/>
              </div>
            </section>

            <section className="section">
              <div className="sectionhead">
                <h2>Hosting operations</h2>
              </div>
              <div className="grid">
                <Stat label="Active bots" value={o.activeBots} note="Ready, live or running"/>
                <Stat label="Building" value={o.buildingBots} note="Provisioning or deploying"/>
                <Stat label="Stopped" value={o.stoppedBots} note="Stopped or suspended"/>
                <Stat label="Failed / payment issue" value={o.failedBots} note="Requires attention"/>
                <Stat label="Expiring in 7 days" value={o.expiringBots} note="Renewal attention needed" />
                <Stat label="Expired deployments" value={o.expiredBots} note="Past expiry date"/>
              </div>
            </section>

            <section className="section columns">
              <div className="panel">
                <h2>Payment overview</h2>
                <div className="metricline">
                  <span>Approved deposits</span>
                  <strong>{money(d.approvedGhs)}</strong>
                </div>
                <div className="metricline">
                  <span>Pending deposits</span>
                  <strong>{money(d.pendingGhs)} · {d.pendingCount}</strong>
                </div>
                <div className="metricline">
                  <span>Rejected deposits</span>
                  <strong>{money(d.rejectedGhs)} · {d.rejectedCount}</strong>
                </div>
                <div className="metricline">
                  <span>Approved transactions</span>
                  <strong>{d.approvedCount}</strong>
                </div>
                <p className="muted">
                  Deposits are wallet funding, not platform revenue.
                </p>
                <Link href="/admin/deposits" className="action primary">
                  Review customer deposits
                </Link>
              </div>

              <div className="panel">
                <h2>Attention required</h2>
                <div className="metricline">
                  <span>Pending deposits</span>
                  <strong>{d.pendingCount}</strong>
                </div>
                <div className="metricline">
                  <span>Failed deployments</span>
                  <strong>{o.failedBots}</strong>
                </div>
                <div className="metricline">
                  <span>Expiring soon</span>
                  <strong>{o.expiringBots}</strong>
                </div>
                <div className="metricline">
                  <span>Expired bots</span>
                  <strong>{o.expiredBots}</strong>
                </div>
              </div>
            </section>

            <section className="section panel">
              <div className="sectionhead">
                <h2>Recent deployments</h2>
                <Link href="/bots" className="action">View bots</Link>
              </div>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Bot</th>
                      <th>Status</th>
                      <th>Charge</th>
                      <th>Created</th>
                      <th>Expires</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentBots.map((bot) => (
                      <tr key={bot.deploymentId}>
                        <td>{bot.name || bot.type || "Bot"}</td>
                        <td><span className="pill">{bot.status || "unknown"}</span></td>
                        <td>{money(Number(bot.chargedGhs || 0))}</td>
                        <td>{date(bot.createdAt)}</td>
                        <td>{date(bot.expiresAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.recentBots.length === 0 && (
                  <p className="empty">No deployments have been recorded yet.</p>
                )}
              </div>
            </section>

            <section className="section panel">
              <div className="sectionhead">
                <h2>Recent deposits</h2>
                <Link href="/admin/deposits" className="action">Manage deposits</Link>
              </div>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentDeposits.map((deposit) => (
                      <tr key={deposit.id}>
                        <td>{deposit.id.slice(0, 12)}</td>
                        <td>{money(deposit.amountGhs)}</td>
                        <td><span className="pill">{deposit.status}</span></td>
                        <td>{date(deposit.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.recentDeposits.length === 0 && (
                  <p className="empty">No deposits have been recorded yet.</p>
                )}
              </div>
            </section>
          </>
        ) : (
          !error && <p className="muted">No analytics data available.</p>
        )}
      </div>
    </main>
  );
}
