
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AdminDeploymentMonitor from "@/components/admin-deployment-monitor";
import AdminCustomerManagement from "@/components/admin-customer-management";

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
  icon,
  tone = "blue",
}: {
  label: string;
  value: string | number;
  note?: string;
  icon: string;
  tone?: string;
}) {
  return (
    <article className={`stat-card ${tone}`}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong className="stat-value">{value}</strong>
      {note && <span className="stat-note">{note}</span>}
    </article>
  );
}

function StatusPill({ value }: { value?: string }) {
  const status = (value || "unknown").toLowerCase();
  const tone =
    ["ready", "live", "running", "active", "approved", "paid"].includes(status)
      ? "good"
      : ["failed", "rejected", "suspended", "expired"].includes(status)
      ? "bad"
      : ["pending", "building", "provisioning", "deploying"].includes(status)
      ? "wait"
      : "neutral";

  return <span className={`status-pill ${tone}`}>{value || "Unknown"}</span>;
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");

  const load = useCallback(async () => {
    setError("");
    setRefreshing(true);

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
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const o = data?.overview;
  const d = data?.deposits;

  return (
    <main className="analytics">
      <style jsx global>{`
        .analytics {
          min-height: 100vh;
          padding: 22px 18px 55px;
          color: #edf4ff;
          background:
            radial-gradient(ellipse at 85% 0%, #123c7040, transparent 36%),
            #080e19;
          font-family: Arial, sans-serif;
        }

        .wrap {
          width: 100%;
          max-width: 1180px;
          margin: 0 auto;
        }

        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 4px 0 20px;
          border-bottom: 1px solid #1d304a;
          margin-bottom: 30px;
        }

        .brand {
          color: #fff;
          font-size: 19px;
          font-weight: 900;
          letter-spacing: .5px;
        }

        .brand span {
          color: #5da5ff;
        }

        .brand small {
          display: inline-block;
          margin-left: 9px;
          padding: 4px 7px;
          border: 1px solid #294a72;
          border-radius: 6px;
          color: #8dbdff;
          font-size: 9px;
          letter-spacing: 1px;
          vertical-align: middle;
        }

        .muted {
          color: #91a4bf;
          font-size: 12px;
          line-height: 1.6;
        }

        .topbar .muted {
          margin: 6px 0 0;
        }

        .actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 39px;
          padding: 0 13px;
          border: 1px solid #294361;
          border-radius: 9px;
          color: #c6d9f4;
          background: #101e32;
          text-decoration: none;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
          transition: .2s ease;
        }

        .action:hover {
          border-color: #4c91ec;
          background: #162c49;
        }

        .action.primary {
          color: white;
          border-color: #2879e8;
          background: linear-gradient(135deg, #2479ed, #1555bd);
          box-shadow: 0 5px 16px #1766d52b;
        }

        .action:disabled {
          opacity: .6;
          cursor: wait;
        }

        .intro {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 15px;
          margin-bottom: 28px;
        }

        .eyebrow {
          display: block;
          margin-bottom: 9px;
          color: #65aaff;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 2px;
        }

        h1 {
          margin: 0;
          color: #f1f6ff;
          font-size: clamp(27px, 4vw, 37px);
          letter-spacing: -1.2px;
        }

        .intro p {
          max-width: 580px;
          margin: 9px 0 0;
          color: #91a4bf;
          font-size: 13px;
          line-height: 1.65;
        }

        .updated {
          flex-shrink: 0;
          color: #718ba9;
          font-size: 10px;
        }

        .section {
          margin-top: 27px;
        }

        .section-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 13px;
        }

        .section-head h2 {
          margin: 0;
          color: #e8f1ff;
          font-size: 16px;
          font-weight: 800;
        }

        .section-head p {
          margin: 5px 0 0;
          color: #788da9;
          font-size: 11px;
        }

        .grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
        }

        .stat-card {
          position: relative;
          min-width: 0;
          overflow: hidden;
          padding: 17px;
          border: 1px solid #223b5b;
          border-radius: 15px;
          background: linear-gradient(145deg, #14243a, #0d192b);
          box-shadow: 0 9px 24px #00000017;
        }

        .stat-card::after {
          position: absolute;
          right: -28px;
          bottom: -45px;
          width: 105px;
          height: 105px;
          border-radius: 50%;
          background: #398bff0b;
          content: "";
          pointer-events: none;
        }

        .stat-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .stat-label {
          color: #9db0ca;
          font-size: 11px;
          font-weight: 700;
          line-height: 1.4;
        }

        .stat-icon {
          display: grid;
          width: 33px;
          height: 33px;
          flex-shrink: 0;
          place-items: center;
          border: 1px solid #315986;
          border-radius: 10px;
          color: #8fc0ff;
          background: #17365a;
          font-size: 15px;
        }

        .stat-value {
          display: block;
          margin-top: 16px;
          color: #f3f7ff;
          font-size: clamp(21px, 2.5vw, 28px);
          font-weight: 900;
          letter-spacing: -.7px;
          overflow-wrap: anywhere;
        }

        .stat-note {
          display: block;
          margin-top: 6px;
          color: #748ba9;
          font-size: 10px;
          line-height: 1.5;
        }

        .stat-card.green .stat-icon {
          color: #68e6b3;
          background: #103c35;
          border-color: #24644f;
        }

        .stat-card.amber .stat-icon {
          color: #f2c879;
          background: #3b3020;
          border-color: #6d5430;
        }

        .stat-card.red .stat-icon {
          color: #ff9eaa;
          background: #421f2b;
          border-color: #713847;
        }

        .columns {
          display: grid;
          grid-template-columns: 1.15fr 1fr;
          gap: 13px;
        }

        .panel {
          min-width: 0;
          padding: 19px;
          border: 1px solid #223954;
          border-radius: 15px;
          background: linear-gradient(145deg, #111f33, #0d1828);
          box-shadow: 0 9px 25px #00000017;
        }

        .panel h2 {
          margin: 0 0 13px;
          color: #e8f1ff;
          font-size: 15px;
        }

        .metricline {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 13px 0;
          border-bottom: 1px solid #20334b;
          font-size: 12px;
        }

        .metricline:last-of-type {
          border-bottom: 0;
        }

        .metricline span {
          color: #9aacc5;
        }

        .metricline strong {
          color: #eaf2ff;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .panel .muted {
          margin: 12px 0 15px;
          font-size: 10px;
        }

        .status-pill {
          display: inline-flex;
          align-items: center;
          padding: 5px 9px;
          border: 1px solid #304660;
          border-radius: 20px;
          color: #b7c8de;
          background: #1a2a40;
          font-size: 9px;
          font-weight: 800;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .status-pill.good {
          color: #6ce4b3;
          border-color: #245d4d;
          background: #10372f;
        }

        .status-pill.bad {
          color: #ff9eaa;
          border-color: #713847;
          background: #3c202b;
        }

        .status-pill.wait {
          color: #f1c979;
          border-color: #6a5430;
          background: #382f20;
        }

        .status-pill.neutral {
          color: #a9c9ef;
        }

        .table-wrap {
          width: 100%;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
        }

        table {
          width: 100%;
          min-width: 590px;
          border-collapse: collapse;
        }

        th, td {
          padding: 13px 11px;
          border-bottom: 1px solid #20334b;
          text-align: left;
          font-size: 11px;
          white-space: nowrap;
        }

        th {
          color: #8299b7;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: .8px;
          text-transform: uppercase;
        }

        td {
          color: #dce8f8;
        }

        tbody tr:last-child td {
          border-bottom: 0;
        }

        tbody tr:hover {
          background: #17294266;
        }

        .table-title {
          color: #f0f5ff;
          font-weight: 800;
        }

        .empty {
          padding: 20px 5px;
          color: #8398b5;
          font-size: 12px;
          text-align: center;
        }

        .alert {
          margin: 16px 0;
          padding: 13px 15px;
          border: 1px solid #78404b;
          border-radius: 11px;
          color: #ffb9c2;
          background: #351e29;
          font-size: 12px;
        }

        .loading {
          padding: 30px 0;
          color: #91a9c8;
          font-size: 13px;
        }

        @media (max-width: 850px) {
          .grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .columns {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 560px) {
          .analytics {
            padding: 15px 13px 40px;
          }

          .topbar {
            align-items: flex-start;
            flex-direction: column;
            gap: 15px;
            margin-bottom: 24px;
          }

          .actions {
            display: grid;
            width: 100%;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 7px;
          }

          .action {
            min-width: 0;
            min-height: 37px;
            padding: 0 7px;
            font-size: 10px;
          }

          .intro {
            display: block;
            margin-bottom: 23px;
          }

          h1 {
            font-size: 27px;
          }

          .intro p {
            font-size: 12px;
          }

          .updated {
            display: block;
            margin-top: 9px;
          }

          .section {
            margin-top: 23px;
          }

          .section-head h2 {
            font-size: 15px;
          }

          .grid {
            gap: 9px;
          }

          .stat-card {
            padding: 13px;
            border-radius: 13px;
          }

          .stat-label {
            font-size: 10px;
          }

          .stat-icon {
            width: 29px;
            height: 29px;
            font-size: 13px;
          }

          .stat-value {
            margin-top: 13px;
            font-size: 22px;
          }

          .stat-note {
            font-size: 9px;
          }

          .panel {
            padding: 15px;
            border-radius: 13px;
          }

          .metricline {
            font-size: 11px;
          }
        }

        @media (max-width: 350px) {
          .analytics {
            padding-right: 10px;
            padding-left: 10px;
          }

          .stat-card {
            padding: 11px;
          }

          .stat-value {
            font-size: 19px;
          }

          .stat-icon {
            width: 26px;
            height: 26px;
          }
        }
      `}</style>

      <div className="wrap">
        <header className="topbar">
          <div>
            <div className="brand">
              SCANTY<span>HOST</span>
              <small>ADMIN</small>
            </div>
            <p className="muted">Platform overview and performance</p>
          </div>

          <nav className="actions">
            <Link href="/" className="action">Dashboard</Link>
            <Link href="/admin/deposits" className="action">Deposits</Link>
            <button
              className="action primary"
              onClick={load}
              disabled={refreshing}
            >
              {refreshing ? "↻ Updating..." : "↻ Refresh"}
            </button>
          </nav>
        </header>

        <div className="intro">
          <div>
            <span className="eyebrow">ADMIN CONTROL CENTER</span>
            <h1>Platform Analytics</h1>
            <p>
              Your business performance, customer activity and hosting
              operations at a glance.
            </p>
          </div>
          <span className="updated">
            {updated ? `Last updated ${updated}` : "Live analytics"}
          </span>
        </div>

        {error && <div className="alert">{error}</div>}

        {loading && !data ? (
          <div className="loading">Loading platform analytics...</div>
        ) : data && o && d ? (
          <>
            <section className="section">
              <div className="section-head">
                <div>
                  <h2>Business overview</h2>
                  <p>Revenue and customer performance</p>
                </div>
              </div>

              <div className="grid">
                <Stat
                  label="Deployment revenue"
                  value={money(o.revenueGhs)}
                  note="Recorded bot hosting charges"
                  icon="₵"
                  tone="green"
                />
                <Stat
                  label="Total customers"
                  value={o.totalCustomers}
                  note="Registered customer accounts"
                  icon="♙"
                />
                <Stat
                  label="Total bots"
                  value={o.totalBots}
                  note="All recorded deployments"
                  icon="▣"
                />
                <Stat
                  label="Paid deployments"
                  value={o.paidDeployments}
                  note={`Average ${money(o.averageRevenuePerPaidDeployment)} each`}
                  icon="✓"
                  tone="green"
                />
              </div>
            </section>

            <section className="section">
              <div className="section-head">
                <div>
                  <h2>Hosting operations</h2>
                  <p>Current deployment health and status</p>
                </div>
              </div>

              <div className="grid">
                <Stat label="Active bots" value={o.activeBots} note="Ready, live or running" icon="●" tone="green" />
                <Stat label="Building" value={o.buildingBots} note="Provisioning or deploying" icon="◷" tone="amber" />
                <Stat label="Stopped" value={o.stoppedBots} note="Stopped or suspended" icon="Ⅱ" />
                <Stat label="Failed / payment issue" value={o.failedBots} note="Requires attention" icon="!" tone="red" />
                <Stat label="Expiring in 7 days" value={o.expiringBots} note="Renewal attention needed" icon="◷" tone="amber" />
                <Stat label="Expired deployments" value={o.expiredBots} note="Past expiry date" icon="⌁" tone="red" />
              </div>
            </section>

            <section className="section">
              <div className="section-head">
                <div>
                  <h2>Payments and attention</h2>
                  <p>Wallet funding and items requiring review</p>
                </div>
              </div>

              <div className="columns">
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
                    Review customer deposits →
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
              </div>
            </section>

            <AdminCustomerManagement onCustomerDeleted={load} />

            <AdminDeploymentMonitor />

            <section className="section panel">
              <div className="section-head">
                <div>
                  <h2>Recent deployments</h2>
                  <p>Latest bot hosting activity</p>
                </div>
                <Link href="/bots" className="action">View bots →</Link>
              </div>

              <div className="table-wrap">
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
                        <td className="table-title">
                          {bot.name || bot.type || "Bot"}
                        </td>
                        <td><StatusPill value={bot.status} /></td>
                        <td>{money(Number(bot.chargedGhs || 0))}</td>
                        <td>{date(bot.createdAt)}</td>
                        <td>{date(bot.expiresAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.recentBots.length === 0 && (
                  <div className="empty">No deployments have been recorded yet.</div>
                )}
              </div>
            </section>

            <section className="section panel">
              <div className="section-head">
                <div>
                  <h2>Recent deposits</h2>
                  <p>Latest customer wallet transactions</p>
                </div>
                <Link href="/admin/deposits" className="action">
                  Manage deposits →
                </Link>
              </div>

              <div className="table-wrap">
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
                        <td className="table-title">{deposit.id.slice(0, 12)}</td>
                        <td>{money(deposit.amountGhs)}</td>
                        <td><StatusPill value={deposit.status} /></td>
                        <td>{date(deposit.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.recentDeposits.length === 0 && (
                  <div className="empty">No deposits have been recorded yet.</div>
                )}
              </div>
            </section>
          </>
        ) : (
          !error && <div className="empty">No analytics data available.</div>
        )}
      </div>
    </main>
  );
}
