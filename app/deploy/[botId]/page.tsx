
"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BOTS } from "@/lib/bots";

type MessageType = "error" | "success" | "info";

export default function BotDeploymentPage() {
  const params = useParams<{ botId: string }>();
  const selected = BOTS.find((bot) => bot.id === params.botId);

  const [sessionId, setSessionId] = useState("");
  const [botName, setBotName] = useState("");
  const [showSession, setShowSession] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<MessageType>("info");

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

  const available =
    selected.status === "available" &&
    Boolean(selected.repository);

  function resetForm() {
    setSessionId("");
    setBotName("");
    setShowSession(false);
    setMessage("");
    setMessageType("info");
  }

  async function deployBot() {
    if (!selected) {
      setMessageType("error");
      setMessage("Bot not found.");
      return;
    }

    setMessage("");

    if (selected.status !== "available") {
      setMessageType("error");
      setMessage("This bot is not currently available.");
      return;
    }

    if (!selected.repository) {
      setMessageType("error");
      setMessage(
        "This bot's GitHub deployment repository has not been configured yet."
      );
      return;
    }

    if (!sessionId.trim()) {
      setMessageType("error");
      setMessage("Generate your Session ID and paste it here.");
      return;
    }

    if (!botName.trim()) {
      setMessageType("error");
      setMessage("Enter a name for your bot service.");
      return;
    }

    if (botName.trim().length > 40) {
      setMessageType("error");
      setMessage("Service name must be 40 characters or fewer.");
      return;
    }

    setDeploying(true);
    setMessageType("info");

    try {
      const response = await fetch("/api/deploy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          repo_full_name: selected.repository,
          branch: selected.branch || "main",
          project_name: botName.trim(),
          install_command:
            selected.enzonic?.installCommand ||
            "npm install --no-audit --no-fund",
          build_command: selected.enzonic?.buildCommand,
          start_command:
            selected.enzonic?.startCommand || "npm start",
          output_directory: selected.enzonic?.outputDirectory,
          env_vars: {
  ...(selected.enzonic?.envVars || {}),
  [selected.sessionEnvVar || "SESSION_ID"]: sessionId.trim(),
},
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Deployment failed.");
      }

      setMessageType("success");
      setMessage(
        "Deployment request submitted. Your hosting service is being created."
      );
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error ? error.message : "Deployment failed."
      );
    } finally {
      setDeploying(false);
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
              Connect your WhatsApp session and configure your
              {` ${selected.name}`} hosting service.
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
                : !selected.repository
                  ? "Hosting setup for this bot is not complete yet."
                  : "This bot is currently unavailable."}
            </p>
          </div>
        )}

        <div className="deploy-layout">
          <div className="deploy-main">
            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">01</div>
                <div>
                  <h2>Connect WhatsApp</h2>
                  <p>
                    Generate a session using this bot's pairing website.
                  </p>
                </div>
              </div>

              {selected.pairingUrl ? (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">🔗</div>
                  <div className="deploy-pairing-card-copy">
                    <strong>{selected.name} pairing website</strong>
                    <p>
                      Open the official pairing page in a new tab.
                      This SCANTY HOST page will stay open.
                    </p>
                    <a
                      href={selected.pairingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open {selected.name} pairing website ↗
                    </a>
                    <p className="deploy-pairing-hint">
                      Complete pairing, copy the generated Session ID,
                      then return to this tab.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">🔐</div>
                  <div className="deploy-pairing-card-copy">
                    <strong>Pairing link not configured</strong>
                    <p>
                      A verified pairing website has not been added
                      for this bot yet.
                    </p>
                  </div>
                </div>
              )}

              <label className="deploy-label" htmlFor="session-id">
                WHATSAPP SESSION ID
              </label>

              <div className="deploy-input-wrap deploy-session-wrap">
                <textarea
                  id="session-id"
                  value={sessionId}
                  onChange={(event) => {
                    setSessionId(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Paste your WhatsApp Session ID here"
                  rows={5}
                  autoComplete="off"
                  spellCheck={false}
                  className="deploy-textarea"
                />

                <button
                  type="button"
                  className="deploy-show-session"
                  onClick={() => setShowSession(!showSession)}
                >
                  {showSession ? "Hide" : "Show"}
                </button>

                {showSession && (
                  <div className="deploy-session-preview">
                    {sessionId || "Your Session ID will appear here"}
                  </div>
                )}
              </div>

              <div className="deploy-security-note">
                <span>♢</span>
                <p>
                  Your Session ID is sensitive. Never share it in
                  screenshots or public messages.
                </p>
              </div>
            </section>

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">02</div>
                <div>
                  <h2>Configure your service</h2>
                  <p>
                    Choose a name for your {selected.name} instance.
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
            </section>

            {message && (
              <div className={`deploy-message ${messageType}`}>
                <span className="deploy-message-icon">
                  {messageType === "error" ? "!" : "i"}
                </span>
                <p>{message}</p>
              </div>
            )}

            <div className="deploy-actions">
              <button
                type="button"
                className="deploy-reset-button"
                onClick={resetForm}
                disabled={deploying}
              >
                Reset form
              </button>

              <button
                type="button"
                className="deploy-validate-button"
                onClick={deployBot}
                disabled={deploying || !available}
              >
                {deploying ? "Deploying..." : "Deploy bot"}
                {!deploying && <span>→</span>}
              </button>
            </div>
          </div>

          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>CONFIGURATION SUMMARY</span>
                <span className="deploy-summary-live">LIVE</span>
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
                <strong>{sessionId.trim() ? "Provided" : "Not provided"}</strong>
              </div>
              <div className="deploy-summary-row">
                <span>Pairing</span>
                <strong>
                  {selected.pairingUrl ? "External pairing" : "Not configured"}
                </strong>
              </div>
              <div className="deploy-summary-row">
                <span>Hosting</span>
                <strong>Enzonic</strong>
              </div>

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />
                <div>
                  <strong>Deployment engine</strong>
                  <small>Enzonic</small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                Enzonic creates the isolated service from the configured
                repository after the deployment request is accepted.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">?</div>
              <div>
                <strong>Need help?</strong>
                <p>
                  Open the pairing website in the new tab, connect
                  WhatsApp, copy your Session ID and paste it here.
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
