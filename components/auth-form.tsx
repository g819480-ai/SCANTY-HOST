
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
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            ...(isRegister ? { name } : {}),
            email: email.trim(),
            password
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(
          data.error ||
          data.message ||
          "Authentication failed."
        );
        return;
      }

      router.replace("/");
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
      <div className="auth-card">
        <Link href="/" className="auth-brand">
          <b>S</b> SCANTY<span>HOST</span>
        </Link>

        <div className="auth-heading">
          <small>SCANTY HOST ACCOUNT</small>

          <h1>
            {isRegister ? "Create your account" : "Welcome back"}
          </h1>

          <p>
            {isRegister
              ? "Create an account to manage your WhatsApp bot hosting."
              : "Sign in to access your hosting control panel."}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <label>
              Full name

              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                minLength={2}
                maxLength={60}
                autoComplete="name"
                required
              />
            </label>
          )}

          <label>
            Email address

            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          <label>
            Password

            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                isRegister
                  ? "At least 12 characters"
                  : "Your password"
              }
              minLength={isRegister ? 12 : 1}
              maxLength={128}
              autoComplete={
                isRegister ? "new-password" : "current-password"
              }
              required
            />
          </label>

          {message && (
            <div className="auth-error">
              {message}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isRegister
                ? "Create account"
                : "Sign in"}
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

        <Link href="/" className="auth-back">
          ← Back to SCANTY HOST
        </Link>
      </div>
    </main>
  );
}
