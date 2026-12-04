"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BOTS } from "@/lib/bots";

const HOST_PRICE_GHS = 10;
const HOST_DURATION_DAYS = 35;

export default function BotDeploymentPage() {
  const params = useParams<{ botId: string }>();
  const router = useRouter();

  const selected = BOTS.find((bot) => bot.id === params.botId);

  const [botName, setBotName] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [deploying, setDeploying] = useState(false);
  const [message, setMessage] = useState("");

  const available =
    selected?.status === "available" &&
    Boolean(selected.repository);

  if (!selected) {
    return (
      <main className="deploy-page">
        <div className="deploy-container">
          <h1>Bot not found</h1>
          <p>This bot is not available in the marketplace.</p>
          <Link href="/#marketplace">← Back to marketplace</Link>
        </div>
      </main>
    );
  }

  async function deployBot() {
    if (!selected || deploying) return;

    setMessage("");

    if (!available) {
      setMessage("This bot is not currently available.");
      return;
    }

    if (!sessionId.trim()) {
      setMessage("Please enter your WhatsApp Session ID.");
      return;
    }

    if (sessionId.trim().length > 20000) {
      setMessage("The Session ID is too long.");
      return;
    }

    if (!botName.trim()) {
      setMessage("Please enter a name for your bot service.");
      return;
    }

    if (botName.trim().length > 40) {
      setMessage("Service name must be 40 characters or fewer.");
      return;
    }

    setDeploying(true);

    try {
      const response = await fetch("/api/deploy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          bot_id: selected.id,
          project_name: botName.trim(),
          session_id: sessionId.trim(),
          days: HOST_DURATION_DAYS,
        }),
      });

      const data = await response.json();

      // If the server created a deployment record, open its live page
      // even when the provider response needs further status checking.
      if (data.deploymentId) {
        router.push(
          `/deploy/live/${encodeURIComponent(data.deploymentId)}`
        );
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Deployment could not be submitted."
        );
      }

      throw new Error(
        "The deployment was submitted, but no deployment reference was returned. Please contact support before trying again."
      );
    } catch (error) {
      setDeploying(false);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to submit your deployment."
      );
    }
  }

  return (
    <main className="deploy-page">
      <header className="deploy-header">
        <Link href="/" className="deploy-brand">
          <span className="deploy-brand-icon">S</span>

          <span>
            <strong>
              SCANTY <b>HOST</b>
            </strong>
            <small>BOT CONTROL PANEL</small>
          </span>
        </Link>

        <div className="deploy-header-right">
          <span className="deploy-header-status">
            <i /> Control panel
          </span>

          <Link href="/#marketplace" className="deploy-back-link">
            ← Marketplace
          </Link>
        </div>
      </header>

      <div className="deploy-container">
        <div className="deploy-heading">
          <div>
            <div className="deploy-eyebrow">
              SERVICE MANAGEMENT / {selected.name.toUpperCase()}
            </div>

            <h1>Deploy {selected.name}</h1>

            <p>
              Configure your WhatsApp bot and launch your hosting service.
            </p>
          </div>

          <div className="deploy-heading-icon">↗</div>
        </div>

        <section className="deploy-selected-hero">
          <img src={selected.image} alt={`${selected.name} logo`} />

          <div>
            <span>SELECTED BOT</span>
            <h2>{selected.name}</h2>
            <p>{selected.description}</p>
            <small>Developer: {selected.developer}</small>
          </div>

          <Link href="/#marketplace">Change bot</Link>
        </section>

        {!available && (
          <div className="deploy-message error">
            <span className="deploy-message-icon">!</span>
            <p>
              {selected.status === "coming-soon"
                ? `${selected.name} is coming soon. Deployment is not open yet.`
                : "This bot is currently unavailable for deployment."}
            </p>
          </div>
        )}

        <div className="deploy-layout">
          <div className="deploy-main">
            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">01</div>

                <div>
                  <h2>WhatsApp session</h2>
                  <p>
                    Enter the Session ID for the WhatsApp account you want
                    this bot to use.
                  </p>
                </div>
              </div>

              <label className="deploy-label" htmlFor="session-id">
                WHATSAPP SESSION ID
              </label>

              <textarea
                id="session-id"
                value={sessionId}
                onChange={(event) => {
                  setSessionId(event.target.value);
                  setMessage("");
                }}
                placeholder="Paste your WhatsApp Session ID here..."
                rows={5}
                maxLength={20000}
                className="deploy-input"
                style={{
                  resize: "vertical",
                  minHeight: "120px",
                  fontFamily: "monospace",
                }}
              />

              <div className="deploy-input-footer">
                <span>
                  Your session will be passed securely to the deployment
                  environment.
                </span>
                <span>{sessionId.length} characters</span>
              </div>

              <div className="deploy-security-note">
                <span>♢</span>
                <p>
                  Make sure the Session ID belongs to the WhatsApp account
                  you intend to connect. Never share your session with
                  anyone you do not trust.
                </p>
              </div>
            </section>

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">02</div>

                <div>
                  <h2>Configure your service</h2>
                  <p>
                    Choose a name for your {selected.name} hosting service.
                  </p>
                </div>
              </div>

              <label className="deploy-label" htmlFor="bot-name">
                SERVICE NAME
              </label>

              <input
                id="bot-name"
                type="text"
                value={botName}
                onChange={(event) => {
                  setBotName(event.target.value);
                  setMessage("");
                }}
                placeholder={`My ${selected.name} Bot`}
                maxLength={40}
                className="deploy-input"
              />

              <div className="deploy-input-footer">
                <span>Use a name you can recognize later.</span>
                <span>{botName.length}/40</span>
              </div>

              <div className="deploy-hosting-summary">
                <div className="deploy-summary-row">
                  <span>Hosting duration</span>
                  <strong>{HOST_DURATION_DAYS} days</strong>
                </div>

                <div className="deploy-summary-row">
                  <span>SCANTY HOST price</span>
                  <strong>GHS {HOST_PRICE_GHS.toFixed(2)}</strong>
                </div>
              </div>
            </section>

            {message && (
              <div className="deploy-message error">
                <span className="deploy-message-icon">!</span>
                <p>{message}</p>
              </div>
            )}

            <div className="deploy-actions">
              <Link
                href="/#marketplace"
                className="deploy-reset-button"
              >
                Cancel
              </Link>

              <button
                type="button"
                className="deploy-validate-button"
                onClick={deployBot}
                disabled={!available || deploying}
              >
                {deploying ? "Starting deployment..." : "Deploy bot"}
                {!deploying && <span>→</span>}
              </button>
            </div>
          </div>

          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>CONFIGURATION SUMMARY</span>
                <span className="deploy-summary-live">READY</span>
              </div>

              <div className="deploy-selected-bot">
                <div className="deploy-selected-icon">
                  <img src={selected.image} alt={selected.name} />
                </div>

                <div>
                  <strong>{selected.name}</strong>
                  <small>{selected.branch || "main"} branch</small>
                </div>
              </div>

              <div className="deploy-summary-divider" />

              <div className="deploy-summary-row">
                <span>Selected bot</span>
                <strong>{selected.name}</strong>
              </div>

              <div className="deploy-summary-row">
                <span>Service name</span>
                <strong>{botName.trim() || "Not set"}</strong>
              </div>

              <div className="deploy-summary-row">
                <span>Session ID</span>
                <strong>{sessionId.trim() ? "Added" : "Not added"}</strong>
              </div>

              <div className="deploy-summary-row">
                <span>Duration</span>
                <strong>{HOST_DURATION_DAYS} days</strong>
              </div>

              <div className="deploy-summary-row">
                <span>Price</span>
                <strong>GHS {HOST_PRICE_GHS.toFixed(2)}</strong>
              </div>

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />

                <div>
                  <strong>Deployment engine</strong>
                  <small>SCANTY HOST</small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                Your deployment will be monitored automatically. You can
                manage your bot from My Bots after deployment.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">?</div>

              <div>
                <strong>Need help?</strong>
                <p>
                  Contact SCANTY HOST support if you have a problem with
                  your Session ID or deployment.
                </p>
              </div>
            </section>

            <Link href="/#marketplace" className="deploy-sidebar-link">
              ← Return to marketplace
            </Link>
          </aside>
        </div>

        <footer className="deploy-footer">
          <span>© {new Date().getFullYear()} SCANTY HOST</span>
          <span>WhatsApp Bot Hosting Platform</span>
        </footer>
      </div>
    </main>
  );
}
