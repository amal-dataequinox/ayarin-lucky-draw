export type Field = {
  id: string;
  label: string;
  type:
    "text" | "email" | "tel" | "number" | "select" | "checkbox" | "textarea";
  required: boolean;
  options?: string[];
  condition?: { field: string; value: string };
};
export type Template = {
  logoId?: string;
  logoPosition?: "top-left" | "top-center" | "top-right";
  accent: string;
  background: string;
  title: string;
  subtitle: string;
  footer: string;
  layout: "landscape" | "portrait";
  showName: boolean;
  showBrand?: boolean;
  showAppIcon?: boolean;
  brand: string;
};
export type Campaign = {
  id: string;
  org_id: string;
  name: string;
  slug: string;
  description: string;
  status: "draft" | "live" | "paused" | "closed" | "completed" | "cancelled";
  starts_at: string;
  ends_at: string;
  timezone: string;
  capacity: number;
  issued_count: number;
  per_person_limit: number;
  coupons_per_entry: number;
  prefix: string;
  identifier_field?: string;
  fields: Field[];
  template: Template;
  terms: string;
  form_version: number;
  created_at: string;
  prize: string;
  winner_count: number;
};
export type Coupon = {
  id: string;
  campaign_id: string;
  number: string;
  token: string;
  status: "active" | "revoked";
  created_at: string;
  participant_name: string;
  participant_email: string;
  participant_identity?: string;
  template: Template;
  campaign_name: string;
  reason?: string;
};
export type Winner = {
  id: string;
  campaign_id: string;
  coupon_id: string;
  number: string;
  participant_name: string;
  prize: string;
  rank: number;
  status: "selected" | "claimed" | "fulfilled" | "rejected";
  claim_token: string;
  claim_details?: { name: string; phone: string; address: string };
  created_at: string;
};
export type Delivery = {
  id: string;
  campaign_id: string;
  coupon_id: string;
  status: "pending" | "processing" | "delivered" | "failed";
  attempts: number;
  last_error?: string;
  created_at: string;
  next_attempt_at: string;
};
export type Endpoint = {
  id: string;
  campaign_id: string;
  url: string;
  enabled: boolean;
  created_at: string;
};
export type Audit = {
  id: string;
  action: string;
  entity_id: string;
  created_at: string;
  actor_id: string | null;
  metadata: Record<string, unknown>;
};
export type Membership = {
  user_id: string;
  role: "owner" | "manager" | "viewer";
  email?: string;
};
export type Workspace = {
  org: { id: string; name: string };
  role: Membership["role"];
  campaigns: Campaign[];
  coupons: Coupon[];
  winners: Winner[];
  deliveries: Delivery[];
  endpoints: Endpoint[];
  audits: Audit[];
  members: Membership[];
};
export const defaultFields: Field[] = [
  { id: "name", label: "Full name", type: "text", required: true },
  { id: "email", label: "Email address", type: "email", required: false },
  { id: "phone", label: "Phone number", type: "tel", required: false },
];
export const defaultTemplate: Template = {
  accent: "#c60078",
  background: "#48103f",
  title: "A little luck. A big possibility.",
  subtitle: "Your entry is confirmed",
  footer: "Keep this coupon. Scan to verify your entry.",
  layout: "landscape",
  showName: true,
  brand: "AYARIN",
};
