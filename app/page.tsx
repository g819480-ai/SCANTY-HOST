
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { verifySession } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDashboardData } from "@/lib/dashboard";

export default async function DashboardPage() {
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

  const name =
    user.name?.trim() ||
    user.email.split("@")[0] ||
    "User";

  const activeBots = dashboard.bots.filter((bot) =>
    ["running", "online", "active"].includes(
      bot.status.toLowerCase()
    )
  ).length;

  const stoppedBots = dashboard.bots.length - activeBots;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <b>S</b> SCANTY<span>HOST</span>
        </div>

        <div className="side-label">MAIN MENU</div>

        <nav>
          <Link href="/" className="active">▦ Dashboard</Link>
          <Link href="/deploy">＋ Deploy Bot</Link>
          <a href="#my-bots">▣ My Bots</a>
          <a href="#wallet">◈ Wallet</a>
          <a href="#account">◎ My Account</a>
        </nav>

        <div className="side-bottom">
          <strong>ACCOUNT STATUS</strong>
          <span> ● Account active</span>
          <small>{user.email}</small>
        </div>
      </aside>

      <main className="content">
        <header>
          <div>
            <small>SCANTY HOST / CONTROL PANEL</small>
            <h1>Dashboard</h1>
          </div>

          <div className="system-status">
            ● Hosting Control Panel
          </div>
        </header>

        <section className="hero">
          <small>YOUR HOSTING SPACE</small>
          <h2>
            Welcome back, <span>{name}</span>
          </h2>
          <p>
            Manage your WhatsApp bot deployments, account and hosting
            resources from one place.
          </p>

          <Link href="/deploy">＋ Deploy a WhatsApp Bot</Link>
        </section>

        <section className="stats" id="wallet">
          <article>
            <small>WALLET BALANCE</small>
            <strong>
              GHS {dashboard.walletBalance.toFixed(2)}
            </strong>
            <span>Current account balance</span>
          </article>

          <article>
            <small>TOTAL BOTS</small>
            <strong>{dashboard.bots.length}</strong>
            <span>Registered deployments</span>
          </article>

          <article>
            <small>ACTIVE BOTS</small>
            <strong>{activeBots}</strong>
            <span>Running or online</span>
          </article>

          <article>
            <small>OTHER STATUSES</small>
            <strong>{stoppedBots}</strong>
            <span>Not currently running</span>
          </article>
        </section>

        <section>
          <h2>Deploy a WhatsApp Bot</h2>
          <p className="sub">
            Select a supported bot and configure your hosting service.
          </p>

          <div className="bot-grid">
            <article className="bot-card">
              <div className="bot-top">
                <div className="bot-logo">S</div>
                <span className="available">AVAILABLE</span>
              </div>

              <h3>SCANTY MD BOT</h3>
              <p>
                WhatsApp automation with commands, utilities and
                messaging features.
              </p>

              <div className="bot-requirements">
                <small>DEPLOYMENT</small>
                <span>WhatsApp Session ID required</span>
                <span>Isolated hosting service</span>
              </div>

              <Link href="/deploy" className="deploy-link">
                Configure Deployment →
              </Link>
            </article>

            <article className="bot-card">
              <div className="bot-top">
                <div className="bot-logo">B</div>
                <span className="available">AVAILABLE</span>
              </div>

              <h3>BWM-XMD</h3>
              <p>
                Feature-rich WhatsApp bot with automation, media
                and utility commands.
              </p>

              <div className="bot-requirements">
                <small>DEPLOYMENT</small>
                <span>WhatsApp Session ID required</span>
                <span>Isolated hosting service</span>
              </div>

              <Link href="/deploy" className="deploy-link">
                Configure Deployment →
              </Link>
            </article>

            <article className="bot-card">
              <div className="bot-top">
                <div className="bot-logo">K</div>
                <span className="coming">COMING SOON</span>
              </div>

              <h3>KEITH-MD</h3>
              <p>
                WhatsApp automation bot planned for the SCANTY HOST
                platform.
              </p>

              <div className="bot-requirements">
                <small>DEPLOYMENT</small>
                <span>Not yet available</span>
              </div>

              <button type="button" disabled>
                Not Available Yet
              </button>
            </article>
          </div>
        </section>

        <section className="instances" id="my-bots">
          <h2>My Deployed Bots</h2>
          <p className="sub">
            Live records associated with your account.
          </p>

          {dashboard.bots.length === 0 ? (
            <div className="empty">
              <strong>No deployed bots yet</strong>
              <span>
                Your actual deployments will appear here after
                successful deployment.
              </span>
              <Link href="/deploy">Deploy your first bot →</Link>
            </div>
          ) : (
            <div className="bot-grid">
              {dashboard.bots.map((bot) => (
                <article className="bot-card" key={bot.id}>
                  <div className="bot-top">
                    <div className="bot-logo">🤖</div>
                    <span
                      className={
                        ["running", "online", "active"].includes(
                          bot.status.toLowerCase()
                        )
                          ? "available"
                          : "coming"
                      }
                    >
                      {bot.status.toUpperCase()}
                    </span>
                  </div>

                  <h3>{bot.name}</h3>
                  <p>{bot.type}</p>

                  {bot.serviceId && (
                    <div className="bot-requirements">
                      <small>SERVICE ID</small>
                      <span>{bot.serviceId}</span>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="instances" id="account">
          <h2>Account Information</h2>
          <div className="bot-card">
            <div className="bot-requirements">
              <small>ACCOUNT NAME</small>
              <span>{name}</span>
              <small>EMAIL ADDRESS</small>
              <span>{user.email}</span>
              <small>ACCOUNT ROLE</small>
              <span>{user.role}</span>
            </div>
          </div>
        </section>

        <footer>
          © {new Date().getFullYear()} SCANTY HOST.
          <span>WhatsApp Bot Hosting Platform</span>
        </footer>
      </main>
    </div>
  );
}
