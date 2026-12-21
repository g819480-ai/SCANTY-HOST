
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BOTS } from "@/lib/bots";

type MessageType = "error" | "success" | "info";
type PaymentMethod = "berrapay" | "wallet";

type DeploymentStatus =
  | "provisioning"
  | "building"
  | "ready"
  | "failed"
  | "stopped"
  | "payment_required"
  | "attention_required"
  | "deployment_unknown"
  | "unknown";

const HOST_PRICE_GHS = 10;
const HOST_DURATION_DAYS = 40;
const MAX_SESSION_LENGTH = 200000;

const BUILD_STAGES = [
  {
    name: "Request received",
    detail: "Your hosting request has been received.",
    threshold: 10,
  },
  {
    name: "Preparing application",
    detail: "Setting up your application environment.",
    threshold: 28,
  },
  {
    name: "Building app",
    detail: "Installing dependencies and preparing your application.",
    threshold: 55,
  },
  {
    name: "Starting your app",
    detail: "Launching your application services.",
    threshold: 78,
  },
  {
    name: "Final checks",
    detail: "Checking that your application is ready.",
    threshold: 94,
  },
];

function getProgressTarget(status: DeploymentStatus) {
  switch (status) {
    case "provisioning":
      return 35;
    case "building":
      return 75;
    case "ready":
      return 100;
    case "failed":
    case "stopped":
    case "attention_required":
    case "deployment_unknown":
    case "payment_required":
      return 0;
    default:
      return 20;
  }
}

