"use client";
import { useEffect, useState } from "react";
export default function DeveloperApiPanel() {
  const [data, setData] = useState<any>(null); const [secret, setSecret] = useState(""); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function load() { const response = await fetch("/api/developer/key", { cache: "no-store" }); if (response.ok) setData(await response.json()); }
  useEffect(() => { void load(); }, []);
  async function action(action: string) { setBusy(true); setMessage(""); setSecret(""); try { const response = await fetch("/api/developer/key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "Request failed"); setSecret(result.apiKey || ""); setMessage(action === "revoke" ? "API key revoked." : result.warning); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : "Request failed."); } finally { setBusy(false); } }
  if (!data) return <section className="api-panel"><p>Loading Developer API settings…</p></section>;
  return <section className="api-panel">
    <div className="api-panel-heading"><div><small>DEVELOPER ACCESS</small><h2>Developer API</h2><p>Build integrations on the same secure hosting and billing system used by SCANTY HOST.</p></div><a href="/developers">Read documentation →</a></div>
    <div className="api-grid"><article><small>API KEY</small><strong>{data.key ? `${data.key.prefix}••••••••` : "Not configured"}</strong><span>{data.key ? `Created ${new Date(data.key.createdAt).toLocaleDateString()}` : "Generate a key to get started"}</span>{data.key?.lastUsedAt && <span>Last used {new Date(data.key.lastUsedAt).toLocaleString()}</span>}</article><article><small>REQUESTS</small><strong>{data.usage.requests}</strong><span>{data.limits.requestsPerMinute} requests per minute</span></article><article><small>API DEPLOYMENTS</small><strong>{data.usage.deployments}</strong><span>Customer-owned deployments</span></article></div>
    {secret && <div className="api-secret"><strong>Copy your API key now</strong><code>{secret}</code><span>This secret is shown once and is not stored in readable form.</span></div>}
    {message && <p role="status" className="api-message">{message}</p>}
    <div className="api-actions"><button type="button" disabled={busy} onClick={() => action(data.key ? "regenerate" : "generate")}>{busy ? "Working…" : data.key ? "Regenerate API key" : "Generate API key"}</button>{data.key && <button type="button" className="danger" disabled={busy} onClick={() => { if (window.confirm("Revoke this API key? Existing integrations will stop working.")) void action("revoke"); }}>Revoke key</button>}</div>
  </section>;
}
