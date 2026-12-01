
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type AuthFormProps = {
  mode: "login" | "register";
};

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const isRegister = mode === "register";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const response = await fetch(
        `/api/auth/${isRegister ? "register" : "login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(isRegister ? { name: name.trim() } : {}),
            email: email.trim(),
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(
          data.error || data.message || "Authentication failed."
        );
        return;
      }

      if (!isRegister && data.user?.role === "admin") {
        router.replace("/admin/deposits");
      } else {
        router.replace("/");
      }

      router.refresh();
    } catch (error) {
      console.error("Authentication request failed:", error);
      setMessage("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <section className="auth-showcase">
          <Link href="/" className="auth-brand">
            <span className="auth-brand-mark">S</span>
            <span className="auth-brand-name">
              SCANTY<span>HOST</span>
            </span>
          </Link>

          <div className="auth-showcase-copy">
            <span className="auth-kicker">
              <i /> WHATSAPP BOT CONTROL CENTER
            </span>

            <h1>
              One place to manage your <span>bot hosting.</span>
            </h1>

            <p>
              Connect your WhatsApp, manage deployments and
              organise your bot workspace from one clean dashboard.
            </p>

            <div className="auth-feature-list">
              <div>
                <span className="auth-feature-icon">⌁</span>
                <span>
                  <strong>Simple connections</strong>
                  <small>Connect using supported WhatsApp methods.</small>
                </span>
              </div>

              <div>
                <span className="auth-feature-icon">▦</span>
                <span>
                  <strong>One control panel</strong>
                  <small>Manage your bots from one workspace.</small>
                </span>
              </div>

              <div>
                <span className="auth-feature-icon">◈</span>
                <span>
                  <strong>Built for your workflow</strong>
                  <small>A clean experience on desktop and mobile.</small>
                </span>
              </div>
            </div>
          </div>

          <div className="auth-showcase-footer">
            SCANTY HOST <span>·</span> BOT MANAGEMENT PLATFORM
          </div>
          <div className="auth-orb auth-orb-one" />
          <div className="auth-orb auth-orb-two" />
        </section>

        <section className="auth-form-side">
          <div className="auth-card">
            <div className="auth-mobile-brand">
              <span className="auth-brand-mark">S</span>
              <span className="auth-brand-name">
                SCANTY<span>HOST</span>
              </span>
            </div>

            <div className="auth-heading">
              <span className="auth-form-eyebrow">
                {isRegister ? "GET STARTED" : "WELCOME BACK"}
              </span>

              <h2>
                {isRegister
                  ? "Create your account"
                  : "Sign in to your account"}
              </h2>

              <p>
                {isRegister
                  ? "Set up your SCANTY HOST account to get started."
                  : "Enter your details to access your hosting workspace."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="auth-form">
              {isRegister && (
                <label className="auth-field">
                  <span>Full name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Enter your full name"
                    minLength={2}
                    maxLength={60}
                    autoComplete="name"
                    required
                  />
                </label>
              )}

              <label className="auth-field">
                <span>Email address</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="auth-field">
                <span>Password</span>

                <div className="auth-password-wrap">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={
                      isRegister
                        ? "Create a password"
                        : "Enter your password"
                    }
                    minLength={isRegister ? 12 : 1}
                    maxLength={128}
                    autoComplete={
                      isRegister ? "new-password" : "current-password"
                    }
                    required
                  />

                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>

                {isRegister && (
                  <small className="auth-field-hint">
                    Use at least 12 characters.
                  </small>
                )}
              </label>

              {message && (
                <div className="auth-error" role="alert">
                  {message}
                </div>
              )}

              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >
                {loading
                  ? "Please wait..."
                  : isRegister
                    ? "Create account"
                    : "Sign in"}
                {!loading && <span>→</span>}
              </button>
            </form>

            <div className="auth-switch">
              {isRegister
                ? "Already have an account?"
                : "New to SCANTY HOST?"}{" "}
              <Link href={isRegister ? "/login" : "/register"}>
                {isRegister ? "Sign in" : "Create account"}
              </Link>
            </div>

            <div className="auth-divider">
              <span>YOUR WORKSPACE</span>
            </div>

            <Link href="/" className="auth-back">
              ← Back to SCANTY HOST
            </Link>
          </div>

          <p className="auth-legal">
            Keep your account credentials private and secure.
          </p>
        </section>
      </div>
    </main>
  );
}
