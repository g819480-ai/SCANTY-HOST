
"use client";

import { useMemo, useState } from "react";

const BWM_PAIR_URL = "https://pro.bwmxmd.co.ke/pair";

const bots = [
  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    version: "Latest",
    description: "WhatsApp automation with commands, media tools and utility features.",
    icon: "🤖",
    available: true,
  },
  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    version: "V2",
    description: "WhatsApp bot with automation, media and utility commands.",
    icon: "⚡",
    available: true,
  },
  {
    id: "keith-md",
    name: "KEITH-MD",
    version: "Latest",
    description: "This bot is not yet available for deployment.",
    icon: "🚀",
    available: false,
  },
];

export default function DeployBotPage() {
  const [selectedBot, setSelectedBot] = useState("scanty-md");
  const [connectionMethod, setConnectionMethod] = useState<"qr" | "pairing">("qr");
  const [phoneNumber, setPhoneNumber] = useState("");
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
      setMessage("Please select an available bot.");
      return;
    }

    if (!sessionId.trim()) {
      setMessageType("error");
      setMessage(
        selectedBot === "bwm-xmd"
          ? "Generate your BWM-XMD Session ID using its official pairing website, then paste it here."
          : "Connect WhatsApp and provide your Session ID."
      );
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
      "Your details passed the basic checks. Live deployment is not enabled yet. Your Session ID has not been submitted or stored."
    );
  }

  function resetForm() {
    setSessionId("");
    setBotName("");
    setPhoneNumber("");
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
            <i /> Control panel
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
              Select your bot, connect WhatsApp and configure your hosting service.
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
                  <p>Choose the bot you want to host.</p>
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
                        setSessionId("");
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
                  <p>
                    {selectedBot === "bwm-xmd"
                      ? "Generate your BWM-XMD session using its existing pairing website."
                      : "Choose QR code or phone-number pairing."}
                  </p>
                </div>
              </div>

              {selectedBot === "bwm-xmd" ? (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">⚡</div>
                  <div className="deploy-pairing-card-copy">
                    <strong>BWM-XMD Session Generator</strong>
                    <p>
                      Open the official BWM-XMD pairing website, connect your
                      WhatsApp account and copy the generated Session ID.
                    </p>
                    <a
                      href={BWM_PAIR_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Get BWM-XMD Session ID ↗
                    </a>
                    <p className="deploy-pairing-hint">
                      Return here after generating your Session ID and paste it below.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="deploy-connection-options">
                    <button
                      type="button"
                      className={`deploy-connection-option ${connectionMethod === "qr" ? "selected" : ""}`}
                      onClick={() => {
                        setConnectionMethod("qr");
                        setMessage("");
                      }}
                    >
                      <span>▦</span>
                      <strong>QR Code</strong>
                      <small>Scan with WhatsApp</small>
                    </button>

                    <button
                      type="button"
                      className={`deploy-connection-option ${connectionMethod === "pairing" ? "selected" : ""}`}
                      onClick={() => {
                        setConnectionMethod("pairing");
                        setMessage("");
                      }}
                    >
                      <span>📱</span>
                      <strong>Pairing Code</strong>
                      <small>Use your phone number</small>
                    </button>
                  </div>

                  <div className="deploy-pairing-card">
                    {connectionMethod === "qr" ? (
                      <>
                        <div className="deploy-pairing-card-icon">▦</div>
                        <div className="deploy-pairing-card-copy">
                          <strong>Connect using QR code</strong>
                          <p>
                            The live QR connection will appear here once the
                            SCANTY MD WhatsApp connection service is connected.
                          </p>
                          <small>QR generation is not active yet.</small>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="deploy-pairing-card-icon">📱</div>
                        <div className="deploy-pairing-card-copy">
                          <strong>Connect using phone number</strong>
                          <p>
                            Enter your WhatsApp number with country code.
                            The live pairing service will generate your code.
                          </p>
                          <input
                            className="deploy-input"
                            type="tel"
                            value={phoneNumber}
                            onChange={(event) => setPhoneNumber(event.target.value)}
                            placeholder="Example: 233XXXXXXXXX"
                            autoComplete="tel"
                          />
                          <small>Pairing-code generation is not active yet.</small>
                        </div>
                      </>
                    )}
                  </div>
                </>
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
                  Your Session ID is sensitive. Never share it in screenshots
                  or public messages.
                </p>
              </div>
            </section>

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">03</div>
                <div>
                  <h2>Configure your service</h2>
                  <p>Choose a name for your bot instance.</p>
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
                <span>Connection</span>
                <strong>
                  {selectedBot === "bwm-xmd"
                    ? "BWM-XMD Pairing"
                    : connectionMethod === "qr"
                      ? "QR Code"
                      : "Pairing Code"}
                </strong>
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
                This page does not yet create a service or submit credentials.
                Live connection and deployment services are still being built.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">?</div>
              <div>
                <strong>Need help?</strong>
                <p>
                  Generate a session using the selected bot's supported
                  connection method, then paste it above.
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
