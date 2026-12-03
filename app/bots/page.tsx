import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { verifySession } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDashboardData } from "@/lib/dashboard";
import MobileSidebar from "@/components/mobile-sidebar";
import AddDaysButton from "@/components/add-days-button";
import RestartBotButton from "@/components/restart-bot-button";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function expiryInfo(value: unknown) {
  if (!value) return "No expiry date";

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return "Expiry unavailable";
  }

  const days = Math.ceil(
    (date.getTime() - Date.now()) / 86400000
  );

  if (days <= 0) return "Expired";

  return `${days} day${days === 1 ? "" : "s"} remaining`;
}

function statusColor(status: string) {
  const value = status.toLowerCase();

  if (
    ["ready", "running", "online", "active", "live"].includes(value)
  ) {
    return "#36d6a1";
  }

  if (
    ["failed", "error", "stopped", "suspended"].includes(value)
  ) {
    return "#ff7373";
  }

  return "#65a3ff";
}

function statusLabel(status: string) {
  const value = status.toLowerCase();

  if (["ready", "running", "online", "active", "live"].includes(value)) {
    return "ONLINE";
  }

  if (["failed", "error"].includes(value)) return "FAILED";
  if (["stopped", "suspended"].includes(value)) return "STOPPED";

  return "BUILDING";
}

export default async function MyBotsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("scanty_session")?.value;

  if (!token) redirect("/login");

  let session;

  try {
    session = await verifySession(token);
  } catch {
    redirect("/login");
  }

  const user = await getUserById(session.sub);

  if (!user) redirect("/login");

  const dashboard = await getDashboardData(session.sub);

  return (
    <div className="layout">
      <MobileSidebar email={user.email} />

      <aside className="sidebar">
        <div className="brand">
          <b>S</b> SCANTY <span>HOST</span>
        </div>

        <div className="side-label">MAIN MENU</div>

        <nav>
          <Link href="/">▦ Dashboard</Link>
          <Link href="/deposit">＋ Make a Deposit</Link>
          <Link href="/#marketplace">＋ Deploy Bot</Link>
          <Link href="/bots" className="active">▣ My Bots</Link>
          <Link href="/#wallet">◈ Wallet</Link>
          <Link href="/#account">◎ My Account</Link>
        </nav>

        <div className="side-bottom">
          <strong>ACCOUNT STATUS</strong>
          <span>● Account active</span>
          <small>{user.email}</small>
        </div>
      </aside>

      <main className="content">
        <header>
          <div>
            <small>SCANTY HOST / BOT MANAGEMENT</small>
            <h1>My Bots</h1>
          </div>

          <div className="system-status">
            ● Hosting Control Panel
          </div>
        </header>

        <section
          className="hero"
          style={{
            background:
              "radial-gradient(ellipse at 80% 30%, #2765c455, transparent 42%), linear-gradient(110deg, #10264a, #102b50)",
            borderColor: "#28518b",
          }}
        >
          <small>YOUR DEPLOYMENTS</small>
          <h2>
            Manage your <span>bots</span>
          </h2>
          <p>
            Monitor deployment status, restart your Render services
            and manage your hosting subscriptions.
          </p>
          <Link href="/#marketplace">＋ Deploy another bot</Link>
        </section>

        <section className="stats">
          <article>
            <small>TOTAL BOTS</small>
            <strong>{dashboard.bots.length}</strong>
            <span>Your registered deployments</span>
          </article>

          <article>
            <small>ONLINE</small>
            <strong>
              {dashboard.bots.filter((bot) =>
                ["ready", "running", "online", "active", "live"].includes(
                  bot.status.toLowerCase()
                )
              ).length}
            </strong>
            <span>Currently running</span>
          </article>

          <article>
            <small>BUILDING / OTHER</small>
            <strong>
              {dashboard.bots.filter((bot) =>
                !["ready", "running", "online", "active", "live"].includes(
                  bot.status.toLowerCase()
                )
              ).length}
            </strong>
            <span>Other deployment states</span>
          </article>

          <article>
            <small>WALLET BALANCE</small>
            <strong>
              GHS {Number(dashboard.walletBalance || 0).toFixed(2)}
            </strong>
            <span>Available account balance</span>
          </article>
        </section>

        <section className="instances">
          <h2>Deployed Bots</h2>
          <p className="sub">
            Your services and their current hosting information.
          </p>

          {dashboard.bots.length === 0 ? (
            <div className="empty">
              <strong>No deployed bots yet</strong>
              <span>
                Your deployments will appear here after you deploy a bot.
              </span>
              <Link href="/#marketplace">Deploy your first bot →</Link>
            </div>
          ) : (
            <div className="bot-grid">
              {dashboard.bots.map((bot) => {
                const status = statusLabel(bot.status);
                const color = statusColor(bot.status);

                return (
                  <article className="bot-card" key={bot.deploymentId}>
                    <div className="bot-image-wrap">
                      <div
                        className="bot-image"
                        style={{
                          display: "grid",
                          placeItems: "center",
                          background: "#1d3e70",
                          color: "#a9c8ff",
                          fontSize: "28px",
                          fontWeight: 900,
                        }}
                      >
                        {bot.name.slice(0, 1).toUpperCase()}
                      </div>

                      <span
                        className="available"
                        style={{
                          color,
                          background: `${color}18`,
                          border: `1px solid ${color}55`,
                        }}
                      >
                        ● {status}
                      </span>
                    </div>

                    <h3>{bot.name}</h3>
                    <p>{bot.type} · {bot.provider.toUpperCase()}</p>

                    <div className="bot-requirements">
                      <small>DEPLOYMENT ID</small>
                      <span>{bot.deploymentId}</span>

                      <small>RENDER SERVICE</small>
                      <span>{bot.serviceId || "Not available"}</span>

                      <small>DEPLOYMENT STATUS</small>
                      <span>{bot.providerStatus || bot.status}</span>

                      <small>HOSTING EXPIRY</small>
                      <span>{expiryInfo(bot.expiresAt)}</span>

                      {bot.createdAt && (
                        <>
                          <small>DEPLOYED ON</small>
                          <span>
                            {new Date(String(bot.createdAt)).toLocaleString()}
                          </span>
                        </>
                      )}
                    </div>

                    {bot.url && (
                      <a
                        href={bot.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="deploy-link"
                        style={{
                          display: "block",
                          textAlign: "center",
                          textDecoration: "none",
                          marginTop: "12px",
                        }}
                      >
                        Open Bot Service ↗
                      </a>
                    )}

                    {bot.provider === "render" && (
                      <div style={{ marginTop: "10px" }}>
                        <RestartBotButton
                          deploymentId={bot.deploymentId}
                          disabled={!bot.serviceId}
                        />
                      </div>
                    )}

                    <AddDaysButton botId={bot.id} />
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer>
          © {new Date().getFullYear()} SCANTY HOST.
          <span>WhatsApp Bot Hosting Platform</span>
        </footer>
      </main>
    </div>
  );
}
