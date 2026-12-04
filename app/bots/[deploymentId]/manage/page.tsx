"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type EnvVar = {
  key: string;
  value: string;
};

export default function ManageBotPage() {
  const params = useParams<{ deploymentId: string }>();
  const deploymentId = decodeURIComponent(params.deploymentId);

  const [envVars, setEnvVars] = useState<EnvVar[]>([]);
  const [sessionKey, setSessionKey] = useState("SESSION_ID");
  const [session, setSession] = useState("");
  const [pairingUrl, setPairingUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [showNewSession, setShowNewSession] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch(
          `/api/bots/manage?deploymentId=${encodeURIComponent(deploymentId)}`,
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load bot.");
        }

        const variables: EnvVar[] = data.envVars || [];

        setEnvVars(variables);
        setSessionKey(data.sessionKey || "SESSION_ID");
        setSession(
          variables.find(
            (item) => item.key === (data.sessionKey || "SESSION_ID")
          )?.value || ""
        );
        setPairingUrl(data.pairingUrl || "");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not load bot."
        );
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [deploymentId]);

  function updateVariable(key: string, value: string) {
    setEnvVars((current) => {
      const exists = current.some((item) => item.key === key);

      if (!exists) return [...current, { key, value }];

      return current.map((item) =>
        item.key === key ? { ...item, value } : item
      );
    });
  }

  async function copyOldSession() {
    try {
      await navigator.clipboard.writeText(session);
      setMessage("Old session copied.");
      setError("");
    } catch {
      setError("Could not copy the old session.");
    }
  }

  async function saveChanges() {
    if (!session.trim()) {
      setError(`${sessionKey} is required.`);
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    const updated = envVars.map((item) =>
      item.key === sessionKey
        ? { ...item, value: session.trim() }
        : item
    );

    if (!updated.some((item) => item.key === sessionKey)) {
      updated.push({ key: sessionKey, value: session.trim() });
    }

    try {
      const response = await fetch("/api/bots/manage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deploymentId,
          envVars: updated,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Update failed.");
      }

      setMessage("Saved successfully. Your existing bot is restarting.");
      setTimeout(() => {
        window.location.href = "/bots";
      }, 2500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Update failed."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="manage-page">
        <p>Loading bot settings...</p>
      </main>
    );
  }

  const optionalVars = envVars.filter(
    (item) => item.key !== sessionKey
  );

  return (
    <main className="manage-page">
      <style jsx>{`
        .manage-page {
          min-height: 100vh;
          padding: 28px 16px;
          background: #080f1d;
          color: #edf3ff;
        }

        .manage-container {
          max-width: 720px;
          margin: auto;
        }

        .back {
          color: #83b2ff;
          text-decoration: none;
          font-size: 13px;
        }

        .panel {
          margin-top: 22px;
          padding: 22px;
          background: #101b2d;
          border: 1px solid #29405f;
          border-radius: 13px;
        }

        .eyebrow {
          color: #7fa8e6;
          font-size: 10px;
          letter-spacing: 1.7px;
          font-weight: 800;
        }

        h1 {
          font-size: 24px;
          margin: 9px 0;
        }

        .muted {
          color: #91a3bd;
          font-size: 13px;
          line-height: 1.6;
        }

        label {
          display: block;
          margin: 22px 0 8px;
          color: #a9bfdf;
          font-size: 11px;
          font-weight: 800;
        }

        input {
          width: 100%;
          box-sizing: border-box;
          padding: 13px;
          border-radius: 8px;
          border: 1px solid #344e70;
          background: #091426;
          color: white;
          outline: none;
        }

        .buttons {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 12px;
        }

        button, .link-button {
          padding: 11px 14px;
          border-radius: 8px;
          border: 1px solid #34557f;
          background: #193557;
          color: white;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          text-decoration: none;
        }

        .primary {
          background: #2466c9;
          border-color: #3478e8;
        }

        .optional {
          width: 100%;
          margin-top: 20px;
          text-align: left;
        }

        .variable {
          margin-top: 15px;
        }

        .variable label {
          margin-top: 0;
        }

        .save {
          width: 100%;
          margin-top: 22px;
          padding: 15px;
          background: #2466c9;
          border: 0;
        }

        .cancel {
          display: block;
          text-align: center;
          margin-top: 14px;
          color: #9db7db;
          text-decoration: none;
          font-size: 13px;
        }

        .notice {
          padding: 12px;
          margin-top: 14px;
          border-radius: 8px;
          font-size: 13px;
          overflow-wrap: anywhere;
        }

        .error {
          background: #48242d;
          color: #ff9ba5;
        }

        .success {
          background: #123d35;
          color: #5be2b1;
        }
      `}</style>

      <div className="manage-container">
        <Link href="/bots" className="back">
          ← Back to My Bots
        </Link>

        <section className="panel">
          <div className="eyebrow">SCANTY HOST / BOT MANAGEMENT</div>
          <h1>Edit Environment Variables</h1>

          <p className="muted">
            Deployment ID: {deploymentId}
            <br />
            Changes will restart the existing bot.
          </p>

          <label htmlFor="session">WHATSAPP SESSION ID</label>

          <input
            id="session"
            type="password"
            value={session}
            onChange={(event) => setSession(event.target.value)}
            placeholder="Enter your new Session ID"
            autoComplete="off"
          />

          <div className="buttons">
            <button type="button" onClick={copyOldSession}>
              Copy Old Session
            </button>

            {pairingUrl ? (
              <a
                className="link-button primary"
                href={pairingUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Get New Session ID ↗
              </a>
            ) : (
              <button
                type="button"
                disabled
                title="No external pairing website is configured for this bot."
              >
                Pairing website unavailable
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNewSession(!showNewSession)}
            >
              Change Session
            </button>
          </div>

          {showNewSession && (
            <p className="muted">
              Enter the new Session ID in the field above, then select
              Update and Restart Bot.
            </p>
          )}

          <button
            type="button"
            className="optional"
            onClick={() => setShowOptional(!showOptional)}
          >
            {showOptional ? "−" : "+"} Optional Variables ({optionalVars.length})
          </button>

          {showOptional && (
            <div>
              {optionalVars.map((item) => (
                <div className="variable" key={item.key}>
                  <label htmlFor={`env-${item.key}`}>{item.key}</label>
                  <input
                    id={`env-${item.key}`}
                    value={item.value}
                    onChange={(event) =>
                      updateVariable(item.key, event.target.value)
                    }
                    autoComplete="off"
                  />
                </div>
              ))}
            </div>
          )}

          {error && <div className="notice error">{error}</div>}
          {message && <div className="notice success">{message}</div>}

          <button
            type="button"
            className="save"
            onClick={saveChanges}
            disabled={saving}
          >
            {saving ? "Updating Bot..." : "Update and Restart Bot"}
          </button>

          <Link href="/bots" className="cancel">
            Cancel
          </Link>
        </section>
      </div>
    </main>
  );
}
