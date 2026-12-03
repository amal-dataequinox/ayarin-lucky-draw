"use client";
import { useEffect, useState, useMemo, useRef, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Megaphone,
  Ticket,
  Users,
  Trophy,
  Palette,
  Webhook,
  ShieldCheck,
  Settings2,
  Plus,
  Search,
  Download,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  Activity,
  ArrowUpRight,
  Menu,
  X,
  LogOut,
  RefreshCw,
  ExternalLink,
  Copy,
  ScanLine,
  Check,
  Play,
  Pause,
  LockKeyhole,
  Mail,
  Gift,
  SlidersHorizontal,
  Trash2,
  GripVertical,
  Info,
} from "lucide-react";
import {
  Button,
  IconButton,
  Avatar,
  Modal,
  Badge,
  useToast,
  EmptyState,
  CopyButton,
} from "./ledger/core";
import { couponBranding } from "@/lib/coupon-branding";
import { renameFormField } from "@/lib/form-fields";
import { CampaignAPI } from "./campaign-api";
import { LogoUpload } from "./logo-upload";
import { ThemePanel } from "./ledger/theme-panel";
import { Select, DateTimePicker } from "./ledger/forms";
import {
  parseAbsolute,
  toZoned,
  type ZonedDateTime,
} from "@internationalized/date";
import {
  TableRegion,
  Brand,
  Status,
  CouponPreview,
  date,
  download,
} from "./ui";
import { configured, backend } from "@/lib/backend";
import { signOut } from "@/lib/client-auth";
import { readDemo, saveDemo, demoWorkspace } from "@/lib/demo";
import {
  defaultFields,
  defaultTemplate,
  type Workspace as Data,
  type Campaign,
  type Coupon,
  type Template,
  type Field,
} from "@/lib/types";
import { campaignSchema, csv } from "@/lib/validation";

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "campaigns", label: "Campaigns", icon: Megaphone },
  { id: "coupons", label: "Coupons", icon: Ticket },
  { id: "participants", label: "Participants", icon: Users },
  { id: "draws", label: "Draws & winners", icon: Trophy },
  { id: "designer", label: "Coupon studio", icon: Palette },
  { id: "webhooks", label: "Integrations", icon: Webhook },
  { id: "audit", label: "Activity log", icon: ShieldCheck },
  { id: "settings", label: "Settings", icon: Settings2 },
];
type Action = { action: string; [key: string]: unknown };
export function FieldInput({
  label,
  value,
  onChange,
  type = "text",
  help,
  required = false,
  min,
  max,
  disabled = false,
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  help?: string;
  required?: boolean;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        min={min}
        max={max}
        disabled={disabled}
      />
      {help && <small>{help}</small>}
    </label>
  );
}
function Area({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function Panel({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Metric({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  note: string;
  icon: typeof Ticket;
}) {
  return (
    <div className="metric">
      <div className="metric-label">
        {label}
        <Icon size={17} />
      </div>
      <strong>
        {typeof value === "number" ? value.toLocaleString("en-IN") : value}
      </strong>
      <small>{note}</small>
    </div>
  );
}
async function request(body?: Action) {
  const response = await fetch(
    "/api/admin",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : undefined,
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Request failed");
  return data;
}

export default function Workspace() {
  const pathname = usePathname();
  const route = pathname.split("/").filter(Boolean);
  const section = route[0] || "overview";
  const campaignPath = route[1];
  const editing = route[2] === "edit";
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [onboarding, setOnboarding] = useState(false),
    [name, setName] = useState("My workspace"),
    [mobile, setMobile] = useState(false),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState<{
      title: string;
      description: string;
      action: Action;
    } | null>(null),
    [inspect, setInspect] = useState<Coupon | null>(null),
    [reason, setReason] = useState(""),
    [revoke, setRevoke] = useState<Coupon | null>(null);
  const router = useRouter(),
    toast = useToast(),
    demo = !configured;
  useEffect(() => {
    setMobile(false);
    setInspect(null);
    setConfirm(null);
    setRevoke(null);
    window.scrollTo(0, 0);
  }, [pathname]);
  const selectedCampaign = data?.campaigns.find((c) => c.id === campaignPath);
  const isWizard =
    section === "campaigns" && (campaignPath === "new" || editing);
  const editor = isWizard ? selectedCampaign || null : undefined;
  function setEditor(c: Campaign | null | undefined) {
    router.push(
      c === undefined
        ? selectedCampaign
          ? `/campaigns/${selectedCampaign.id}`
          : "/campaigns"
        : c
          ? `/campaigns/${c.id}/edit`
          : "/campaigns/new",
    );
  }
  const sidebarRef = useRef<HTMLElement>(null);
  const [evidence, setEvidence] = useState<{
    answers: Record<string, unknown>;
    form_snapshot: Field[];
    form_version: number;
    terms_snapshot: string;
    consented_at: string;
  } | null>(null);
  const [evidenceError, setEvidenceError] = useState("");
  useEffect(() => {
    setEvidence(null);
    setEvidenceError("");
    if (!inspect || demo) return;
    let active = true;
    fetch("/api/submission?couponId=" + encodeURIComponent(inspect.id))
      .then(async (r) => {
        const result = await r.json();
        if (!r.ok) throw Error(result.error);
        if (active) setEvidence(result);
      })
      .catch((e) => {
        if (active) setEvidenceError(e.message);
      });
    return () => {
      active = false;
    };
  }, [inspect, demo]);

  useEffect(() => {
    if (mobile)
      sidebarRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [mobile]);
  const load = async () => {
    try {
      if (demo) setData(readDemo());
      else {
        const d = await request();
        if (d.onboarding) setOnboarding(true);
        else setData(d);
      }
      setError("");
    } catch (e) {
      const message = (e as Error).message;
      if (message === "Unauthorized") router.replace("/login");
      else setError(message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  async function mutate(body: Action) {
    setBusy(true);
    let createdId: string | undefined;
    try {
      if (demo && data) {
        const d = structuredClone(data),
          now = new Date().toISOString();
        const c = d.campaigns.find((c) => c.id === body.campaignId);
        switch (body.action) {
          case "create":
            createdId = crypto.randomUUID();
            d.campaigns.unshift({
              ...(body.campaign as Campaign),
              id: createdId,
              org_id: d.org.id,
              status: "draft",
              issued_count: 0,
              form_version: 1,
              created_at: now,
            });
            break;
          case "update":
            if (c) {
              if (c.status !== "draft")
                throw Error("Only draft campaigns can be edited");
              Object.assign(c, body.campaign, {
                form_version: c.form_version + 1,
              });
            }
            break;
          case "form":
            if (c) {
              if (c.form_version !== body.version)
                throw Error(
                  "Form changed. Refresh the campaign before editing again",
                );
              const next = campaignSchema.parse({
                ...c,
                fields: body.fields,
                identifier_field: body.identifier_field,
              });
              if (
                c.issued_count > 0 &&
                (next.identifier_field !== c.identifier_field ||
                  next.fields.find((f) => f.id === next.identifier_field)
                    ?.type !==
                    c.fields.find((f) => f.id === c.identifier_field)?.type)
              )
                throw Error(
                  "The unique identifier key and type cannot change after entries have been issued",
                );
              c.fields = next.fields;
              c.identifier_field = next.identifier_field;
              c.form_version++;
            }
            break;
          case "template":
            if (c) c.template = body.template as Template;
            break;
          case "transition":
            if (c) c.status = body.status as Campaign["status"];
            break;
          case "revoke": {
            const cp = d.coupons.find((x) => x.id === body.couponId);
            if (c?.status === "completed") throw Error("Draw is frozen");
            if (cp) {
              cp.status = "revoked";
              cp.reason = String(body.reason);
            }
            break;
          }
          case "draw":
            if (c) {
              if (c.status !== "closed")
                throw Error("Close entries before running a draw");
              if (d.winners.some((w) => w.campaign_id === c.id)) break;
              const eligible = d.coupons.filter(
                (cp) => cp.campaign_id === c.id && cp.status === "active",
              );
              const shuffled = eligible
                .map((cp) => ({
                  cp,
                  r: crypto.getRandomValues(new Uint32Array(1))[0],
                }))
                .sort((a, b) => a.r - b.r);
              const emails = new Set<string>();
              const chosen = shuffled
                .filter(({ cp }) => {
                  if (
                    emails.has(cp.participant_identity || cp.participant_email)
                  )
                    return false;
                  emails.add(cp.participant_identity || cp.participant_email);
                  return true;
                })
                .slice(0, c.winner_count);
              if (chosen.length < c.winner_count)
                throw Error("Not enough eligible participants");
              for (const { cp } of chosen)
                d.winners.push({
                  id: crypto.randomUUID(),
                  campaign_id: c.id,
                  coupon_id: cp.id,
                  number: cp.number,
                  participant_name: cp.participant_name,
                  prize: c.prize,
                  rank: chosen.findIndex((x) => x.cp.id === cp.id) + 1,
                  status: "selected",
                  claim_token: "demo-claim-" + cp.id,
                  created_at: now,
                });
              c.status = "completed";
            }
            break;
          case "winner": {
            const w = d.winners.find((w) => w.id === body.winnerId);
            if (w) w.status = body.status as typeof w.status;
            break;
          }
          case "endpoint": {
            const existing = d.endpoints.find(
              (e) => e.campaign_id === body.campaignId,
            );
            if (existing)
              Object.assign(existing, { url: body.url, enabled: body.enabled });
            else
              d.endpoints.push({
                id: crypto.randomUUID(),
                campaign_id: String(body.campaignId),
                url: String(body.url),
                enabled: !!body.enabled,
                created_at: now,
              });
            break;
          }
          case "retry":
            throw Error("Webhook delivery requires a connected backend");
          case "member":
            d.members.push({
              user_id: String(body.userId),
              role: body.role as "manager" | "viewer",
            });
            break;
          default:
            throw Error("Unsupported demo action");
        }
        d.audits.unshift({
          id: crypto.randomUUID(),
          action:
            body.action === "transition"
              ? "campaign." + body.status
              : body.action,
          entity_id: String(body.campaignId || d.org.id),
          created_at: now,
          actor_id: "demo-owner",
          metadata: { demo: true },
        });
        saveDemo(d);
        setData(d);
      } else {
        const result = await request(body);
        if (body.action === "create") createdId = result.id;
        await load();
      }
      toast({ title: demo ? "Saved in demo workspace" : "Changes saved" });
      return createdId || true;
    } catch (e) {
      toast({
        title: "Could not complete action",
        description: (e as Error).message,
        tone: "danger",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <div className="loading">
        <div className="stack">
          <Brand />
          <p className="muted">Opening your campaign workspace…</p>
        </div>
      </div>
    );
  if (onboarding)
    return (
      <div className="access-form">
        <div className="access-card stack">
          <Brand />
          <h1>Create your workspace</h1>
          <p className="muted">
            Your campaigns, team, and coupons in one place.
          </p>
          <FieldInput label="Workspace name" value={name} onChange={setName} />
          <Button
            variant="primary"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await request({ action: "bootstrap", name });
                setOnboarding(false);
                await load();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Create workspace
          </Button>
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="loading">
        <div className="stack">
          <h1>Workspace unavailable</h1>
          <p className="error">{error}</p>
          <Button onPress={load}>Try again</Button>
        </div>
      </div>
    );
  const active = navigation.find((n) => n.id === section) || navigation[0],
    canWrite = data.role !== "viewer";
  const ask = (title: string, description: string, action: Action) =>
    setConfirm({ title, description, action });
  const actions = {
    data,
    busy,
    canWrite,
    mutate,
    ask,
    setEditor,
    setInspect,
    refresh: load,
  };
  return (
    <div className="workspace">
      <div
        className={"nav-scrim " + (mobile ? "show" : "")}
        onClick={() => setMobile(false)}
      />
      <aside
        ref={sidebarRef}
        className={"sidebar " + (mobile ? "open" : "")}
        onKeyDown={(e) => {
          if (e.key === "Escape") setMobile(false);
          if (mobile && e.key === "Tab") {
            const items = sidebarRef.current?.querySelectorAll<HTMLElement>(
              "a[href],button:not([disabled])",
            );
            if (items?.length) {
              const first = items[0],
                last = items[items.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }
          }
        }}
      >
        <IconButton
          className="mobile-menu sidebar-close"
          label="Close navigation"
          variant="ghost"
          onPress={() => setMobile(false)}
        >
          <X size={18} />
        </IconButton>
        <Brand />
        <div className="workspace-switch">
          <span className="workspace-letter">A</span>
          <div>
            <strong>{data.org.name}</strong>
            <small>{demo ? "Demo workspace" : "Organization"}</small>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {navigation.slice(0, 5).map((n) => (
            <Link
              onClick={() => setMobile(false)}
              className={active.id === n.id ? "active" : ""}
              href={n.id === "overview" ? "/" : "/" + n.id}
              key={n.id}
            >
              <n.icon size={18} />
              {n.label}
              {n.id === "campaigns" && (
                <span className="count">{data.campaigns.length}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="nav-label" style={{ marginTop: 24 }}>
          MANAGE
        </div>
        <nav>
          {navigation.slice(5).map((n) => (
            <Link
              onClick={() => setMobile(false)}
              className={active.id === n.id ? "active" : ""}
              href={"/" + n.id}
              key={n.id}
            >
              <n.icon size={18} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <ShieldCheck size={19} />
            <strong style={{ display: "block", margin: "8px 0 4px" }}>
              Every entry accounted for.
            </strong>
            <span className="muted" style={{ fontSize: 12 }}>
              Unique coupons. Verifiable entries. A clear audit trail.
            </span>
          </div>
          <div className="profile">
            <Avatar name={demo ? "Demo Administrator" : data.org.name} />
            <div>
              <strong>{demo ? "Demo administrator" : data.role}</strong>
              <small>{demo ? "Local preview" : "Secure workspace"}</small>
            </div>
            {!demo && (
              <IconButton
                label="Sign out"
                variant="ghost"
                onPress={async () => {
                  await signOut();
                  router.replace("/login");
                }}
              >
                <LogOut size={16} />
              </IconButton>
            )}
          </div>
        </div>
      </aside>
      <div className="main" inert={mobile || undefined}>
        <header className="topbar">
          <div className="row">
            <IconButton
              className="mobile-menu"
              label="Open navigation"
              variant="ghost"
              onPress={() => setMobile(true)}
            >
              <Menu size={21} />
            </IconButton>
            <div className="breadcrumb">
              Workspace{" "}
              <ChevronRight size={13} style={{ verticalAlign: "middle" }} />
              <b>{active.label}</b>
            </div>
          </div>
          <div className="topbar-tools">
            <span className="topbar-date">
              <CalendarDays
                size={14}
                style={{ verticalAlign: "middle", marginRight: 7 }}
              />
              {date(new Date().toISOString())}
            </span>
            <ThemePanel compact />
            <IconButton
              label="Refresh workspace"
              variant="ghost"
              onPress={load}
            >
              <RefreshCw size={17} />
            </IconButton>
            <Avatar name={data.org.name} />
          </div>
        </header>
        {demo && (
          <div className="demo-banner">
            <span>
              <Info
                size={13}
                style={{ verticalAlign: "middle", marginRight: 6 }}
              />
              Demo workspace · Sample data is stored in this browser. No real
              prizes or webhook deliveries.
            </span>
            <Link href="/settings" className="link">
              Connect backend
            </Link>
          </div>
        )}
        <main className="content" key={pathname}>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="page-heading" hidden={isWizard || !!selectedCampaign}>
            <div>
              <h1>
                {active.id === "overview"
                  ? "A little luck. A lot of possibilities."
                  : active.label}
              </h1>
              <p className="muted">
                {
                  {
                    overview:
                      "Your campaigns, entries, and upcoming moments—all in one place.",
                    campaigns:
                      "Create memorable campaigns. Keep every entry under control.",
                    coupons: "Every unique entry, ready to verify.",
                    participants: "The people behind your campaigns.",
                    draws:
                      "Turn anticipation into celebration, with a traceable draw.",
                    designer: "Make every entry feel like part of your brand.",
                    webhooks:
                      "Connect your coupons to the tools you already use.",
                    audit: "A clear record of changes across your workspace.",
                    settings: "Manage your workspace, team, and appearance.",
                  }[active.id]
                }
              </p>
            </div>
            {canWrite &&
              !campaignPath &&
              ["overview", "campaigns"].includes(active.id) && (
                <Button variant="primary" onPress={() => setEditor(null)}>
                  <Plus size={17} />
                  New campaign
                </Button>
              )}
          </div>
          {active.id === "overview" && <Overview {...actions} />}
          {active.id === "campaigns" && !campaignPath && (
            <Campaigns {...actions} />
          )}
          {active.id === "campaigns" &&
            campaignPath &&
            !isWizard &&
            (selectedCampaign ? (
              <CampaignDetail
                {...actions}
                campaign={selectedCampaign}
                onRevoke={setRevoke}
              />
            ) : (
              <EmptyState
                title="Campaign not found"
                description="This campaign is unavailable in your workspace."
              />
            ))}
          {isWizard &&
            (canWrite &&
            (campaignPath === "new" || selectedCampaign?.status === "draft") ? (
              <CampaignEditor
                key={campaignPath}
                orgId={data.org.id}
                campaign={editor || null}
                busy={busy}
                close={() => setEditor(undefined)}
                save={async (c) => {
                  const success = await mutate(
                    editor
                      ? { action: "update", campaignId: editor.id, campaign: c }
                      : { action: "create", orgId: data.org.id, campaign: c },
                  );
                  if (success)
                    router.push(`/campaigns/${editor?.id || success}`);
                }}
              />
            ) : (
              <EmptyState
                title="Editing unavailable"
                description="Only workspace owners and managers can edit draft campaigns."
              />
            ))}
          {active.id === "coupons" && (
            <Coupons {...actions} onRevoke={setRevoke} />
          )}
          {active.id === "participants" && <Participants data={data} />}
          {active.id === "draws" && <Draws {...actions} />}
          {active.id === "designer" && <Designer {...actions} />}
          {active.id === "webhooks" && (
            <Integrations {...actions} demo={demo} />
          )}
          {active.id === "audit" && <AuditLog data={data} />}
          {active.id === "settings" && (
            <Settings
              {...actions}
              demo={demo}
              reset={() => {
                saveDemo(demoWorkspace());
                void load();
              }}
            />
          )}
        </main>
      </div>
      <Modal
        isOpen={!!confirm}
        onOpenChange={(v) => {
          if (!v && !busy) setConfirm(null);
        }}
        title={confirm?.title || "Confirm action"}
        description={confirm?.description}
        footer={
          <>
            <Button isDisabled={busy} onPress={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={busy}
              onPress={async () => {
                if (confirm && (await mutate(confirm.action))) setConfirm(null);
              }}
            >
              Confirm
            </Button>
          </>
        }
      />
      <Modal
        isOpen={!!inspect}
        onOpenChange={(v) => {
          if (!v) setInspect(null);
        }}
        title="Coupon details"
      >
        {inspect && (
          <div className="stack">
            <CouponPreview
              token={inspect.token}
              template={couponBranding(
                inspect.template,
                data.campaigns.find((c) => c.id === inspect.campaign_id)
                  ?.template,
              )}
              number={inspect.number}
              name={inspect.participant_name}
              campaign={inspect.campaign_name}
              url={
                typeof window !== "undefined"
                  ? `${window.location.origin}/verify/${inspect.token}`
                  : ""
              }
            />
            <div className="row">
              <Status value={inspect.status} />
              <CopyButton
                text={`${typeof window === "undefined" ? "" : window.location.origin}/verify/${inspect.token}`}
                label="Copy verification link"
              />
              <Link
                className="link"
                href={"/verify/" + inspect.token}
                target="_blank"
              >
                Verify coupon
              </Link>
              {!demo && (
                <>
                  <a
                    className="link"
                    href={"/api/coupon?format=pdf&token=" + inspect.token}
                    download
                  >
                    Download PDF
                  </a>
                  <a
                    className="link"
                    href={"/api/coupon?format=png&token=" + inspect.token}
                    download
                  >
                    Download image (PNG)
                  </a>
                </>
              )}
            </div>
            {evidenceError && <p className="error">{evidenceError}</p>}
            {evidence && (
              <details>
                <summary className="link">
                  View submitted form and consent
                </summary>
                <div className="detail-list">
                  {evidence.form_snapshot.map((f) =>
                    f.id in evidence.answers ? (
                      <div key={f.id}>
                        <span>{f.label}</span>
                        <strong
                          style={{ overflowWrap: "anywhere", maxWidth: "65%" }}
                        >
                          {String(evidence.answers[f.id])}
                        </strong>
                      </div>
                    ) : null,
                  )}
                </div>
                <p className="muted">
                  Form version {evidence.form_version} · Consent recorded{" "}
                  {date(evidence.consented_at)}
                </p>
                <p className="terms">{evidence.terms_snapshot}</p>
              </details>
            )}
            <p className="muted">
              Issued to {inspect.participant_name} · {inspect.participant_email}
              <br />
              {date(inspect.created_at)}
              {inspect.reason && (
                <>
                  <br />
                  Revocation reason: {inspect.reason}
                </>
              )}
            </p>
          </div>
        )}
      </Modal>
      <Modal
        isOpen={!!revoke}
        onOpenChange={(v) => {
          if (!v) setRevoke(null);
        }}
        title="Revoke this coupon?"
        description="Revocation removes the entry from future draws. This action is recorded."
        footer={
          <>
            <Button onPress={() => setRevoke(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy}
              isDisabled={reason.trim().length < 5}
              onPress={async () => {
                if (
                  revoke &&
                  (await mutate({
                    action: "revoke",
                    campaignId: revoke.campaign_id,
                    couponId: revoke.id,
                    reason,
                  }))
                ) {
                  setRevoke(null);
                  setReason("");
                }
              }}
            >
              Revoke coupon
            </Button>
          </>
        }
      >
        <Area
          label="Reason for revocation"
          value={reason}
          onChange={setReason}
        />
      </Modal>
    </div>
  );
}
type Shared = {
  refresh: () => Promise<void>;
  data: Data;
  busy: boolean;
  canWrite: boolean;
  mutate: (b: Action) => Promise<boolean | string>;
  ask: (t: string, d: string, a: Action) => void;
  setEditor: (c: Campaign | null) => void;
  setInspect: (c: Coupon) => void;
};
function Overview(p: Shared) {
  const { data } = p;
  const total = data.campaigns.reduce((s, c) => s + c.issued_count, 0),
    unique = new Set(
      data.coupons.map(
        (c) =>
          c.campaign_id + ":" + (c.participant_identity || c.participant_email),
      ),
    ).size;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const key = d.toISOString().slice(0, 10);
    return {
      label: d.toLocaleDateString("en-IN", { weekday: "short" }),
      n: data.coupons.filter((c) => c.created_at.startsWith(key)).length,
    };
  });
  const max = Math.max(1, ...days.map((d) => d.n));
  return (
    <div className="stack">
      <div className="stats-grid">
        <Metric
          label="Total coupons issued"
          value={total}
          note="Across all campaigns"
          icon={Ticket}
        />
        <Metric
          label="Active campaigns"
          value={data.campaigns.filter((c) => c.status === "live").length}
          note="Open for new entries"
          icon={Megaphone}
        />
        <Metric
          label="Participants in view"
          value={unique}
          note="Campaign identities · latest 500 coupons"
          icon={Users}
        />
        <Metric
          label="Winners selected"
          value={data.winners.length}
          note="Latest 500 winner records"
          icon={Trophy}
        />
      </div>
      <div className="two-col">
        <Panel
          title="Entry activity"
          description="Coupons issued over the last 7 days · loaded records"
          action={<Badge>Last 7 days</Badge>}
        >
          <div
            className="chart"
            role="img"
            aria-label={days
              .map((d) => `${d.label}: ${d.n} coupons`)
              .join(", ")}
          >
            {days.map((d, i) => (
              <div className="bar-group" key={i}>
                <span>{d.n}</span>
                <div
                  className="bar"
                  style={{
                    height: `${(d.n / max) * 85}%`,
                    opacity: i === 6 ? 1 : 0.55 + i * 0.06,
                  }}
                />
                <small>{d.label}</small>
              </div>
            ))}
          </div>
          <div className="table-footer">
            <span>Every bar represents issued coupons</span>
            <Link href="/coupons" className="link">
              View entries
            </Link>
          </div>
        </Panel>
        <Panel title="Your next big moment" description="Campaign spotlight">
          <div className="panel-body" style={{ paddingTop: 0 }}>
            {data.campaigns[0] ? (
              <>
                <div className="row between" style={{ marginBottom: 18 }}>
                  <span className="campaign-avatar">
                    <Gift size={20} />
                  </span>
                  <Status value={data.campaigns[0].status} />
                </div>
                <h2>{data.campaigns[0].name}</h2>
                <p className="muted">{data.campaigns[0].prize}</p>
                <div
                  className="row between"
                  style={{ fontSize: 13, margin: "22px 0" }}
                >
                  <span className="muted">Entry closing date</span>
                  <strong>
                    {date(
                      data.campaigns[0].ends_at,
                      data.campaigns[0].timezone,
                    )}
                  </strong>
                </div>
                <Link
                  className="ld-button ld-button--secondary ld-button--md"
                  href="/campaigns"
                >
                  Manage campaigns
                  <ArrowUpRight size={16} />
                </Link>
              </>
            ) : (
              <EmptyState
                title="Start something exciting"
                description="Create your first campaign to get started."
              />
            )}
          </div>
        </Panel>
      </div>
      <Panel
        title="Campaigns at a glance"
        action={
          <Link className="link" href="/campaigns">
            View all campaigns
          </Link>
        }
      >
        <CampaignTable campaigns={data.campaigns.slice(0, 4)} {...p} />
      </Panel>
      <div className="two-col">
        <Panel
          title="Recent activity"
          action={
            <Link href="/audit" className="link">
              View activity log
            </Link>
          }
        >
          <div className="panel-body" style={{ paddingTop: 0 }}>
            {data.audits.slice(0, 4).map((a) => (
              <div className="activity" key={a.id}>
                <span className="activity-icon">
                  <Activity size={16} />
                </span>
                <div>
                  <p>{a.action.replaceAll(".", " · ")}</p>
                  <small>
                    {date(a.created_at)} ·{" "}
                    {a.actor_id ? "Workspace team" : "Participant"}
                  </small>
                </div>
              </div>
            ))}
            {!data.audits.length && (
              <p className="muted">Your workspace activity will appear here.</p>
            )}
          </div>
        </Panel>
        <Panel
          title="Designed to be verified"
          description="Branded coupons with a unique, scannable identity"
        >
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <CouponPreview
              template={data.campaigns[0]?.template || defaultTemplate}
            />
            <Link
              href="/designer"
              className="link"
              style={{ display: "block", marginTop: 18 }}
            >
              Open coupon studio
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
function CampaignTable({
  campaigns,
  ...p
}: Shared & { campaigns: Campaign[] }) {
  return (
    <>
      <TableRegion label="Campaigns">
        <table>
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Status</th>
              <th scope="col">Coupons / capacity</th>
              <th scope="col">Entry closes</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="campaign-cell">
                    <span className="campaign-avatar">
                      <Gift size={18} />
                    </span>
                    <div>
                      <Link
                        className="campaign-name"
                        href={`/campaigns/${c.id}`}
                      >
                        {c.name}
                      </Link>
                      <small>/{c.slug}</small>
                    </div>
                  </div>
                </td>
                <td>
                  <Status value={c.status} />
                </td>
                <td>
                  {c.issued_count.toLocaleString()}{" "}
                  <span className="muted">/ {c.capacity.toLocaleString()}</span>
                  <div className="progress-track">
                    <span
                      style={{
                        width: `${Math.min(100, (c.issued_count / c.capacity) * 100)}%`,
                      }}
                    />
                  </div>
                </td>
                <td>
                  {date(c.ends_at, c.timezone)}
                  <small>{c.timezone}</small>
                </td>
                <td>
                  <div className="row">
                    {c.status !== "draft" && (
                      <Link
                        href={"/c/" + c.slug}
                        target="_blank"
                        className="link"
                        aria-label={"Open " + c.name}
                      >
                        <ExternalLink size={16} />
                      </Link>
                    )}
                    {p.canWrite && (
                      <>
                        {c.status === "draft" && (
                          <>
                            <Button size="sm" onPress={() => p.setEditor(c)}>
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onPress={() =>
                                p.ask(
                                  "Publish campaign?",
                                  "The public form will accept entries during the configured schedule. Form and eligibility rules become locked.",
                                  {
                                    action: "transition",
                                    campaignId: c.id,
                                    status: "live",
                                  },
                                )
                              }
                            >
                              Publish
                            </Button>
                          </>
                        )}
                        {c.status === "live" && (
                          <Button
                            size="sm"
                            onPress={() =>
                              p.ask(
                                "Pause entries?",
                                "The campaign page stays available, but new submissions will be blocked.",
                                {
                                  action: "transition",
                                  campaignId: c.id,
                                  status: "paused",
                                },
                              )
                            }
                          >
                            Pause
                          </Button>
                        )}
                        {c.status === "paused" && (
                          <Button
                            size="sm"
                            onPress={() =>
                              p.mutate({
                                action: "transition",
                                campaignId: c.id,
                                status: "live",
                              })
                            }
                          >
                            Resume
                          </Button>
                        )}
                        {["live", "paused"].includes(c.status) && (
                          <Button
                            size="sm"
                            onPress={() =>
                              p.ask(
                                "Close entries?",
                                "Closing is permanent for this campaign. You can run the draw once entries are closed.",
                                {
                                  action: "transition",
                                  campaignId: c.id,
                                  status: "closed",
                                },
                              )
                            }
                          >
                            Close
                          </Button>
                        )}
                        {c.status === "closed" && (
                          <Link className="link" href="/draws">
                            Prepare draw
                          </Link>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableRegion>
      {!campaigns.length && (
        <EmptyState
          title="No campaigns yet"
          description="Create a campaign to start collecting entries."
        />
      )}
    </>
  );
}
function Campaigns(p: Shared) {
  const [q, setQ] = useState(""),
    [status, setStatus] = useState("all");
  const rows = p.data.campaigns.filter(
    (c) =>
      c.name.toLowerCase().includes(q.toLowerCase()) &&
      (status === "all" || c.status === status),
  );
  return (
    <>
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Search campaigns…" />
        <Select
          label="Status"
          aria-label="Campaign status"
          options={[
            "all",
            "draft",
            "live",
            "paused",
            "closed",
            "completed",
            "cancelled",
          ].map((id) => ({ id, label: id === "all" ? "All statuses" : id }))}
          value={status}
          onChange={setStatus}
        />
      </div>
      <div className="panel">
        <CampaignTable {...p} campaigns={rows} />
        <div className="table-footer">{rows.length} campaigns</div>
      </div>
    </>
  );
}
function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Coupons(p: Shared & { onRevoke: (c: Coupon) => void }) {
  const [q, setQ] = useState(""),
    [campaign, setCampaign] = useState("all"),
    [page, setPage] = useState(0);
  const rows = p.data.coupons.filter(
    (c) =>
      (
        c.number +
        " " +
        c.participant_name +
        " " +
        c.participant_email +
        " " +
        (c.participant_identity || "")
      )
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (campaign === "all" || c.campaign_id === campaign),
  );
  return (
    <>
      <div className="toolbar">
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(0);
          }}
          placeholder="Search coupons or participants…"
        />
        <Select
          label="Campaign"
          options={[
            { id: "all", label: "All campaigns" },
            ...p.data.campaigns.map((c) => ({ id: c.id, label: c.name })),
          ]}
          value={campaign}
          onChange={(v) => {
            setCampaign(v);
            setPage(0);
          }}
        />
        <Button
          onPress={() =>
            download(
              "ayarin-coupons.csv",
              csv(
                rows.map((c) => ({
                  number: c.number,
                  campaign: c.campaign_name,
                  name: c.participant_name,
                  email: c.participant_email,
                  identifier: c.participant_identity || c.participant_email,
                  status: c.status,
                  issued_at: c.created_at,
                })),
              ),
            )
          }
        >
          <Download size={16} />
          Export view
        </Button>
      </div>
      <div className="panel">
        <TableRegion label="Coupons">
          <table>
            <thead>
              <tr>
                <th scope="col">Coupon number</th>
                <th scope="col">Participant</th>
                <th scope="col">Campaign</th>
                <th scope="col">Status</th>
                <th scope="col">Issued</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * 15, page * 15 + 15).map((c) => (
                <tr key={c.id}>
                  <td>
                    <button
                      className="link"
                      style={{
                        background: "none",
                        border: 0,
                        padding: 0,
                        fontFamily: "monospace",
                      }}
                      onClick={() => p.setInspect(c)}
                    >
                      {c.number}
                    </button>
                  </td>
                  <td>
                    <strong>{c.participant_name}</strong>
                    <small>
                      {c.participant_email ||
                        c.participant_identity ||
                        "No email provided"}
                    </small>
                  </td>
                  <td>{c.campaign_name}</td>
                  <td>
                    <Status value={c.status} />
                  </td>
                  <td>{date(c.created_at)}</td>
                  <td>
                    <div className="row">
                      <IconButton
                        label={"View " + c.number}
                        size="sm"
                        variant="ghost"
                        onPress={() => p.setInspect(c)}
                      >
                        <ScanLine size={17} />
                      </IconButton>
                      {p.canWrite &&
                        c.status === "active" &&
                        !["completed", "cancelled"].includes(
                          p.data.campaigns.find((x) => x.id === c.campaign_id)
                            ?.status || "",
                        ) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onPress={() => p.onRevoke(c)}
                          >
                            Revoke
                          </Button>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
        {!rows.length && (
          <EmptyState
            title="No matching coupons"
            description="Try another search or collect your first campaign entry."
          />
        )}
        <div className="table-footer">
          <span>{rows.length} matches · latest 500 records loaded</span>
          <div className="row">
            <Button
              size="sm"
              isDisabled={page === 0}
              onPress={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>Page {page + 1}</span>
            <Button
              size="sm"
              isDisabled={(page + 1) * 15 >= rows.length}
              onPress={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
function Participants({ data }: { data: Data }) {
  const [q, setQ] = useState("");
  const grouped = useMemo(() => {
    const m = new Map<
      string,
      {
        name: string;
        email: string;
        identity: string;
        key: string;
        count: number;
        campaigns: Set<string>;
        last: string;
      }
    >();
    for (const c of data.coupons) {
      const key =
        c.campaign_id + ":" + (c.participant_identity || c.participant_email);
      const item = m.get(key) || {
        key,
        identity: c.participant_identity || c.participant_email,
        name: c.participant_name,
        email: c.participant_email,
        count: 0,
        campaigns: new Set(),
        last: c.created_at,
      };
      item.count++;
      item.campaigns.add(c.campaign_name);
      m.set(key, item);
    }
    return [...m.values()];
  }, [data]);
  const rows = grouped.filter((p) =>
    (p.name + p.email + p.identity).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="toolbar">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search participants…"
        />
        <Button
          onPress={() =>
            download(
              "participants.csv",
              csv(
                rows.map((p) => ({
                  name: p.name,
                  email: p.email,
                  identifier: p.identity,
                  coupons: p.count,
                  campaigns: [...p.campaigns].join("; "),
                })),
              ),
            )
          }
        >
          <Download size={16} />
          Export view
        </Button>
      </div>
      <Panel
        title="Participant directory"
        description="Grouped by campaign and selected unique identifier · latest 500 coupons"
      >
        <TableRegion label="Participants">
          <table>
            <thead>
              <tr>
                <th scope="col">Participant</th>
                <th scope="col">Unique identifier / email</th>
                <th scope="col">Campaigns</th>
                <th scope="col">Coupons</th>
                <th scope="col">Latest entry</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.key}>
                  <td>
                    <div className="row">
                      <Avatar name={p.name} />
                      <strong>{p.name}</strong>
                    </div>
                  </td>
                  <td>
                    {p.identity}
                    {p.email && p.email !== p.identity && (
                      <small>{p.email}</small>
                    )}
                  </td>
                  <td>{[...p.campaigns].join(", ")}</td>
                  <td>{p.count}</td>
                  <td>{date(p.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
        {!rows.length && (
          <EmptyState
            title="No participants found"
            description="Participants appear after a successful entry."
          />
        )}
      </Panel>
    </>
  );
}
function Draws(p: Shared) {
  const [selected, setSelected] = useState(
    p.data.campaigns.find((c) => c.status === "closed")?.id ||
      p.data.campaigns[0]?.id ||
      "",
  );
  const c = p.data.campaigns.find((c) => c.id === selected),
    winners = p.data.winners.filter((w) => w.campaign_id === selected);
  return (
    <div className="stack">
      <div className="toolbar">
        <Select
          label="Campaign"
          options={p.data.campaigns.map((c) => ({ id: c.id, label: c.name }))}
          value={selected}
          onChange={setSelected}
        />
      </div>
      {c ? (
        <>
          <div className="two-col">
            <Panel title="Draw control room" description={c.name}>
              <div className="panel-body stack" style={{ paddingTop: 0 }}>
                <div className="row between">
                  <Status value={c.status} />
                  <Badge>{c.winner_count} winners · one win per person</Badge>
                </div>
                <h2 style={{ margin: 0 }}>{c.prize}</h2>
                <div className="detail-list">
                  <div>
                    <span>Total issued coupons</span>
                    <strong>{c.issued_count.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span>Selection method</span>
                    <strong>Cryptographic seeded ranking</strong>
                  </div>
                  <div>
                    <span>Duplicate wins</span>
                    <strong>Excluded by entry identity</strong>
                  </div>
                  <div>
                    <span>Draw execution</span>
                    <strong>Single, immutable result</strong>
                  </div>
                </div>
                {p.canWrite && c.status === "closed" && (
                  <Button
                    variant="primary"
                    loading={p.busy}
                    onPress={() =>
                      p.ask(
                        "Run this draw?",
                        "This freezes eligible coupons and selects winners. The result is permanent. Repeating this request returns the same draw.",
                        { action: "draw", campaignId: c.id },
                      )
                    }
                  >
                    <Trophy size={17} />
                    Run lucky draw
                  </Button>
                )}
                {c.status === "completed" && (
                  <div className="success">
                    Draw completed. Results are preserved.
                  </div>
                )}
                {!["closed", "completed"].includes(c.status) && (
                  <div className="hint-box">
                    Close campaign entries before running the draw. You can do
                    this from Campaigns.
                  </div>
                )}
              </div>
            </Panel>
            <Panel title="A draw you can account for">
              <div className="panel-body stack" style={{ paddingTop: 0 }}>
                {[
                  {
                    icon: LockKeyhole,
                    title: "Freeze the eligible pool",
                    text: "Active coupons are captured in an immutable draw snapshot.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Select with secure randomness",
                    text: "Each coupon receives a deterministic score from a server-generated seed.",
                  },
                  {
                    icon: Activity,
                    title: "Keep the evidence",
                    text: "The seed, pool hash, algorithm, and selected entries are retained.",
                  },
                ].map((s) => (
                  <div
                    className="row"
                    style={{ alignItems: "flex-start" }}
                    key={s.title}
                  >
                    <span className="activity-icon">
                      <s.icon size={17} />
                    </span>
                    <div style={{ flex: 1 }}>
                      <strong style={{ fontSize: 14 }}>{s.title}</strong>
                      <p className="muted" style={{ margin: "6px 0" }}>
                        {s.text}
                      </p>
                    </div>
                  </div>
                ))}
                <p className="muted">
                  More coupons increase a participant’s chance of winning. Each
                  identifier can win once in a campaign. No automatic redraws.
                </p>
              </div>
            </Panel>
          </div>
          <Panel
            title="Winners & prize claims"
            description="Share claim links privately. Verify ownership before fulfillment."
          >
            <div className="panel-body stack" style={{ paddingTop: 0 }}>
              {winners.map((w) => (
                <div className="winner-card" key={w.id}>
                  <span className="rank">
                    {String(w.rank).padStart(2, "0")}
                  </span>
                  <div>
                    <strong>{w.participant_name}</strong>
                    <p>
                      {w.number} · {w.prize}
                    </p>
                    <Status value={w.status} />
                    {p.canWrite && w.claim_details && (
                      <details style={{ marginTop: 10 }}>
                        <summary className="link">
                          Claim contact & delivery details
                        </summary>
                        <p>
                          {w.claim_details.name}
                          <br />
                          {w.claim_details.phone}
                        </p>
                        <p style={{ whiteSpace: "pre-wrap" }}>
                          {w.claim_details.address}
                        </p>
                      </details>
                    )}
                  </div>
                  <div className="actions row">
                    {p.canWrite && (
                      <CopyButton
                        text={`${typeof window === "undefined" ? "" : window.location.origin}/claim/${w.claim_token}`}
                        label="Copy claim link"
                      />
                    )}
                    {p.canWrite && w.status === "selected" && (
                      <Button
                        size="sm"
                        onPress={() =>
                          p.ask(
                            "Mark claim verified?",
                            "Confirm that the winner’s identity and eligibility have been checked.",
                            {
                              action: "winner",
                              campaignId: c.id,
                              winnerId: w.id,
                              status: "claimed",
                            },
                          )
                        }
                      >
                        Verify claim
                      </Button>
                    )}
                    {p.canWrite && w.status === "claimed" && (
                      <Button
                        size="sm"
                        variant="primary"
                        onPress={() =>
                          p.ask(
                            "Mark prize fulfilled?",
                            "Confirm that this winner has received their prize.",
                            {
                              action: "winner",
                              campaignId: c.id,
                              winnerId: w.id,
                              status: "fulfilled",
                            },
                          )
                        }
                      >
                        Mark fulfilled
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {!winners.length && (
                <EmptyState
                  icon={<Trophy size={27} />}
                  title="The big moment is ahead"
                  description="Winners appear here once you complete the draw."
                />
              )}
            </div>
          </Panel>
        </>
      ) : (
        <EmptyState
          title="Create your first campaign"
          description="Draws become available when a campaign has entries."
        />
      )}
    </div>
  );
}
function TemplateControls({
  value: t,
  onChange,
  orgId,
  onUploadState,
}: {
  value: Template;
  onChange: (t: Template) => void;
  orgId: string;
  onUploadState: (v: boolean) => void;
}) {
  const latest = useRef(t);
  latest.current = t;
  const set = (k: keyof Template, v: unknown) =>
    onChange({ ...latest.current, [k]: v });
  return (
    <div className="stack">
      <LogoUpload
        orgId={orgId}
        hasLogo={!!t.logoId}
        onBusy={onUploadState}
        onLogo={(id) => set("logoId", id)}
      />
      {t.logoId && (
        <Select
          label="Logo position"
          value={t.logoPosition || "top-left"}
          onChange={(v) => set("logoPosition", v)}
          options={[
            { id: "top-left", label: "Top left" },
            { id: "top-center", label: "Top center" },
            { id: "top-right", label: "Top right" },
          ]}
        />
      )}
      <div className="form-grid">
        <label className="check">
          <input
            type="checkbox"
            checked={t.showBrand !== false}
            onChange={(e) => set("showBrand", e.target.checked)}
          />
          Show brand name
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={t.showAppIcon !== false}
            onChange={(e) => set("showAppIcon", e.target.checked)}
          />
          Show app icon
        </label>
      </div>
      <small className="muted">
        The app icon is the ticket symbol beside the brand name. Your uploaded
        logo is controlled separately.
      </small>
      <div className="form-grid">
        <FieldInput
          label="Brand name"
          disabled={t.showBrand === false}
          value={t.brand}
          onChange={(v) => set("brand", v)}
        />
        <Select
          label="Layout"
          value={t.layout}
          options={[
            { id: "landscape", label: "Landscape" },
            { id: "portrait", label: "Portrait" },
          ]}
          onChange={(v) => set("layout", v)}
        />
      </div>
      <FieldInput
        label="Headline"
        value={t.title}
        onChange={(v) => set("title", v)}
      />
      <FieldInput
        label="Subtitle"
        value={t.subtitle}
        onChange={(v) => set("subtitle", v)}
      />
      <FieldInput
        label="Footer text"
        value={t.footer}
        onChange={(v) => set("footer", v)}
      />
      <div className="form-grid">
        {(["background", "accent"] as const).map((k) => (
          <label className="field" key={k}>
            <span>
              {k === "background" ? "Background color" : "Accent color"}
            </span>
            <div className="color-control">
              <input
                aria-label={k}
                type="color"
                value={t[k]}
                onChange={(e) => set(k, e.target.value)}
              />
              <span>{t[k].toUpperCase()}</span>
            </div>
          </label>
        ))}
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={t.showName}
          onChange={(e) => set("showName", e.target.checked)}
        />
        Show participant name
      </label>
      <div className="hint-box">
        The coupon number and verification QR code are generated automatically.
        QR codes remain black on white for reliable scanning.
      </div>
    </div>
  );
}
function Designer(p: Shared) {
  const [logoUploading, setLogoUploading] = useState(false);
  const [id, setId] = useState(p.data.campaigns[0]?.id || ""),
    [template, setTemplate] = useState(
      p.data.campaigns[0]?.template || defaultTemplate,
    );
  const c = p.data.campaigns.find((c) => c.id === id);
  return (
    <div className="stack">
      <div className="toolbar">
        <Select
          label="Campaign"
          isDisabled={logoUploading}
          value={id}
          options={p.data.campaigns.map((c) => ({ id: c.id, label: c.name }))}
          onChange={(v) => {
            setId(v);
            setTemplate(p.data.campaigns.find((c) => c.id === v)!.template);
          }}
        />
        {p.canWrite && (
          <Button
            variant="primary"
            loading={p.busy}
            isDisabled={!c || logoUploading}
            onPress={() =>
              p.mutate({ action: "template", campaignId: id, template })
            }
          >
            Save coupon design
          </Button>
        )}
      </div>
      <div className="equal-col">
        <Panel
          title="Make it yours"
          description="Customize the coupon issued with every successful entry"
        >
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <TemplateControls
              orgId={p.data.org.id}
              onUploadState={setLogoUploading}
              value={template}
              onChange={setTemplate}
            />
          </div>
        </Panel>
        <div className="designer-preview stack">
          <div className="row between">
            <span className="eyebrow">LIVE PREVIEW</span>
            <Badge>Sample coupon</Badge>
          </div>
          <div className="designer-stage">
            <CouponPreview template={template} campaign={c?.name} />
          </div>
          <div className="hint-box">
            Logo, brand name, and app icon settings apply to all coupons,
            including existing entries. Other design changes apply to newly
            issued coupons. This sample QR code does not verify a real entry.
          </div>
          <Panel title="Built into every coupon">
            <div className="panel-body" style={{ paddingTop: 0 }}>
              {[
                "Unique, immutable coupon number",
                "High-contrast verification QR code",
                "Campaign and participant personalization",
                "Downloadable PDF and PNG via secure bearer links",
              ].map((t) => (
                <p className="row muted" key={t}>
                  <Check size={16} />
                  {t}
                </p>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
function Integrations(p: Shared & { demo: boolean }) {
  const [id, setId] = useState(p.data.campaigns[0]?.id || ""),
    [url, setUrl] = useState(
      p.data.endpoints.find((e) => e.campaign_id === id)?.url || "",
    ),
    [secret, setSecret] = useState(""),
    [enabled, setEnabled] = useState(true),
    [error, setError] = useState("");
  const deliveries = p.data.deliveries.filter((d) => d.campaign_id === id);
  return (
    <div className="stack">
      <div className="toolbar">
        <Select
          label="Campaign"
          value={id}
          options={p.data.campaigns.map((c) => ({ id: c.id, label: c.name }))}
          onChange={(v) => {
            setId(v);
            const e = p.data.endpoints.find((e) => e.campaign_id === v);
            setUrl(e?.url || "");
            setEnabled(e?.enabled ?? true);
            setSecret("");
          }}
        />
      </div>
      <div className="equal-col">
        <Panel
          title="Outbound webhook"
          description="Send coupon details and its PDF URL to your API"
        >
          <form
            className="panel-body stack"
            style={{ paddingTop: 0 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              try {
                if (new URL(url).protocol !== "https:")
                  throw Error("Use an HTTPS endpoint");
                if (secret.length < 32)
                  throw Error(
                    "Use a signing secret with at least 32 characters",
                  );
                if (
                  await p.mutate({
                    action: "endpoint",
                    campaignId: id,
                    url,
                    secret,
                    enabled,
                  })
                )
                  setSecret("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <FieldInput
              label="Endpoint URL"
              value={url}
              onChange={setUrl}
              type="url"
              required
              help="The hostname must be explicitly allowed in the server configuration."
            />
            <FieldInput
              label="Signing secret"
              value={secret}
              onChange={setSecret}
              type="password"
              required
              help="At least 32 characters. Enter a secret when saving; saved secrets are never returned."
            />
            <Button
              type="button"
              onPress={() =>
                setSecret(
                  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
                    v.toString(16).padStart(2, "0"),
                  ).join(""),
                )
              }
            >
              Generate secret
            </Button>
            {secret && (
              <CopyButton text={secret} label="Copy secret before saving" />
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              Enable delivery for future coupons
            </label>
            {error && <p className="error">{error}</p>}
            <Button
              type="submit"
              variant="primary"
              loading={p.busy}
              isDisabled={!p.canWrite || !id}
            >
              Save endpoint
            </Button>
            {p.demo && (
              <div className="hint-box">
                Demo mode stores the endpoint locally and never sends network
                requests.
              </div>
            )}
          </form>
        </Panel>
        <Panel
          title="Delivery contract"
          description="coupon.ready · at-least-once delivery"
        >
          <div className="panel-body stack" style={{ paddingTop: 0 }}>
            <pre className="code">
              {JSON.stringify(
                {
                  event_id: "evt_unique_id",
                  type: "coupon.ready",
                  coupon: {
                    id: "uuid",
                    number: "FEST-8A31-4B92",
                    status: "active",
                    verification_url: "https://your-domain/verify/token",
                    pdf_url: "https://your-domain/api/coupon?token=…",
                    image_url:
                      "https://your-domain/api/coupon?format=png&token=…",
                    file_name: "FEST-8A31-4B92.pdf",
                    mime_type: "application/pdf",
                  },
                },
                null,
                2,
              )}
            </pre>
            <p className="muted">
              Validate <code>X-Ayarin-Signature</code> using HMAC-SHA256 over{" "}
              <code>timestamp + "." + rawBody</code>. Reject stale timestamps
              and deduplicate by event ID.
            </p>
            <div className="hint-box">
              Up to 8 automatic attempts with backoff. A successful 2xx response
              marks delivery complete. PDF URLs are bearer links: handle them as
              private coupon data.
            </div>
          </div>
        </Panel>
      </div>
      <Panel
        title="Delivery history"
        description="Real delivery attempts appear when the scheduled worker runs"
      >
        <TableRegion label="Webhook deliveries">
          <table>
            <thead>
              <tr>
                <th scope="col">Event ID</th>
                <th scope="col">Status</th>
                <th scope="col">Attempts</th>
                <th scope="col">Last error</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td>
                    <code>{d.id.slice(0, 12)}</code>
                  </td>
                  <td>
                    <Status value={d.status} />
                  </td>
                  <td>{d.attempts}</td>
                  <td>{d.last_error || "—"}</td>
                  <td>
                    {p.canWrite &&
                      ["delivered", "failed"].includes(d.status) && (
                        <Button
                          size="sm"
                          onPress={() =>
                            p.mutate({
                              action: "retry",
                              campaignId: id,
                              deliveryId: d.id,
                            })
                          }
                        >
                          Replay
                        </Button>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
        {!deliveries.length && (
          <EmptyState
            icon={<Webhook size={25} />}
            title="No deliveries yet"
            description="Configure an endpoint, then collect an entry. Delivery will be queued automatically."
          />
        )}
      </Panel>
    </div>
  );
}
function AuditLog({ data }: { data: Data }) {
  const [q, setQ] = useState("");
  const rows = data.audits.filter((a) =>
    (a.action + a.entity_id).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Search events…" />
        <Button
          onPress={() =>
            download(
              "audit-events.csv",
              csv(
                rows.map((a) => ({
                  action: a.action,
                  entity: a.entity_id,
                  actor: a.actor_id || "public",
                  time: a.created_at,
                  metadata: JSON.stringify(a.metadata),
                })),
              ),
            )
          }
        >
          <Download size={16} />
          Export log
        </Button>
      </div>
      <Panel
        title="Workspace audit trail"
        description="Latest 200 events · recorded by the system"
      >
        <TableRegion label="Audit events">
          <table>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Entity</th>
                <th scope="col">Actor</th>
                <th scope="col">Time</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="row">
                      <Activity size={15} />
                      {a.action}
                    </div>
                  </td>
                  <td>
                    <code>{a.entity_id.slice(0, 16)}</code>
                  </td>
                  <td>{a.actor_id ? "Team member" : "Participant"}</td>
                  <td>
                    {date(a.created_at)}
                    <small>
                      {new Date(a.created_at).toLocaleTimeString("en-IN")}
                    </small>
                  </td>
                  <td>
                    <details className="table-details">
                      <summary>View details</summary>
                      <pre>{JSON.stringify(a.metadata, null, 2)}</pre>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
        {!rows.length && (
          <EmptyState
            title="No matching activity"
            description="Actions in your workspace will appear here."
          />
        )}
      </Panel>
    </>
  );
}
function Settings(p: Shared & { demo: boolean; reset: () => void }) {
  const [uid, setUid] = useState(""),
    [role, setRole] = useState("viewer");
  return (
    <div className="stack">
      <div className="equal-col">
        <Panel title="Workspace" description="Organization and access">
          <div className="panel-body stack" style={{ paddingTop: 0 }}>
            <div className="detail-list">
              <div>
                <span>Name</span>
                <strong>{p.data.org.name}</strong>
              </div>
              <div>
                <span>Your role</span>
                <Status value={p.data.role} />
              </div>
              <div>
                <span>Data source</span>
                <strong>
                  {p.demo
                    ? "Browser demo"
                    : backend === "postgres"
                      ? "PostgreSQL (standalone)"
                      : "PostgreSQL"}
                </strong>
              </div>
            </div>
            <ThemePanel />
          </div>
        </Panel>
        <Panel
          title="Connection & deployment"
          description="Next.js · PostgreSQL · Vercel"
        >
          <div className="panel-body stack" style={{ paddingTop: 0 }}>
            {p.demo ? (
              <>
                <Badge tone="warning">Backend not configured</Badge>
                <p className="muted">
                  Apply the PostgreSQL migrations, and configure the environment
                  variables in your deployment. The application switches to
                  authenticated mode automatically.
                </p>
                <pre className="code">
                  NEXT_PUBLIC_BACKEND{`\n`}DATABASE_URL (PostgreSQL){`\n`}
                  DATABASE_URL{`\n`}MIGRATION_DATABASE_URL
                  {`\n`}PG_POOL_MAX{`\n`}APP_URL{`\n`}CRON_SECRET
                  {`\n`}WEBHOOK_ALLOWED_HOSTS
                </pre>
                <Button onPress={p.reset}>Reset sample workspace</Button>
              </>
            ) : (
              <>
                <Badge tone="success">
                  {backend === "postgres"
                    ? "PostgreSQL connected"
                    : "PostgreSQL connected"}
                </Badge>
                <p className="muted">
                  Your workspace uses authenticated server APIs and
                  tenant-scoped records. Configure the Vercel cron worker to
                  process webhook deliveries every minute.
                </p>
              </>
            )}
          </div>
        </Panel>
      </div>
      <Panel
        title="Team access"
        description="Owners manage members. Managers operate campaigns. Viewers have read-only access."
      >
        <TableRegion label="Team members" compact>
          <table>
            <thead>
              <tr>
                <th scope="col">User ID</th>
                <th scope="col">Role</th>
              </tr>
            </thead>
            <tbody>
              {p.data.members.map((m) => (
                <tr key={m.user_id}>
                  <td>{m.email || m.user_id}</td>
                  <td>
                    <Status value={m.role} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableRegion>
        {p.data.role === "owner" && (
          <form
            className="panel-body form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await p.mutate({
                  action: "member",
                  orgId: p.data.org.id,
                  userId: uid,
                  role,
                })
              )
                setUid("");
            }}
          >
            <FieldInput
              label="Registered user ID"
              value={uid}
              onChange={setUid}
              required
              help="The user must already have an account in the configured authentication backend. This does not send an invitation."
            />
            <Select
              label="Role"
              value={role}
              onChange={setRole}
              options={[
                { id: "viewer", label: "Viewer" },
                { id: "manager", label: "Manager" },
              ]}
            />
            <Button type="submit" loading={p.busy} variant="primary">
              Add or update member
            </Button>
          </form>
        )}
      </Panel>
    </div>
  );
}

function CampaignEditor({
  orgId,
  campaign,
  busy,
  close,
  save,
  formOnly = false,
}: {
  formOnly?: boolean;
  orgId: string;
  campaign: Campaign | null;
  busy: boolean;
  close: () => void;
  save: (c: unknown) => Promise<void>;
}) {
  const [logoUploading, setLogoUploading] = useState(false);
  const [tab, setTab] = useState(formOnly ? "form" : "details"),
    [furthest, setFurthest] = useState(campaign ? 4 : 0),
    [error, setError] = useState("");
  const stepNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = stepNav.current?.querySelector("ol");
    const active = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (nav && active)
      nav.scrollBy({
        left:
          active.getBoundingClientRect().left -
          nav.getBoundingClientRect().left -
          8,
        behavior: "instant",
      });
  }, [tab]);
  const [value, setValue] = useState(() =>
    campaign
      ? { ...campaign, identifier_field: campaign.identifier_field || "email" }
      : {
          identifier_field: "phone",
          name: "",
          slug: "",
          description: "",
          starts_at: new Date().toISOString(),
          ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
          timezone: "Asia/Kolkata",
          capacity: 10000,
          per_person_limit: 1,
          coupons_per_entry: 1,
          prefix: "LUCKY",
          fields: structuredClone(defaultFields).map((f) =>
            f.id === "phone" ? { ...f, required: true } : f,
          ),
          template: structuredClone(defaultTemplate),
          terms:
            "One entry per unique identifier. Winners must verify their identity and eligibility before claiming a prize. Campaign terms apply.",
          prize: "",
          winner_count: 1,
        },
  );
  function set(k: string, v: unknown) {
    setValue((s) => ({ ...s, [k]: v }));
  }
  const field = (i: number, key: string, v: unknown) =>
    set(
      "fields",
      value.fields.map((f, n) => (n === i ? { ...f, [key]: v } : f)),
    );
  const submit = async () => {
    const result = campaignSchema.safeParse(value);
    if (!result.success) {
      const first = result.error.issues[0];
      const target =
        steps.find((step) => step.keys.includes(String(first.path[0]))) ||
        steps[0];
      setTab(target.id);
      setError(
        result.error.issues
          .map((i) => `${i.path.join(".") || "Campaign"}: ${i.message}`)
          .join("\n"),
      );
      return;
    }
    setError("");
    await save(result.data);
  };
  function dt(v: string) {
    try {
      return parseAbsolute(v, value.timezone);
    } catch {
      return parseAbsolute(v, "Asia/Kolkata");
    }
  }
  const steps = [
    {
      id: "details",
      title: "Campaign details",
      note: "Story, URL & schedule",
      keys: ["name", "slug", "description", "starts_at", "ends_at", "timezone"],
    },
    {
      id: "form",
      title: "Entry form",
      note: "Fields & unique identifier",
      keys: ["fields", "identifier_field"],
    },
    {
      id: "rules",
      title: "Rules & prizes",
      note: "Limits, prizes & terms",
      keys: [
        "capacity",
        "per_person_limit",
        "coupons_per_entry",
        "prefix",
        "prize",
        "winner_count",
        "terms",
      ],
    },
    {
      id: "coupon",
      title: "Coupon design",
      note: "Brand & QR preview",
      keys: ["template"],
    },
    {
      id: "review",
      title: "Review & save",
      note: "A final check before saving",
      keys: [],
    },
  ].filter((step) => !formOnly || step.id === "form");
  const index = steps.findIndex((s) => s.id === tab);
  function next() {
    const parsed = campaignSchema.safeParse(value);
    const issues = parsed.success
      ? []
      : parsed.error.issues.filter(
          (i) =>
            steps[index].keys.includes(String(i.path[0])) ||
            (!i.path.length &&
              index === 0 &&
              Date.parse(value.ends_at) <= Date.parse(value.starts_at)),
        );
    if (issues.length) {
      setError(issues.map((i) => i.message).join("\n"));
      return;
    }
    setError("");
    setFurthest(Math.max(furthest, index + 1));
    setTab(steps[index + 1].id);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  return (
    <div className="campaign-wizard">
      <div className="wizard-heading">
        <Button variant="ghost" onPress={close}>
          ← Back to campaigns
        </Button>
        <span className="eyebrow">
          {formOnly
            ? "EDIT ENTRY FORM"
            : campaign
              ? "EDIT DRAFT"
              : "NEW CAMPAIGN"}
        </span>
        <h1>
          {campaign ? campaign.name : "Make your next campaign memorable."}
        </h1>
        <p className="muted">
          {formOnly
            ? "Changes apply to future entries. Existing answers, consent and form snapshots are preserved. Saving updates the form version used by API requests."
            : "Build the experience one step at a time. Your campaign stays a draft until you publish it."}
        </p>
      </div>
      <nav
        ref={stepNav}
        className="wizard-steps"
        aria-label="Campaign setup steps"
      >
        <ol>
          {steps.map((step, n) => (
            <li key={step.id}>
              <button
                type="button"
                aria-current={tab === step.id ? "step" : undefined}
                disabled={n > furthest || logoUploading}
                onClick={() => {
                  setError("");
                  setTab(step.id);
                }}
              >
                <span className="step-number">
                  {n < index ? <Check size={16} /> : n + 1}
                </span>
                <span>
                  <strong>{step.title}</strong>
                  <small>{step.note}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="hint-box">
          Step {index + 1} of {steps.length}
          <br />
          {value.fields.length} form fields · {value.coupons_per_entry}{" "}
          coupon(s) per entry
        </div>
      </nav>
      <section className="wizard-content panel" aria-label={steps[index].title}>
        <header className="panel-head">
          <div>
            <span className="eyebrow">
              STEP {index + 1} OF {steps.length}
            </span>
            <h2>{steps[index].title}</h2>
            <p>{steps[index].note}</p>
          </div>
        </header>
        <div className="panel-body">
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {tab === "details" && (
            <div className="stack">
              <div className="form-grid">
                <FieldInput
                  label="Campaign name"
                  required
                  value={value.name}
                  onChange={(v) => {
                    set("name", v);
                    if (!campaign)
                      set(
                        "slug",
                        v
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, ""),
                      );
                  }}
                />
                <FieldInput
                  label="Public URL slug"
                  required
                  value={value.slug}
                  onChange={(v) => set("slug", v)}
                  help="Published at /c/your-slug"
                />
              </div>
              <Area
                label="Campaign description"
                value={value.description}
                onChange={(v) => set("description", v)}
              />
              <Select
                label="Campaign timezone"
                value={value.timezone}
                options={[
                  "Asia/Kolkata",
                  "Asia/Dubai",
                  "Asia/Singapore",
                  "Europe/London",
                  "America/New_York",
                  "UTC",
                ].map((id) => ({ id, label: id }))}
                onChange={(v) => set("timezone", v)}
              />
              <div className="form-grid">
                <DateTimePicker
                  label="Entries open"
                  value={dt(value.starts_at)}
                  onChange={(v) => {
                    if (v)
                      set(
                        "starts_at",
                        (v as ZonedDateTime).toDate().toISOString(),
                      );
                  }}
                />
                <DateTimePicker
                  label="Entries close"
                  value={dt(value.ends_at)}
                  onChange={(v) => {
                    if (v)
                      set(
                        "ends_at",
                        (v as ZonedDateTime).toDate().toISOString(),
                      );
                  }}
                />
              </div>
              <div className="hint-box">
                Dates are displayed in {value.timezone}. Publishing locks the
                form and entry rules; save and review your draft first.
              </div>
            </div>
          )}
          {tab === "form" && (
            <div className="stack">
              <p className="muted">
                Choose the field that identifies an entry. Email is optional
                unless you select it as the unique identifier. Phone identifiers
                must include a country code.
              </p>
              <Select
                label="Unique identifier field"
                isDisabled={formOnly && !!campaign?.issued_count}
                value={value.identifier_field}
                options={value.fields
                  .filter(
                    (f) =>
                      ["text", "email", "tel"].includes(f.type) &&
                      f.id !== "name",
                  )
                  .map((f) => ({ id: f.id, label: f.label }))}
                onChange={(id) =>
                  setValue((v) => ({
                    ...v,
                    identifier_field: id,
                    fields: v.fields.map((f) =>
                      f.id === id
                        ? { ...f, required: true, condition: undefined }
                        : f,
                    ),
                  }))
                }
              />
              <div className="hint-box">
                The selected field is required and always visible. Duplicate
                limits apply within this campaign, even when submissions arrive
                at the same time.
              </div>
              {value.fields.map((f, i) => (
                <div className="field-row" key={i}>
                  <div className="row between">
                    <span className="row muted">
                      <span aria-hidden="true">#</span>
                      Field {i + 1} · <code>{f.id}</code>
                    </span>
                    {f.id !== "name" && f.id !== value.identifier_field && (
                      <IconButton
                        label={"Remove " + f.label}
                        size="sm"
                        variant="ghost"
                        onPress={() =>
                          set(
                            "fields",
                            value.fields.filter((_, n) => n !== i),
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </IconButton>
                    )}
                  </div>
                  <div className="form-grid">
                    <FieldInput
                      label="Label"
                      value={f.label}
                      onChange={(v) => field(i, "label", v)}
                    />
                    <Select
                      label="Field type"
                      isDisabled={
                        f.id === "name" || f.id === value.identifier_field
                      }
                      value={f.type}
                      options={[
                        "text",
                        "email",
                        "tel",
                        "number",
                        "select",
                        "checkbox",
                        "textarea",
                      ].map((id) => ({ id, label: id }))}
                      onChange={(v) => field(i, "type", v)}
                    />
                  </div>
                  <label className="field">
                    <span>API field key</span>
                    <input
                      aria-label="API field key"
                      value={f.id}
                      readOnly={
                        ["name", "email", "phone"].includes(f.id) ||
                        (formOnly &&
                          !!campaign?.issued_count &&
                          f.id === value.identifier_field)
                      }
                      maxLength={40}
                      spellCheck={false}
                      autoCapitalize="none"
                      aria-invalid={
                        !/^[a-z][a-z0-9_]{0,39}$/.test(f.id) ||
                        value.fields.some(
                          (other, n) => n !== i && other.id === f.id,
                        )
                      }
                      onChange={(e) => {
                        if (
                          ["name", "email", "phone"].includes(e.target.value)
                        ) {
                          setError(
                            "name, email and phone are reserved built-in field keys.",
                          );
                          return;
                        }
                        setValue((v) => ({
                          ...v,
                          ...renameFormField(
                            v.fields,
                            v.identifier_field,
                            i,
                            e.target.value,
                          ),
                        }));
                      }}
                    />
                    <small>
                      {["name", "email", "phone"].includes(f.id)
                        ? "Built-in field keys are fixed."
                        : "Use a unique lowercase key, starting with a letter (for example address or panchayath). Letters, numbers and underscores; up to 40 characters."}
                    </small>
                    {(!/^[a-z][a-z0-9_]{0,39}$/.test(f.id) ||
                      value.fields.some(
                        (other, n) => n !== i && other.id === f.id,
                      )) && (
                      <small className="error">
                        Enter a valid, unique API field key.
                      </small>
                    )}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={f.required}
                      disabled={
                        f.id === "name" || f.id === value.identifier_field
                      }
                      onChange={(e) => field(i, "required", e.target.checked)}
                    />
                    Required
                  </label>
                  {f.type === "select" && (
                    <FieldInput
                      label="Options (comma separated)"
                      value={f.options?.join(", ") || ""}
                      onChange={(v) =>
                        field(
                          i,
                          "options",
                          v.split(",").map((s) => s.trim()),
                        )
                      }
                    />
                  )}
                  {f.id !== "name" &&
                    f.id !== value.identifier_field &&
                    i > 0 && (
                      <div className="form-grid">
                        <Select
                          label="Show when"
                          value={f.condition?.field || "always"}
                          options={[
                            { id: "always", label: "Always visible" },
                            ...value.fields
                              .slice(0, i)
                              .map((p) => ({ id: p.id, label: p.label })),
                          ]}
                          onChange={(v) =>
                            field(
                              i,
                              "condition",
                              v === "always"
                                ? undefined
                                : { field: v, value: "" },
                            )
                          }
                        />
                        {f.condition && (
                          <FieldInput
                            label="Equals value"
                            value={f.condition.value}
                            onChange={(v) =>
                              field(i, "condition", {
                                ...f.condition,
                                value: v,
                              })
                            }
                          />
                        )}
                      </div>
                    )}
                </div>
              ))}
              <Button
                onPress={() =>
                  set("fields", [
                    ...value.fields,
                    {
                      id: "field_" + crypto.randomUUID().slice(0, 8),
                      label: "New question",
                      type: "text",
                      required: false,
                    },
                  ])
                }
              >
                <Plus size={16} />
                Add field
              </Button>
            </div>
          )}
          {tab === "rules" && (
            <div className="stack">
              <div className="form-grid">
                <FieldInput
                  label="Maximum coupons"
                  type="number"
                  value={value.capacity}
                  onChange={(v) => set("capacity", Number(v))}
                  min={1}
                />
                <FieldInput
                  label="Entries per unique identifier"
                  type="number"
                  value={value.per_person_limit}
                  onChange={(v) => set("per_person_limit", Number(v))}
                  min={1}
                  max={100}
                />
                <FieldInput
                  label="Coupons per entry"
                  type="number"
                  value={value.coupons_per_entry}
                  onChange={(v) => set("coupons_per_entry", Number(v))}
                  min={1}
                  max={20}
                />
                <FieldInput
                  label="Coupon prefix"
                  value={value.prefix}
                  onChange={(v) => set("prefix", v.toUpperCase())}
                  help="2–10 letters or digits"
                />
                <FieldInput
                  label="Prize description"
                  value={value.prize}
                  onChange={(v) => set("prize", v)}
                />
                <FieldInput
                  label="Number of winners"
                  type="number"
                  value={value.winner_count}
                  onChange={(v) => set("winner_count", Number(v))}
                  min={1}
                  max={100}
                />
              </div>
              <Area
                label="Terms and eligibility"
                value={value.terms}
                onChange={(v) => set("terms", v)}
              />
              <div className="hint-box">
                Duplicate checks use your selected identifier, normalized
                without case sensitivity. Phone formatting is ignored, but the
                country code is required. A submitted identifier is not proof of
                ownership.
              </div>
            </div>
          )}
          {tab === "coupon" && (
            <div className="stack">
              <TemplateControls
                orgId={orgId}
                onUploadState={setLogoUploading}
                value={value.template}
                onChange={(t) => set("template", t)}
              />
              <CouponPreview
                template={value.template}
                campaign={value.name || "Your campaign"}
                number={`${value.prefix}-PREVIEW`}
              />
            </div>
          )}
          {tab === "review" && (
            <div className="stack">
              <div className="success">
                Ready for your review. Saving creates a draft; no entries are
                accepted until publication.
              </div>
              <div className="review-grid">
                {[
                  ["Campaign", value.name],
                  ["Public path", `/c/${value.slug}`],
                  [
                    "Schedule",
                    `${date(value.starts_at, value.timezone)} – ${date(value.ends_at, value.timezone)} · ${value.timezone}`,
                  ],
                  [
                    "Unique identifier",
                    value.fields.find((f) => f.id === value.identifier_field)
                      ?.label,
                  ],
                  ["Entry limit", `${value.per_person_limit} per identifier`],
                  ["Capacity", `${value.capacity.toLocaleString()} coupons`],
                  ["Prize", value.prize],
                  ["Winners", String(value.winner_count)],
                ].map(([label, detail]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{detail}</strong>
                  </div>
                ))}
              </div>
              <CouponPreview template={value.template} campaign={value.name} />
              <details>
                <summary>Review form fields and campaign terms</summary>
                <ul>
                  {value.fields.map((f) => (
                    <li key={f.id}>
                      {f.label} · {f.type} ·{" "}
                      {f.required ? "Required" : "Optional"}
                      {f.id === value.identifier_field
                        ? " · Unique identifier"
                        : ""}
                    </li>
                  ))}
                </ul>
                <p className="terms">{value.terms}</p>
              </details>
            </div>
          )}
        </div>
        <footer className="wizard-footer">
          <Button
            isDisabled={busy || logoUploading}
            onPress={
              index === 0
                ? close
                : () => {
                    setError("");
                    setTab(steps[index - 1].id);
                  }
            }
          >
            {index === 0 ? "Cancel" : "Back"}
          </Button>
          <span className="muted">
            {index + 1} / {steps.length}
          </span>
          {tab === "review" || formOnly ? (
            <Button variant="primary" loading={busy} onPress={submit}>
              {formOnly
                ? "Save entry form"
                : campaign
                  ? "Save changes"
                  : "Create campaign"}
            </Button>
          ) : (
            <Button variant="primary" isDisabled={logoUploading} onPress={next}>
              Continue <ChevronRight size={16} />
            </Button>
          )}
        </footer>
      </section>
    </div>
  );
}

function CampaignDetail(
  p: Shared & { campaign: Campaign; onRevoke: (c: Coupon) => void },
) {
  const c = p.campaign;
  const [tab, setTab] = useState("overview");
  const [editingForm, setEditingForm] = useState(false);
  const scoped = {
    ...p,
    data: {
      ...p.data,
      campaigns: [c],
      coupons: p.data.coupons.filter((x) => x.campaign_id === c.id),
      winners: p.data.winners.filter((x) => x.campaign_id === c.id),
      deliveries: p.data.deliveries.filter((x) => x.campaign_id === c.id),
      endpoints: p.data.endpoints.filter((x) => x.campaign_id === c.id),
    },
  };
  const identifier = c.fields.find(
    (f) => f.id === (c.identifier_field || "email"),
  );
  const transition = (status: string, title: string, message: string) =>
    p.ask(title, message, { action: "transition", campaignId: c.id, status });
  if (editingForm)
    return (
      <CampaignEditor
        formOnly
        campaign={c}
        orgId={c.org_id}
        busy={p.busy}
        close={() => setEditingForm(false)}
        save={async (value) => {
          const form = value as Campaign;
          if (
            await p.mutate({
              action: "form",
              campaignId: c.id,
              version: c.form_version,
              fields: form.fields,
              identifier_field: form.identifier_field,
            })
          )
            setEditingForm(false);
        }}
      />
    );
  return (
    <div className="stack campaign-detail">
      <Link className="link" href="/campaigns">
        ← All campaigns
      </Link>
      <section className="panel campaign-hero">
        <div>
          <div className="row">
            <span className="eyebrow">CAMPAIGN</span>
            <Status value={c.status} />
          </div>
          <h1>{c.name}</h1>
          <p className="muted">
            {c.description ||
              "Your campaign overview, settings and entry activity."}
          </p>
          <div className="row muted">
            <CalendarDays size={16} />
            {date(c.starts_at, c.timezone)} – {date(c.ends_at, c.timezone)} ·{" "}
            {c.timezone}
          </div>
        </div>
        <div className="row campaign-actions">
          {c.status !== "draft" && (
            <Link className="ld-button" target="_blank" href={`/c/${c.slug}`}>
              <ExternalLink size={16} />
              Open entry form
            </Link>
          )}
          {p.canWrite && c.status === "draft" && (
            <>
              <Button onPress={() => p.setEditor(c)}>Edit campaign</Button>
              <Button
                variant="primary"
                onPress={() =>
                  transition(
                    "live",
                    "Publish this campaign?",
                    "The form and unique identifier will be locked. Entries open during your configured schedule.",
                  )
                }
              >
                Publish campaign
              </Button>
            </>
          )}
          {p.canWrite && c.status === "live" && (
            <Button
              onPress={() =>
                transition(
                  "paused",
                  "Pause entries?",
                  "The form stays available, but new entries will be blocked.",
                )
              }
            >
              Pause entries
            </Button>
          )}
          {p.canWrite && c.status === "paused" && (
            <Button
              variant="primary"
              onPress={() =>
                transition(
                  "live",
                  "Resume entries?",
                  "Entries will be accepted during the campaign schedule.",
                )
              }
            >
              Resume entries
            </Button>
          )}
          {p.canWrite && ["live", "paused"].includes(c.status) && (
            <Button
              onPress={() =>
                transition(
                  "closed",
                  "Close entries?",
                  "Closing is permanent. You can then run the draw.",
                )
              }
            >
              Close entries
            </Button>
          )}
        </div>
      </section>
      <div className="stats-grid">
        <Metric
          label="Coupons issued"
          value={c.issued_count.toLocaleString()}
          note={`of ${c.capacity.toLocaleString()} capacity`}
          icon={Ticket}
        />
        <Metric
          label="Entry allowance"
          value={String(c.per_person_limit)}
          note={`per ${identifier?.label || "identifier"}`}
          icon={Users}
        />
        <Metric
          label="Form fields"
          value={String(c.fields.length)}
          note={`Version ${c.form_version}`}
          icon={SlidersHorizontal}
        />
        <Metric
          label="Winners"
          value={String(c.winner_count)}
          note={c.prize}
          icon={Trophy}
        />
      </div>
      <nav className="pill-tabs" aria-label="Campaign sections">
        {["overview", "form", "coupons", "draw", "integrations", "api"].map(
          (id) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
            >
              {
                {
                  overview: "Overview",
                  form: "Entry form",
                  coupons: "Coupons",
                  draw: "Draw & winners",
                  integrations: "Integrations",
                  api: "API",
                }[id]
              }
            </button>
          ),
        )}
      </nav>
      {tab === "overview" && (
        <div className="equal-col">
          <Panel
            title="Campaign settings"
            description={
              c.status === "draft"
                ? "Review and edit your draft before publishing"
                : "Entry rules are locked to protect issued coupons"
            }
          >
            <div className="panel-body stack">
              <div className="review-grid">
                {[
                  ["Unique identifier", identifier?.label || "Email"],
                  [
                    "Email field",
                    c.fields.some((f) => f.id === "email")
                      ? c.fields.find((f) => f.id === "email")?.required
                        ? "Required"
                        : "Optional"
                      : "Not collected",
                  ],
                  ["Coupons per entry", String(c.coupons_per_entry)],
                  ["Public path", `/c/${c.slug}`],
                  ["Prize", c.prize],
                  ["Coupon prefix", c.prefix],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <h3>Terms and eligibility</h3>
              <p className="terms">{c.terms}</p>
              {p.canWrite && c.status === "draft" && (
                <Button onPress={() => p.setEditor(c)}>Edit settings</Button>
              )}
            </div>
          </Panel>
          <Panel
            title="Coupon preview"
            description="Generated from the campaign’s current design"
          >
            <div className="panel-body">
              <CouponPreview template={c.template} campaign={c.name} />
            </div>
          </Panel>
        </div>
      )}
      {tab === "form" && (
        <Panel
          title="Participant entry form"
          description="Review exactly what the campaign collects"
        >
          <div className="panel-body stack">
            <div className="hint-box">
              Duplicate checks use {identifier?.label || "email"}. Up to{" "}
              {c.per_person_limit} entry/entries per normalized identifier in
              this campaign.
            </div>
            {c.fields.map((f, i) => (
              <div className="field-summary" key={f.id}>
                <span className="step-number">{i + 1}</span>
                <div>
                  <strong>{f.label}</strong>
                  <small>
                    {f.type}
                    {f.condition
                      ? ` · Shown when ${f.condition.field} equals ${f.condition.value}`
                      : " · Always visible"}
                  </small>
                  {f.options && <small>{f.options.join(" · ")}</small>}
                </div>
                <Badge>
                  {f.id === (c.identifier_field || "email")
                    ? "Unique identifier"
                    : f.required
                      ? "Required"
                      : "Optional"}
                </Badge>
              </div>
            ))}
            {p.canWrite && (
              <Button variant="primary" onPress={() => setEditingForm(true)}>
                Edit entry form
              </Button>
            )}
          </div>
        </Panel>
      )}
      {tab === "coupons" && <Coupons {...scoped} onRevoke={p.onRevoke} />}
      {tab === "draw" && <Draws {...scoped} />}
      {tab === "api" && (
        <CampaignAPI
          key={c.id}
          campaign={c}
          canWrite={p.canWrite}
          onIssued={p.refresh}
        />
      )}
      {tab === "integrations" && (
        <Integrations {...scoped} demo={!configured} />
      )}
    </div>
  );
}
