"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BOTS } from "@/lib/bots";

type MessageType = "error" | "success" | "info";

type BwmTier = {
  days?: number;
  price_xd?: number;
  price_ksh?: number;
  price_local?: number;
  local_currency?: string;
  [key: string]: unknown;
};

type DeploymentStatus =
  | "provisioning"
  | "building"
  | "ready"
  | "failed"
  | "unknown";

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

  const [deploymentId, setDeploymentId] = useState("");
  const [deploymentStatus, setDeploymentStatus] =
    useState<DeploymentStatus>("unknown");
  const [deploymentProviderStatus, setDeploymentProviderStatus] =
    useState("");
  const [deploymentUrl, setDeploymentUrl] = useState("");

  const [bwmPricing, setBwmPricing] = useState<BwmTier[]>([]);
  const [selectedDays, setSelectedDays] = useState("");
  const [bwmLoading, setBwmLoading] = useState(false);

  const isBwm = selected?.id === "bwm-xmd";

  useEffect(() => {
    if (!isBwm) {
      return;
    }

    let cancelled = false;

    async function loadBwmCatalog() {
      setBwmLoading(true);
      setMessage("");

      try {
        const response = await fetch(
          "/api/bwm/catalog?currency=GHS",
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error ||
              "Unable to load BWM-XMD hosting options."
          );
        }

        if (cancelled) {
          return;
        }

        const pricing = Array.isArray(data.pricing)
          ? data.pricing
          : Array.isArray(data.pricing?.tiers)
            ? data.pricing.tiers
            : [];

        setBwmPricing(pricing);

        if (pricing.length > 0) {
          const firstDays = pricing[0]?.days;

          if (firstDays !== undefined) {
            setSelectedDays(String(firstDays));
          }
        }
      } catch (error) {
        if (!cancelled) {
          setMessageType("error");
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to load BWM-XMD hosting options."
          );
        }
      } finally {
        if (!cancelled) {
          setBwmLoading(false);
        }
      }
    }

    loadBwmCatalog();

    return () => {
      cancelled = true;
    };
  }, [isBwm]);

  /*
   * Live Enzonic deployment monitoring.
   *
   * BWM-XMD is intentionally excluded because it uses
   * its own deployment system.
   */
  useEffect(() => {
    if (!deploymentId || isBwm) {
      return;
    }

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

        if (cancelled) {
          return;
        }

        if (!response.ok || !data.success) {
          /*
           * Do not immediately mark the deployment failed
           * for a temporary polling/network error.
           */
          timer = setTimeout(
            pollDeployment,
            5000
          );

          return;
        }

        const status =
          String(
            data.status || "building"
          ).toLowerCase() as DeploymentStatus;

        setDeploymentStatus(
          status
        );

        setDeploymentProviderStatus(
          data.providerStatus || ""
        );

        if (data.url) {
          setDeploymentUrl(
            data.url
          );
        }

        if (status === "ready") {
          setDeploying(false);
          setMessageType("success");

          setMessage(
            "Deployment is live and ready."
          );

          return;
        }

        if (status === "failed") {
          setDeploying(false);
          setMessageType("error");

          setMessage(
            "Deployment failed on Enzonic."
          );

          return;
        }

        timer = setTimeout(
          pollDeployment,
          3000
        );
      } catch {
        if (!cancelled) {
          timer = setTimeout(
            pollDeployment,
            5000
          );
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
  }, [deploymentId, isBwm]);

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

  const available =
    selected.status === "available" &&
    Boolean(selected.repository);

  const selectedTier = bwmPricing.find(
    (tier) =>
      String(tier.days) === selectedDays
  );

  function resetForm() {
    if (deploying) {
      return;
    }

    setSessionId("");
    setBotName("");
    setShowSession(false);

    setDeploymentId("");
    setDeploymentStatus("unknown");
    setDeploymentProviderStatus("");
    setDeploymentUrl("");

    setMessage("");
    setMessageType("info");

    if (isBwm) {
      if (bwmPricing.length > 0) {
        setSelectedDays(
          bwmPricing[0]?.days !== undefined
            ? String(
                bwmPricing[0].days
              )
            : ""
        );
      } else {
        setSelectedDays("");
      }
    }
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
      setMessage(
        "This bot is not currently available."
      );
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
      setMessage(
        "Generate your Session ID and paste it here."
      );
      return;
    }

    if (!botName.trim()) {
      setMessageType("error");
      setMessage(
        "Enter a name for your bot service."
      );
      return;
    }

    if (botName.trim().length > 40) {
      setMessageType("error");
      setMessage(
        "Service name must be 40 characters or fewer."
      );
      return;
    }

    if (isBwm) {
      if (!selectedDays) {
        setMessageType("error");
        setMessage(
          "Select a BWM-XMD hosting duration."
        );
        return;
      }

      if (bwmPricing.length === 0) {
        setMessageType("error");
        setMessage(
          "BWM-XMD pricing is not available yet. Please refresh and try again."
        );
        return;
      }

      const validTier =
        bwmPricing.some(
          (tier) =>
            String(tier.days) ===
            selectedDays
        );

      if (!validTier) {
        setMessageType("error");
        setMessage(
          "The selected BWM-XMD hosting duration is not valid."
        );
        return;
      }
    }

    setDeploying(true);
    setMessageType("info");
    setDeploymentStatus("provisioning");
    setDeploymentProviderStatus("");
    setDeploymentUrl("");

    try {
      const response = await fetch(
        "/api/deploy",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            bot_id: selected.id,
            project_name:
              botName.trim(),
            session_id:
              sessionId.trim(),

            ...(isBwm
              ? {
                  days: Number(
                    selectedDays
                  ),
                }
              : {}),
          }),
        }
      );

      const data =
        await response.json();

      if (
        !response.ok ||
        !data.success
      ) {
        throw new Error(
          data.error ||
            "Deployment failed."
        );
      }

      /*
       * Enzonic deployments remain under
       * live polling until the provider reports
       * a final state.
       */
      if (
        !isBwm &&
        data.deploymentId
      ) {
        setDeploymentId(
          data.deploymentId
        );

        setDeploymentStatus(
          String(
            data.status ||
              "provisioning"
          ).toLowerCase() as DeploymentStatus
        );

        setDeploymentProviderStatus(
          data.providerStatus ||
            ""
        );

        setDeploymentUrl(
          data.url ||
            ""
        );

        setDeploying(true);

        setMessageType("info");

        setMessage(
          "Deployment submitted. Live deployment progress is now being monitored."
        );

        return;
      }

      /*
       * BWM-XMD keeps its existing
       * deployment behaviour.
       */
      setMessageType("success");

      setMessage(
        "Deployment request submitted. Your hosting service is being created."
      );

      setDeploying(false);
    } catch (error) {
      setDeploying(false);

      setDeploymentStatus(
        "failed"
      );

      setMessageType("error");

      setMessage(
        error instanceof Error
          ? error.message
          : "Deployment failed."
      );
    }
  }

  function deploymentStatusLabel() {
    switch (
      deploymentStatus
    ) {
      case "provisioning":
        return "PROVISIONING";

      case "building":
        return "BUILDING";

      case "ready":
        return "LIVE";

      case "failed":
        return "FAILED";

      default:
        return "DEPLOYING";
    }
  }

  return (
    <main className="deploy-page">
      <header className="deploy-header">
        <Link
          href="/"
          className="deploy-brand"
        >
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
              Connect your WhatsApp session and configure your{" "}
              {` ${selected.name}`} hosting service.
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
            <span>
              SELECTED BOT
            </span>

            <h2>
              {selected.name}
            </h2>

            <p>
              {selected.description}
            </p>

            <small>
              Developer:{" "}
              {selected.developer}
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
              {selected.status ===
              "coming-soon"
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
                <div className="deploy-step-number">
                  01
                </div>

                <div>
                  <h2>
                    Connect WhatsApp
                  </h2>

                  <p>
                    Generate a session using this bot's
                    pairing website.
                  </p>
                </div>
              </div>

              {selected.pairingUrl ? (
                <div className="deploy-pairing-card">
                  <div className="deploy-pairing-card-icon">
                    🔗
                  </div>

                  <div className="deploy-pairing-card-copy">
                    <strong>
                      {selected.name} pairing website
                    </strong>

                    <p>
                      Open the official pairing page in a
                      new tab. This SCANTY HOST page will
                      stay open.
                    </p>

                    <a
                      href={
                        selected.pairingUrl
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open{" "}
                      {selected.name} pairing
                      website ↗
                    </a>

                    <p className="deploy-pairing-hint">
                      Complete pairing, copy the generated
                      Session ID, then return to this tab.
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
                      Pairing link not configured
                    </strong>

                    <p>
                      A verified pairing website has not
                      been added for this bot yet.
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
                <span>
                  ♢
                </span>

                <p>
                  Your Session ID is sensitive. Never share
                  it in screenshots or public messages.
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
                  setBotName(
                    event.target.value
                  );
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

              {isBwm && (
                <>
                  <label
                    className="deploy-label"
                    htmlFor="bwm-duration"
                    style={{
                      marginTop:
                        "24px",
                    }}
                  >
                    HOSTING DURATION
                  </label>

                  {bwmLoading ? (
                    <div className="deploy-input">
                      Loading live BWM-XMD pricing...
                    </div>
                  ) : bwmPricing.length >
                    0 ? (
                    <select
                      id="bwm-duration"
                      value={
                        selectedDays
                      }
                      onChange={(
                        event
                      ) =>
                        setSelectedDays(
                          event.target
                            .value
                        )
                      }
                      className="deploy-input"
                    >
                      {bwmPricing.map(
                        (
                          tier,
                          index
                        ) => (
                          <option
                            key={`${tier.days}-${index}`}
                            value={String(
                              tier.days ??
                                ""
                            )}
                          >
                            {tier.days}{" "}
                            days
                            {tier.price_local !==
                            undefined
                              ? ` — ${tier.price_local} ${
                                  tier.local_currency ||
                                  "GHS"
                                }`
                              : tier.price_ksh !==
                                  undefined
                                ? ` — ${tier.price_ksh} KES`
                                : tier.price_xd !==
                                    undefined
                                  ? ` — ${tier.price_xd} XD`
                                  : ""}
                          </option>
                        )
                      )}
                    </select>
                  ) : (
                    <div className="deploy-message error">
                      <span className="deploy-message-icon">
                        !
                      </span>

                      <p>
                        No BWM-XMD pricing tiers were
                        returned.
                      </p>
                    </div>
                  )}
                </>
              )}
            </section>

            {/*
             * LIVE ENZONIC DEPLOYMENT PANEL
             *
             * This appears only after an Enzonic
             * deployment has been accepted.
             */}
            {!isBwm &&
              deploymentId && (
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
                        SCANTY HOST is monitoring the deployment
                        directly through Enzonic.
                      </p>
                    </div>
                  </div>

                  <div className="deploy-progress">
                    <div className="deploy-progress-status">
                      <span className="deploy-status-dot" />

                      <strong>
                        {
                          deploymentStatusLabel()
                        }
                      </strong>

                      {deploymentProviderStatus && (
                        <span>
                          {
                            deploymentProviderStatus
                          }
                        </span>
                      )}
                    </div>

                    <div className="deploy-progress-steps">
                      <div
                        className={
                          deploymentStatus !==
                          "unknown"
                            ? "active"
                            : ""
                        }
                      >
                        <span>
                          1
                        </span>

                        <strong>
                          Provisioning
                        </strong>
                      </div>

                      <div
                        className={
                          deploymentStatus ===
                            "building" ||
                          deploymentStatus ===
                            "ready"
                            ? "active"
                            : ""
                        }
                      >
                        <span>
                          2
                        </span>

                        <strong>
                          Building
                        </strong>
                      </div>

                      <div
                        className={
                          deploymentStatus ===
                          "ready"
                            ? "active"
                            : ""
                        }
                      >
                        <span>
                          3
                        </span>

                        <strong>
                          Live
                        </strong>
                      </div>
                    </div>

                    {deploymentStatus !==
                      "ready" &&
                      deploymentStatus !==
                        "failed" && (
                        <p
                          style={{
                            marginTop:
                              "16px",
                            marginBottom:
                              0,
                            opacity:
                              0.75,
                          }}
                        >
                          This page checks the provider
                          every few seconds. You can keep
                          this page open while the service
                          builds.
                        </p>
                      )}

                    {deploymentStatus ===
                      "ready" &&
                      deploymentUrl && (
                        <a
                          href={
                            deploymentUrl
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="deploy-live-link"
                        >
                          Open live deployment ↗
                        </a>
                      )}

                    {deploymentStatus ===
                      "failed" && (
                      <p
                        style={{
                          marginTop:
                            "16px",
                          marginBottom:
                            0,
                        }}
                      >
                        Enzonic reported that this deployment
                        failed. Check the Enzonic deployment
                        logs for the exact build/runtime error.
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
                  {messageType ===
                  "error"
                    ? "!"
                    : messageType ===
                        "success"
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
                onClick={
                  resetForm
                }
                disabled={
                  deploying
                }
              >
                Reset form
              </button>

              <button
                type="button"
                className="deploy-validate-button"
                onClick={
                  deployBot
                }
                disabled={
                  deploying ||
                  !available ||
                  (isBwm &&
                    (bwmLoading ||
                      bwmPricing.length ===
                        0))
                }
              >
                {deploying
                  ? isBwm
                    ? "Deploying..."
                    : deploymentStatus ===
                        "building"
                      ? "Building..."
                      : "Deploying..."
                  : "Deploy bot"}

                {!deploying && (
                  <span>
                    →
                  </span>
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
                  {deploymentStatus ===
                  "ready"
                    ? "LIVE"
                    : "READY"}
                </span>
              </div>

              <div className="deploy-selected-bot">
                <div className="deploy-selected-icon">
                  <img
                    src={
                      selected.image
                    }
                    alt={
                      selected.name
                    }
                  />
                </div>

                <div>
                  <strong>
                    {selected.name}
                  </strong>

                  <small>
                    {selected.branch ||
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
                  {selected.name}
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
                  {selected.pairingUrl
                    ? "External pairing"
                    : "Not configured"}
                </strong>
              </div>

              {isBwm ? (
                <>
                  <div className="deploy-summary-row">
                    <span>
                      Hosting
                    </span>

                    <strong>
                      BWM-XMD
                    </strong>
                  </div>

                  <div className="deploy-summary-row">
                    <span>
                      Duration
                    </span>

                    <strong>
                      {selectedDays
                        ? `${selectedDays} days`
                        : "Not selected"}
                    </strong>
                  </div>

                  {selectedTier && (
                    <div className="deploy-summary-row">
                      <span>
                        Price
                      </span>

                      <strong>
                        {selectedTier.price_local !==
                        undefined
                          ? `${selectedTier.price_local} ${
                              selectedTier.local_currency ||
                              "GHS"
                            }`
                          : selectedTier.price_ksh !==
                              undefined
                            ? `${selectedTier.price_ksh} KES`
                            : selectedTier.price_xd !==
                                undefined
                              ? `${selectedTier.price_xd} XD`
                              : "Live pricing"}
                      </strong>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="deploy-summary-row">
                    <span>
                      Hosting
                    </span>

                    <strong>
                      Enzonic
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
                </>
              )}

              <div className="deploy-engine-status">
                <span className="deploy-status-dot" />

                <div>
                  <strong>
                    Deployment engine
                  </strong>

                  <small>
                    {isBwm
                      ? "BWM-XMD API"
                      : "Enzonic"}
                  </small>
                </div>
              </div>

              <p className="deploy-summary-footnote">
                {isBwm
                  ? "BWM-XMD handles the hosting deployment using the selected live pricing tier."
                  : "Enzonic creates the isolated service from the configured repository and SCANTY HOST monitors the deployment status live."}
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
                  Open the pairing website in the
                  new tab, connect WhatsApp, copy
                  your Session ID and paste it here.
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
            ©{" "}
            {new Date().getFullYear()}{" "}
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
