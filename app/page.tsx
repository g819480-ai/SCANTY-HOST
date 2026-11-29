import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth";
import { getUserById } from "@/lib/users";
import { getDashboardData } from "@/lib/dashboard";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const session = cookieStore.get("scanty_session")?.value;

  if (!session) {
    redirect("/login");
  }

  let payload;

  try {
    payload = await verifySession(session);
  } catch {
    redirect("/login");
  }

  const userId = payload.sub;

  if (!userId) {
    redirect("/login");
  }

  const user = await getUserById(userId);

  if (!user) {
    redirect("/login");
  }

  const dashboard = await getDashboardData(userId);

  const displayName =
    user.name?.trim() ||
    user.email?.split("@")[0] ||
    "User";

  const activeBots = dashboard.bots.filter(
    (bot) =>
      bot.status === "running" ||
      bot.status === "online" ||
      bot.status === "active"
  ).length;

  return (
    <main className="min-h-screen bg-[#070b16] text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b16]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xl"
              aria-label="Open menu"
            >
              ☰
            </button>

            <div>
              <div className="text-lg font-extrabold tracking-tight">
                SCANTY <span className="text-blue-500">HOST</span>
              </div>

              <div className="text-[10px] uppercase tracking-[0.25em] text-slate-500">
                Bot Hosting Platform
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{displayName}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/10 font-bold text-blue-400">
              {displayName.charAt(0).toUpperCase()}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Welcome */}
        <section className="relative overflow-hidden rounded-2xl border border-blue-500/20 bg-gradient-to-br from-[#101a35] via-[#0d1428] to-[#090e1c] p-6 shadow-2xl">
          <div className="absolute -right-24 -top-24 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl" />

          <div className="relative">
            <p className="mb-2 text-sm font-medium text-blue-400">
              Welcome back
            </p>

            <h1 className="text-2xl font-extrabold sm:text-3xl">
              Hello, {displayName} 👋
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Manage your WhatsApp bots, deployments and hosting services from
              your SCANTY HOST dashboard.
            </p>
          </div>
        </section>

        {/* Stats */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#0d1324] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Wallet Balance
                </p>

                <p className="mt-3 text-3xl font-extrabold">
                  GHS {dashboard.walletBalance.toFixed(2)}
                </p>
              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-xl">
                💳
              </div>
            </div>

            <a
              href="#wallet"
              className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-500"
            >
              Top Up Wallet
            </a>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d1324] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  My Bots
                </p>

                <p className="mt-3 text-3xl font-extrabold">
                  {dashboard.bots.length}
                </p>
              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10 text-xl">
                🤖
              </div>
            </div>

            <a
              href="#my-bots"
              className="mt-5 inline-flex rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10"
            >
              View My Bots
            </a>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d1324] p-5 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Active Bots
                </p>

                <p className="mt-3 text-3xl font-extrabold">
                  {activeBots}
                </p>
              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-xl">
                ✓
              </div>
            </div>

            <p className="mt-5 text-xs text-slate-500">
              Currently running services
            </p>
          </div>
        </section>

        {/* Quick Actions */}
        <section className="mt-8">
          <div className="mb-4">
            <h2 className="text-xl font-extrabold">Quick Actions</h2>

            <p className="mt-1 text-sm text-slate-500">
              Manage your SCANTY HOST services.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <a
              href="#deploy-bot"
              className="group rounded-2xl border border-blue-500/20 bg-[#0d1324] p-5 transition hover:-translate-y-0.5 hover:border-blue-500/50 hover:bg-[#101932]"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600/15 text-2xl">
                🚀
              </div>

              <h3 className="font-bold">Deploy Bot</h3>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Deploy a supported WhatsApp bot using your Session ID.
              </p>

              <span className="mt-4 inline-block text-xs font-bold text-blue-400">
                Deploy now →
              </span>
            </a>

            <a
              href="#my-bots"
              className="group rounded-2xl border border-white/10 bg-[#0d1324] p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#101932]"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10 text-2xl">
                🤖
              </div>

              <h3 className="font-bold">My Bots</h3>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                View and manage your deployed WhatsApp bots.
              </p>

              <span className="mt-4 inline-block text-xs font-bold text-purple-400">
                Manage bots →
              </span>
            </a>

            <a
              href="#wallet"
              className="group rounded-2xl border border-white/10 bg-[#0d1324] p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#101932]"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-2xl">
                💰
              </div>

              <h3 className="font-bold">Top Up Wallet</h3>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Add funds to your SCANTY HOST wallet.
              </p>

              <span className="mt-4 inline-block text-xs font-bold text-amber-400">
                Add funds →
              </span>
            </a>

            <a
              href="#account"
              className="group rounded-2xl border border-white/10 bg-[#0d1324] p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#101932]"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 text-2xl">
                👤
              </div>

              <h3 className="font-bold">My Account</h3>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                View your account information and settings.
              </p>

              <span className="mt-4 inline-block text-xs font-bold text-cyan-400">
                Account →
              </span>
            </a>
          </div>
        </section>

        {/* Deploy */}
        <section id="deploy-bot" className="mt-8">
          <div className="rounded-2xl border border-blue-500/20 bg-[#0d1324] p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-400">
                  Bot Hosting
                </p>

                <h2 className="mt-2 text-xl font-extrabold">
                  Deploy a WhatsApp Bot
                </h2>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                  Choose a supported bot and deploy it to your own isolated
                  hosting service.
                </p>
              </div>

              <a
                href="#deploy-bot"
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold transition hover:bg-blue-500"
              >
                Start Deployment
              </a>
            </div>
          </div>
        </section>

        {/* My Bots */}
        <section id="my-bots" className="mt-8">
          <div className="mb-4">
            <h2 className="text-xl font-extrabold">My Bots</h2>

            <p className="mt-1 text-sm text-slate-500">
              Your real deployed bots will appear here.
            </p>
          </div>

          {dashboard.bots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#0b1120] p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/5 text-2xl">
                🤖
              </div>

              <h3 className="mt-4 font-bold">No deployed bots yet</h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Once you deploy your first bot, its real service status and
                management controls will appear here.
              </p>

              <a
                href="#deploy-bot"
                className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold hover:bg-blue-500"
              >
                Deploy Your First Bot
              </a>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {dashboard.bots.map((bot) => (
                <div
                  key={bot.id}
                  className="rounded-2xl border border-white/10 bg-[#0d1324] p-5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-bold">{bot.name}</h3>

                      <p className="mt-1 text-xs text-slate-500">
                        {bot.type}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase ${
                        bot.status === "running" ||
                        bot.status === "online" ||
                        bot.status === "active"
                          ? "bg-emerald-500/10 text-emerald-400"
                          : "bg-white/5 text-slate-400"
                      }`}
                    >
                      {bot.status}
                    </span>
                  </div>

                  {bot.serviceId && (
                    <p className="mt-4 truncate text-xs text-slate-600">
                      Service: {bot.serviceId}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="mt-12 border-t border-white/10 py-6 text-center text-xs text-slate-600">
          © {new Date().getFullYear()} SCANTY HOST. All rights reserved.
        </footer>
      </div>
    </main>
  );
}
