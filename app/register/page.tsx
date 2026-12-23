"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import GithubIcon from "@/components/github-icon";
import GoogleIcon from "@/components/google-icon";

export const dynamic = "force-dynamic";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const code = new URLSearchParams(
      window.location.search
    ).get("ref");

    if (code) {
      setReferralCode(code.trim().toUpperCase());
    }

    const oauthError = new URLSearchParams(
      window.location.search
    ).get("error");

    const messages: Record<string, string> = {
      google_cancelled: "Google sign-in was cancelled.",
      google_invalid_request: "The Google sign-in request was incomplete.",
      google_invalid_state: "The Google sign-in session expired. Please try again.",
      google_failed: "Google sign-in could not be completed. Please try again.",
      github_cancelled: "GitHub sign-in was cancelled.",
      github_invalid_request: "The GitHub sign-in request was incomplete.",
      github_invalid_state: "The GitHub sign-in session expired. Please try again.",
      github_failed: "GitHub sign-in could not be completed. Please try again.",
    };

    if (oauthError && messages[oauthError]) {
      setError(messages[oauthError]);
    }
  }, []);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        "/api/auth/register",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            referralCode,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(
          data.error ||
            data.message ||
            "Registration failed."
        );
        return;
      }

      window.location.href = "/";
    } catch (error) {
      console.error(
        "Registration request failed:",
        error
      );

      setError(
        "Unable to connect to SCANTY HOST. Please try again."
      );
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
              <i />
              WHATSAPP BOT CONTROL CENTER
            </span>

            <h1>
              Start managing your{" "}
              <span>bot hosting.</span>
            </h1>

            <p>
              Create your SCANTY HOST account and
              manage your WhatsApp bot deployments
              from one workspace.
            </p>

            <div className="auth-feature-list">
              <div>
                <span className="auth-feature-icon">⌁</span>
                <span>
                  <strong>Simple connections</strong>
                  <small>
                    Connect using supported WhatsApp methods.
                  </small>
                </span>
              </div>

              <div>
                <span className="auth-feature-icon">▦</span>
                <span>
                  <strong>One control panel</strong>
                  <small>
                    Manage your bots from one workspace.
                  </small>
                </span>
              </div>

              <div>
                <span className="auth-feature-icon">◈</span>
                <span>
                  <strong>Built for your workflow</strong>
                  <small>
                    A clean experience on desktop and mobile.
                  </small>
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
                GET STARTED
              </span>

              <h2>Create your account</h2>

              <p>
                Set up your SCANTY HOST account to get started.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="auth-form"
            >
              <label className="auth-field">
                <span>Full name</span>

                <input
                  type="text"
                  value={name}
                  onChange={(event) =>
                    setName(event.target.value)
                  }
                  placeholder="Enter your full name"
                  minLength={2}
                  maxLength={60}
                  autoComplete="name"
                  required
                />
              </label>

              <label className="auth-field">
                <span>Email address</span>

                <input
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="auth-field">
                <span>Password</span>

                <div className="auth-password-wrap">
                  <input
                    type={
                      showPassword ? "text" : "password"
                    }
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Create a password"
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    required
                  />

                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() =>
                      setShowPassword((value) => !value)
                    }
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>

                <small className="auth-field-hint">
                  Use at least 6 characters.
                </small>
              </label>

              {referralCode && (
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    background: "rgba(54,214,161,0.10)",
                    border: "1px solid rgba(54,214,161,0.25)",
                    color: "#36d6a1",
                    fontSize: "13px",
                    fontWeight: 700,
                  }}
                >
                  Referral code applied: {referralCode}
                </div>
              )}

              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >
                {loading
                  ? "Creating account..."
                  : "Create account"}

                {!loading && <span>→</span>}
              </button>
            </form>

            <div className="auth-social-divider">
              <span>OR</span>
            </div>

            <a
              href={`/api/auth/google/start${
                referralCode
                  ? `?ref=${encodeURIComponent(referralCode)}`
                  : ""
              }`}
              className="auth-google-button"
            >
              <GoogleIcon />
              Continue with Google
            </a>

            <a
              href={`/api/auth/github/start${
                referralCode
                  ? `?ref=${encodeURIComponent(referralCode)}`
                  : ""
              }`}
              className="auth-github-button"
            >
              <GithubIcon />
              Continue with GitHub
            </a>

            <div className="auth-switch">
              Already have an account?{" "}
              <Link href="/login">Sign in</Link>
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
