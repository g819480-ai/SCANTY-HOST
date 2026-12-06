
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

const stages = [
  {
    name: "Request received",
    description: "Your hosting request has been received.",
  },
  {
    name: "Preparing application",
    description: "Preparing your bot's hosting environment.",
  },
  {
    name: "Building application",
    description: "Installing dependencies and building your bot.",
  },
  {
    name: "Starting your bot",
    description: "Waiting for your bot service to start.",
  },
  {
    name: "Final checks",
    description: "Checking the deployment status.",
  },
];

export default function LiveDeploymentPage() {
  const params = useParams<{ deploymentId: string }>();
  const router = useRouter();

  const [status, setStatus] = useState<Status>("provisioning");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState("Request received");

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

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

        const nextStatus = String(data.status || "building")
          .toLowerCase() as Status;

        setStatus(nextStatus);
        setUrl(data.url || "");
        setError("");

        const reportedProgress = Number(data.progress);

        setProgress(
          nextStatus === "ready"
            ? 100
            : Number.isFinite(reportedProgress)
              ? Math.max(0, Math.min(100, reportedProgress))
              : 0
        );

        setProgressStage(
          nextStatus === "ready"
            ? "Deployment successful"
            : String(data.progressStage || "Request received")
        );

        if (nextStatus === "ready") {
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
          ].includes(nextStatus)
        ) {
          setChecking(false);
          setError(data.error || "Your deployment needs attention.");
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
      if (timer) clearTimeout(timer);
    };
  }, [params.deploymentId]);

  const failed = [
    "failed",
    "stopped",
    "payment_required",
    "attention_required",
    "deployment_unknown",
  ].includes(status);

  const stageIndex =
    status === "ready"
      ? 5
      : progress >= 90
        ? 4
        : progress >= 75
          ? 3
          : progress >= 45
            ? 2
            : progress >= 15
              ? 1
              : 0;

  return (
    <main className="connecting-page">
      <header className="connecting-header">
        <Link href="/" className="connecting-brand">
          <span className="connecting-logo">S</span>
          <span>
            SCANTY <b>HOST</b>
            <small>BOT HOSTING PLATFORM</small>
          </span>
        </Link>

        <span className="connecting-secure">
          <i /> SECURE DEPLOYMENT
        </span>
      </header>

      <section className="connecting-container">
        <div
          className={`connecting-orb ${
            status === "ready" ? "complete" : failed ? "error" : ""
          }`}
        >
          {status === "ready" ? "✓" : failed ? "!" : "↗"}
        </div>

        <p className="connecting-eyebrow">
          SCANTY HOST / DEPLOYMENT CENTER
        </p>

        <h1>
          {status === "ready"
            ? "Your WhatsApp bot is live!"
            : failed
              ? "Deployment needs attention"
              : "Connecting your WhatsApp bot"}
        </h1>

        <p className="connecting-description">
          {status === "ready"
            ? "Your hosting service has been deployed successfully."
            : failed
              ? "We could not complete the deployment automatically."
              : "Please keep this page open while we prepare your bot."}
        </p>

        <div
          className={`connecting-status ${
            status === "ready" ? "online" : failed ? "offline" : ""
          }`}
        >
          <span />
          {status.replaceAll("_", " ").toUpperCase()}
        </div>

        <section className="connecting-panel">
          <div className="connecting-panel-heading">
            <div>
              <h2>Deployment progress</h2>
              <p>Live updates from your hosting service</p>
            </div>

            {!failed && status !== "ready" && (
              <span className="connecting-spinner" />
            )}
          </div>

          <div className="connecting-progress-summary">
            <div className="connecting-progress-label">
              <strong>{progressStage}</strong>
              <b>{progress}%</b>
            </div>

            <div
              className="connecting-progress-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Deployment progress"
            >
              <span style={{ width: `${progress}%` }} />
            </div>

            <p>
              {progress === 100
                ? "Your bot is running."
                : "Please wait while we prepare your bot. Progress updates when each step completes."}
            </p>
          </div>

          <div className="connecting-stages">
            {stages.map((stage, index) => {
              const done = index < stageIndex;
              const active =
                index === stageIndex &&
                status !== "ready" &&
                !failed;

              return (
                <div className="connecting-stage" key={stage.name}>
                  <div
                    className={`connecting-stage-icon ${
                      done ? "done" : active ? "active" : ""
                    }`}
                  >
                    {done ? "✓" : index + 1}
                  </div>

                  <div className="connecting-stage-copy">
                    <strong>{stage.name}</strong>
                    <p>{stage.description}</p>
                  </div>

                  <span>
                    {done ? "DONE" : active ? "ACTIVE" : "WAITING"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {error && (
          <div className="connecting-error" role="alert">
            {error}
          </div>
        )}

        {checking && !failed && status !== "ready" && (
          <p className="connecting-auto">
            <span className="connecting-spinner" />
            Automatically checking your deployment...
          </p>
        )}

        {status === "ready" && (
          <section className="connecting-success">
            <h2>Deployment successful</h2>
            <p>Your bot service is now available.</p>

            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer">
                Open Bot Service ↗
              </a>
            )}

            <button onClick={() => router.push("/bots")}>
              Go to My Bots
            </button>
          </section>
        )}

        {failed && (
          <button
            className="connecting-return"
            onClick={() => router.push("/bots")}
          >
            Return to My Bots
          </button>
        )}

        <small className="connecting-id">
          Deployment ID: {params.deploymentId}
        </small>
      </section>

      <style jsx>{`
        .connecting-page {
          min-height: 100vh;
          background: #080e1b;
          color: #edf4ff;
          padding: 0 18px 45px;
        }

        .connecting-header {
          max-width: 1100px;
          margin: auto;
          min-height: 76px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid #ffffff12;
        }

        .connecting-brand {
          display: flex;
          align-items: center;
          gap: 11px;
          color: white;
          text-decoration: none;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .connecting-brand b {
          color: #4387ff;
        }

        .connecting-brand small {
          display: block;
          color: #8496b2;
          font-size: 9px;
          margin-top: 4px;
          letter-spacing: 1.5px;
        }

        .connecting-logo {
          width: 39px;
          height: 39px;
          display: grid;
          place-items: center;
          border-radius: 12px;
          background: #2463d9;
          font-size: 21px;
        }

        .connecting-secure {
          color: #9cb1d0;
          font-size: 10px;
          letter-spacing: 1px;
        }

        .connecting-secure i,
        .connecting-status span {
          display: inline-block;
          width: 7px;
          height: 7px;
          background: #35d6a0;
          border-radius: 50%;
          margin-right: 7px;
        }

        .connecting-container {
          max-width: 650px;
          margin: 48px auto 0;
          text-align: center;
        }

        .connecting-orb {
          width: 78px;
          height: 78px;
          border-radius: 25px;
          display: grid;
          place-items: center;
          margin: auto auto 25px;
          background: #15396f;
          border: 1px solid #3478ed;
          color: #8bb7ff;
          font-size: 34px;
          box-shadow: 0 0 50px #276be52b;
        }

        .connecting-orb.complete {
          background: #103d32;
          color: #42e0ae;
          border-color: #35d6a0;
        }

        .connecting-orb.error {
          background: #421c29;
          color: #ff8585;
          border-color: #ff7373;
        }

        .connecting-eyebrow {
          color: #6fa5ff;
          font-size: 10px;
          letter-spacing: 2px;
          font-weight: 800;
        }

        h1 {
          font-size: clamp(27px, 5vw, 39px);
          margin: 13px 0;
          letter-spacing: -1px;
        }

        .connecting-description {
          color: #93a5c0;
          font-size: 14px;
          line-height: 1.7;
        }

        .connecting-status {
          display: inline-flex;
          align-items: center;
          padding: 9px 16px;
          border: 1px solid #3478ed55;
          border-radius: 30px;
          background: #15305a;
          color: #9fc2ff;
          font-size: 10px;
          font-weight: 900;
          margin: 15px 0 25px;
        }

        .connecting-status.online {
          color: #49e0b0;
          background: #10382e;
          border-color: #35d6a055;
        }

        .connecting-status.offline {
          color: #ff8585;
          background: #401e2a;
          border-color: #ff737355;
        }

        .connecting-panel {
          text-align: left;
          padding: 22px;
          background: #101c30;
          border: 1px solid #263b5c;
          border-radius: 18px;
          box-shadow: 0 20px 70px #0005;
        }

        .connecting-panel-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 23px;
        }

        .connecting-panel-heading h2 {
          font-size: 16px;
          margin: 0 0 6px;
        }

        .connecting-panel-heading p {
          color: #8195b3;
          font-size: 12px;
          margin: 0;
        }

        .connecting-progress-summary {
          padding: 0 0 20px;
        }

        .connecting-progress-label {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          color: #dce9ff;
          font-size: 12px;
          margin-bottom: 10px;
        }

        .connecting-progress-label b {
          color: #78aaff;
          font-variant-numeric: tabular-nums;
        }

        .connecting-progress-track {
          height: 9px;
          overflow: hidden;
          border-radius: 20px;
          background: #1c2b43;
          border: 1px solid #314664;
        }

        .connecting-progress-track span {
          display: block;
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(90deg, #2868e8, #48c8ff);
          transition: width 0.35s ease;
        }

        .connecting-progress-summary p {
          color: #8195b3;
          font-size: 11px;
          line-height: 1.5;
          margin: 9px 0 0;
        }

        .connecting-stage {
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 15px 0;
          border-top: 1px solid #ffffff0d;
        }

        .connecting-stage-icon {
          flex-shrink: 0;
          width: 31px;
          height: 31px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          background: #1c2b43;
          color: #879bb8;
          font-size: 12px;
          font-weight: 800;
        }

        .connecting-stage-icon.done {
          background: #124535;
          color: #43dfae;
        }

        .connecting-stage-icon.active {
          background: #183d78;
          color: #9fc2ff;
          border: 1px solid #4387ff;
        }

        .connecting-stage-copy {
          flex: 1;
        }

        .connecting-stage-copy strong {
          font-size: 13px;
        }

        .connecting-stage-copy p {
          color: #8295b1;
          font-size: 11px;
          margin: 5px 0 0;
        }

        .connecting-stage > span {
          color: #8397b5;
          font-size: 9px;
          font-weight: 900;
        }

        .connecting-spinner {
          width: 17px;
          height: 17px;
          border: 2px solid #314664;
          border-top-color: #4387ff;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        .connecting-auto {
          color: #91a8c9;
          font-size: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          margin: 20px 0;
        }

        .connecting-error {
          margin-top: 18px;
          padding: 13px;
          border-radius: 10px;
          background: #411d2b;
          color: #ff9a9a;
          font-size: 12px;
        }

        .connecting-success {
          margin-top: 20px;
          padding: 20px;
          background: #10382e;
          border: 1px solid #35d6a055;
          border-radius: 15px;
        }

        .connecting-success h2 {
          color: #50e3b5;
        }

        .connecting-success p {
          color: #a3cbbd;
          font-size: 13px;
        }

        .connecting-success a,
        .connecting-success button,
        .connecting-return {
          display: block;
          width: 100%;
          margin-top: 12px;
          padding: 13px;
          border: 0;
          border-radius: 9px;
          background: #2868e8;
          color: white;
          text-align: center;
          text-decoration: none;
          font-weight: 800;
          cursor: pointer;
        }

        .connecting-return {
          max-width: 350px;
          margin: 22px auto;
        }

        .connecting-id {
          display: block;
          color: #637895;
          font-size: 10px;
          margin-top: 28px;
          overflow-wrap: anywhere;
        }

        @media (max-width: 480px) {
          .connecting-container {
            margin-top: 35px;
          }

          .connecting-panel {
            padding: 16px;
          }

          .connecting-stage > span {
            font-size: 8px;
          }

          .connecting-secure {
            font-size: 8px;
          }
        }
      `}</style>
    </main>
  );
}
