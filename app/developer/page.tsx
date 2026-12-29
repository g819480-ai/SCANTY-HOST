"use client";

import Link from "next/link";
import { useState } from "react";

const baseUrl = "https://scanty-host.vercel.app/api";
const curlExample = `curl -X GET ${baseUrl}/health \\
  -H "Authorization: Bearer YOUR_API_KEY"`;

function Icon({ children }: { children: React.ReactNode }) {
  return <span className="api-icon" aria-hidden="true">{children}</span>;
}

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button className="copy-button" type="button" onClick={copy}>
      <span>{copied ? "✓" : "▣"}</span> {copied ? "Copied" : label}
    </button>
  );
}

export default function DeveloperApiPage() {
  return (
    <main className="api-page">
      <style jsx global>{`
        .api-page {
          min-height: 100vh;
          color: #edf3ff;
          background:
            radial-gradient(circle at 74% 7%, rgba(73, 103, 230, .2), transparent 27%),
            radial-gradient(circle at 4% 32%, rgba(54, 214, 161, .08), transparent 22%),
            #070c16;
          font-family: 'DM Sans', sans-serif;
        }

        .api-shell { width: min(1240px, calc(100% - 38px)); margin: 0 auto; }
        .api-nav { height: 76px; display: flex; align-items: center; justify-content: space-between; gap: 18px; border-bottom: 1px solid rgba(136, 157, 202, .14); }
        .api-brand { display: inline-flex; align-items: center; gap: 11px; color: #f8faff; text-decoration: none; }
        .api-brand-mark { display: grid; width: 37px; height: 37px; place-items: center; border: 1px solid rgba(152, 176, 255, .3); border-radius: 11px; background: linear-gradient(135deg, #6e8dff, #6747ca); color: #fff; font: 800 17px 'Space Grotesk'; box-shadow: 0 8px 24px rgba(71, 88, 207, .28); }
        .api-brand strong { display: block; font: 800 15px 'Space Grotesk'; letter-spacing: .5px; }
        .api-brand strong b { color: #9aaeff; }
        .api-brand small { display: block; margin-top: 2px; color: #7584a0; font-size: 8px; letter-spacing: 1.8px; }
        .api-nav-links { display: flex; align-items: center; gap: 8px; }
        .api-nav-links a { padding: 9px 12px; border-radius: 8px; color: #9caac3; font-size: 11px; text-decoration: none; }
        .api-nav-links a:hover { color: #fff; background: rgba(116, 142, 224, .12); }
        .api-nav-links .api-nav-cta { border: 1px solid rgba(126, 157, 255, .35); color: #c9d5ff; background: rgba(95, 119, 224, .12); }

        .api-hero { display: grid; grid-template-columns: minmax(0, 1fr) 390px; gap: 70px; align-items: center; padding: 86px 0 76px; }
        .api-eyebrow { display: inline-flex; align-items: center; gap: 8px; color: #89a5ff; font-size: 10px; font-weight: 800; letter-spacing: 2px; }
        .api-eyebrow i { width: 7px; height: 7px; border-radius: 50%; background: #55ddb2; box-shadow: 0 0 14px #55ddb2; }
        .api-hero h1 { max-width: 720px; margin: 20px 0 18px; color: #f5f8ff; font: 700 clamp(38px, 5vw, 66px)/1.04 'Space Grotesk'; letter-spacing: -2.8px; }
        .api-hero h1 span { background: linear-gradient(100deg, #92adff, #c19bff); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
        .api-hero-copy { max-width: 625px; margin: 0; color: #a0aec5; font-size: 15px; line-height: 1.8; }
        .api-hero-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 11px; margin-top: 28px; }
        .api-button { display: inline-flex; align-items: center; justify-content: center; min-height: 43px; padding: 0 16px; border-radius: 9px; font-size: 11px; font-weight: 800; text-decoration: none; }
        .api-button.primary { border: 1px solid #7691ff; color: #fff; background: linear-gradient(110deg, #5279e7, #7253d0); box-shadow: 0 10px 25px rgba(65, 91, 211, .23); }
        .api-button.secondary { border: 1px solid #2b3a58; color: #b7c5dd; background: #0d1626; }
        .api-button:hover { filter: brightness(1.1); }
        .api-hero-note { display: flex; align-items: center; gap: 9px; margin-top: 23px; color: #73829c; font-size: 10px; }
        .api-hero-note b { color: #62dfb2; font-weight: 800; }

        .api-terminal { position: relative; overflow: hidden; border: 1px solid #2a3b61; border-radius: 16px; background: linear-gradient(145deg, #101a2d, #0b1220); box-shadow: 0 25px 70px rgba(0,0,0,.35); }
        .api-terminal::before { position: absolute; inset: 0; background: linear-gradient(135deg, rgba(112, 137, 255, .1), transparent 42%); content: ''; pointer-events: none; }
        .api-terminal-top { position: relative; display: flex; align-items: center; justify-content: space-between; padding: 13px 15px; border-bottom: 1px solid #23324d; color: #7384a4; font-size: 9px; font-weight: 800; letter-spacing: 1px; }
        .api-dots { display: flex; gap: 5px; }
        .api-dots i { width: 7px; height: 7px; border-radius: 50%; background: #e0787c; }
        .api-dots i:nth-child(2) { background: #e2ba66; }
        .api-dots i:nth-child(3) { background: #5dd5aa; }
        .api-terminal pre { position: relative; min-height: 206px; margin: 0; padding: 23px 20px; color: #bac9ee; font: 11px/2.05 'SFMono-Regular', Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
        .api-terminal .pink { color: #bd9cff; }
        .api-terminal .green { color: #74dfb1; }
        .api-terminal .blue { color: #8caaff; }
        .api-terminal .dim { color: #61718e; }
        .api-terminal-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 15px; border-top: 1px solid #23324d; color: #71819c; font-size: 9px; }
        .api-terminal-foot span:first-child { color: #62dcaf; }
        .copy-button { display: inline-flex; align-items: center; gap: 5px; border: 1px solid #324665; border-radius: 6px; padding: 7px 9px; color: #b4c5ea; background: #14223a; font-size: 9px; cursor: pointer; }
        .copy-button:hover { border-color: #718fff; color: #fff; }

        .api-section { padding: 19px 0 83px; }
        .api-section-heading { display: flex; align-items: end; justify-content: space-between; gap: 20px; margin-bottom: 20px; }
        .api-section-heading h2 { margin: 0; color: #eff4ff; font: 600 24px 'Space Grotesk'; letter-spacing: -.7px; }
        .api-section-heading p { max-width: 480px; margin: 5px 0 0; color: #8090aa; font-size: 11px; line-height: 1.6; }
        .api-section-kicker { display: block; margin-bottom: 9px; color: #728fff; font-size: 9px; font-weight: 800; letter-spacing: 1.8px; }

        .api-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 66px; }
        .api-metric { display: flex; align-items: center; gap: 13px; padding: 17px; border: 1px solid #1d2b43; border-radius: 12px; background: rgba(15, 25, 42, .78); }
        .api-icon { display: grid; width: 34px; height: 34px; flex: 0 0 34px; place-items: center; border: 1px solid rgba(129, 155, 255, .2); border-radius: 10px; color: #a4b7ff; background: rgba(103, 129, 237, .13); font-size: 15px; }
        .api-metric strong, .api-metric span { display: block; }
        .api-metric strong { color: #e6edff; font: 700 13px 'Space Grotesk'; }
        .api-metric span { margin-top: 4px; color: #7f8ca4; font-size: 10px; }

        .api-docs-grid { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
        .api-card { border: 1px solid #1e2d46; border-radius: 14px; background: #0d1625; }
        .api-card-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 19px; border-bottom: 1px solid #1c2a41; }
        .api-card-header h3 { margin: 0; color: #edf3ff; font: 600 14px 'Space Grotesk'; }
        .api-card-header span { color: #71809a; font-size: 9px; }
        .api-endpoint { display: grid; grid-template-columns: 68px minmax(0, 1fr) 85px; align-items: center; gap: 13px; padding: 16px 19px; border-bottom: 1px solid #18263b; }
        .api-endpoint:last-child { border-bottom: 0; }
        .api-method { width: fit-content; padding: 5px 7px; border-radius: 5px; color: #70dfb2; background: #11352e; font: 800 8px 'SFMono-Regular', monospace; letter-spacing: .6px; }
        .api-endpoint:nth-child(3) .api-method { color: #9eb4ff; background: #19284b; }
        .api-endpoint:nth-child(4) .api-method { color: #e7c478; background: #382d1b; }
        .api-endpoint strong { display: block; color: #dce7fb; font: 11px 'SFMono-Regular', monospace; overflow-wrap: anywhere; }
        .api-endpoint small { display: block; margin-top: 5px; color: #71819b; font-size: 9px; line-height: 1.45; }
        .api-endpoint em { color: #8595b1; font-size: 9px; font-style: normal; text-align: right; }
        .api-auth-card { padding: 19px; }
        .api-auth-card h3 { margin: 0; color: #eef3ff; font: 600 14px 'Space Grotesk'; }
        .api-auth-card p { margin: 10px 0 17px; color: #8796ae; font-size: 10px; line-height: 1.7; }
        .api-auth-item { display: flex; align-items: flex-start; gap: 10px; margin-top: 14px; }
        .api-auth-item .api-icon { width: 28px; height: 28px; flex-basis: 28px; border-radius: 8px; font-size: 12px; }
        .api-auth-item strong { display: block; color: #dce7fa; font-size: 10px; }
        .api-auth-item span { display: block; margin-top: 4px; color: #74839c; font-size: 9px; line-height: 1.5; }
        .api-key-box { margin-top: 18px; padding: 11px; border: 1px dashed #33496f; border-radius: 8px; color: #98b0f1; background: #101e36; font: 9px 'SFMono-Regular', monospace; overflow-wrap: anywhere; }

        .api-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 13px; margin-top: 16px; }
        .api-step { min-height: 151px; padding: 19px; border: 1px solid #1e2d46; border-radius: 13px; background: linear-gradient(145deg, #101a2c, #0c1422); }
        .api-step-number { display: grid; width: 27px; height: 27px; place-items: center; border: 1px solid #40588b; border-radius: 8px; color: #a7baff; background: #172543; font: 700 11px 'Space Grotesk'; }
        .api-step h3 { margin: 17px 0 7px; color: #e8efff; font: 600 13px 'Space Grotesk'; }
        .api-step p { margin: 0; color: #7e8ca5; font-size: 10px; line-height: 1.65; }
        .api-step code { color: #9eb4ff; font: 10px 'SFMono-Regular', monospace; }

        .api-footer { display: flex; justify-content: space-between; gap: 14px; padding: 22px 0 32px; border-top: 1px solid rgba(136, 157, 202, .14); color: #687892; font-size: 9px; }
        .api-footer a { color: #98aaff; text-decoration: none; }
        .api-footer a:hover { text-decoration: underline; }

        @media (max-width: 880px) {
          .api-hero { grid-template-columns: 1fr; gap: 34px; padding: 65px 0 55px; }
          .api-terminal { max-width: 610px; }
          .api-docs-grid { grid-template-columns: 1fr; }
          .api-auth-card { display: grid; grid-template-columns: 1fr 1fr; column-gap: 18px; }
          .api-auth-card h3, .api-auth-card > p, .api-key-box { grid-column: 1 / -1; }
        }
        @media (max-width: 600px) {
          .api-shell { width: min(100% - 28px, 1240px); }
          .api-nav { height: 68px; }
          .api-nav-links a:not(.api-nav-cta) { display: none; }
          .api-hero { padding: 48px 0 45px; }
          .api-hero h1 { font-size: 40px; letter-spacing: -1.7px; }
          .api-hero-copy { font-size: 13px; }
          .api-metrics, .api-steps { grid-template-columns: 1fr; }
          .api-section-heading { display: block; }
          .api-section-heading p { margin-top: 9px; }
          .api-endpoint { grid-template-columns: 57px minmax(0, 1fr); gap: 9px; padding: 14px; }
          .api-endpoint em { grid-column: 2; text-align: left; }
          .api-auth-card { display: block; }
          .api-footer { display: block; line-height: 1.8; }
          .api-footer span { display: block; margin-top: 7px; }
        }
      `}</style>

      <div className="api-shell">
        <nav className="api-nav" aria-label="Developer navigation">
          <Link className="api-brand" href="/">
            <span className="api-brand-mark">S</span>
            <span><strong>SCANTY<b>HOST</b></strong><small>DEVELOPER PLATFORM</small></span>
          </Link>
          <div className="api-nav-links">
            <a href="#quickstart">Quickstart</a>
            <a href="#endpoints">Endpoints</a>
            <Link href="/support">Support</Link>
            <Link className="api-nav-cta" href="/">Back to dashboard</Link>
          </div>
        </nav>

        <section className="api-hero">
          <div>
            <span className="api-eyebrow"><i /> DEVELOPER API · V1.0</span>
            <h1>Build on top of <span>SCANTY HOST.</span></h1>
            <p className="api-hero-copy">A clean, reliable API for provisioning WhatsApp bot hosting, checking deployment health, and connecting your own workflow to the SCANTY HOST control plane.</p>
            <div className="api-hero-actions">
              <a className="api-button primary" href="#quickstart">Read the quickstart →</a>
              <a className="api-button secondary" href="#endpoints">Explore endpoints</a>
            </div>
            <div className="api-hero-note"><b>● Operational</b><span>·</span><span>API uptime monitored continuously</span></div>
          </div>

          <div className="api-terminal" id="quickstart">
            <div className="api-terminal-top"><span>QUICKSTART.SH</span><div className="api-dots"><i /><i /><i /></div></div>
            <pre><span className="dim">$ </span><span className="pink">curl</span> -X <span className="green">GET</span> \\
  <span className="blue">{baseUrl}/health</span> \\
  -H <span className="green">"Authorization: Bearer YOUR_API_KEY"</span>

<span className="dim">// response</span>
<span className="green">{`{`}</span>
  <span className="pink">"success"</span>: <span className="blue">true</span>,
  <span className="pink">"status"</span>: <span className="green">"operational"</span>
<span className="green">{`}`}</span></pre>
            <div className="api-terminal-foot"><span>● 200 OK · 142ms</span><CopyButton value={curlExample} /></div>
          </div>
        </section>

        <section className="api-section" aria-label="API highlights">
          <div className="api-metrics">
            <div className="api-metric"><Icon>⌁</Icon><div><strong>Fast by default</strong><span>Low-latency control plane</span></div></div>
            <div className="api-metric"><Icon>⌕</Icon><div><strong>Secure access</strong><span>Bearer token authentication</span></div></div>
            <div className="api-metric"><Icon>↗</Icon><div><strong>Built to scale</strong><span>Predictable JSON responses</span></div></div>
          </div>

          <div className="api-section-heading" id="endpoints">
            <div><span className="api-section-kicker">REFERENCE</span><h2>Core endpoints</h2></div>
            <p>Start with health checks, then connect deployment actions to your own internal tools and automation.</p>
          </div>

          <div className="api-docs-grid">
            <div className="api-card">
              <div className="api-card-header"><h3>API surface</h3><span>JSON · HTTPS</span></div>
              <div className="api-endpoint"><span className="api-method">GET</span><div><strong>/health</strong><small>Check API availability and service status.</small></div><em>Public</em></div>
              <div className="api-endpoint"><span className="api-method">GET</span><div><strong>/deploy/status</strong><small>Read the latest state of a bot deployment.</small></div><em>Protected</em></div>
              <div className="api-endpoint"><span className="api-method">POST</span><div><strong>/deploy</strong><small>Create a new managed WhatsApp bot deployment.</small></div><em>Protected</em></div>
            </div>

            <aside className="api-card api-auth-card">
              <h3>Authentication</h3>
              <p>Every protected request must include your API credential in the Authorization header.</p>
              <div className="api-auth-item"><Icon>⌁</Icon><div><strong>Bearer tokens</strong><span>Send credentials over HTTPS only.</span></div></div>
              <div className="api-auth-item"><Icon>◈</Icon><div><strong>Keep keys private</strong><span>Never expose a secret in browser code.</span></div></div>
              <div className="api-key-box">Authorization: Bearer YOUR_API_KEY</div>
            </aside>
          </div>

          <div className="api-section-heading" style={{ marginTop: 66 }}>
            <div><span className="api-section-kicker">GET STARTED</span><h2>From idea to integration</h2></div>
            <p>A focused workflow for shipping your first SCANTY HOST integration with confidence.</p>
          </div>
          <div className="api-steps">
            <article className="api-step"><span className="api-step-number">01</span><h3>Get your credentials</h3><p>Request or generate an API key from your SCANTY HOST account before making protected requests.</p></article>
            <article className="api-step"><span className="api-step-number">02</span><h3>Make a health check</h3><p>Call <code>/health</code> first to verify your base URL and request format.</p></article>
            <article className="api-step"><span className="api-step-number">03</span><h3>Ship your workflow</h3><p>Connect deployment status and hosting actions to your dashboard, bot, or automation.</p></article>
          </div>
        </section>

        <footer className="api-footer"><span>© {new Date().getFullYear()} SCANTY HOST · Developer Platform</span><span>Need help? <Link href="/support">Contact support →</Link></span></footer>
      </div>
    </main>
  );
}
