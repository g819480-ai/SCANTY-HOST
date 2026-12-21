
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Deposit = {
  id?: string;
  _id?: string;
  amountGhs: number;
  status: string;
  createdAt: string;
  paymentReference?: string;
};

export default function DepositPage() {
  const [balance, setBalance] = useState(0);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [amount, setAmount] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [berrapayLoading, setBerrapayLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadDeposits() {
    try {
      const response = await fetch("/api/deposits", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load deposits.");
      }

      setBalance(Number(data.balanceGhs || 0));
      setDeposits(Array.isArray(data.deposits) ? data.deposits : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load deposits."
      );
    } finally {
      setPageLoading(false);
    }
  }

  useEffect(() => {
    loadDeposits();
  }, []);

  async function startBerrapayPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const amountGhs = Math.round(Number(amount) * 100) / 100;

    if (!Number.isFinite(amountGhs) || amountGhs < 1) {
      setError("Enter a valid Berrapay deposit amount of at least GHS 1.");
      return;
    }

    setBerrapayLoading(true);

    try {
      const response = await fetch(
        "/api/payments/berrapay/deposit-checkout",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ amountGhs }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !data.checkoutUrl) {
        throw new Error(data.error || "Unable to start Berrapay payment.");
      }

      window.location.assign(data.checkoutUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start Berrapay payment."
      );
      setBerrapayLoading(false);
    }
  }

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    const depositAmount = Number(manualAmount);

    if (!Number.isFinite(depositAmount) || depositAmount <= 0) {
      setError("Enter an amount greater than GHS 0.");
      return;
    }

    if (!file) {
      setError("Please upload your payment screenshot.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Only JPG, PNG, and WEBP screenshots are accepted.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Your screenshot must be smaller than 5 MB.");
      return;
    }

    setLoading(true);

    try {
      const uploadForm = new FormData();
      uploadForm.append("file", file);

      const uploadResponse = await fetch(
        "/api/uploads/payment-proof",
        {
          method: "POST",
          body: uploadForm,
        }
      );

      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok || !uploadData.success || !uploadData.url) {
        throw new Error(
          uploadData.error || "Screenshot upload failed."
        );
      }

      const depositResponse = await fetch("/api/deposits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amountGhs: depositAmount,
          screenshotUrl: uploadData.url,
          paymentReference: reference.trim(),
        }),
      });

      const depositData = await depositResponse.json();

      if (!depositResponse.ok || !depositData.success) {
        throw new Error(
          depositData.error || "Unable to submit deposit."
        );
      }

      setMessage(
        "Manual deposit submitted successfully. Your payment is waiting for admin review."
      );

      setManualAmount("");
      setReference("");
      setFile(null);

      const fileInput = document.getElementById(
        "payment-screenshot"
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";

      await loadDeposits();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function formatDate(value: string) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return date.toLocaleString();
  }

  function statusClass(status: string) {
    const value = (status || "pending").toLowerCase();

    if (value === "approved" || value === "credited") return "approved";
    if (value === "rejected" || value === "failed") return "rejected";

    return "pending";
  }

  if (pageLoading) {
    return (
      <main className="deposit-page">
        <div className="deposit-container">
          <p>Loading your wallet...</p>
        </div>
        <style jsx>{styles}</style>
      </main>
    );
  }

  return (
    <main className="deposit-page">
      <div className="deposit-container">
        <header className="topbar">
          <div>
            <div className="brand">
              SCANTY<span>HOST</span>
            </div>
            <p>Wallet and deposits</p>
          </div>

          <Link href="/" className="back-link">
            ← Dashboard
          </Link>
        </header>

        <section className="balance-card">
          <div>
            <span>AVAILABLE WALLET BALANCE</span>
            <h1>GHS {balance.toFixed(2)}</h1>
            <p>Your balance is used when deploying or extending bots.</p>
          </div>
          <div className="wallet-icon">◈</div>
        </section>

        {error && <div className="error-message global-message">{error}</div>}
        {message && <div className="success-message global-message">{message}</div>}

        <section className="panel">
          <div className="section-heading">
            <div>
              <span className="eyebrow">AUTOMATIC PAYMENT</span>
              <h2>Deposit with Berrapay</h2>
              <p>
                Pay securely using the available payment methods on Berrapay.
                Your wallet is credited after payment verification.
              </p>
            </div>
            <span className="available-label">Main payment</span>
          </div>

          <form onSubmit={startBerrapayPayment}>
            <label htmlFor="berrapay-amount">Deposit amount (GHS)</label>
            <input
              id="berrapay-amount"
              type="number"
              min="1"
              max="100000"
              step="0.01"
              placeholder="Enter amount to deposit"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />

            <button type="submit" disabled={berrapayLoading}>
              {berrapayLoading
                ? "Connecting to Berrapay..."
                : "Continue with Berrapay"}
            </button>
          </form>

          <p className="secure-note">
            Your wallet will only be credited after the payment is verified.
            Returning from checkout alone does not confirm payment.
          </p>
        </section>

        <section className="panel">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ALTERNATIVE PAYMENT</span>
              <h2>Manual Mobile Money</h2>
              <p>
                You can still send money manually and submit your payment
                screenshot for administrator approval.
              </p>
            </div>
            <span className="manual-label">Manual</span>
          </div>

          <div className="manual-account">
            <div>
              <small>MOBILE MONEY NUMBER</small>
              <h3>0538573022</h3>
            </div>
            <div>
              <small>ACCOUNT NAME</small>
              <h3>Queenstar Ofori</h3>
            </div>
          </div>

          <div className="notice">
            <strong>Important</strong>
            <p>
              Send the exact amount you enter below to the number above.
              Upload a clear payment screenshot. Your wallet will be credited
              after an administrator approves your deposit.
            </p>
          </div>

          <form onSubmit={handleManualSubmit}>
            <label htmlFor="manual-amount">Amount sent (GHS)</label>
            <input
              id="manual-amount"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="Enter amount sent"
              value={manualAmount}
              onChange={(event) => setManualAmount(event.target.value)}
              required
            />

            <label htmlFor="reference">
              Transaction reference (optional)
            </label>
            <input
              id="reference"
              type="text"
              placeholder="Enter transaction ID or reference"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />

            <label htmlFor="payment-screenshot">Payment screenshot</label>
            <input
              id="payment-screenshot"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) =>
                setFile(event.target.files?.[0] || null)
              }
              required
            />

            <small className="file-help">
              JPG, PNG or WEBP. Maximum file size: 5 MB.
            </small>

            {file && (
              <p className="selected-file">Selected: {file.name}</p>
            )}

            <button type="submit" disabled={loading}>
              {loading ? "Submitting deposit..." : "Submit Manual Deposit"}
            </button>
          </form>
        </section>

        <section className="panel history-panel">
          <div className="section-heading">
            <div>
              <span className="eyebrow">TRANSACTION RECORDS</span>
              <h2>Manual Deposit History</h2>
            </div>

            <button
              type="button"
              className="refresh-button"
              onClick={loadDeposits}
            >
              Refresh
            </button>
          </div>

          {deposits.length === 0 ? (
            <div className="empty-state">
              No manual deposits yet. Your submitted deposits will appear here.
            </div>
          ) : (
            <div className="history-list">
              {deposits.map((deposit, index) => (
                <article
                  className="history-item"
                  key={deposit.id || deposit._id || index}
                >
                  <div>
                    <strong>
                      GHS {Number(deposit.amountGhs || 0).toFixed(2)}
                    </strong>
                    <p>{formatDate(deposit.createdAt)}</p>
                    {deposit.paymentReference && (
                      <small>Reference: {deposit.paymentReference}</small>
                    )}
                  </div>

                  <span className={`status ${statusClass(deposit.status)}`}>
                    {deposit.status || "pending"}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer>
          © {new Date().getFullYear()} SCANTY HOST
        </footer>
      </div>

      <style jsx>{styles}</style>
    </main>
  );
}

const styles = `
  .deposit-page {
    min-height: 100vh;
    background: #080d18;
    color: #f4f6fb;
    padding: 30px 18px 50px;
  }

  .deposit-container {
    max-width: 900px;
    margin: 0 auto;
  }

  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 15px;
    margin-bottom: 28px;
  }

  .brand {
    font-size: 23px;
    font-weight: 900;
    letter-spacing: 1px;
  }

  .brand span {
    color: #36d6a1;
  }

  .topbar p {
    color: #8994a8;
    margin: 5px 0 0;
    font-size: 13px;
  }

  .back-link {
    color: #36d6a1;
    text-decoration: none;
    font-size: 14px;
  }

  .balance-card {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    padding: 27px;
    border: 1px solid #243449;
    border-radius: 17px;
    background: linear-gradient(130deg, #142b36, #101b2c);
    margin-bottom: 22px;
  }

  .balance-card span,
  .eyebrow {
    color: #36d6a1;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 1.2px;
  }

  .balance-card h1 {
    font-size: 35px;
    margin: 10px 0;
  }

  .balance-card p {
    color: #aab5c6;
    font-size: 13px;
    margin: 0;
  }

  .wallet-icon {
    font-size: 42px;
    color: #36d6a1;
  }

  .panel {
    background: #101827;
    border: 1px solid #243044;
    border-radius: 17px;
    padding: 25px;
    margin-bottom: 22px;
  }

  .section-heading {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 15px;
    margin-bottom: 22px;
  }

  .section-heading h2 {
    font-size: 22px;
    margin: 8px 0;
  }

  .section-heading p {
    color: #98a5b8;
    font-size: 13px;
    line-height: 1.6;
    margin: 0;
  }

  .available-label,
  .manual-label {
    flex-shrink: 0;
    color: #36d6a1;
    background: #12372f;
    border-radius: 20px;
    padding: 7px 10px;
    font-size: 10px;
    font-weight: 800;
  }

  .manual-label {
    color: #f4c56a;
    background: #3b3020;
  }

  .manual-account {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    background: #0b1422;
    border: 1px solid #2b3c50;
    border-radius: 13px;
    padding: 17px;
    margin-bottom: 18px;
  }

  .manual-account small {
    color: #8998aa;
    font-size: 10px;
    letter-spacing: 1px;
  }

  .manual-account h3 {
    font-size: 16px;
    margin: 8px 0 0;
    overflow-wrap: anywhere;
  }

  .notice {
    background: #132b2a;
    border: 1px solid #245347;
    border-radius: 11px;
    padding: 15px;
    margin: 18px 0 23px;
  }

  .notice strong {
    color: #55e0b1;
    font-size: 13px;
  }

  .notice p {
    color: #c0d1d0;
    font-size: 12px;
    line-height: 1.7;
    margin: 7px 0 0;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 11px;
  }

  form label {
    color: #dce4ef;
    font-size: 13px;
    font-weight: 700;
    margin-top: 8px;
  }

  form input {
    width: 100%;
    box-sizing: border-box;
    background: #0a1220;
    border: 1px solid #304057;
    color: white;
    border-radius: 9px;
    padding: 14px;
    outline: none;
    font-size: 14px;
  }

  form input:focus {
    border-color: #36d6a1;
  }

  form input[type="file"] {
    padding: 11px;
  }

  .file-help,
  .selected-file,
  .secure-note {
    color: #91a0b4;
    font-size: 11px;
    line-height: 1.6;
  }

  .selected-file {
    overflow-wrap: anywhere;
  }

  form button {
    margin-top: 13px;
    background: #36d6a1;
    color: #071610;
    border: 0;
    border-radius: 9px;
    padding: 15px;
    font-weight: 900;
    font-size: 14px;
    cursor: pointer;
  }

  form button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .secure-note {
    margin: 15px 0 0;
  }

  .global-message {
    margin-bottom: 18px;
  }

  .error-message,
  .success-message {
    padding: 12px;
    border-radius: 9px;
    font-size: 13px;
    line-height: 1.5;
  }

  .error-message {
    color: #ffb5b5;
    background: #351c25;
    border: 1px solid #713340;
  }

  .success-message {
    color: #8af0c8;
    background: #123329;
    border: 1px solid #276b50;
  }

  .refresh-button {
    background: #1a2b3e;
    color: #36d6a1;
    border: 1px solid #344b61;
    padding: 9px 13px;
    border-radius: 8px;
    cursor: pointer;
  }

  .empty-state {
    padding: 28px 12px;
    text-align: center;
    color: #8998aa;
    font-size: 13px;
  }

  .history-list {
    display: flex;
    flex-direction: column;
  }

  .history-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 16px 0;
    border-bottom: 1px solid #273448;
  }

  .history-item:last-child {
    border-bottom: 0;
  }

  .history-item strong {
    font-size: 15px;
  }

  .history-item p {
    color: #8998aa;
    font-size: 11px;
    margin: 6px 0;
  }

  .history-item small {
    color: #8998aa;
    font-size: 11px;
    overflow-wrap: anywhere;
  }

  .status {
    font-size: 11px;
    text-transform: capitalize;
    font-weight: 800;
    padding: 7px 10px;
    border-radius: 20px;
    white-space: nowrap;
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

  footer {
    text-align: center;
    color: #69788d;
    font-size: 12px;
    padding: 15px;
  }

  @media (max-width: 600px) {
    .deposit-page {
      padding: 20px 12px 35px;
    }

    .panel {
      padding: 17px;
    }

    .balance-card {
      padding: 20px;
    }

    .balance-card h1 {
      font-size: 29px;
    }

    .section-heading h2 {
      font-size: 19px;
    }

    .manual-account {
      grid-template-columns: 1fr;
    }
  }
`;
