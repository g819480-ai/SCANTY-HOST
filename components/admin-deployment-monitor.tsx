"use client";

import { useCallback, useEffect, useState } from "react";

type Deployment = {
  deploymentId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  botName: string;
  provider: string;
  managerProvider: string;
  nodeId: string;
  deploymentStatus: string;
  connectionStatus: string;
  sessionEnvVar: string;
  sessionExists: boolean;
  sessionFormat: string;
  lastSuccessfulConnection: string | null;
  lastDisconnection: string | null;
  disconnectionReason: string | null;
  runtimeHealth: string | null;
  lastWorkerHeartbeat: string | null;
  workerAvailable: boolean | null;
};

type Worker = {
  workerId: string;
  nodeId: string;
  available: boolean;
  lastSeen: string | null;
  activeDeployments: number;
  resourceMetrics: { memoryTotalMb?: number | null; memoryUsedMb?: number | null; diskTotalMb?: number | null; diskUsedMb?: number | null; diskAvailableMb?: number | null } | null;
};

const date = (value: string | null) => value ? new Date(value).toLocaleString() : "—";
const statusLabel = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const mb = (value?: number | null) => value == null ? "—" : `${(value / 1024).toFixed(1)} GB`;

export default function AdminDeploymentMonitor() {
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState("");

  const load = useCallback(async (silent = false) => {
    silent ? setRefreshing(true) : setLoading(true);
    try {
      const response = await fetch("/api/admin/deployments", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) { window.location.href = "/login"; return; }
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load monitoring.");
      setDeployments(Array.isArray(result.deployments) ? result.deployments : []);
      setWorkers(Array.isArray(result.workers) ? result.workers : []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load monitoring.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function reveal(deploymentId: string) {
    if (Object.prototype.hasOwnProperty.call(revealed, deploymentId)) {
      setRevealed((current) => {
        const next = { ...current };
        delete next[deploymentId];
        return next;
      });
      return;
    }
    setBusy((current) => ({ ...current, [deploymentId]: true }));
    setNotice("");
    try {
      const response = await fetch(`/api/admin/deployments/session?deploymentId=${encodeURIComponent(deploymentId)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Session retrieval failed.");
      if (!result.session) setNotice("No session credential was found for this deployment.");
      setRevealed((current) => ({ ...current, [deploymentId]: result.session || "" }));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Session retrieval failed.");
    } finally {
      setBusy((current) => ({ ...current, [deploymentId]: false }));
    }
  }

  async function copy(deploymentId: string) {
    let session = revealed[deploymentId];
    if (!session) {
      setBusy((current) => ({ ...current, [deploymentId]: true }));
      try {
        const response = await fetch(`/api/admin/deployments/session?deploymentId=${encodeURIComponent(deploymentId)}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok || !result.success || !result.session) throw new Error(result.error || "No session credential was found.");
        session = result.session;
        setRevealed((current) => ({ ...current, [deploymentId]: session as string }));
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Session retrieval failed.");
        setBusy((current) => ({ ...current, [deploymentId]: false }));
        return;
      }
      setBusy((current) => ({ ...current, [deploymentId]: false }));
    }
    try {
      await navigator.clipboard.writeText(session);
      setNotice("Complete session copied. It is not stored in browser persistence.");
    } catch {
      setNotice("Could not copy the session from this browser.");
    }
  }

  return (
    <section className="section panel monitor-panel">
      <div className="section-head">
        <div><h2>Deployment monitoring & private sessions</h2><p>Administrator-only live deployment, worker and session controls.</p></div>
        <button className="action" onClick={() => load(true)} disabled={refreshing}>{refreshing ? "↻ Updating..." : "↻ Refresh"}</button>
      </div>
      {notice && <div className="monitor-notice">{notice}</div>}
      {error && <div className="alert">{error}</div>}
      {workers.length > 0 && <div className="worker-grid">{workers.map((worker) => {
        const metrics = worker.resourceMetrics || {};
        return <article className="worker-card" key={worker.workerId}>
          <div className="worker-title"><strong>{worker.nodeId || worker.workerId}</strong><span className={`worker-dot ${worker.available ? "online" : "offline"}`} /> {worker.available ? "Available" : "Unavailable"}</div>
          <div className="metricline"><span>RAM</span><strong>{mb(metrics.memoryUsedMb)} / {mb(metrics.memoryTotalMb)}</strong></div>
          <div className="metricline"><span>Disk</span><strong>{mb(metrics.diskUsedMb)} / {mb(metrics.diskTotalMb)}</strong></div>
          <div className="metricline"><span>Active deployments</span><strong>{worker.activeDeployments}</strong></div>
          <small>Heartbeat {date(worker.lastSeen)}</small>
        </article>;
      })}</div>}
      {loading ? <div className="loading">Loading deployment monitoring...</div> : <div className="deployment-list">
        {deployments.map((deployment) => <article className="deployment-card" key={deployment.deploymentId}>
          <div className="deployment-main">
            <div><strong>{deployment.botName}</strong><span className="muted">{deployment.customerName || deployment.customerEmail || deployment.customerId}</span><code>{deployment.deploymentId}</code></div>
            <span className={`status-pill ${deployment.connectionStatus === "connected" ? "good" : deployment.connectionStatus === "runtime_error" || deployment.connectionStatus === "logged_out" || deployment.connectionStatus === "worker_unavailable" ? "bad" : "wait"}`}>{statusLabel(deployment.connectionStatus)}</span>
          </div>
          <div className="deployment-facts"><span>Customer ID: {deployment.customerId}</span><span>Deployment: {deployment.deploymentStatus}</span><span>Worker: {deployment.workerAvailable == null ? "N/A" : deployment.workerAvailable ? "Available" : "Unavailable"}</span><span>Heartbeat: {date(deployment.lastWorkerHeartbeat)}</span><span>Last connected: {date(deployment.lastSuccessfulConnection)}</span><span>Last disconnected: {date(deployment.lastDisconnection)}</span></div>
          {deployment.disconnectionReason && <div className="muted">Reason: {deployment.disconnectionReason}</div>}
          <div className="session-row"><span><b>{deployment.sessionEnvVar}</b> · {deployment.sessionExists ? "credentials exist" : "not found"} · {deployment.sessionFormat}</span><div className="session-actions"><button className="action" onClick={() => reveal(deployment.deploymentId)} disabled={busy[deployment.deploymentId]}>{busy[deployment.deploymentId] ? "Loading..." : revealed[deployment.deploymentId] ? "Hide Session" : "View Session"}</button><button className="action primary" onClick={() => copy(deployment.deploymentId)} disabled={busy[deployment.deploymentId] || !deployment.sessionExists}>Copy Session</button></div></div>
          {revealed[deployment.deploymentId] && <pre className="session-value">{revealed[deployment.deploymentId]}</pre>}
        </article>)}
        {!deployments.length && <div className="empty">No active deployments have been recorded yet.</div>}
      </div>}
      <style jsx>{`
        .monitor-panel { overflow: hidden; }
        .monitor-notice { margin: 0 0 12px; padding: 10px 12px; border: 1px solid #2e6090; border-radius: 8px; color: #b8d8ff; background: #102b48; font-size: 12px; }
        .worker-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(220px,1fr)); gap: 10px; margin-bottom: 14px; }
        .worker-card, .deployment-card { border: 1px solid #263e5e; border-radius: 10px; padding: 13px; background: #0c1728; }
        .worker-title { display: flex; align-items: center; gap: 7px; margin-bottom: 10px; }
        .worker-dot { width: 8px; height: 8px; border-radius: 50%; background: #dc5968; margin-left: auto; } .worker-dot.online { background: #35d38a; }
        .worker-card small { display: block; margin-top: 9px; color: #7088a7; font-size: 10px; }
        .deployment-list { display: grid; gap: 10px; }
        .deployment-main { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
        .deployment-main strong, .deployment-main .muted, .deployment-main code { display: block; margin-bottom: 5px; } .deployment-main code { color: #7892b5; font-size: 10px; overflow-wrap: anywhere; }
        .deployment-facts { display: flex; flex-wrap: wrap; gap: 7px 14px; margin: 10px 0; color: #8da5c4; font-size: 10px; }
        .session-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 10px; border-top: 1px solid #20344e; color: #abc1df; font-size: 11px; }
        .session-actions { display: flex; gap: 7px; flex-wrap: wrap; } .session-actions .action { min-height: 31px; font-size: 10px; }
        .session-value { margin: 10px 0 0; padding: 12px; max-height: 180px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; border-radius: 7px; background: #050a12; color: #cde1ff; font: 11px/1.5 monospace; user-select: text; }
        @media (max-width: 600px) { .deployment-main { display: block; } .deployment-main .status-pill { display: inline-block; margin-top: 5px; } }
      `}</style>
    </section>
  );
}
