"use client";
import { useEffect, useState } from "react";
import type { Campaign } from "@/lib/types";
import { Button, CopyButton, Badge } from "./ledger/core";
import { configured } from "@/lib/backend";
type Key = {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
};
function example(c: Campaign) {
  const answers: Record<string, string | boolean> = {};
  for (const f of c.fields)
    answers[f.id] =
      f.type === "checkbox"
        ? true
        : f.type === "email"
          ? "alex@example.com"
          : f.type === "tel"
            ? "+919876543210"
            : f.type === "number"
              ? "1"
              : f.type === "select"
                ? f.options?.[0] || ""
                : f.id === "name"
                  ? "Alex Morgan"
                  : `Sample ${f.label}`;
  return { form_version: c.form_version, consent: true, answers };
}
export function CampaignAPI({
  campaign: c,
  canWrite,
  onIssued,
}: {
  campaign: Campaign;
  canWrite: boolean;
  onIssued: () => Promise<void>;
}) {
  const [keys, setKeys] = useState<Key[]>([]),
    [secret, setSecret] = useState(""),
    [name, setName] = useState("Server integration"),
    [days, setDays] = useState(90),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [revoke, setRevoke] = useState("");
  const [origin, setOrigin] = useState(""),
    [token, setToken] = useState(""),
    [request, setRequest] = useState(() => JSON.stringify(example(c), null, 2)),
    [result, setResult] = useState(""),
    [requestId, setRequestId] = useState("");
  const endpoint = `${origin}/api/v1/campaigns/${c.id}/entries`;
  const curl = `curl -X POST '${endpoint}' \\\n  -H 'Authorization: Bearer YOUR_API_KEY' \\\n  -H 'Content-Type: application/json' \\\n  -H 'Idempotency-Key: ${requestId || "YOUR_UUID"}' \\\n  --data '${JSON.stringify(example(c), null, 2).replaceAll("'", "'\\''")}'`;
  async function load() {
    const r = await fetch(`/api/api-keys?campaignId=${c.id}`);
    const data = await r.json();
    if (!r.ok) throw Error(data.error);
    setKeys(data);
  }
  useEffect(() => {
    setOrigin(window.location.origin);
    setRequestId(crypto.randomUUID());
    if (configured && canWrite) load().catch((e) => setError(e.message));
  }, [c.id, canWrite]);
  async function manage(body: object) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, campaignId: c.id }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      if (data.secret) {
        setSecret(data.secret);
        setToken(data.secret);
      }
      setRevoke("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(dry: boolean) {
    setBusy(true);
    setError("");
    try {
      const body = JSON.parse(request);
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token.trim()}`,
          "Idempotency-Key": requestId,
        },
        body: JSON.stringify({ ...body, dry_run: dry }),
      });
      setResult(`HTTP ${r.status}\n${JSON.stringify(await r.json(), null, 2)}`);
      if (r.ok) {
        await load();
        if (!dry) await onIssued();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack campaign-api">
      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>Coupon entry API</h2>
            <p className="muted">
              Create entries using this campaign’s form, identity rules, and
              coupon design.
            </p>
          </div>
          <Badge>v1</Badge>
        </header>
        <div className="panel-body stack">
          <div className="api-endpoint">
            <Badge>POST</Badge>
            <code>{endpoint}</code>
            <CopyButton text={endpoint} label="Copy endpoint" />
          </div>
          <p className="muted">
            Send requests from your server with a campaign API key. Consent must
            be collected before submitting. A new entry returns HTTP 201; an
            identical retry returns HTTP 200 and the same coupons. Use a new
            UUID for each new entry, and keep the same UUID and body when
            retrying.
          </p>
          <div className="review-grid">
            <div>
              <span>Unique identifier</span>
              <strong>{c.identifier_field}</strong>
            </div>
            <div>
              <span>Form version</span>
              <strong>{c.form_version}</strong>
            </div>
            <div>
              <span>Key rate limit</span>
              <strong>60 requests / minute</strong>
            </div>
            <div>
              <span>Entry status</span>
              <strong>{c.status}</strong>
            </div>
          </div>
        </div>
      </section>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>Campaign API keys</h2>
            <p className="muted">
              Keys can create entries only for this campaign. Only owners and
              managers can manage them.
            </p>
          </div>
        </header>
        <div className="panel-body stack">
          {!configured ? (
            <p className="hint-box">
              Connect the PostgreSQL backend to create and use API keys.
            </p>
          ) : !canWrite ? (
            <p className="hint-box">
              Ask an owner or manager to create an integration key.
            </p>
          ) : (
            <>
              <div className="api-key-create">
                <label className="field">
                  <span>Key name</span>
                  <input
                    value={name}
                    maxLength={80}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Expires in</span>
                  <select
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                  >
                    <option value={30}>30 days</option>
                    <option value={90}>90 days</option>
                    <option value={365}>365 days</option>
                  </select>
                </label>
                <Button
                  variant="primary"
                  isDisabled={busy || !name.trim()}
                  onPress={() =>
                    manage({ action: "create", name, expiresInDays: days })
                  }
                >
                  Create API key
                </Button>
              </div>
              {secret && (
                <div className="hint-box stack">
                  <strong>
                    Copy this key now. It will not be shown again.
                  </strong>
                  <code className="api-secret">{secret}</code>
                  <div className="row">
                    <CopyButton text={secret} label="Copy API key" />
                    <Button
                      onPress={() => {
                        setSecret("");
                        setToken("");
                      }}
                    >
                      Dismiss key
                    </Button>
                  </div>
                  <small>
                    Store it in your server’s secret manager. Do not embed it in
                    browser or mobile application code.
                  </small>
                </div>
              )}
              {keys.length === 0 ? (
                <p className="muted">No API keys yet.</p>
              ) : (
                keys.map((k) => (
                  <div className="api-key-row" key={k.id}>
                    <div>
                      <strong>{k.name}</strong>
                      <code>{k.key_prefix}…</code>
                      <small>
                        Expires {new Date(k.expires_at).toLocaleDateString()} ·{" "}
                        {k.last_used_at
                          ? `Last used ${new Date(k.last_used_at).toLocaleString()}`
                          : "Never used"}
                      </small>
                    </div>
                    <Badge>
                      {k.revoked_at
                        ? "Revoked"
                        : Date.parse(k.expires_at) < Date.now()
                          ? "Expired"
                          : "Active"}
                    </Badge>
                    {!k.revoked_at && (
                      <Button
                        variant="danger"
                        isDisabled={busy}
                        onPress={() =>
                          revoke === k.id
                            ? manage({ action: "revoke", id: k.id })
                            : setRevoke(k.id)
                        }
                      >
                        {revoke === k.id ? "Confirm revoke" : "Revoke"}
                      </Button>
                    )}
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </section>
      <div className="equal-col">
        <section className="panel">
          <header className="panel-head">
            <h2>Request example</h2>
            <CopyButton text={curl} label="Copy cURL" />
          </header>
          <div className="panel-body stack">
            <pre className="api-code">{curl}</pre>
            <h3>Form fields</h3>
            {c.fields.map((f) => (
              <div className="api-field" key={f.id}>
                <code>{f.id}</code>
                <span>
                  {f.type} · {f.required ? "Required" : "Optional"}
                  {f.condition
                    ? ` · When ${f.condition.field} = ${f.condition.value}`
                    : ""}
                  {f.options ? ` · ${f.options.join(", ")}` : ""}
                </span>
              </div>
            ))}
            <p className="muted">
              Text, number, phone, select, and email values are JSON strings.
              Checkbox values are booleans. Phone identifiers include the
              country code.
            </p>
          </div>
        </section>
        <section className="panel">
          <header className="panel-head">
            <h2>Response preview</h2>
            <Badge>Example</Badge>
          </header>
          <div className="panel-body stack">
            <pre className="api-code">
              {JSON.stringify(
                {
                  campaign_id: c.id,
                  replayed: false,
                  coupons: [
                    {
                      id: "coupon-uuid",
                      number: `${c.prefix}-UNIQUE_NUMBER`,
                      status: "active",
                      campaign_id: c.id,
                      verification_url: `${origin}/verify/COUPON_TOKEN`,
                      pdf_url: `${origin}/api/coupon?token=COUPON_TOKEN`,
                      image_url: `${origin}/api/coupon?format=png&token=COUPON_TOKEN`,
                      file_name: `${c.prefix}-UNIQUE_NUMBER.pdf`,
                      mime_type: "application/pdf",
                    },
                  ],
                },
                null,
                2,
              )}
            </pre>
            <p className="muted">
              PDF and PNG use the same artwork as the issued coupon preview.
              Existing configured webhooks are queued automatically.
            </p>
            <p className="muted">
              Errors: 401 invalid/expired key · 409 duplicate, capacity,
              campaign status or retry conflict · 422 invalid form data · 429
              rate limit. Keep returned coupon links private.
            </p>
          </div>
        </section>
      </div>
      {configured && canWrite && (
        <section className="panel">
          <header className="panel-head">
            <div>
              <h2>Try the API</h2>
              <p className="muted">
                Validate without issuing, or explicitly generate a real entry.
              </p>
            </div>
          </header>
          <div className="panel-body stack">
            <label className="field">
              <span>API key</span>
              <input
                type="password"
                autoComplete="off"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ayr_live_…"
              />
            </label>
            <label className="field">
              <span>Idempotency-Key</span>
              <input
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
              />
            </label>
            <Button onPress={() => setRequestId(crypto.randomUUID())}>
              New request ID
            </Button>
            <label className="field">
              <span>Request JSON</span>
              <textarea
                className="api-request"
                rows={12}
                value={request}
                onChange={(e) => setRequest(e.target.value)}
                spellCheck={false}
              />
            </label>
            <p className="hint-box">
              Generate coupons creates a real entry, consumes campaign capacity,
              and queues configured webhooks. Use participant data only after
              obtaining consent. Validation checks form answers; eligibility and
              duplicate limits are enforced on generation.
            </p>
            <div className="row">
              <Button isDisabled={busy || !token} onPress={() => send(true)}>
                Validate only
              </Button>
              <Button
                variant="primary"
                isDisabled={busy || !token || c.status !== "live"}
                onPress={() => send(false)}
              >
                Generate coupons
              </Button>
            </div>
            {result && (
              <pre className="api-code" role="status">
                {result}
              </pre>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
