"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Deposit = {
  id: string;
  userId: string;
  amountGhs: number;
  paymentReference: string;
  screenshotUrl: string;
  status: string;
  createdAt: string;
  reviewedAt?: string | null;
  creditedAt?: string | null;
  paymentMethod?: string;
  rejectionReason?: string;
  customer: {
    name: string;
    email: string;
  };
};

type Overview = {
  totalDeposits: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  totalSubmittedGhs: number;
  totalApprovedGhs: number;
};

const emptyOverview: Overview = {
  totalDeposits: 0,
  pendingCount: 0,
  approvedCount: 0,
  rejectedCount: 0,
  totalSubmittedGhs: 0,
  totalApprovedGhs: 0,
};

export default function AdminDepositsPage() {
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [overview, setOverview] = useState(emptyOverview);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [rejectingId, setRejectingId] = useState("");
  const [reason, setReason] = useState("");

  const loadDeposits = useCallback(async () => {
    setError("");

    try {
      const response = await fetch("/api/admin/deposits", {
        cache: "no-store",
      });

      const data = await response.json();

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (response.status === 403) {
        setError("You do not have permission to access this page.");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to load deposits.");
      }

      setOverview({
        ...emptyOverview,
        ...data.overview,
      });

      setDeposits(
        Array.isArray(data.deposits) ? data.deposits : []
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load deposits."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  async function reviewDeposit(
    depositId: string,
    action: "approve" | "reject",
    rejectionReason?: string
  ) {
    const confirmation =
      action === "approve"
        ? "Approve this deposit and credit the customer's wallet?"
        : "Reject this deposit? No money will be credited.";

    if (!window.confirm(confirmation)) return;

    setProcessing(depositId);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/deposits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          depositId,
          action,
          reason: rejectionReason,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Review failed.");
      }

      setMessage(data.message || "Deposit reviewed successfully.");
      setRejectingId("");
      setReason("");

      await loadDeposits();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Review failed."
      );
    } finally {
      setProcessing("");
    }
  }

  function formatDate(value?: string | null) {
    if (!value) return "Unknown date";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Unknown date"
      : date.toLocaleString();
  }

  const filteredDeposits = deposits.filter((deposit) => {
    if (filter === "all") return true;

    if (filter === "credited") {
      return deposit.status.toLowerCase() === "approved";
    }

    return deposit.status.toLowerCase() === filter;
  });

  return (
    <main className="admin-page">
      <div className="admin-container">
        <header className="topbar">
          <div>
            <div className="brand">
              SCANTY<span>HOST</span>
              <small>ADMIN</small>
            </div>
            <p>Deposit management and payment reviews</p>
          </div>

          <Link href="/" className="back-link">
            ← Dashboard
          </Link>
        </header>

        <section className="welcome">
          <div>
            <span className="eyebrow">ADMIN CONTROL PANEL</span>
            <h1>Deposit Overview</h1>
            <p>
              Monitor customer payments, verify proof and track
              credited customer accounts.
            </p>
          </div>

          <button
            type="button"
            className="refresh"
            onClick={loadDeposits}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </section>

        {error && <div className="alert error">{error}</div>}
        {message && <div className="alert success">{message}</div>}

        <section className="stats-grid">
          <article className="stat-card">
            <span>Total Deposits</span>
            <strong>{overview.totalDeposits}</strong>
            <small>All submitted transactions</small>
          </article>

          <article className="stat-card pending-card">
            <span>Pending Reviews</span>
            <strong>{overview.pendingCount}</strong>
            <small>Awaiting your approval</small>
          </article>

          <article className="stat-card approved-card">
            <span>Credited Accounts</span>
            <strong>{overview.approvedCount}</strong>
            <small>Successfully credited</small>
          </article>

          <article className="stat-card rejected-card">
            <span>Rejected</span>
            <strong>{overview.rejectedCount}</strong>
            <small>Not credited</small>
          </article>
        </section>

        <section className="money-grid">
          <article className="money-card">
            <span>Total Submitted</span>
            <strong>
              GHS {overview.totalSubmittedGhs.toFixed(2)}
            </strong>
            <small>All deposit requests</small>
          </article>

          <article className="money-card">
            <span>Total Wallet Credits</span>
            <strong>
              GHS {overview.totalApprovedGhs.toFixed(2)}
            </strong>
            <small>Approved deposit amounts</small>
          </article>
        </section>

        <section className="deposit-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">PAYMENT MANAGEMENT</span>
              <h2>Customer Deposits</h2>
              <p>
                Review payments and track every credited account.
              </p>
            </div>
          </div>

          <div className="filters">
            {[
              { value: "all", label: "All Deposits" },
              { value: "pending", label: "Pending" },
              { value: "credited", label: "Credited Accounts" },
              { value: "rejected", label: "Rejected" },
            ].map((item) => (
              <button
                type="button"
                key={item.value}
                className={filter === item.value ? "active" : ""}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                {item.value === "pending" && (
                  <span>{overview.pendingCount}</span>
                )}
                {item.value === "credited" && (
                  <span>{overview.approvedCount}</span>
                )}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="empty">Loading deposits...</div>
          ) : filteredDeposits.length === 0 ? (
            <div className="empty">
              No deposits found in this category.
            </div>
          ) : (
            <div className="deposit-list">
              {filteredDeposits.map((deposit) => (
                <article className="deposit-item" key={deposit.id}>
                  <div className="deposit-top">
                    <div>
                      <span className="deposit-label">
                        DEPOSIT AMOUNT
                      </span>
                      <h3>
                        GHS {deposit.amountGhs.toFixed(2)}
                      </h3>
                    </div>

                    <span
                      className={`status ${deposit.status.toLowerCase()}`}
                    >
                      {deposit.status === "approved"
                        ? "Credited"
                        : deposit.status}
                    </span>
                  </div>

                  <div className="customer-info">
                    <div>
                      <small>CUSTOMER</small>
                      <strong>
                        {deposit.customer?.name || "Unnamed customer"}
                      </strong>
                      <span>
                        {deposit.customer?.email || "No email"}
                      </span>
                    </div>

                    <div>
                      <small>USER ID</small>
                      <span>{deposit.userId}</span>
                    </div>
                  </div>

                  <div className="details">
                    <p>
                      <strong>Payment method:</strong>{" "}
                      {deposit.paymentMethod || "Manual MoMo"}
                    </p>

                    <p>
                      <strong>Submitted:</strong>{" "}
                      {formatDate(deposit.createdAt)}
                    </p>

                    {deposit.paymentReference && (
                      <p>
                        <strong>Transaction reference:</strong>{" "}
                        {deposit.paymentReference}
                      </p>
                    )}

                    {deposit.status.toLowerCase() === "approved" && (
                      <p className="credited-date">
                        <strong>Wallet credited:</strong>{" "}
                        {formatDate(deposit.creditedAt)}
                      </p>
                    )}

                    {deposit.reviewedAt &&
                      deposit.status.toLowerCase() !== "approved" && (
                        <p>
                          <strong>Reviewed:</strong>{" "}
                          {formatDate(deposit.reviewedAt)}
                        </p>
                      )}

                    {deposit.rejectionReason && (
                      <p>
                        <strong>Rejection reason:</strong>{" "}
                        {deposit.rejectionReason}
                      </p>
                    )}
                  </div>

                  {deposit.screenshotUrl && (
                    <a
                      href={deposit.screenshotUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="screenshot-link"
                    >
                      <img
                        src={deposit.screenshotUrl}
                        alt="Customer payment proof"
                      />
                      <span>Open payment screenshot ↗</span>
                    </a>
                  )}

                  {deposit.status.toLowerCase() === "pending" && (
                    <div className="actions">
                      <button
                        type="button"
                        className="approve-button"
                        disabled={processing === deposit.id}
                        onClick={() =>
                          reviewDeposit(deposit.id, "approve")
                        }
                      >
                        {processing === deposit.id
                          ? "Processing..."
                          : "✓ Approve & Credit"}
                      </button>

                      <button
                        type="button"
                        className="reject-button"
                        disabled={processing === deposit.id}
                        onClick={() => {
                          setRejectingId(
                            rejectingId === deposit.id
                              ? ""
                              : deposit.id
                          );
                          setReason("");
                        }}
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {rejectingId === deposit.id && (
                    <div className="reject-box">
                      <label htmlFor={`reason-${deposit.id}`}>
                        Reason for rejection (optional)
                      </label>

                      <textarea
                        id={`reason-${deposit.id}`}
                        value={reason}
                        onChange={(event) =>
                          setReason(event.target.value)
                        }
                        placeholder="Enter rejection reason..."
                        maxLength={500}
                      />

                      <button
                        type="button"
                        className="reject-confirm"
                        disabled={processing === deposit.id}
                        onClick={() =>
                          reviewDeposit(
                            deposit.id,
                            "reject",
                            reason
                          )
                        }
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <footer>
          © {new Date().getFullYear()} SCANTY HOST · Admin Panel
        </footer>
      </div>

      <style jsx>{`
        .admin-page {
          min-height: 100vh;
          background: #080d18;
          color: #f4f6fb;
          padding: 28px 16px 50px;
        }

        .admin-container {
          max-width: 1100px;
          margin: auto;
        }

        .topbar,
        .welcome,
        .panel-heading,
        .deposit-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
        }

        .topbar {
          margin-bottom: 35px;
        }

        .brand {
          font-size: 22px;
          font-weight: 900;
        }

        .brand span {
          color: #36d6a1;
        }

        .brand small {
          margin-left: 9px;
          padding: 4px 7px;
          color: #f4c56a;
          background: #3b3020;
          border-radius: 5px;
          font-size: 9px;
        }

        .topbar p,
        .welcome p,
        .panel-heading p {
          color: #91a0b4;
          font-size: 13px;
          line-height: 1.6;
        }

        .back-link {
          color: #36d6a1;
          text-decoration: none;
          font-size: 13px;
        }

        .eyebrow {
          color: #36d6a1;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 1.4px;
        }

        .welcome {
          margin-bottom: 25px;
        }

        .welcome h1 {
          font-size: 30px;
          margin: 9px 0;
        }

        .welcome p,
        .panel-heading p {
          margin: 0;
        }

        .refresh {
          background: #142b35;
          border: 1px solid #285345;
          color: #36d6a1;
          padding: 11px 15px;
          border-radius: 9px;
          cursor: pointer;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
          margin-bottom: 14px;
        }

        .stat-card,
        .money-card {
          background: #101827;
          border: 1px solid #26364b;
          border-radius: 13px;
          padding: 19px;
          min-width: 0;
        }

        .stat-card span,
        .money-card span {
          color: #aab6c8;
          font-size: 12px;
        }

        .stat-card strong,
        .money-card strong {
          display: block;
          font-size: 27px;
          margin: 12px 0 6px;
          overflow-wrap: anywhere;
        }

        .stat-card small,
        .money-card small {
          color: #7f8da2;
          font-size: 11px;
        }

        .pending-card strong {
          color: #f4c56a;
        }

        .approved-card strong {
          color: #55dfad;
        }

        .rejected-card strong {
          color: #ff9292;
        }

        .money-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 13px;
          margin-bottom: 24px;
        }

        .money-card strong {
          color: #36d6a1;
          font-size: 25px;
        }

        .deposit-panel {
          background: #101827;
          border: 1px solid #26364b;
          border-radius: 15px;
          padding: 23px;
        }

        .panel-heading {
          margin-bottom: 20px;
        }

        .panel-heading h2 {
          font-size: 21px;
          margin: 8px 0;
        }

        .filters {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 20px;
        }

        .filters button {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 9px 13px;
          border-radius: 8px;
          border: 1px solid #304057;
          background: #0a1220;
          color: #aab6c8;
          cursor: pointer;
          font-size: 12px;
        }

        .filters button.active {
          background: #15392f;
          border-color: #36d6a1;
          color: #65e9bb;
        }

        .filters button span {
          background: #3b3020;
          color: #f4c56a;
          border-radius: 20px;
          padding: 2px 6px;
        }

        .deposit-list {
          display: flex;
          flex-direction: column;
          gap: 15px;
        }

        .deposit-item {
          border: 1px solid #2b3b50;
          background: #0b1422;
          border-radius: 12px;
          padding: 18px;
          min-width: 0;
        }

        .deposit-label,
        .customer-info small {
          color: #7f91a7;
          font-size: 10px;
          letter-spacing: 1px;
        }

        .deposit-top h3 {
          font-size: 24px;
          margin: 7px 0 0;
        }

        .status {
          padding: 7px 10px;
          border-radius: 20px;
          text-transform: capitalize;
          font-size: 10px;
          font-weight: 900;
        }

        .status.pending {
          color: #f4c56a;
          background: #3b3020;
        }

        .status.approved {
          color: #69e4b4;
          background: #12372f;
        }

        .status.rejected {
          color: #ff9c9c;
          background: #3c2028;
        }

        .customer-info {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
          padding: 16px 0;
          margin-top: 12px;
          border-top: 1px solid #26364b;
          border-bottom: 1px solid #26364b;
        }

        .customer-info div {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .customer-info strong {
          font-size: 13px;
        }

        .customer-info span {
          color: #9aa9bc;
          font-size: 11px;
          overflow-wrap: anywhere;
        }

        .details {
          padding: 9px 0;
        }

        .details p {
          color: #9aa9bc;
          font-size: 12px;
          line-height: 1.6;
          overflow-wrap: anywhere;
        }

        .details strong {
          color: #dce4ef;
        }

        .credited-date strong {
          color: #69e4b4;
        }

        .screenshot-link {
          display: flex;
          flex-direction: column;
          gap: 8px;
          color: #36d6a1;
          font-size: 12px;
          text-decoration: none;
          margin: 10px 0 16px;
          width: fit-content;
          max-width: 100%;
        }

        .screenshot-link img {
          display: block;
          width: 100%;
          max-width: 300px;
          max-height: 260px;
          object-fit: contain;
          background: #070d16;
          border: 1px solid #304057;
          border-radius: 9px;
        }

        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 15px;
        }

        .actions button,
        .reject-confirm {
          padding: 12px 15px;
          border: 0;
          border-radius: 8px;
          font-weight: 800;
          font-size: 12px;
          cursor: pointer;
        }

        .approve-button {
          background: #36d6a1;
          color: #071610;
        }

        .reject-button,
        .reject-confirm {
          background: #48232c;
          color: #ffaaaa;
        }

        button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .reject-box {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-top: 16px;
          margin-top: 15px;
          border-top: 1px solid #344057;
        }

        .reject-box label {
          color: #cbd5e1;
          font-size: 12px;
        }

        .reject-box textarea {
          width: 100%;
          min-height: 75px;
          box-sizing: border-box;
          padding: 12px;
          background: #080f1c;
          color: white;
          border: 1px solid #344057;
          border-radius: 8px;
          resize: vertical;
        }

        .reject-confirm {
          align-self: flex-start;
        }

        .empty {
          text-align: center;
          padding: 35px 12px;
          color: #91a0b4;
          font-size: 13px;
        }

        .alert {
          padding: 13px 15px;
          border-radius: 9px;
          margin-bottom: 15px;
          font-size: 13px;
          line-height: 1.5;
        }

        .alert.error {
          background: #351c25;
          border: 1px solid #713340;
          color: #ffb5b5;
        }

        .alert.success {
          background: #123329;
          border: 1px solid #276b50;
          color: #8af0c8;
        }

        footer {
          text-align: center;
          color: #69788d;
          font-size: 11px;
          padding: 25px 10px;
        }

        @media (max-width: 750px) {
          .stats-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 480px) {
          .admin-page {
            padding: 20px 11px 35px;
          }

          .deposit-panel {
            padding: 14px;
          }

          .welcome h1 {
            font-size: 24px;
          }

          .money-card,
          .stat-card {
            padding: 14px;
          }

          .stat-card strong {
            font-size: 23px;
          }

          .money-card strong {
            font-size: 20px;
          }

          .customer-info {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </main>
  );
}
