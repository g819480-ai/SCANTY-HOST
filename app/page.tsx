
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { verifySession } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDashboardData } from "@/lib/dashboard";
import { BOTS } from "@/lib/bots";
import { isListedForCustomers } from "@/lib/deployment-config";
import DashboardLatency from "@/components/dashboard-latency";
import MobileSidebar from "@/components/mobile-sidebar";
import CommunityLinks from "@/components/community-links";
import AddDaysButton from "@/components/add-days-button";
import NotificationCenter from "@/components/notification-center";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("scanty_session")?.value;

  if (!token) {
    redirect("/login");
  }

  let session;

  try {
    session = await verifySession(token);
  } catch {
    redirect("/login");
  }

  let user;

  try {
    user = await getUserById(session.sub);
  } catch {
    redirect("/login");
  }

  if (!user) {
    redirect("/login");
  }

  let dashboard;

  try {
    dashboard = await getDashboardData(session.sub);
  } catch (error) {
    console.error("Dashboard data error:", error);

    dashboard = {
      walletBalance: 0,
      bots: [],
    };
  }

  const name =
    user.name?.trim() ||
    user.email.split("@")[0] ||
    "User";

  const activeBots = dashboard.bots.filter((bot) =>
    ["ready", "live", "running", "online", "active"].includes(
      bot.status.toLowerCase()
    )
  ).length;

  const stoppedBots =
    dashboard.bots.length - activeBots;

  function getBotImage(botName: string) {
    const bot = BOTS.find(
      (item) =>
        item.name.toLowerCase() ===
        botName.toLowerCase()
    );

    return bot?.image || "/bots/default-bot.jpg";
  }

  function getExpiryInfo(expiresAt: unknown) {
    if (!expiresAt) {
      return {
        text: "No expiry date",
        days: null,
      };
    }

    const expiry = new Date(String(expiresAt));

    if (Number.isNaN(expiry.getTime())) {
      return {
        text: "Expiry unavailable",
        days: null,
      };
    }

    const now = new Date();
    const difference =
      expiry.getTime() - now.getTime();

    const days = Math.ceil(
      difference / (1000 * 60 * 60 * 24)
    );

    if (days <= 0) {
      return {
        text: "Expired",
        days: 0,
      };
    }

    return {
      text: `${days} day${days === 1 ? "" : "s"} remaining`,
      days,
    };
  }

  return (
    <div className="layout">
      <MobileSidebar email={user.email} />

      <aside className="sidebar">
        <div className="brand">
          <b>S</b> SCANTY
          <span>HOST</span>
        </div>

        <div className="side-label">MAIN MENU</div>

        <nav>
          <Link href="/" className="active">
            ▦ Dashboard
          </Link>

          <Link href="/deposit">
            ＋ Make a Deposit
          </Link>

          <Link href="/#marketplace">
            ＋ Deploy Bot
          </Link>

          <Link href="/bots">
            ▣ My Bots
          </Link>

          <div className="support-nav-item">
            <Link href="/support">
              ♧ Support Centre
            </Link>
            <a
              className="support-email"
              href="mailto:g819480@gmail.com"
              aria-label="Email SCANTY HOST support at g819480@gmail.com"
            >
              g819480@gmail.com
            </a>
          </div>

          <Link href="/referrals">
            ◇ Refer & Earn
          </Link>

          <Link href="/developers">
            ◇ Developer API
          </Link>

          <a href="#wallet">◈ Wallet</a>
          <a href="#account">◎ My Account</a>

          <CommunityLinks />
        </nav>

        <div className="side-bottom">
          <strong>ACCOUNT STATUS</strong>
          <span>● Account active</span>
          <small>{user.email}</small>

          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              style={{
                width: "100%",
                marginTop: "16px",
                padding: "12px 14px",
                border: "1px solid rgba(255, 90, 90, 0.3)",
                borderRadius: "10px",
                background: "rgba(255, 70, 70, 0.1)",
                color: "#ff7777",
                fontWeight: 800,
                fontSize: "13px",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              ↪ Log out
            </button>
          </form>
        </div>
      </aside>

      <main className="content">
        <header>
          <div>
            <small>SCANTY HOST / CONTROL PANEL</small>
            <h1>Dashboard</h1>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              flexWrap: "wrap",
            }}
          >
            <NotificationCenter />

            <div className="system-status">
              ● Hosting Control Panel
            </div>
          </div>
        </header>

        <section className="hero">
          <small>YOUR HOSTING SPACE</small>

          <h2>
            Welcome back, <span>{name}</span>
          </h2>

          <p>
            Manage your WhatsApp bot deployments,
            account and hosting resources from one place.
          </p>

          <Link href="/#marketplace">
            ＋ Deploy a WhatsApp Bot
          </Link>
        </section>

        <section className="stats" id="wallet">
          <article>
            <small>WALLET BALANCE</small>

            <strong>
              GHS{" "}
              {Number(
                dashboard.walletBalance || 0
              ).toFixed(2)}
            </strong>

            <span>Current account balance</span>

            <Link
              href="/deposit"
              style={{
                display: "inline-block",
                marginTop: "14px",
                padding: "10px 16px",
                borderRadius: "8px",
                background: "#36d6a1",
                color: "#071610",
                fontWeight: 800,
                textDecoration: "none",
                fontSize: "13px",
              }}
            >
              Deposit Funds →
            </Link>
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

          <DashboardLatency />
        </section>

        <section id="marketplace">
          <h2>Bot Marketplace</h2>

          <p className="sub">
            Explore the WhatsApp bots available on SCANTY HOST.
          </p>

          <div className="bot-grid">
            {BOTS.filter(isListedForCustomers).map((bot) => {
              const available =
                bot.status === "available";

              const canDeploy =
                available &&
                Boolean(bot.repository);

              return (
                <article
                  className="bot-card"
                  key={bot.id}
                >
                  <div className="bot-image-wrap">
                    <img
                      src={bot.image}
                      alt={`${bot.name} logo`}
                      className="bot-image"
                    />

                    <span
                      className={
                        bot.status === "coming-soon"
                          ? "coming"
                          : available
                            ? "available"
                            : "coming"
                      }
                    >
                      {bot.status === "coming-soon"
                        ? "COMING SOON"
                        : bot.status === "maintenance"
                          ? "MAINTENANCE"
                          : canDeploy
                            ? "AVAILABLE"
                            : "SETUP PENDING"}
                    </span>
                  </div>

                  <h3>{bot.name}</h3>
                  <p>{bot.description}</p>

                  <div className="bot-requirements">
                    <small>BOT INFORMATION</small>

                    <span>
                      Developer: {bot.developer}
                    </span>

                    <span>
                      Price: GHS 10 / 40 days
                    </span>

                    {bot.status === "coming-soon" ? (
                      <button type="button" disabled>
                        Coming Soon
                      </button>
                    ) : (
                      <Link
                        href={`/deploy/${bot.id}`}
                        className="deploy-link"
                      >
                        {canDeploy
                          ? "Configure Deployment →"
                          : "View Bot Setup →"}
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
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
                Your actual deployments will appear here
                after successful deployment.
              </span>

              <Link href="/#marketplace">
                Deploy your first bot →
              </Link>
            </div>
          ) : (
            <div className="bot-grid">
              {dashboard.bots.map((bot) => {
                const expiry =
                  getExpiryInfo(bot.expiresAt);

                return (
                  <article
                    className="bot-card"
                    key={bot.id}
                  >
                    <div className="bot-image-wrap">
                      <img
                        src={getBotImage(
                          bot.type || bot.name
                        )}
                        alt={`${bot.name} logo`}
                        className="bot-image"
                      />

                      <span
                        className={
                          [
                            "running",
                            "online",
                            "active",
                          ].includes(
                            bot.status.toLowerCase()
                          )
                            ? "available"
                            : "coming"
                        }
                      >
                        {bot.status === "legacy_unmanaged"
                          ? "UNMANAGED"
                          : bot.status.toUpperCase()}
                      </span>
                    </div>

                    <h3>{bot.name}</h3>
                    <p>{bot.type}</p>

                    <div className="bot-requirements">
                      <small>HOSTING EXPIRY</small>
                      <span>{expiry.text}</span>

                      {bot.expiresAt && (
                        <span>
                          Expires:{" "}
                          {new Date(
                            String(bot.expiresAt)
                          ).toLocaleString()}
                        </span>
                      )}
                    </div>

                    <AddDaysButton botId={bot.id} />
                  </article>
                );
              })}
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
