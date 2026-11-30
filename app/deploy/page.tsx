"use client";

import { useMemo, useState } from "react";
import { BOTS } from "@/lib/bots";

type MessageType = "error" | "success" | "info";

export default function DeployBotPage() {
  const [selectedBot, setSelectedBot] = useState("bwm-xmd");
  const [sessionId, setSessionId] = useState("");
  const [botName, setBotName] = useState("");
  const [showSession, setShowSession] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<MessageType>("info");

  const selected = useMemo(
    () => BOTS.find((bot) => bot.id === selectedBot),
    [selectedBot]
  );

  function changeBot(botId: string) {
    setSelectedBot(botId);
    setSessionId("");
    setBotName("");
    setMessage("");
    setShowSession(false);
  }

  function validateConfiguration() {
    setMessage("");

    if (!selected || selected.status !== "available") {
      setMessageType("error");
      setMessage("This bot is not currently available for deployment.");
      return false;
    }

    if (!selected.repository) {
      setMessageType("error");
      setMessage(
        "This bot does not have a verified deployment repository yet."
      );
      return false;
    }

    if (!sessionId.trim()) {
      setMessageType("error");
      setMessage(
        selected.pairingUrl
          ? "Generate your Session ID using the bot's pairing website and paste it here."
          : "Enter your WhatsApp Session ID."
      );
      return false;
    }

    if (!botName.trim()) {
      setMessageType("error");
      setMessage("Enter a name for your bot service.");
      return false;
    }

    if (botName.trim().length > 40) {
      setMessageType("error");
      setMessage("Your service name must be 40 characters or fewer.");
      return false;
    }

    return true;
  }

  async function deployBot() {
    if (!validateConfiguration() || !selected) {
      return;
    }

    setDeploying(true);
    setMessage("");
    setMessageType("info");

    try {
      const response = await fetch("/api/deploy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          installation_id:
            selected.enzonic?.installationId ||
            process.env.NEXT_PUBLIC_ENZONIC_INSTALLATION_ID,

          repo_full_name: selected.repository,

          branch: selected.branch || "main",

          project_name: botName.trim(),

          install_command:
            selected.enzonic?.installCommand ||
            "npm install --no-audit --no-fund",

          build_command:
            selected.enzonic?.buildCommand,

          start_command:
            selected.enzonic?.startCommand ||
            "npm start",

          output_directory:
            selected.enzonic?.outputDirectory,

          env_vars: {
            ...(selected.enzonic?.envVars || {}),
            SESSION_ID: sessionId.trim(),
          },
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Enzonic deployment failed."
        );
      }

      setMessageType("success");
      setMessage(
        "Deployment request submitted successfully. Your Enzonic service is being created."
      );
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Deployment failed."
      );
    } finally {
      setDeploying(false);
    }
  }

  function resetForm() {
    setSessionId("");
    setBotName("");
    setShowSession(false);
    setMessage("");
    setMessageType("info");
    setDeploying(false);
  }

  return (
    <main className="deploy-page">
      <header className="deploy-header">
        <a href="/" className="deploy-brand">
          <span className="deploy-brand-icon">S</span>

          <span>
            <strong>
              SCANTY <b>HOST</b>
            </strong>

            <small>BOT CONTROL PANEL</small>
          </span>
        </a>

        <div className="deploy-header-right">
          <span className="deploy-header-status">
            <i /> Control panel
          </span>

          <a href="/" className="deploy-back-link">
            ← Dashboard
          </a>
        </div>
      </header>

      <div className="deploy-container">
        <div className="deploy-heading">
          <div>
            <div className="deploy-eyebrow">
              SERVICE MANAGEMENT / DEPLOYMENT
            </div>

            <h1>Deploy a WhatsApp bot</h1>

            <p>
              Select your bot, connect its WhatsApp session and
              configure your isolated hosting service.
            </p>
          </div>

          <div className="deploy-heading-icon">↗</div>
        </div>

        <div className="deploy-layout">
          <div className="deploy-main">
            {/* STEP 01 */}

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">
                  01
                </div>

                <div>
                  <h2>Select a bot</h2>

                  <p>
                    Choose the bot you want to host.
                  </p>
                </div>
              </div>

              <div className="deploy-bot-list">
                {BOTS.map((bot) => {
                  const active =
                    selectedBot === bot.id;

                  const available =
                    bot.status === "available";

                  return (
                    <button
                      type="button"
                      key={bot.id}
                      disabled={!available}
                      onClick={() =>
                        changeBot(bot.id)
                      }
                      className={`deploy-bot-option ${
                        active ? "selected" : ""
                      } ${
                        !available
                          ? "unavailable"
                          : ""
                      }`}
                    >
                      <span className="deploy-bot-icon">
                        {bot.name ===
                        "BWM-XMD"
                          ? "⚡"
                          : bot.name ===
                              "KEITH-MD"
                            ? "🚀"
                            : bot.name ===
                                "CypherX"
                              ? "◈"
                              : bot.name ===
                                  "Toxic-MD"
                                ? "☠"
                                : "🤖"}
                      </span>

                      <span className="deploy-bot-info">
                        <span className="deploy-bot-title">
                          <strong>
                            {bot.name}
                          </strong>

                          <small
                            className={
                              available
                                ? "bot-tag-active"
                                : "bot-tag-soon"
                            }
                          >
                            {available
                              ? "AVAILABLE"
                              : "COMING SOON"}
                          </small>
                        </span>

                        <span className="deploy-bot-description">
                          {bot.description}
                        </span>
                      </span>

                      <span
                        className={`deploy-radio ${
                          active
                            ? "checked"
                            : ""
                        }`}
                      >
                        {active
                          ? "✓"
                          : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* STEP 02 */}

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">
                  02
                </div>

                <div>
                  <h2>Connect WhatsApp</h2>

                  <p>
                    Use the bot's existing
                    pairing system to obtain
                    your Session ID.
                  </p>
                </div>
              </div>

              {selected?.pairingUrl ? (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">
                    🔗
                  </div>

                  <div className="deploy-pairing-card-copy">
                    <strong>
                      Official pairing website
                    </strong>

                    <p>
                      Connect your WhatsApp
                      account using the bot's
                      existing pairing service.
                    </p>

                    <a
                      href={
                        selected.pairingUrl
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open pairing website ↗
                    </a>

                    <p className="deploy-pairing-hint">
                      After pairing, copy your
                      Session ID and paste it
                      below.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">
                    🔐
                  </div>

                  <div className="deploy-pairing-card-copy">
                    <strong>
                      Session ID required
                    </strong>

                    <p>
                      This bot does not have a
                      verified external pairing
                      URL configured yet.
                    </p>
                  </div>
                </div>
              )}

              <label
                className="deploy-label"
                htmlFor="session-id"
              >
                WHATSAPP SESSION ID
              </label>

              <div className="deploy-input-wrap deploy-session-wrap">
                <textarea
                  id="session-id"
                  value={sessionId}
                  onChange={(event) => {
                    setSessionId(
                      event.target.value
                    );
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
                  onClick={() =>
                    setShowSession(
                      !showSession
                    )
                  }
                >
                  {showSession
                    ? "Hide"
                    : "Show"}
                </button>

                {showSession && (
                  <div className="deploy-session-preview">
                    {sessionId ||
                      "Your Session ID will appear here"}
                  </div>
                )}
              </div>

              <div className="deploy-security-note">
                <span>♢</span>

                <p>
                  Your Session ID is sensitive.
                  Never share it in screenshots
                  or public messages.
                </p>
              </div>
            </section>

            {/* STEP 03 */}

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">
                  03
                </div>

                <div>
                  <h2>
                    Configure your service
                  </h2>

                  <p>
                    Choose a name for your
                    isolated bot instance.
                  </p>
                </div>
              </div>

              <label
                className="deploy-label"
                htmlFor="bot-name"
              >
                SERVICE NAME
              </label>

              <input
                id="bot-name"
                type="text"
                value={botName}
                onChange={(event) => {
                  setBotName(
                    event.target.value
                  );
                  setMessage("");
                }}
                placeholder="e.g. My WhatsApp Bot"
                maxLength={40}
                className="deploy-input"
              />

              <div className="deploy-input-footer">
                <span>
                  Use a name you can
                  recognize later.
                </span>

                <span>
                  {botName.length}/40
                </span>
              </div>
            </section>

            {message && (
              <div
                className={`deploy-message ${messageType}`}
              >
                <span className="deploy-message-icon">
                  {messageType ===
                  "error"
                    ? "!"
                    : "i"}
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
                disabled={deploying}
              >
                {deploying
                  ? "Deploying..."
                  : "Deploy bot"}
                {!deploying && (
                  <span>→</span>
                )}
              </button>
            </div>
          </div>

          {/* SIDEBAR */}

          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>
                  CONFIGURATION SUMMARY
                </span>

                <span className="deploy-summary-live">
                  LIVE
                </span>
              </div>

              <div className="deploy-selected-bot">
                <div className="deploy-selected-icon">
                  {selected?.name ===
                  "BWM-XMD"
                    ? "⚡"
                    : selected?.name ===
                        "KEITH-MD"
                      ? "🚀"
                      : "🤖"}
                </div>

                <div>
                  <strong>
                    {selected?.name}
                  </strong>

                  <small>
                    {selected?.branch ||
                      "main"}{" "}
                    branch
                  </small>
                </div>
              </div>

              <div className="deploy-summary-divider" />

              <div className="deploy-summary-row">
                <span>
                  Selected bot
                </span>

                <strong>
                  {selected?.name}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>
                  Service name
                </span>

                <strong>
                  {botName.trim() ||
                    "Not set"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>
                  Session ID
                </span>

                <strong>
                  {sessionId.trim()
                    ? "Provided"
                    : "Not provided"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>
                  Pairing
                </span>

                <strong>
                  {selected?.pairingUrl
                    ? "External pairing"
                    : "Not configured"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>
                  Hosting
                </span>

                <strong>
                  Enzonic
                </strong>
              </div>

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />

                <div>
                  <strong>
                    Deployment engine
                  </strong>

                  <small>
                    Enzonic
                  </small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                After deployment is accepted,
                Enzonic creates the isolated bot
                service from the configured
                repository.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">
                ?
              </div>

              <div>
                <strong>
                  Need help?
                </strong>

                <p>
                  Open the bot's pairing
                  website, connect WhatsApp,
                  copy the Session ID and
                  paste it above.
                </p>
              </div>
            </section>

            <a
              href="/"
              className="deploy-sidebar-link"
            >
              ← Return to your dashboard
            </a>
          </aside>
        </div>

        <footer className="deploy-footer">
          <span>
            © {new Date().getFullYear()}{" "}
            SCANTY HOST
          </span>

          <span>
            WhatsApp Bot Hosting Platform
          </span>
        </footer>
      </div>
    </main>
  );
}
