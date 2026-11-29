"use client";

import { useState } from "react";

const bots = [
  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    version: "Latest",
    description:
      "Powerful WhatsApp bot with a wide range of commands and automation features.",
    repository: "g819480-ai/Mizuki",
    branch: "master",
    icon: "🤖",
    available: true,
  },
  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    version: "V2",
    description:
      "Feature-rich WhatsApp bot with automation, media and utility commands.",
    repository: "Bwmxmdgo/BWM-XMD-GO-V2",
    branch: "main",
    icon: "⚡",
    available: true,
  },
  {
    id: "keith-md",
    name: "KEITH-MD",
    version: "Latest",
    description:
      "WhatsApp automation bot prepared for deployment on SCANTY HOST.",
    repository: "",
    branch: "",
    icon: "🚀",
    available: false,
  },
];

export default function DeployBotPage() {
  const [selectedBot, setSelectedBot] = useState("scanty-md");
  const [sessionId, setSessionId] = useState("");
  const [botName, setBotName] = useState("");
  const [error, setError] = useState("");

  const selected = bots.find((bot) => bot.id === selectedBot);

  function handleDeploy() {
    setError("");

    if (!selected?.available) {
      setError("This bot is not currently available for deployment.");
      return;
    }

    if (!sessionId.trim()) {
      setError("Enter your WhatsApp Session ID.");
      return;
    }

    if (!botName.trim()) {
      setError("Enter a name for your bot.");
      return;
    }

    setError(
      "Deployment connection is not enabled yet. The next step is connecting this form to the real Northflank API."
    );
  }

  return (
    <main className="min-h-screen bg-[#070b16] text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#070b16]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <a
              href="/"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xl"
            >
              ←
            </a>

            <div>
              <div className="text-lg font-extrabold">
                SCANTY <span className="text-blue-500">HOST</span>
              </div>

              <div className="text-[10px] uppercase tracking-[0.25em] text-slate-500">
                Deploy Bot
              </div>
            </div>
          </div>

          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/10 font-bold text-blue-400">
            U
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:py-10">
        {/* Page heading */}
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-400">
            Bot Deployment
          </p>

          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
            Deploy Your WhatsApp Bot
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Choose your bot, provide your Session ID and deploy your own
            isolated WhatsApp bot service.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Left */}
          <div className="space-y-6">
            {/* Bot selection */}
            <section className="rounded-2xl border border-white/10 bg-[#0d1324] p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-lg font-extrabold">
                  1. Choose Your Bot
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Select the WhatsApp bot you want to deploy.
                </p>
              </div>

              <div className="space-y-3">
                {bots.map((bot) => {
                  const active = selectedBot === bot.id;

                  return (
                    <button
                      key={bot.id}
                      type="button"
                      disabled={!bot.available}
                      onClick={() => {
                        if (bot.available) {
                          setSelectedBot(bot.id);
                          setError("");
                        }
                      }}
                      className={`w-full rounded-xl border p-4 text-left transition ${
                        active
                          ? "border-blue-500 bg-blue-500/10"
                          : "border-white/10 bg-[#0a1020] hover:border-white/20"
                      } ${
                        !bot.available
                          ? "cursor-not-allowed opacity-50"
                          : ""
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${
                            active
                              ? "bg-blue-500/15"
                              : "bg-white/5"
                          }`}
                        >
                          {bot.icon}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold">{bot.name}</h3>

                            {!bot.available ? (
                              <span className="rounded-full bg-white/5 px-2 py-1 text-[9px] font-bold uppercase text-slate-500">
                                Coming Soon
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase text-emerald-400">
                                Available
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-slate-500">
                            {bot.description}
                          </p>

                          {bot.repository && (
                            <p className="mt-2 text-[10px] text-slate-600">
                              {bot.repository} · {bot.branch}
                            </p>
                          )}
                        </div>

                        <div
                          className={`mt-1 h-4 w-4 rounded-full border ${
                            active
                              ? "border-blue-500 bg-blue-500"
                              : "border-slate-600"
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Session */}
            <section className="rounded-2xl border border-white/10 bg-[#0d1324] p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-lg font-extrabold">
                  2. WhatsApp Session
                </h2>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Enter the Session ID generated for the WhatsApp account you
                  want to connect.
                </p>
              </div>

              <label className="mb-2 block text-xs font-bold text-slate-300">
                Session ID
              </label>

              <textarea
                value={sessionId}
                onChange={(e) => {
                  setSessionId(e.target.value);
                  setError("");
                }}
                placeholder="Paste your WhatsApp Session ID here"
                rows={5}
                className="w-full resize-none rounded-xl border border-white/10 bg-[#080d19] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-700 focus:border-blue-500/60"
              />

              <div className="mt-3 rounded-xl border border-amber-500/10 bg-amber-500/5 p-3">
                <p className="text-[11px] leading-5 text-amber-400/80">
                  Keep your Session ID private. Do not share it publicly or
                  with anyone you do not trust.
                </p>
              </div>
            </section>

            {/* Bot name */}
            <section className="rounded-2xl border border-white/10 bg-[#0d1324] p-5 sm:p-6">
              <div className="mb-5">
                <h2 className="text-lg font-extrabold">
                  3. Bot Configuration
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Give your deployed bot a name so you can identify it later.
                </p>
              </div>

              <label className="mb-2 block text-xs font-bold text-slate-300">
                Bot Name
              </label>

              <input
                type="text"
                value={botName}
                onChange={(e) => {
                  setBotName(e.target.value);
                  setError("");
                }}
                placeholder="Example: My SCANTY Bot"
                className="w-full rounded-xl border border-white/10 bg-[#080d19] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-700 focus:border-blue-500/60"
              />
            </section>
          </div>

          {/* Right */}
          <aside className="lg:sticky lg:top-24 lg:h-fit">
            <section className="overflow-hidden rounded-2xl border border-blue-500/20 bg-[#0d1324]">
              <div className="border-b border-white/10 bg-gradient-to-br from-blue-500/10 to-transparent p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-blue-400">
                  Deployment Summary
                </p>

                <div className="mt-5 flex items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-3xl">
                    {selected?.icon}
                  </div>

                  <div>
                    <h2 className="font-extrabold">
                      {selected?.name}
                    </h2>

                    <p className="mt-1 text-xs text-slate-500">
                      {selected?.version}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-6">
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                  <span className="text-xs text-slate-500">
                    Bot
                  </span>

                  <span className="text-xs font-bold">
                    {selected?.name}
                  </span>
                </div>

                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                  <span className="text-xs text-slate-500">
                    Hosting
                  </span>

                  <span className="text-xs font-bold text-emerald-400">
                    Isolated Service
                  </span>
                </div>

                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                  <span className="text-xs text-slate-500">
                    Deployment
                  </span>

                  <span className="text-xs font-bold">
                    Automatic
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    Status
                  </span>

                  <span className="text-xs font-bold text-blue-400">
                    Ready
                  </span>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-3">
                    <p className="text-xs leading-5 text-red-400">
                      {error}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleDeploy}
                  className="w-full rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-900/20 transition hover:bg-blue-500 active:scale-[0.99]"
                >
                  Deploy Bot
                </button>

                <p className="text-center text-[10px] leading-5 text-slate-600">
                  Your deployment will be created only after the required
                  configuration is validated.
                </p>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
