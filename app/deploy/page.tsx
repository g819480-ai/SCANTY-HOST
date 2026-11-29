
"use client";

import { useMemo, useState } from "react";

const bots = [
  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    version: "Latest",
    description:
      "WhatsApp automation with commands, media tools and utility features.",
    repository: "g819480-ai/Mizuki",
    branch: "master",
    icon: "🤖",
    available: true,
  },
  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    version: "V2",
    description:
      "WhatsApp bot with automation, media and utility commands.",
    repository: "Bwmxmdgo/BWM-XMD-GO-V2",
    branch: "main",
    icon: "⚡",
    available: true,
  },
  {
    id: "keith-md",
    name: "KEITH-MD",
    version: "Latest",
    description: "This bot is not yet available for deployment.",
    repository: "",
    branch: "",
    icon: "🚀",
    available: false,
  },
];

export default function DeployBotPage() {
  const [selectedBot, setSelectedBot] = useState("scanty-md");
  const [sessionId, setSessionId] = useState("");
  const [botName, setBotName] = useState("");
  const [showSession, setShowSession] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success" | "info">("info");

  const selected = useMemo(
    () => bots.find((bot) => bot.id === selectedBot),
    [selectedBot]
  );

  function validateConfiguration() {
    setMessage("");

    if (!selected?.available) {
      setMessageType("error");
      setMessage("Please select a bot that is available.");
      return;
    }

    if (!sessionId.trim()) {
      setMessageType("error");
      setMessage("Your WhatsApp Session ID is required.");
      return;
    }

    if (sessionId.trim().length < 20) {
      setMessageType("error");
      setMessage("The Session ID looks too short. Check it and try again.");
      return;
    }

    if (!botName.trim()) {
      setMessageType("error");
      setMessage("Enter a name for your bot.");
      return;
    }

    if (botName.trim().length > 40) {
      setMessageType("error");
      setMessage("Your bot name must be 40 characters or fewer.");
      return;
    }

    setMessageType("info");
    setMessage(
      "Your configuration has passed the basic checks. Live deployment is not enabled yet because the Northflank deployment connection is still being configured. Your session has not been submitted."
    );
  }

  function resetForm() {
    setSessionId("");
    setBotName("");
    setMessage("");
  }

  return (
    <main className="deploy-page">
      <header className="deploy-header">
        <a href="/" className="deploy-brand">
          <span className="deploy-brand-icon">S</span>
          <span>
            <strong>SCANTY <b>HOST</b></strong>
            <small>BOT CONTROL PANEL</small>
          </span>
        </a>

        <div className="deploy-header-right">
          <span className="deploy-header-status">
            <i />
            Control panel
          </span>
          <a href="/" className="deploy-back-link">← Dashboard</a>
        </div>
      </header>

      <div className="deploy-container">
        <div className="deploy-heading">
          <div>
            <div className="deploy-eyebrow">SERVICE MANAGEMENT / DEPLOYMENT</div>
            <h1>Deploy a WhatsApp bot</h1>
            <p>
              Configure your bot and WhatsApp session before creating
              an isolated hosting service.
            </p>
          </div>
          <div className="deploy-heading-icon">↗</div>
        </div>

        <div className="deploy-layout">
          <div className="deploy-main">
            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">01</div>
                <div>
                  <h2>Select a bot</h2>
                  <p>Choose the bot you want to run on SCANTY HOST.</p>
                </div>
              </div>

              <div className="deploy-bot-list">
                {bots.map((bot) => {
                  const active = selectedBot === bot.id;

                  return (
                    <button
                      type="button"
                      key={bot.id}
                      disabled={!bot.available}
                      onClick={() => {
                        setSelectedBot(bot.id);
                        setMessage("");
                      }}
                      className={`deploy-bot-option ${active ? "selected" : ""} ${!bot.available ? "unavailable" : ""}`}
                    >
                      <span className="deploy-bot-icon">{bot.icon}</span>

                      <span className="deploy-bot-info">
                        <span className="deploy-bot-title">
                          <strong>{bot.name}</strong>
                          <small className={bot.available ? "bot-tag-active" : "bot-tag-soon"}>
                            {bot.available ? "AVAILABLE" : "COMING SOON"}
                          </small>
                        </span>
                        <span className="deploy-bot-description">
                          {bot.description}
                        </span>
                        {bot.repository && (
                          <span className="deploy-repository">
                            {bot.repository} · {bot.branch}
                          </span>
                        )}
                      </span>

                      <span className={`deploy-radio ${active ? "checked" : ""}`}>
                        {active ? "✓" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">02</div>
                <div>
                  <h2>Connect WhatsApp</h2>
                  <p>Provide the session credentials for your WhatsApp account.</p>
                </div>
              </div>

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
                  placeholder="Paste your WhatsApp Session ID"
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
                    {sessionId || "Your session ID will appear here"}
                  </div>
                )}
              </div>

              <div className="deploy-security-note">
                <span>♢</span>
                <p>
                  Your Session ID is sensitive. Keep it private and never
                  share it in screenshots or public messages.
                </p>
              </div>
            </section>

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">03</div>
                <div>
                  <h2>Configure your service</h2>
                  <p>Choose a name to identify this bot in your dashboard.</p>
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
                placeholder="e.g. My WhatsApp Bot"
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
              >
                Reset form
              </button>
              <button
                type="button"
                className="deploy-validate-button"
                onClick={validateConfiguration}
              >
                Validate configuration <span>→</span>
              </button>
            </div>
          </div>

          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>CONFIGURATION SUMMARY</span>
                <span className="deploy-summary-live">PREVIEW</span>
              </div>

              <div className="deploy-selected-bot">
                <div className="deploy-selected-icon">{selected?.icon}</div>
                <div>
                  <strong>{selected?.name}</strong>
                  <small>{selected?.version} release</small>
                </div>
              </div>

              <div className="deploy-summary-divider" />

              <div className="deploy-summary-row">
                <span>Selected bot</span>
                <strong>{selected?.name}</strong>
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
                <span>Hosting model</span>
                <strong>Isolated service</strong>
              </div>

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />
                <div>
                  <strong>Deployment engine</strong>
                  <small>Northflank connection pending</small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                This page currently validates your entries only. It does not
                create a service or send your Session ID to a hosting provider.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">?</div>
              <div>
                <strong>Need help?</strong>
                <p>
                  Make sure you have the correct Session ID for the WhatsApp
                  account you want to connect.
                </p>
              </div>
            </section>

            <a href="/" className="deploy-sidebar-link">
              ← Return to your dashboard
            </a>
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
