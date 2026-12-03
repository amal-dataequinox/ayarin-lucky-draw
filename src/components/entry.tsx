"use client";
import { DUPLICATE_ENTRY_MESSAGE } from "@/lib/entry-errors";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import {
  Gift,
  ShieldCheck,
  CalendarDays,
  CheckCircle2,
  Download,
} from "lucide-react";
import { Brand, CouponPreview, date } from "./ui";
import { Button, Badge } from "./ledger/core";
import { ThemePanel } from "./ledger/theme-panel";
import { configured } from "@/lib/backend";
import { readDemo, saveDemo } from "@/lib/demo";
import { validateAnswers, entryIdentity } from "@/lib/validation";
import type { Campaign, Coupon } from "@/lib/types";
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}
export default function Entry({ slug }: { slug: string }) {
  const [campaign, setCampaign] = useState<Campaign | null>(null),
    [answers, setAnswers] = useState<Record<string, string | boolean>>({}),
    [consent, setConsent] = useState(false),
    [website, setWebsite] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [coupons, setCoupons] = useState<
      Pick<Coupon, "id" | "number" | "token" | "status">[]
    >([]),
    [challenge, setChallenge] = useState("");
  const key = useRef(""),
    challengeEl = useRef<HTMLDivElement>(null),
    widget = useRef<string | null>(null);
  const demo = !configured;
  const renderChallenge = () => {
    if (window.turnstile && challengeEl.current && widget.current === null)
      widget.current = window.turnstile.render(challengeEl.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        callback: (token: string) => setChallenge(token),
        "expired-callback": () => setChallenge(""),
      });
  };
  useEffect(() => {
    key.current =
      sessionStorage.getItem("entry-key:" + slug) || crypto.randomUUID();
    sessionStorage.setItem("entry-key:" + slug, key.current);
    async function load() {
      try {
        if (demo) {
          const c = readDemo().campaigns.find(
            (c) => c.slug === slug && c.status !== "draft",
          );
          if (!c) throw Error("Campaign not found");
          setCampaign(c);
        } else {
          const res = await fetch(
            "/api/entries?slug=" + encodeURIComponent(slug),
          );
          const d = await res.json();
          if (!res.ok) throw Error(d.error);
          setCampaign(d);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    }
    void load();
    return () => {
      if (widget.current && window.turnstile)
        window.turnstile.remove(widget.current);
    };
  }, [slug, demo]);
  useEffect(() => {
    if (campaign) renderChallenge();
  }, [campaign]);
  const open =
    campaign?.status === "live" &&
    Date.now() >= Date.parse(campaign.starts_at) &&
    Date.now() < Date.parse(campaign.ends_at);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!campaign) return;
    setBusy(true);
    setError("");
    try {
      const valid = validateAnswers(campaign.fields, answers);
      const identity = entryIdentity(
        campaign.fields,
        campaign.identifier_field || "email",
        valid,
      );
      if (!consent) throw Error("Please accept the campaign terms");
      if (demo) {
        const d = readDemo(),
          c = d.campaigns.find((c) => c.id === campaign.id)!;
        const replay = sessionStorage.getItem("entry-result:" + key.current);
        if (replay) {
          setCoupons(JSON.parse(replay));
          return;
        }
        if (!open) throw Error("Campaign is not accepting entries");
        if (
          d.coupons.filter(
            (cp) =>
              cp.campaign_id === c.id &&
              (cp.participant_identity || cp.participant_email) === identity,
          ).length >=
          c.per_person_limit * c.coupons_per_entry
        )
          throw Error(DUPLICATE_ENTRY_MESSAGE);
        if (c.issued_count + c.coupons_per_entry > c.capacity)
          throw Error("Campaign capacity reached");
        const issued: Coupon[] = Array.from(
          { length: c.coupons_per_entry },
          () => ({
            id: crypto.randomUUID(),
            campaign_id: c.id,
            number:
              c.prefix +
              "-" +
              crypto
                .randomUUID()
                .replaceAll("-", "")
                .slice(0, 16)
                .toUpperCase(),
            token: "demo-" + crypto.randomUUID(),
            status: "active",
            created_at: new Date().toISOString(),
            participant_name: String(valid.name),
            participant_email: String(valid.email || ""),
            participant_identity: identity,
            campaign_name: c.name,
            template: c.template,
          }),
        );
        d.coupons.unshift(...issued);
        c.issued_count += issued.length;
        d.audits.unshift({
          id: crypto.randomUUID(),
          action: "entry.issued",
          entity_id: issued[0].id,
          created_at: new Date().toISOString(),
          actor_id: null,
          metadata: { demo: true, quantity: issued.length },
        });
        saveDemo(d);
        sessionStorage.setItem(
          "entry-result:" + key.current,
          JSON.stringify(issued),
        );
        setCoupons(issued);
      } else {
        const res = await fetch("/api/entries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            campaignId: campaign.id,
            key: key.current,
            version: campaign.form_version,
            answers: valid,
            consent,
            website,
            challenge,
          }),
        });
        const result = await res.json();
        if (!res.ok) throw Error(result.error);
        setCoupons(result.coupons);
      }
    } catch (e) {
      setError((e as Error).message);
      if (widget.current && window.turnstile)
        window.turnstile.reset(widget.current);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="public-page">
      <header className="public-header">
        <Brand />
        <ThemePanel compact />
      </header>
      {demo && (
        <div className="hint-box" style={{ marginBottom: 24 }}>
          Demo campaign · Sample entries are saved only in this browser. No real
          prizes.
        </div>
      )}
      {loading ? (
        <p>Loading campaign…</p>
      ) : !campaign ? (
        <div className="panel verify-card">
          <h1>Campaign unavailable</h1>
          <p className="error">{error}</p>
          <Link href="/" className="link">
            Back to workspace
          </Link>
        </div>
      ) : coupons.length ? (
        <div className="stack" style={{ maxWidth: 700, margin: "auto" }}>
          <div style={{ textAlign: "center" }}>
            <CheckCircle2
              size={45}
              style={{ color: "var(--ld-success)", marginBottom: 15 }}
            />
            <h1>You’re in. Good luck!</h1>
            <p className="muted">
              {coupons.length} unique{" "}
              {coupons.length === 1 ? "coupon has" : "coupons have"} been
              issued. Save your coupon and keep it safe.
            </p>
          </div>
          {coupons.map((cp) => (
            <div className="stack" key={cp.id}>
              <CouponPreview
                token={cp.token}
                template={campaign.template}
                number={cp.number}
                name={String(answers.name)}
                campaign={campaign.name}
                url={window.location.origin + "/verify/" + cp.token}
              />
              <div className="row">
                <Link
                  href={"/verify/" + cp.token}
                  className="ld-button ld-button--secondary ld-button--md"
                >
                  <ShieldCheck size={16} />
                  Verify coupon
                </Link>
                {!demo && (
                  <>
                    <a
                      href={"/api/coupon?format=pdf&token=" + cp.token}
                      download
                      className="ld-button ld-button--primary ld-button--md"
                    >
                      <Download size={16} />
                      Download PDF
                    </a>
                    <a
                      href={"/api/coupon?format=png&token=" + cp.token}
                      download
                      className="ld-button ld-button--secondary ld-button--md"
                    >
                      Download image (PNG)
                    </a>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="public-layout">
          <section className="public-intro">
            <Badge tone={open ? "success" : "neutral"}>
              {open ? "Entries are open" : "Entries are not open"}
            </Badge>
            <h1>{campaign.name}</h1>
            <p className="muted" style={{ fontSize: 16 }}>
              {campaign.description}
            </p>
            <div className="prize-box">
              <Gift size={30} style={{ color: "var(--ld-primary)" }} />
              <div>
                <small>YOUR CHANCE TO WIN</small>
                <strong>{campaign.prize}</strong>
              </div>
            </div>
            <p className="row muted">
              <CalendarDays size={17} />
              Entries close {date(campaign.ends_at, campaign.timezone)}
            </p>
            <p className="row muted">
              <TicketIcon />
              {campaign.coupons_per_entry} unique coupon
              {campaign.coupons_per_entry > 1 ? "s" : ""} per valid entry
            </p>
            <div className="hint-box">
              <ShieldCheck
                size={16}
                style={{ verticalAlign: "middle", marginRight: 8 }}
              />
              Your coupon includes a unique number and a QR code to verify your
              entry.
            </div>
          </section>
          <section className="panel public-form">
            <h2>Make it your lucky day.</h2>
            <p className="muted">
              Complete your details to receive your entry coupon.
            </p>
            <form onSubmit={submit}>
              {campaign.fields
                .filter(
                  (f) =>
                    !f.condition ||
                    String(answers[f.condition.field] ?? "") ===
                      f.condition.value,
                )
                .map((f) =>
                  f.type === "checkbox" ? (
                    <label className="check" key={f.id}>
                      <input
                        type="checkbox"
                        checked={answers[f.id] === true}
                        required={f.required}
                        disabled={!open || busy}
                        onChange={(e) =>
                          setAnswers((a) => ({
                            ...a,
                            [f.id]: e.target.checked,
                          }))
                        }
                      />
                      {f.label}
                      {f.required ? " *" : ""}
                    </label>
                  ) : (
                    <label className="field" key={f.id}>
                      <span>
                        {f.label}
                        {f.required ? " *" : ""}
                      </span>
                      {f.type === "select" ? (
                        <select
                          required={f.required}
                          disabled={!open || busy}
                          value={String(answers[f.id] || "")}
                          onChange={(e) =>
                            setAnswers((a) => ({
                              ...a,
                              [f.id]: e.target.value,
                            }))
                          }
                        >
                          <option value="">Select an option</option>
                          {f.options?.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      ) : f.type === "textarea" ? (
                        <textarea
                          required={f.required}
                          disabled={!open || busy}
                          maxLength={2000}
                          value={String(answers[f.id] || "")}
                          onChange={(e) =>
                            setAnswers((a) => ({
                              ...a,
                              [f.id]: e.target.value,
                            }))
                          }
                        />
                      ) : (
                        <input
                          type={f.type}
                          placeholder={
                            f.type === "tel" &&
                            f.id === campaign.identifier_field
                              ? "+919876543210"
                              : undefined
                          }
                          required={f.required}
                          disabled={!open || busy}
                          maxLength={2000}
                          value={String(answers[f.id] || "")}
                          onChange={(e) =>
                            setAnswers((a) => ({
                              ...a,
                              [f.id]: e.target.value,
                            }))
                          }
                        />
                      )}
                      {f.id === campaign.identifier_field && (
                        <small>
                          Unique identifier
                          {f.type === "tel"
                            ? " · Include your country code"
                            : ""}
                          . Used to check duplicate entries.
                        </small>
                      )}
                    </label>
                  ),
                )}
              <label className="honeypot" aria-hidden="true">
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </label>
              <details>
                <summary className="muted">
                  Campaign terms & eligibility
                </summary>
                <p className="terms">{campaign.terms}</p>
              </details>
              <label className="check" style={{ alignItems: "flex-start" }}>
                <input
                  type="checkbox"
                  required
                  checked={consent}
                  disabled={!open || busy}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span style={{ fontSize: 13, lineHeight: 1.6 }}>
                  I accept the campaign terms and consent to processing my
                  details for this entry.
                </span>
              </label>
              {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
                <>
                  <Script
                    src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
                    onReady={renderChallenge}
                  />
                  <div ref={challengeEl} />
                </>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                isDisabled={!open}
              >
                {open ? "Get my lucky coupon" : "Entries unavailable"}
              </Button>
              <small style={{ fontSize: 11, textAlign: "center" }}>
                Your entry is confirmed only after a coupon is issued.
              </small>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
function TicketIcon() {
  return (
    <span aria-hidden style={{ fontSize: 18 }}>
      ◇
    </span>
  );
}
