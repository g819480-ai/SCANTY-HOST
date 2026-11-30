
"use client";

import { useEffect, useMemo, useState } from "react";

const BWM_PAIR_URL = "https://pro.bwmxmd.co.ke/pair";

const bots = [
  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    version: "Latest",
    description:
      "WhatsApp automation with commands, media tools and utility features.",
    icon: "🤖",
    available: true,
  },
  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    version: "V2",
    description:
      "WhatsApp bot with automation, media and utility commands.",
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

type MessageType = "error" | "success" | "info";

export default function DeployBotPage() {
  const [selectedBot, setSelectedBot] = useState("scanty-md");

  const [phoneNumber, setPhoneNumber] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [botName, setBotName] = useState("");

  const [showSession, setShowSession] = useState(false);
  const [qrImage, setQrImage] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [connectionStatus, setConnectionStatus] =
    useState("Not connected");

  const [connecting, setConnecting] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<MessageType>("info");

  const selected = useMemo(
    () => bots.find((bot) => bot.id === selectedBot),
    [selectedBot]
  );

  // Create one WhatsApp session and reuse it for QR or pairing.
  async function startWhatsAppConnection(): Promise<string | null> {
    if (sessionId) return sessionId;

    setConnecting(true);
    setMessage("");
    setQrImage("");
    setPairingCode("");
    setConnectionStatus("Starting WhatsApp connection");

    try {
      const response = await fetch("/api/whatsapp/session", {
        method: "POST",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not start WhatsApp session"
        );
      }

      if (!data.sessionId) {
        throw new Error("The server did not return a Session ID.");
      }

      setSessionId(data.sessionId);
      setConnectionStatus(data.status || "Starting");
      setMessageType("info");
      setMessage(
        "WhatsApp session created. Waiting for QR code or pairing."
      );

      return data.sessionId;
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "WhatsApp connection failed"
      );
      setConnecting(false);
      return null;
    }
  }

  // Generate a genuine WhatsApp pairing code.
  async function generatePairingCode() {
    if (!phoneNumber.trim()) {
      setMessageType("error");
      setMessage("Enter your WhatsApp number with country code.");
      return;
    }

    setConnecting(true);
    setMessage("");

    try {
      let activeSessionId = sessionId;

      if (!activeSessionId) {
        activeSessionId =
          (await startWhatsAppConnection()) || "";
      }

      if (!activeSessionId) {
        throw new Error("Could not create WhatsApp session.");
      }

      const response = await fetch(
        `/api/whatsapp/session/${encodeURIComponent(
          activeSessionId
        )}/pairing-code`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            phoneNumber: phoneNumber.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not generate pairing code"
        );
      }

      setPairingCode(data.pairingCode || "");
      setConnectionStatus("Waiting for WhatsApp confirmation");
      setMessageType("success");
      setMessage(
        "Open WhatsApp Linked Devices and enter the pairing code."
      );
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Pairing code generation failed"
      );
    } finally {
      setConnecting(false);
    }
  }

  // Poll the existing session for its QR, pairing code and status.
  useEffect(() => {
    if (!sessionId || selectedBot !== "scanty-md") return;

    let active = true;

    async function checkWhatsAppStatus() {
      try {
        const response = await fetch(
          `/api/whatsapp/session/${encodeURIComponent(sessionId)}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (!active || !response.ok) return;

        if (data.status) {
          setConnectionStatus(data.status);
        }

        if (data.qr) {
          setQrImage(data.qr);
          setConnecting(false);
        }

        if (data.pairingCode) {
          setPairingCode(data.pairingCode);
        }

        const status = String(data.status || "").toLowerCase();

        if (status === "open" || status === "connected") {
          setConnecting(false);
          setMessageType("success");
          setMessage("WhatsApp connected successfully.");
        }

        if (status === "error") {
          setConnecting(false);
          setMessageType("error");
          setMessage(
            "WhatsApp reported a connection error. Check the service logs."
          );
        }
      } catch {
        // Keep polling while the WhatsApp service initializes.
      }
    }

    checkWhatsAppStatus();

    const timer = window.setInterval(
      checkWhatsAppStatus,
      2500
    );

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [sessionId, selectedBot]);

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
          ? "Generate your BWM-XMD Session ID using its official pairing website."
          : "Connect WhatsApp first to generate your Session ID."
      );
      return;
    }

    if (sessionId.trim().length < 20) {
      setMessageType("error");
      setMessage(
        "The Session ID looks too short. Check it and try again."
      );
      return;
    }

    if (!botName.trim()) {
      setMessageType("error");
      setMessage("Enter a name for your bot.");
      return;
    }

    if (botName.trim().length > 40) {
      setMessageType("error");
      setMessage(
        "Your bot name must be 40 characters or fewer."
      );
      return;
    }

    setMessageType("success");
    setMessage(
      "Your configuration passed the basic checks. The live deployment workflow is not connected yet."
    );
  }

  function resetForm() {
    setSessionId("");
    setBotName("");
    setPhoneNumber("");
    setQrImage("");
    setPairingCode("");
    setConnectionStatus("Not connected");
    setConnecting(false);
    setShowSession(false);
    setMessage("");
  }

  function changeBot(botId: string) {
    setSelectedBot(botId);
    setSessionId("");
    setQrImage("");
    setPairingCode("");
    setPhoneNumber("");
    setConnectionStatus("Not connected");
    setConnecting(false);
    setMessage("");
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
              Select your bot, connect WhatsApp and configure your
              hosting service.
            </p>
          </div>
          <div className="deploy-heading-icon">↗</div>
        </div>

        <div className="deploy-layout">
          <div className="deploy-main">
            {/* STEP 01: SELECT BOT */}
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
                      onClick={() => changeBot(bot.id)}
                      className={`deploy-bot-option ${
                        active ? "selected" : ""
                      } ${
                        !bot.available ? "unavailable" : ""
                      }`}
                    >
                      <span className="deploy-bot-icon">
                        {bot.icon}
                      </span>

                      <span className="deploy-bot-info">
                        <span className="deploy-bot-title">
                          <strong>{bot.name}</strong>
                          <small
                            className={
                              bot.available
                                ? "bot-tag-active"
                                : "bot-tag-soon"
                            }
                          >
                            {bot.available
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
                          active ? "checked" : ""
                        }`}
                      >
                        {active ? "✓" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* STEP 02: WHATSAPP CONNECTION */}
            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">02</div>
                <div>
                  <h2>Connect WhatsApp</h2>
                  <p>
                    {selectedBot === "bwm-xmd"
                      ? "Generate your BWM-XMD session using its existing pairing website."
                      : "Connect using a genuine QR code or phone-number pairing."}
                  </p>
                </div>
              </div>

              {selectedBot === "bwm-xmd" ? (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">
                    ⚡
                  </div>
                  <div className="deploy-pairing-card-copy">
                    <strong>BWM-XMD Session Generator</strong>
                    <p>
                      Open the official BWM-XMD pairing website,
                      connect your WhatsApp account and copy the
                      generated Session ID.
                    </p>
                    <a
                      href={BWM_PAIR_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Get BWM-XMD Session ID ↗
                    </a>
                    <p className="deploy-pairing-hint">
                      Return here after generating your Session ID
                      and paste it below.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p
                    style={{
                      color: "#8997ad",
                      fontSize: 12,
                      marginBottom: 16,
                    }}
                  >
                    Both connection methods use the same WhatsApp
                    session.
                  </p>

                  {/* QR CODE */}
                  <div className="deploy-pairing-card">
                    <div className="deploy-pairing-card-icon">
                      ▦
                    </div>
                    <div className="deploy-pairing-card-copy">
                      <strong>Live WhatsApp QR Code</strong>
                      <p>
                        Scan using WhatsApp Linked Devices.
                      </p>

                      {qrImage ? (
                        <img
                          src={qrImage}
                          alt="WhatsApp connection QR code"
                          style={{
                            display: "block",
                            width: 260,
                            maxWidth: "100%",
                            height: "auto",
                            padding: 12,
                            marginTop: 12,
                            background: "#ffffff",
                            borderRadius: 12,
                          }}
                        />
                      ) : (
                        <p>{connectionStatus}</p>
                      )}

                      <button
                        type="button"
                        className="deploy-validate-button"
                        onClick={startWhatsAppConnection}
                        disabled={
                          connecting || Boolean(sessionId)
                        }
                      >
                        {sessionId
                          ? "Session Active"
                          : connecting
                            ? "Starting..."
                            : "Generate QR Code"}
                      </button>
                    </div>
                  </div>

                  {/* PHONE NUMBER PAIRING */}
                  <div className="deploy-pairing-card">
                    <div className="deploy-pairing-card-icon">
                      📱
                    </div>
                    <div className="deploy-pairing-card-copy">
                      <strong>
                        Connect using phone number
                      </strong>
                      <p>
                        Enter your WhatsApp number with country
                        code. Example: 233XXXXXXXXX
                      </p>

                      <input
                        className="deploy-input"
                        type="tel"
                        value={phoneNumber}
                        onChange={(event) =>
                          setPhoneNumber(event.target.value)
                        }
                        placeholder="233XXXXXXXXX"
                        autoComplete="tel"
                      />

                      <button
                        type="button"
                        className="deploy-validate-button"
                        onClick={generatePairingCode}
                        disabled={
                          connecting || !phoneNumber.trim()
                        }
                      >
                        {connecting
                          ? "Generating..."
                          : "Generate Pairing Code"}
                      </button>

                      {pairingCode && (
                        <div
                          style={{
                            marginTop: 18,
                            padding: 15,
                            borderRadius: 10,
                            background: "#080f1c",
                            border: "1px solid #34476a",
                            textAlign: "center",
                          }}
                        >
                          <small>
                            YOUR WHATSAPP PAIRING CODE
                          </small>
                          <h2
                            style={{
                              letterSpacing: 5,
                              margin: "12px 0",
                            }}
                          >
                            {pairingCode}
                          </h2>
                        </div>
                      )}

                      <p>
                        Connection status: {connectionStatus}
                      </p>
                    </div>
                  </div>
                </>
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
                    setSessionId(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Your generated WhatsApp Session ID will appear here"
                  rows={5}
                  autoComplete="off"
                  spellCheck={false}
                  className="deploy-textarea"
                />

                <button
                  type="button"
                  className="deploy-show-session"
                  onClick={() =>
                    setShowSession(!showSession)
                  }
                >
                  {showSession ? "Hide" : "Show"}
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
                  Your Session ID is sensitive. Never share it in
                  screenshots or public messages.
                </p>
              </div>

              {selectedBot === "scanty-md" && (
                <p
                  style={{
                    color: "#8997ad",
                    fontSize: 10,
                    marginTop: 12,
                  }}
                >
                  WhatsApp status:{" "}
                  <strong>{connectionStatus}</strong>
                </p>
              )}
            </section>

            {/* STEP 03: SERVICE CONFIGURATION */}
            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">03</div>
                <div>
                  <h2>Configure your service</h2>
                  <p>
                    Choose a name for your bot instance.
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
                  setBotName(event.target.value);
                  setMessage("");
                }}
                placeholder="e.g. My WhatsApp Bot"
                maxLength={40}
                className="deploy-input"
              />

              <div className="deploy-input-footer">
                <span>
                  Use a name you can recognize later.
                </span>
                <span>{botName.length}/40</span>
              </div>
            </section>

            {message && (
              <div
                className={`deploy-message ${messageType}`}
              >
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

          {/* SIDEBAR */}
          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>CONFIGURATION SUMMARY</span>
                <span className="deploy-summary-live">
                  PREVIEW
                </span>
              </div>

              <div className="deploy-selected-bot">
                <div className="deploy-selected-icon">
                  {selected?.icon}
                </div>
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
                <strong>
                  {botName.trim() || "Not set"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>Session ID</span>
                <strong>
                  {sessionId.trim()
                    ? "Generated / Provided"
                    : "Not provided"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>Connection</span>
                <strong>
                  {selectedBot === "bwm-xmd"
                    ? "BWM-XMD Pairing"
                    : "QR + Pairing Code"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>WhatsApp status</span>
                <strong>{connectionStatus}</strong>
              </div>

              <div className="deploy-summary-row">
                <span>Hosting model</span>
                <strong>Isolated service</strong>
              </div>

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />
                <div>
                  <strong>Deployment engine</strong>
                  <small>
                    Northflank deployment integration pending
                  </small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                WhatsApp connection is being integrated. Actual
                bot deployment still needs to be connected to
                the hosting engine.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">?</div>
              <div>
                <strong>Need help?</strong>
                <p>
                  Connect WhatsApp first, then use your generated
                  Session ID when configuring your bot.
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
            © {new Date().getFullYear()} SCANTY HOST
          </span>
          <span>WhatsApp Bot Hosting Platform</span>
        </footer>
      </div>
    </main>
  );
}
