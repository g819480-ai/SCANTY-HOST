
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

type Status =
  | "provisioning"
  | "building"
  | "ready"
  | "failed"
  | "stopped"
  | "payment_required"
  | "attention_required"
  | "deployment_unknown";

export default function LiveDeploymentPage() {
  const params = useParams<{ deploymentId: string }>();
  const router = useRouter();

  const [status, setStatus] = useState<Status>("provisioning");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function checkStatus() {
      try {
        const response = await fetch(
          `/api/deploy/status?deploymentId=${encodeURIComponent(
            params.deploymentId
          )}`,
          {
            credentials: "include",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (cancelled) return;

        if (!response.ok || !data.success) {
          setError(data.error || "Unable to check deployment.");
          timer = setTimeout(checkStatus, 5000);
          return;
        }

        setStatus(data.status || "building");
        setUrl(data.url || "");
        setError("");

        if (data.status === "ready") {
          setChecking(false);
          return;
        }

        if (
          [
            "failed",
            "stopped",
            "payment_required",
            "attention_required",
            "deployment_unknown",
          ].includes(data.status)
        ) {
          setChecking(false);
          setError(
            data.error || "Your deployment needs attention."
          );
          return;
        }

        timer = setTimeout(checkStatus, 3000);
      } catch {
        if (!cancelled) {
          setError("Connection interrupted. Checking again...");
          timer = setTimeout(checkStatus, 5000);
        }
      }
    }

    checkStatus();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [params.deploymentId]);

  const stages = [
    {
      name: "Request received",
      description: "Your deployment request has been received.",
      done: true,
    },
    {
      name: "Preparing application",
      description: "Your hosting environment is being prepared.",
      done: status === "building" || status === "ready",
    },
    {
      name: "Building application",
      description: "Your application is being built.",
      done: status === "ready",
    },
    {
      name: "Starting application",
      description: "Waiting for the service to become live.",
      done: status === "ready",
    },
  ];

  const failed = [
    "failed",
    "stopped",
    "payment_required",
    "attention_required",
    "deployment_unknown",
  ].includes(status);

  return (
    <main className="live-deployment-page">
      <header className="live-deployment-header">
        <Link href="/bots" className="live-brand">
          SCANTY <span>HOST</span>
        </Link>
        <span className="live-secure">DEPLOYMENT CENTER</span>
      </header>

      <section className="live-deployment-container">
        <div className="live-icon">
          {status === "ready" ? "✓" : failed ? "!" : "↗"}
        </div>

        <p className="live-eyebrow">SCANTY HOST / LIVE DEPLOYMENT</p>

        <h1>
          {status === "ready"
            ? "Your WhatsApp bot is live!"
            : failed
              ? "Deployment needs attention"
              : "Connecting your WhatsApp bot"}
        </h1>

        <p className="live-description">
          {status === "ready"
            ? "Your hosting service has been successfully deployed."
            : "Please wait while we prepare and launch your bot."}
        </p>

        <div className={`live-status ${failed ? "failed" : status === "ready" ? "success" : ""}`}>
          <span />
          {status.replaceAll("_", " ").toUpperCase()}
        </div>

        <div className="live-stage-panel">
          <h2>Deployment activity</h2>

          {stages.map((stage, index) => (
            <div className="live-stage" key={stage.name}>
              <div className={`live-stage-icon ${stage.done ? "done" : ""}`}>
                {stage.done ? "✓" : index + 1}
              </div>

              <div>
                <strong>{stage.name}</strong>
                <p>{stage.description}</p>
              </div>

              <span>{stage.done ? "DONE" : "WAITING"}</span>
            </div>
          ))}
        </div>

        {error && (
          <div className="live-error">{error}</div>
        )}

        {checking && !failed && status !== "ready" && (
          <p className="live-waiting">
            Checking deployment status automatically...
          </p>
        )}

        {status === "ready" && (
          <div className="live-complete">
            <strong>Deployment completed successfully</strong>
            <p>Your bot service is now available.</p>

            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer">
                Open Bot Service
              </a>
            )}

            <button onClick={() => router.push("/bots")}>
              Go to My Bots
            </button>
          </div>
        )}

        {failed && (
          <button
            className="live-back-button"
            onClick={() => router.push("/bots")}
          >
            Return to My Bots
          </button>
        )}

        <small className="live-deployment-id">
          Deployment ID: {params.deploymentId}
        </small>
      </section>
    </main>
  );
}
