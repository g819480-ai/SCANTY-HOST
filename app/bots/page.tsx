
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDashboardData } from "@/lib/dashboard";
import MobileSidebar from "@/components/mobile-sidebar";
import CommunityLinks from "@/components/community-links";
import MyBotsManager from "@/components/my-bots-manager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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

  const bots = dashboard.bots.map((bot) => ({
    id: bot.id,
    deploymentId: bot.deploymentId,
    name: bot.name,
    type: bot.type,
    status: bot.status,
    url: bot.url,
    createdAt: bot.createdAt
      ? new Date(bot.createdAt).toISOString()
      : null,
    expiresAt: bot.expiresAt
      ? new Date(bot.expiresAt).toISOString()
      : null,
  }));

  return (
    <div className="layout">
      <MobileSidebar email={user.email} />

      <aside className="sidebar">
        <div className="brand">
          <b>S</b> SCANTY <span>HOST</span>
        </div>

        <div className="side-label">MAIN MENU</div>

        <nav>
          <a href="/">▦ Dashboard</a>
          <a href="/deposit">＋ Make a Deposit</a>
          <a href="/#marketplace">＋ Deploy Bot</a>
          <a href="/bots" className="active">▣ My Bots</a>
          <a href="/#wallet">◈ Wallet</a>
          <a href="/#account">◎ My Account</a>

          <CommunityLinks />
        </nav>

        <div className="side-bottom">
          <strong>ACCOUNT STATUS</strong>
          <span>● Account active</span>
          <small>{user.email}</small>
        </div>
      </aside>

      <main className="content">
        <MyBotsManager
          bots={bots}
          walletBalance={Number(dashboard.walletBalance || 0)}
        />
      </main>
    </div>
  );
}
