"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BOTS } from "@/lib/bots";
type MessageType = "error" | "success" | "info";
type DeploymentStatus =
  | "provisioning"
  | "building"
  | "ready"
  | "failed"
  | "attention_required"
  | "deployment_unknown"
  | "unknown";
const HOST_PRICE_GHS = 10;
const HOST_DURATION_DAYS = 35;
export default function BotDeploymentPage() {
  const params = useParams<{ botId: string }>();
  const selected = BOTS.find((bot) => bot.id === params.botId);
  const [botName, setBotName] = useState("");
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<MessageType>("info");
  const [deploymentId, setDeploymentId] = useState("");
  const [deploymentStatus, setDeploymentStatus] =
    useState<DeploymentStatus>("unknown");
  const [deploymentProviderStatus, setDeploymentProviderStatus] =
    useState("");
  const [deploymentUrl, setDeploymentUrl] = useState("");
  const available =
    selected?.status === "available" &&
    Boolean(selected.repository);
  useEffect(() => {
    if (!deploymentId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function pollDeployment() {
      try {
        const response = await fetch(
          `/api/deploy/status?deploymentId=${encodeURIComponent(
            deploymentId
          )}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok || !data.success) {
          timer = setTimeout(pollDeployment, 5000);
          return;
        }
        const status = String(
          data.status || "building"
        ).toLowerCase() as DeploymentStatus;
        setDeploymentStatus(status);
        setDeploymentProviderStatus(
          data.providerStatus || ""
        );
        if (data.url) {
          setDeploymentUrl(data.url);
        }
        if (status === "ready") {
          setDeploying(false);
          setMessageType("success");
          setMessage("Your bot is now live and ready.");
          return;
        }
        if (
          status === "failed" ||
          status === "attention_required" ||
          status === "deployment_unknown"
        ) {
          setDeploying(false);
          setMessageType("error");
          setMessage(
            status === "failed"
              ? "The deployment could not be completed. Check your deployment logs."
              : "The deployment needs checking. Please check its status before submitting another deployment."
          );
          return;
        }
        timer = setTimeout(pollDeployment, 3000);
      } catch {
        if (!cancelled) {
          timer = setTimeout(pollDeployment, 5000);
        }
      }
    }
    pollDeployment();
    return () => {
      cancelled = true;
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [deploymentId]);
  if (!selected) {
    return (
      <main className="deploy-page">
        <div className="deploy-container">
          <h1>Bot not found</h1>
          <p>
            This bot is not available in the marketplace.
          </p>
          <Link href="/#marketplace">
            ← Back to marketplace
          </Link>
        </div>
      </main>
    );
  }
  function resetForm() {
    if (deploying) return;
    setBotName("");
    setWhatsappConnected(false);
    setDeploymentId("");
    setDeploymentStatus("unknown");
    setDeploymentProviderStatus("");
    setDeploymentUrl("");
    setMessage("");
    setMessageType("info");
  }
  function connectWhatsApp() {
    setMessageType("info");
    setMessage(
      "Connect WhatsApp through the SCANTY HOST connection window."
    );
  }
  async function deployBot() {
    if (!selected) return;
    setMessage("");
    if (!available) {
      setMessageType("error");
      setMessage("This bot is not currently available.");
      return;
    }
    if (!whatsappConnected) {
      setMessageType("error");
      setMessage(
        "Connect your WhatsApp account before deploying."
      );
      return;
    }
    if (!botName.trim()) {
      setMessageType("error");
      setMessage("Enter a name for your bot service.");
      return;
    }
    if (botName.trim().length > 40) {
      setMessageType("error");
      setMessage(
        "Service name must be 40 characters or fewer."
      );
      return;
    }
    setDeploying(true);
    setMessageType("info");
    setDeploymentStatus("provisioning");
    setDeploymentProviderStatus("");
    setDeploymentUrl("");
    setDeploymentId("");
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
          whatsapp_connected: whatsappConnected,
          days: HOST_DURATION_DAYS,
        }),
      });
      const data = await response.json();
      if (data.deploymentId) {
        setDeploymentId(data.deploymentId);
      }
      if (!response.ok || !data.success) {
        if (data.deploymentId) {
          setDeploymentStatus(
            data.status || "attention_required"
          );
          setDeploying(true);
          setMessageType("info");
          setMessage(
            data.error ||
              "Your deployment request needs checking. Do not submit it again until its status is confirmed."
          );
          return;
        }
        throw new Error(
          data.error ||
            "Deployment could not be submitted."
        );
      }
      setDeploymentStatus(
        String(
          data.status || "provisioning"
        ).toLowerCase() as DeploymentStatus
      );
      setMessageType("info");
      setMessage(
        "Your deployment has been submitted. SCANTY HOST is monitoring its progress."
      );
    } catch (error) {
      setDeploying(false);
      setDeploymentStatus("unknown");
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Deployment could not be submitted."
      );
    }
  }
  function deploymentStatusLabel() {
    switch (deploymentStatus) {
      case "provisioning":
        return "PROVISIONING";
      case "building":
        return "BUILDING";
      case "ready":
        return "LIVE";
      case "failed":
        return "FAILED";
      case "attention_required":
        return "NEEDS CHECK";
      case "deployment_unknown":
        return "CHECKING";
      default:
        return "DEPLOYING";
    }
  }
  return (
    <main className="deploy-page">
      <header className="deploy-header">
        <Link href="/" className="deploy-brand">
          <span className="deploy-brand-icon">
            S
          </span>
          <span>
            <strong>
              SCANTY <b>HOST</b>
            </strong>
            <small>
              BOT CONTROL PANEL
            </small>
          </span>
        </Link>
        <div className="deploy-header-right">
          <span className="deploy-header-status">
            <i /> Control panel
          </span>
          <Link
            href="/#marketplace"
            className="deploy-back-link"
          >
            ← Marketplace
          </Link>
        </div>
      </header>
      <div className="deploy-container">
        <div className="deploy-heading">
          <div>
            <div className="deploy-eyebrow">
              SERVICE MANAGEMENT /{" "}
              {selected.name.toUpperCase()}
            </div>
            <h1>
              Deploy {selected.name}
            </h1>
            <p>
              Connect your WhatsApp account and configure your{" "}
              {selected.name} hosting service.
            </p>
          </div>
          <div className="deploy-heading-icon">
            ↗
          </div>
        </div>
        <section className="deploy-selected-hero">
          <img
            src={selected.image}
            alt={`${selected.name} logo`}
          />
          <div>
            <span>SELECTED BOT</span>
            <h2>
              {selected.name}
            </h2>
            <p>
              {selected.description}
            </p>
            <small>
              Developer: {selected.developer}
            </small>
          </div>
          <Link href="/#marketplace">
            Change bot
          </Link>
        </section>
        {!available && (
          <div className="deploy-message error">
            <span className="deploy-message-icon">
              !
            </span>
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
                <div className="deploy-step-number">
                  01
                </div>
                <div>
                  <h2>
                    Connect WhatsApp
                  </h2>
                  <p>
                    Connect your WhatsApp account directly
                    through SCANTY HOST.
                  </p>
                </div>
              </div>
              <div className="deploy-pairing-card">
                <div className="deploy-pairing-card-icon">
                  {whatsappConnected ? "✓" : "📱"}
                </div>
                <div className="deploy-pairing-card-copy">
                  <strong>
                    {whatsappConnected
                      ? "WhatsApp connected"
                      : "Connect your WhatsApp account"}
                  </strong>
                  <p>
                    {whatsappConnected
                      ? "Your WhatsApp session is connected and ready for deployment."
                      : "Connect your WhatsApp account using the SCANTY HOST connection window."}
                  </p>
                  {!whatsappConnected && (
                    <button
                      type="button"
                      className="deploy-validate-button"
                      onClick={connectWhatsApp}
                    >
                      Connect WhatsApp →
                    </button>
                  )}
                  {whatsappConnected && (
                    <p className="deploy-pairing-hint">
                      WhatsApp is connected and ready.
                    </p>
                  )}
                </div>
              </div>
              <div className="deploy-security-note">
                <span>♢</span>
                <p>
                  Your WhatsApp session is handled by
                  SCANTY HOST. You do not need to copy
                  or paste a Session ID.
                </p>
              </div>
            </section>
            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">
                  02
                </div>
                <div>
                  <h2>
                    Configure your service
                  </h2>
                  <p>
                    Choose a name for your{" "}
                    {selected.name} instance.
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
                placeholder={`My ${selected.name} Bot`}
                maxLength={40}
                className="deploy-input"
              />
              <div className="deploy-input-footer">
                <span>
                  Use a name you can recognize later.
                </span>
                <span>
                  {botName.length}/40
                </span>
              </div>
              <div className="deploy-hosting-summary">
                <div className="deploy-summary-row">
                  <span>
                    Hosting duration
                  </span>
                  <strong>
                    {HOST_DURATION_DAYS} days
                  </strong>
                </div>
                <div className="deploy-summary-row">
                  <span>
                    SCANTY HOST price
                  </span>
                  <strong>
                    GHS {HOST_PRICE_GHS.toFixed(2)}
                  </strong>
                </div>
              </div>
            </section>
            {deploymentId && (
              <section className="deploy-panel">
                <div className="deploy-panel-heading">
                  <div className="deploy-step-number">
                    03
                  </div>
                  <div>
                    <h2>
                      Live deployment
                    </h2>
                    <p>
                      SCANTY HOST is monitoring your
                      deployment progress.
                    </p>
                  </div>
                </div>
                <div className="deploy-progress">
                  <div className="deploy-progress-status">
                    <span className="deploy-status-dot" />
                    <strong>
                      {deploymentStatusLabel()}
                    </strong>
                    {deploymentProviderStatus && (
                      <span>
                        {deploymentProviderStatus}
                      </span>
                    )}
                  </div>
                  <div className="deploy-progress-steps">
                    <div
                      className={
                        deploymentStatus !== "unknown"
                          ? "active"
                          : ""
                      }
                    >
                      <span>1</span>
                      <strong>
                        Provisioning
                      </strong>
                    </div>
                    <div
                      className={
                        deploymentStatus === "building" ||
                        deploymentStatus === "ready"
                          ? "active"
                          : ""
                      }
                    >
                      <span>2</span>
                      <strong>
                        Building
                      </strong>
                    </div>
                    <div
                      className={
                        deploymentStatus === "ready"
                          ? "active"
                          : ""
                      }
                    >
                      <span>3</span>
                      <strong>
                        Live
                      </strong>
                    </div>
                  </div>
                  {deploying && (
                    <p
                      style={{
                        marginTop: "16px",
                        marginBottom: 0,
                      }}
                    >
                      Your deployment is being processed.
                      This page checks its status every few
                      seconds.
                    </p>
                  )}
                  {deploymentStatus === "ready" &&
                    deploymentUrl && (
                      <a
                        href={deploymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="deploy-live-link"
                      >
                        Open live deployment ↗
                      </a>
                    )}
                  {(deploymentStatus === "attention_required" ||
                    deploymentStatus ===
                      "deployment_unknown") && (
                    <p style={{ marginTop: "16px" }}>
                      Check the deployment before trying
                      again to avoid creating a duplicate
                      service.
                    </p>
                  )}
                </div>
              </section>
            )}
            {message && (
              <div
                className={`deploy-message ${messageType}`}
              >
                <span className="deploy-message-icon">
                  {messageType === "error"
                    ? "!"
                    : messageType === "success"
                      ? "✓"
                      : "i"}
                </span>
                <p>
                  {message}
                </p>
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
                disabled={!available || deploying}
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
          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>
                  CONFIGURATION SUMMARY
                </span>
                <span className="deploy-summary-live">
                  {deploymentStatus === "ready"
                    ? "LIVE"
                    : "READY"}
                </span>
              </div>
              <div className="deploy-selected-bot">
                <div className="deploy-selected-icon">
                  <img
                    src={selected.image}
                    alt={selected.name}
                  />
                </div>
                <div>
                  <strong>
                    {selected.name}
                  </strong>
                  <small>
                    {selected.branch || "main"} branch
                  </small>
                </div>
              </div>
              <div className="deploy-summary-divider" />
              <div className="deploy-summary-row">
                <span>
                  Selected bot
                </span>
                <strong>
                  {selected.name}
                </strong>
              </div>
              <div className="deploy-summary-row">
                <span>
                  Service name
                </span>
                <strong>
                  {botName.trim() || "Not set"}
                </strong>
              </div>
              <div className="deploy-summary-row">
                <span>
                  WhatsApp
                </span>
                <strong>
                  {whatsappConnected
                    ? "Connected"
                    : "Not connected"}
                </strong>
              </div>
              <div className="deploy-summary-row">
                <span>
                  Connection
                </span>
                <strong>
                  SCANTY HOST
                </strong>
              </div>
              <div className="deploy-summary-row">
                <span>
                  Duration
                </span>
                <strong>
                  {HOST_DURATION_DAYS} days
                </strong>
              </div>
              <div className="deploy-summary-row">
                <span>
                  Price
                </span>
                <strong>
                  GHS {HOST_PRICE_GHS.toFixed(2)}
                </strong>
              </div>
              {deploymentId && (
                <div className="deploy-summary-row">
                  <span>
                    Deployment
                  </span>
                  <strong>
                    {deploymentStatusLabel()}
                  </strong>
                </div>
              )}
              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />
                <div>
                  <strong>
                    Deployment engine
                  </strong>
                  <small>
                    SCANTY HOST
                  </small>
                </div>
              </div>
              <p className="deploy-summary-footnote">
                Your bot is hosted through SCANTY HOST.
                The deployment is monitored automatically.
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
                  Connect WhatsApp directly through
                  SCANTY HOST. No external pairing website
                  or Session ID copy-and-paste is required.
                </p>
              </div>
            </section>
            <Link
              href="/#marketplace"
              className="deploy-sidebar-link"
            >
              ← Return to marketplace
            </Link>
          </aside>
        </div>
        <footer className="deploy-footer">
          <span>
            © {new Date().getFullYear()} SCANTY HOST
          </span>
          <span>
            WhatsApp Bot Hosting Platform
          </span>
        </footer>
      </div>
    </main>
  );
}
