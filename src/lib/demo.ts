import {
  defaultFields,
  defaultTemplate,
  type Workspace,
  type Campaign,
  type Coupon,
} from "./types";
export const demoKey = "ayarin-demo-v1";
export function demoWorkspace(): Workspace {
  const now = new Date(),
    start = new Date(now.getTime() - 7 * 86400000).toISOString(),
    end = new Date(now.getTime() + 21 * 86400000).toISOString();
  const campaigns: Campaign[] = [
    {
      id: "demo-festive",
      org_id: "demo-org",
      name: "The festive lucky draw",
      slug: "festive-lucky-draw",
      description:
        "A season of celebrations. A chance to win something extraordinary. Register for your unique lucky draw entry.",
      status: "live",
      starts_at: start,
      ends_at: end,
      timezone: "Asia/Kolkata",
      capacity: 10000,
      issued_count: 32,
      per_person_limit: 1,
      coupons_per_entry: 1,
      prefix: "FEST",
      identifier_field: "email",
      fields: defaultFields.map((f) =>
        f.id === "email" ? { ...f, required: true } : f,
      ),
      template: defaultTemplate,
      terms:
        "One entry per email address. Winners will be contacted after the draw. Keep your coupon for verification. Demo campaign: no real prizes.",
      form_version: 1,
      created_at: start,
      prize: "A weekend getaway for two",
      winner_count: 3,
    },
    {
      id: "demo-weekend",
      org_id: "demo-org",
      name: "Weekend rewards",
      slug: "weekend-rewards",
      description: "Make your weekend a little more rewarding.",
      status: "closed",
      starts_at: start,
      ends_at: end,
      timezone: "Asia/Kolkata",
      capacity: 5000,
      issued_count: 12,
      per_person_limit: 1,
      coupons_per_entry: 1,
      prefix: "WKND",
      identifier_field: "email",
      fields: defaultFields.map((f) =>
        f.id === "email" ? { ...f, required: true } : f,
      ),
      template: {
        ...defaultTemplate,
        accent: "#8b5cf6",
        background: "#25213f",
      },
      terms: "Demo campaign. No real prizes are awarded. One entry per email.",
      form_version: 1,
      created_at: start,
      prize: "Shopping voucher",
      winner_count: 2,
    },
    {
      id: "demo-newyear",
      org_id: "demo-org",
      name: "New beginnings giveaway",
      slug: "new-beginnings",
      description: "Start a new chapter with a little luck.",
      status: "draft",
      starts_at: now.toISOString(),
      ends_at: end,
      timezone: "Asia/Kolkata",
      capacity: 20000,
      issued_count: 0,
      per_person_limit: 1,
      coupons_per_entry: 1,
      prefix: "NEW",
      identifier_field: "email",
      fields: defaultFields.map((f) =>
        f.id === "email" ? { ...f, required: true } : f,
      ),
      template: { ...defaultTemplate, background: "#173a34" },
      terms: "Demo campaign. Terms must be reviewed before a real launch.",
      form_version: 1,
      created_at: now.toISOString(),
      prize: "Premium gift hamper",
      winner_count: 5,
    },
  ];
  const names = [
    "Aarav Menon",
    "Diya Nair",
    "Rohan Mathew",
    "Ananya Pillai",
    "Arjun Kumar",
    "Meera Joseph",
    "Aditya Das",
    "Isha Varma",
  ];
  const coupons: Coupon[] = Array.from({ length: 44 }, (_, i) => {
    const c = campaigns[i < 32 ? 0 : 1];
    return {
      id: "demo-coupon-" + i,
      campaign_id: c.id,
      number:
        c.prefix + "-" + (100001 + i).toString(16).toUpperCase() + "-A7B2",
      token: "demo-token-" + i,
      status: "active",
      created_at: new Date(
        now.getTime() - (i % 7) * 86400000 - i * 360000,
      ).toISOString(),
      participant_name: names[i % 8],
      participant_email: `participant${i + 1}@example.com`,
      campaign_name: c.name,
      template: c.template,
    };
  });
  return {
    org: { id: "demo-org", name: "Ayarin workspace" },
    role: "owner",
    campaigns,
    coupons,
    winners: [],
    deliveries: [],
    endpoints: [],
    members: [
      { user_id: "demo-owner", role: "owner", email: "Demo administrator" },
    ],
    audits: [
      {
        id: "demo-audit",
        action: "campaign.live",
        entity_id: campaigns[0].id,
        created_at: start,
        actor_id: "demo-owner",
        metadata: {},
      },
    ],
  };
}
export function readDemo() {
  try {
    const saved = localStorage.getItem(demoKey);
    if (saved) return JSON.parse(saved) as Workspace;
  } catch {}
  return demoWorkspace();
}
export function saveDemo(w: Workspace) {
  localStorage.setItem(demoKey, JSON.stringify(w));
}
