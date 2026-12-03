"use client";
import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { Brand, Status } from "./ui";
import { Button } from "./ledger/core";
import { configured } from "@/lib/backend";
import { readDemo, saveDemo } from "@/lib/demo";
export default function Claim({ token }: { token: string }) {
  const [data, setData] = useState<{ prize: string; status: string } | null>(
      null,
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    async function load() {
      try {
        if (!configured) {
          const w = readDemo().winners.find((w) => w.claim_token === token);
          if (!w) throw Error("Claim not found");
          setData(w);
        } else {
          const r = await fetch(
              "/api/claim?token=" + encodeURIComponent(token),
            ),
            d = await r.json();
          if (!r.ok) throw Error(d.error);
          setData(d);
        }
      } catch (e) {
        setError((e as Error).message);
      }
    }
    void load();
  }, [token]);
  return (
    <div className="public-page">
      <header className="public-header">
        <Brand />
      </header>
      <div
        className="panel public-form"
        style={{ maxWidth: 520, margin: "auto" }}
      >
        <Gift
          size={35}
          style={{ color: "var(--ld-primary)", marginBottom: 20 }}
        />
        <h1>Your winning moment.</h1>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {data && (
          <>
            <p className="muted">{data.prize}</p>
            <Status value={done ? "claimed" : data.status} />
            {data.status === "selected" && !done ? (
              <form
                style={{ marginTop: 25 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  const f = new FormData(e.currentTarget);
                  try {
                    if (!configured) {
                      const d = readDemo(),
                        w = d.winners.find((w) => w.claim_token === token)!;
                      w.status = "claimed";
                      saveDemo(d);
                    } else {
                      const r = await fetch("/api/claim", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          token,
                          name: f.get("name"),
                          phone: f.get("phone"),
                          address: f.get("address"),
                        }),
                      });
                      const d = await r.json();
                      if (!r.ok) throw Error(d.error);
                    }
                    setDone(true);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label className="field">
                  <span>Full name</span>
                  <input name="name" required minLength={2} maxLength={100} />
                </label>
                <label className="field">
                  <span>Contact phone</span>
                  <input
                    name="phone"
                    type="tel"
                    required
                    minLength={5}
                    maxLength={30}
                  />
                </label>
                <label className="field">
                  <span>Delivery address</span>
                  <textarea
                    name="address"
                    required
                    minLength={5}
                    maxLength={500}
                  />
                </label>
                <div className="hint-box">
                  The campaign team will review your claim and verify your
                  eligibility before fulfilling the prize. Keep this link
                  private.
                </div>
                <Button type="submit" variant="primary" loading={busy}>
                  Submit prize claim
                </Button>
              </form>
            ) : (
              <p className="success" style={{ marginTop: 20 }}>
                Your claim status is recorded. Contact the campaign organizer
                for assistance.
              </p>
            )}
          </>
        )}
        {!configured && (
          <p className="muted" style={{ marginTop: 20 }}>
            Demo claim only. No real prize fulfillment.
          </p>
        )}
      </div>
    </div>
  );
}