export default function BotDeploymentPage() {
  const params = useParams<{ botId: string }>();
  const router = useRouter();

  const selected = BOTS.find((bot) => bot.id === params.botId);
  const isScantyBot = selected?.id === "scanty-md";

  const [botName, setBotName] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("berrapay");

  const [deploying, setDeploying] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<MessageType>("info");

  const [deploymentId, setDeploymentId] = useState("");
  const [deploymentStatus, setDeploymentStatus] =
    useState<DeploymentStatus>("unknown");
  const [deploymentUrl, setDeploymentUrl] = useState("");
  const [progress, setProgress] = useState(0);

  const available =
    selected?.status === "available" &&
    Boolean(selected.repository);

  const hasExternalPairing = Boolean(selected?.pairingUrl);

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

        const rawStatus = String(
          data.status || "building"
        ).toLowerCase();

        const allowedStatuses: DeploymentStatus[] = [
          "provisioning",
          "building",
          "ready",
          "failed",
          "stopped",
          "payment_required",
          "attention_required",
          "deployment_unknown",
        ];

        const status = allowedStatuses.includes(
          rawStatus as DeploymentStatus
        )
          ? (rawStatus as DeploymentStatus)
          : "building";

        setDeploymentStatus(status);

        if (data.url) setDeploymentUrl(data.url);

        if (status === "ready") {
          setDeploying(false);
          setProgress(100);
          setMessageType("success");
          setMessage("Your application is successfully deployed.");

          timer = setTimeout(() => {
            if (!cancelled) router.push("/bots?deployed=1");
          }, 3500);

          return;
        }

        if (
          status === "failed" ||
          status === "stopped" ||
          status === "attention_required" ||
          status === "deployment_unknown" ||
          status === "payment_required"
        ) {
          setDeploying(false);
          setMessageType("error");

          setMessage(
            status === "failed"
              ? "Your deployment could not be completed. Please contact support if the issue continues."
              : status === "stopped"
                ? "Your service is currently stopped."
                : status === "payment_required"
                  ? "Your deployment needs payment attention."
                  : "Your deployment needs attention. Please check its status before trying again."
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
      if (timer) clearTimeout(timer);
    };
  }, [deploymentId, router]);

  useEffect(() => {
    if (!deploymentId || deploymentStatus === "ready") return;

    const target = getProgressTarget(deploymentStatus);
    if (target === 0) return;

    const timer = setInterval(() => {
      setProgress((current) => {
        if (current >= target) return current;

        const increment = Math.max(
          1,
          Math.ceil((target - current) / 12)
        );

        return Math.min(current + increment, target, 94);
      });
    }, 1800);

    return () => clearInterval(timer);
  }, [deploymentId, deploymentStatus]);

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

  function resetForm() {
    if (deploying) return;

    setBotName("");
    setSessionId("");
    setPaymentMethod("berrapay");
    setDeploymentId("");
    setDeploymentStatus("unknown");
    setDeploymentUrl("");
    setProgress(0);
    setMessage("");
    setMessageType("info");
  }

  async function deployBot() {
    if (!selected) return;

    setMessage("");

    if (!available) {
      setMessageType("error");
      setMessage("This bot is not currently available.");
      return;
    }

    if (!sessionId.trim()) {
      setMessageType("error");
      setMessage("Paste your WhatsApp Session ID before deploying.");
      return;
    }

    if (sessionId.trim().length > MAX_SESSION_LENGTH) {
      setMessageType("error");
      setMessage("The Session ID is too long.");
      return;
    }

    if (
      isScantyBot &&
      !sessionId.trim().startsWith("SCANTY-MD;;;")
    ) {
      setMessageType("error");
      setMessage(
        "Invalid SCANTY MD session. Your session must start with SCANTY-MD;;;."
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
      setMessage("Service name must be 40 characters or fewer.");
      return;
    }

    setDeploying(true);
    setMessageType("info");
    setDeploymentStatus("provisioning");
    setDeploymentUrl("");
    setDeploymentId("");
    setProgress(8);

    try {
      const isBerrapay = paymentMethod === "berrapay";

      const endpoint = isBerrapay
        ? "/api/payments/berrapay/deployment-checkout"
        : "/api/deploy";

      const response = await fetch(endpoint, {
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

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Your hosting request could not be submitted."
        );
      }

      if (isBerrapay) {
        if (!data.checkoutUrl) {
          throw new Error(
            "Berrapay did not return a checkout link. Please try again or contact support."
          );
        }

        // Redirect to Berrapay. Payment must be verified by
        // the server webhook before the AIC deployment is queued.
        window.location.assign(data.checkoutUrl);
        return;
      }

      if (data.deploymentId) {
        router.push(
          `/deploy/live/${encodeURIComponent(data.deploymentId)}`
        );
        return;
      }

      throw new Error(
        "The deployment was submitted but no deployment reference was returned. Please contact support before trying again."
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
        return "PREPARING";
      case "building":
        return "BUILDING";
      case "ready":
        return "LIVE";
      case "failed":
        return "FAILED";
      case "stopped":
        return "STOPPED";
      case "payment_required":
        return "PAYMENT REQUIRED";
      case "attention_required":
        return "NEEDS ATTENTION";
      case "deployment_unknown":
        return "CHECKING";
      default:
        return "GETTING STARTED";
    }
  }

  const currentStageIndex =
    deploymentStatus === "ready"
      ? BUILD_STAGES.length
      : BUILD_STAGES.findIndex(
          (stage) => progress < stage.threshold
        );

  const currentStage = Math.min(
    Math.max(currentStageIndex, 0),
    BUILD_STAGES.length - 1
  );

  const isDeploymentFailed = [
    "failed",
    "stopped",
    "attention_required",
    "deployment_unknown",
    "payment_required",
  ].includes(deploymentStatus);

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
              Configure and deploy your {selected.name} hosting service.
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
                  <h2>WhatsApp pairing</h2>
                  <p>
                    {isScantyBot
                      ? "Connect your WhatsApp account using the SCANTY MD BOT QR or pairing-code website."
                      : hasExternalPairing
                        ? `Connect your WhatsApp account using ${selected.name}'s pairing service.`
                        : `${selected.name} provides its pairing panel inside the deployed service.`}
                  </p>
                </div>
              </div>

              <div className="deploy-pairing-card">
                <div className="deploy-pairing-card-icon">📱</div>

                <div className="deploy-pairing-card-copy">
                  <strong>
                    {isScantyBot
                      ? "SCANTY MD pairing"
                      : hasExternalPairing
                        ? `Open ${selected.name} pairing`
                        : "Pair after deployment"}
                  </strong>

                  <p>
                    {isScantyBot
                      ? hasExternalPairing
                        ? "Open the SCANTY MD pairing website, link your WhatsApp using QR or pairing code, and receive your SESSION_ID directly in WhatsApp."
                        : "The SCANTY MD pairing website is being prepared. Once it is deployed, you will be able to link WhatsApp using QR or pairing code."
                      : hasExternalPairing
                        ? "Use the bot developer's existing pairing page to connect your WhatsApp account."
                        : deploymentStatus === "ready" && deploymentUrl
                          ? "Your bot is live. Open its deployment to access its built-in pairing panel."
                          : "Deploy your bot first. Once it is live, open the service URL to access its built-in pairing panel."}
                  </p>

                  {hasExternalPairing && (
                    <a
                      href={selected.pairingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="deploy-validate-button"
                    >
                      {isScantyBot
                        ? "Open SCANTY pairing website →"
                        : "Open pairing website →"}
                    </a>
                  )}

                  {!hasExternalPairing &&
                    !isScantyBot &&
                    deploymentStatus === "ready" &&
                    deploymentUrl && (
                      <a
                        href={deploymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="deploy-validate-button"
                      >
                        Open built-in pairing panel →
                      </a>
                    )}
                </div>
              </div>

              <div className="deploy-security-note">
                <span>♢</span>
                <p>
                  {isScantyBot
                    ? "After linking WhatsApp, copy the complete SCANTY-MD session sent to your account and paste it below. Keep your session private."
                    : "Pairing is handled by the bot's existing pairing service. Opening a pairing page does not by itself confirm that a session has been transferred to your deployment."}
                </p>
              </div>
            </section>

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">02</div>
                <div>
                  <h2>Configure your service</h2>
                  <p>
                    Add your WhatsApp session and choose a name for your{" "}
                    {selected.name} instance.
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
                placeholder={
                  isScantyBot
                    ? "Paste your SCANTY-MD;;; session here..."
                    : "Paste your WhatsApp Session ID here..."
                }
                rows={4}
                maxLength={MAX_SESSION_LENGTH}
                className="deploy-input"
                style={{
                  resize: "vertical",
                  minHeight: "110px",
                  fontFamily: "monospace",
                }}
              />

              <div className="deploy-input-footer">
                <span>
                  {isScantyBot
                    ? "Paste the complete SCANTY-MD session received in WhatsApp."
                    : "Copy the generated Session ID from the pairing website after linking WhatsApp."}
                </span>
                <span>{sessionId.length} characters</span>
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

            <section className="deploy-panel">
              <div className="deploy-panel-heading">
                <div className="deploy-step-number">03</div>
                <div>
                  <h2>Choose payment method</h2>
                  <p>
                    Select how you want to pay for your hosting.
                  </p>
                </div>
              </div>

              <div
                className="deploy-payment-options"
                style={{
                  display: "grid",
                  gap: "12px",
                  marginTop: "16px",
                }}
              >
                <label
                  className="deploy-payment-option"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                    padding: "16px",
                    border: paymentMethod === "berrapay"
                      ? "2px solid var(--primary, #2563eb)"
                      : "1px solid var(--border, #dedede)",
                    borderRadius: "14px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value="berrapay"
                    checked={paymentMethod === "berrapay"}
                    onChange={() => setPaymentMethod("berrapay")}
                    disabled={deploying}
                  />

                  <span>
                    <strong>Berrapay</strong>
                    <span style={{ display: "block", marginTop: "4px" }}>
                      Pay securely using supported Mobile Money or card
                      checkout.
                    </span>
                    <small style={{ display: "block", marginTop: "6px" }}>
                      Recommended payment method
                    </small>
                  </span>
                </label>

                <label
                  className="deploy-payment-option"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                    padding: "16px",
                    border: paymentMethod === "wallet"
                      ? "2px solid var(--primary, #2563eb)"
                      : "1px solid var(--border, #dedede)",
                    borderRadius: "14px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value="wallet"
                    checked={paymentMethod === "wallet"}
                    onChange={() => setPaymentMethod("wallet")}
                    disabled={deploying}
                  />

                  <span>
                    <strong>SCANTY HOST Wallet</strong>
                    <span style={{ display: "block", marginTop: "4px" }}>
                      Pay using your available wallet balance.
                    </span>
                    <small style={{ display: "block", marginTop: "6px" }}>
                      You can top up your wallet using the existing
                      manual MoMo proof process.
                    </small>
                  </span>
                </label>
              </div>

              <p style={{ marginTop: "14px" }}>
                Amount to pay:{" "}
                <strong>GHS {HOST_PRICE_GHS.toFixed(2)}</strong>
                {" · "}
                {HOST_DURATION_DAYS} days hosting
              </p>
            </section>

            {deploymentId && (
              <section className="lux-deployment">
                <div className="lux-deployment-header">
                  <div>
                    <span className="lux-kicker">
                      SCANTY HOST / DEPLOYMENT CENTER
                    </span>

                    <h2>
                      {deploymentStatus === "ready"
                        ? "Your app is live!"
                        : "Launching your application"}
                    </h2>

                    <p>
                      {deploymentStatus === "ready"
                        ? "Your hosting service has been successfully deployed."
                        : isDeploymentFailed
                          ? "Your deployment needs attention."
                          : "Please stay with us while we prepare your hosting environment."}
                    </p>
                  </div>

                  <div
                    className={`lux-status ${
                      deploymentStatus === "ready"
                        ? "success"
                        : isDeploymentFailed
                          ? "failed"
                          : ""
                    }`}
                  >
                    <i />
                    {deploymentStatusLabel()}
                  </div>
                </div>

                <div className="lux-progress-card">
                  <div className="lux-progress-number">
                    <strong>
                      {deploymentStatus === "ready" ? 100 : progress}%
                    </strong>
                    <span>
                      {deploymentStatus === "ready"
                        ? "DEPLOYMENT COMPLETE"
                        : "ESTIMATED PROGRESS"}
                    </span>
                  </div>

                  <div className="lux-progress-track">
                    <div
                      className={`lux-progress-fill ${
                        deploymentStatus === "ready" ? "complete" : ""
                      }`}
                      style={{
                        width: `${
                          deploymentStatus === "ready" ? 100 : progress
                        }%`,
                      }}
                    />
                  </div>

                  <div className="lux-progress-caption">
                    <span>
                      {deploymentStatus === "ready"
                        ? "Successfully launched"
                        : "Working on your application..."}
                    </span>
                    <span>
                      {deploymentStatus === "ready" ? 100 : progress}%
                    </span>
                  </div>
                </div>

                <div className="lux-current-task">
                  <div className="lux-task-icon">
                    {deploymentStatus === "ready" ? "✓" : "✦"}
                  </div>

                  <div>
                    <small>CURRENT ACTIVITY</small>
                    <strong>
                      {deploymentStatus === "ready"
                        ? "Your application is running"
                        : isDeploymentFailed
                          ? "Deployment needs attention"
                          : BUILD_STAGES[currentStage].name}
                    </strong>
                    <p>
                      {deploymentStatus === "ready"
                        ? "Your service is ready to manage."
                        : isDeploymentFailed
                          ? message || "Please check your deployment."
                          : BUILD_STAGES[currentStage].detail}
                    </p>
                  </div>
                </div>

                <div className="lux-build-list">
                  <div className="lux-build-heading">
                    <strong>DEPLOYMENT ACTIVITY</strong>
                    <span>YOUR APP</span>
                  </div>

                  {BUILD_STAGES.map((stage, index) => {
                    const completed =
                      deploymentStatus === "ready" ||
                      progress >= stage.threshold;

                    const active =
                      deploymentStatus !== "ready" &&
                      !isDeploymentFailed &&
                      index === currentStage;

                    return (
                      <div
                        className={`lux-build-row ${
                          completed ? "done" : ""
                        } ${active ? "active" : ""}`}
                        key={stage.name}
                      >
                        <div className="lux-build-check">
                          {completed ? "✓" : active ? "◌" : index + 1}
                        </div>

                        <div className="lux-build-copy">
                          <strong>{stage.name}</strong>
                          <p>{stage.detail}</p>
                        </div>

                        <span>
                          {completed
                            ? "COMPLETED"
                            : active
                              ? "WORKING"
                              : "WAITING"}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {deploymentStatus === "ready" && (
                  <div className="lux-success">
                    <div className="lux-success-icon">✓</div>

                    <section>
                      <strong>{botName || selected.name} is ready!</strong>
                      <p>
                        Your bot has been deployed successfully.
                        Opening My Bots...
                      </p>
                    </section>

                    <Link href="/bots">My Bots →</Link>
                  </div>
                )}

                {isDeploymentFailed && (
                  <div className="lux-error">
                    {message ||
                      "Your deployment needs attention. Please contact support."}
                  </div>
                )}

                <div className="lux-footer">
                  <span>SCANTY HOST</span>
                  <span>Deployment reference: {deploymentId}</span>
                </div>

                {deploymentStatus === "ready" && deploymentUrl && (
                  <a
                    className="lux-open-service"
                    href={deploymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open your application ↗
                  </a>
                )}
              </section>
            )}

            {message && !deploymentId && (
              <div className={`deploy-message ${messageType}`}>
                <span className="deploy-message-icon">
                  {messageType === "error"
                    ? "!"
                    : messageType === "success"
                      ? "✓"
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
                disabled={!available || deploying || Boolean(deploymentId)}
              >
                {deploying
                  ? paymentMethod === "berrapay"
                    ? "Opening checkout..."
                    : "Deploying..."
                  : paymentMethod === "berrapay"
                    ? "Continue to Berrapay"
                    : "Deploy using wallet"}
                {!deploying && <span>→</span>}
              </button>
            </div>
          </div>

          <aside className="deploy-sidebar">
            <section className="deploy-summary-card">
              <div className="deploy-summary-top">
                <span>CONFIGURATION SUMMARY</span>
                <span className="deploy-summary-live">
                  {deploymentStatus === "ready" ? "LIVE" : "READY"}
                </span>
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
                <span>Pairing</span>
                <strong>
                  {isScantyBot
                    ? hasExternalPairing
                      ? "SCANTY website"
                      : "Coming soon"
                    : hasExternalPairing
                      ? "External website"
                      : "Built-in panel"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>Duration</span>
                <strong>{HOST_DURATION_DAYS} days</strong>
              </div>

              <div className="deploy-summary-row">
                <span>Payment</span>
                <strong>
                  {paymentMethod === "berrapay"
                    ? "Berrapay"
                    : "Wallet"}
                </strong>
              </div>

              <div className="deploy-summary-row">
                <span>Price</span>
                <strong>GHS {HOST_PRICE_GHS.toFixed(2)}</strong>
              </div>

              {deploymentId && (
                <div className="deploy-summary-row">
                  <span>Deployment</span>
                  <strong>{deploymentStatusLabel()}</strong>
                </div>
              )}

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />
                <div>
                  <strong>Deployment engine</strong>
                  <small>SCANTY HOST AIC</small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                Your bot is hosted through SCANTY HOST. Your deployment
                status is monitored automatically.
              </p>
            </section>

            <section className="deploy-help-card">
              <div className="deploy-help-icon">?</div>
              <div>
                <strong>Need help?</strong>
                <p>
                  {isScantyBot
                    ? "The SCANTY MD pairing website will be available here once it has been deployed. Your session must be generated before deploying your bot."
                    : hasExternalPairing
                      ? "Use the pairing website provided for this bot. Contact support if your pairing session is not accepted by the deployed service."
                      : "Deploy your bot first, then open its live service URL to access its built-in pairing panel."}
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
