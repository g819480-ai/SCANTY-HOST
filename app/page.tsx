
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { bots } from "@/lib/bots";
import { verifySessionToken } from "@/lib/auth";
import { findUserByEmail } from "@/lib/users";

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get("scanty_session")?.value;

  if (!token) redirect("/login");

  const session = await verifySessionToken(token);

  if (!session) redirect("/login");

  const user = await findUserByEmail(session.email);

  if (!user || user._id.toString() !== session.userId) {
    redirect("/login");
  }

  return (
    <main className="layout">
      <aside className="sidebar">
        <div className="brand">
          <b>S</b> SCANTY<span>HOST</span>
        </div>

        <small className="side-label">WORKSPACE</small>

        <nav>
          <a className="active" href="#overview">⌂ Overview</a>
          <a href="#deploy">＋ Deploy a bot</a>
          <a href="#instances">▣ My bots</a>
          <a href="#wallet">◈ Wallet</a>
        </nav>

        <div className="side-bottom">
          <span>● SCANTY HOST</span>
          <small>Bot hosting control panel</small>
        </div>
      </aside>

      <section className="content">
        <header>
          <div>
            <small>CONTROL PANEL</small>
            <h1>Overview</h1>
          </div>

          <div>
            <span className="system-status">● Platform online</span>
            <p>{user.name}</p>
            <form action="/api/auth/logout" method="POST">
              <button type="submit">Sign out</button>
            </form>
          </div>
        </header>

        <section className="hero" id="overview">
          <small>YOUR BOT INFRASTRUCTURE</small>
          <h2>
            Welcome to <span>SCANTY HOST</span>
          </h2>
          <p>
            Deploy, connect and manage your WhatsApp bots
            from one control panel.
          </p>
          <a href="#deploy">Explore bot catalog →</a>
        </section>

        <section className="stats">
          <article>
            <small>BOT TEMPLATES</small>
            <strong>{bots.length}</strong>
            <span>Catalog entries</span>
          </article>

          <article>
            <small>AVAILABLE TEMPLATES</small>
            <strong>
              {bots.filter(bot => bot.status === "available").length}
            </strong>
            <span>Currently enabled</span>
          </article>

          <article>
            <small>RUNNING BOTS</small>
            <strong>—</strong>
            <span>Live provider data pending</span>
          </article>

          <article id="wallet">
            <small>WALLET BALANCE</small>
            <strong>—</strong>
            <span>Wallet setup pending</span>
          </article>
        </section>

        <section id="deploy">
          <small className="section-label">GET STARTED</small>
          <h2>Deploy a bot</h2>
          <p className="sub">
            Select a bot from the hosting catalog.
          </p>

          <div className="bot-grid">
            {bots.map(bot => (
              <article className="bot-card" key={bot.id}>
                <div className="bot-top">
                  <b className="bot-logo">
                    {bot.name.charAt(0)}
                  </b>

                  <span
                    className={
                      bot.status === "available"
                        ? "available"
                        : "coming"
                    }
                  >
                    {bot.status === "available"
                      ? "Available"
                      : "Coming soon"}
                  </span>
                </div>

                <h3>{bot.name}</h3>
                <p>{bot.description}</p>

                <div className="bot-requirements">
                  <small>WHATSAPP BOT</small>
                  <span>Session ID required</span>
                </div>

                <button disabled>
                  Deployment setup pending →
                </button>
              </article>
            ))}
          </div>
        </section>

        <section className="instances" id="instances">
          <small className="section-label">YOUR INFRASTRUCTURE</small>
          <h2>My bots</h2>

          <div className="empty">
            <b>No deployed bots yet</b>
            <span>
              Your actual hosted services will appear here
              after deployment integration is complete.
            </span>
          </div>
        </section>

        <footer>
          © 2026 SCANTY HOST
          <span>WhatsApp Bot Hosting Platform</span>
        </footer>
      </section>
    </main>
  );
}
