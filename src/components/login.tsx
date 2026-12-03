"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brand } from "./ui";
import { Button } from "./ledger/core";
import { ThemePanel } from "./ledger/theme-panel";
import { configured, backend } from "@/lib/backend";
import { signIn, signUp } from "@/lib/client-auth";
export default function Login() {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const router = useRouter();
  return (
    <div className="access">
      <section className="access-story">
        <Brand />
        <div className="access-story-content">
          <p className="eyebrow">MAKE EVERY ENTRY MATTER</p>
          <h1>
            Good campaigns.
            <br />
            Great possibilities.
          </h1>
          <p>
            Create a little anticipation. Deliver a beautiful coupon. Make the
            winning moment one to remember.
          </p>
        </div>
        <small className="access-story-note">
          Ayarin · Campaigns with a clear trail.
        </small>
      </section>
      <section className="access-form">
        <div className="access-card stack">
          <div className="row between">
            <Brand />
            <ThemePanel compact />
          </div>
          <div>
            <h1>{signup ? "Create your account" : "Welcome back"}</h1>
            <p className="muted">
              {signup
                ? "Start building your campaign workspace."
                : "Sign in to manage your campaigns and entries."}
            </p>
          </div>
          {!configured ? (
            <>
              <div className="hint-box">
                A backend is not connected. Explore the local demo workspace
                while you configure your backend.
              </div>
              <Link
                href="/"
                className="ld-button ld-button--primary ld-button--md"
              >
                Open demo workspace
              </Link>
            </>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                setMessage("");
                try {
                  if (signup) {
                    setMessage(await signUp(email, password));
                  } else {
                    await signIn(email, password);
                    router.replace("/");
                    router.refresh();
                  }
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="field">
                <span>Email address</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  required
                  minLength={12}
                  autoComplete={signup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <small>Use at least 12 characters.</small>
              </label>
              {error && (
                <div role="alert" className="error">
                  {error}
                </div>
              )}
              {message && (
                <div role="status" className="success">
                  {message}
                </div>
              )}
              <Button type="submit" variant="primary" loading={busy}>
                {signup ? "Create account" : "Sign in"}
              </Button>
              <Button
                variant="ghost"
                onPress={() => {
                  setSignup(!signup);
                  setError("");
                  setMessage("");
                }}
              >
                {signup
                  ? "Already have an account? Sign in"
                  : "New here? Create an account"}
              </Button>
            </form>
          )}
          <p className="muted" style={{ fontSize: 12 }}>
            Secure access · Organization-scoped data · Auditable operations
          </p>
        </div>
      </section>
    </div>
  );
}
