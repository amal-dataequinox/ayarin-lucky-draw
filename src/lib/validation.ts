import { z } from "zod";
import type { Field } from "./types";
const field = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: z.string().min(1).max(80),
  type: z.enum([
    "text",
    "email",
    "tel",
    "number",
    "select",
    "checkbox",
    "textarea",
  ]),
  required: z.boolean(),
  options: z.array(z.string().min(1).max(100)).max(50).optional(),
  condition: z.object({ field: z.string(), value: z.string() }).optional(),
});
export const templateSchema = z.object({
  logoId: z.uuid().optional(),
  logoPosition: z.enum(["top-left", "top-center", "top-right"]).optional(),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  background: z.string().regex(/^#[0-9a-f]{6}$/i),
  title: z.string().max(75),
  subtitle: z.string().max(100),
  footer: z.string().max(120),
  layout: z.enum(["landscape", "portrait"]),
  showName: z.boolean(),
  showBrand: z.boolean().optional(),
  showAppIcon: z.boolean().optional(),
  brand: z.string().min(1).max(30),
});
export const campaignSchema = z
  .object({
    name: z
      .string()
      .min(3, "Enter a campaign name with at least 3 characters")
      .max(100),
    slug: z
      .string()
      .min(3, "Enter a public URL slug with at least 3 characters")
      .max(70)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Use lowercase letters, numbers and single hyphens in the public URL",
      ),
    description: z.string().max(2000),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
    timezone: z
      .string()
      .max(80)
      .refine((v) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: v });
          return true;
        } catch {
          return false;
        }
      }, "Invalid timezone"),
    capacity: z.number().int().min(1).max(10000000),
    per_person_limit: z.number().int().min(1).max(100),
    coupons_per_entry: z.number().int().min(1).max(20),
    prefix: z.string().regex(/^[A-Z0-9]{2,10}$/),
    identifier_field: z
      .string()
      .regex(/^[a-z][a-z0-9_]{0,39}$/)
      .default("email"),
    fields: z.array(field).min(2).max(30),
    template: templateSchema,
    terms: z.string().min(10).max(10000),
    prize: z.string().min(1, "Enter a prize description").max(150),
    winner_count: z.number().int().min(1).max(100),
  })
  .refine(
    (v) => Date.parse(v.ends_at) > Date.parse(v.starts_at),
    "End must be after start",
  )
  .refine(
    (v) =>
      v.fields.some(
        (f) =>
          f.id === "name" && f.required && f.type === "text" && !f.condition,
      ),
    { message: "Name must be required and always visible", path: ["fields"] },
  )
  .refine(
    (v) =>
      v.fields.some(
        (f) =>
          f.id === v.identifier_field &&
          f.required &&
          !f.condition &&
          ["text", "email", "tel"].includes(f.type),
      ),
    {
      message:
        "Choose an always-visible required text, email, or phone field as the unique identifier",
      path: ["identifier_field"],
    },
  )
  .refine(
    (v) => new Set(v.fields.map((f) => f.id)).size === v.fields.length,
    "Field IDs must be unique",
  )
  .refine(
    (v) =>
      v.fields.every(
        (f, i) =>
          !f.condition ||
          v.fields.slice(0, i).some((p) => p.id === f.condition!.field),
      ),
    "Conditions must reference an earlier field",
  )
  .refine(
    (v) =>
      v.fields.every(
        (f) => f.type !== "select" || (f.options && f.options.length > 0),
      ),
    "Select fields need options",
  );
export function validateAnswers(
  fields: Field[],
  input: Record<string, unknown>,
) {
  const answers: Record<string, string | boolean> = {};
  for (const f of fields) {
    if (
      f.condition &&
      String(answers[f.condition.field] ?? "") !== f.condition.value
    )
      continue;
    const raw = input[f.id];
    if (f.type === "checkbox") {
      if (f.required && raw !== true) throw Error(`${f.label} is required`);
      answers[f.id] = raw === true;
      continue;
    }
    const value = typeof raw === "string" ? raw.trim() : "";
    if (f.required && !value) throw Error(`${f.label} is required`);
    if (value.length > 2000) throw Error(`${f.label} is too long`);
    if (value && f.type === "email" && !z.email().safeParse(value).success)
      throw Error("Enter a valid email");
    if (value && f.type === "number" && !Number.isFinite(Number(value)))
      throw Error(`${f.label} must be a number`);
    if (value && f.type === "select" && !f.options?.includes(value))
      throw Error(`${f.label} has an invalid option`);
    answers[f.id] = f.type === "email" ? value.toLowerCase() : value;
  }
  return answers;
}
export function csv(rows: Record<string, unknown>[]) {
  const keys = Object.keys(rows[0] ?? {});
  const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
}

/** Stable campaign identity; phone identifiers require explicit country codes. */
export function entryIdentity(
  fields: Field[],
  fieldId: string,
  answers: Record<string, unknown>,
) {
  const field = fields.find((f) => f.id === fieldId);
  const raw = String(answers[fieldId] ?? "").trim();
  if (
    !field ||
    !field.required ||
    field.condition ||
    !["text", "email", "tel"].includes(field.type) ||
    !raw
  )
    throw Error("A valid unique identifier is required");
  if (raw.length > 254)
    throw Error(`${field.label} must be 254 characters or fewer`);
  if (field.type === "tel") {
    const phone = raw.replace(/[\s().-]/g, "");
    if (!/^\+[1-9][0-9]{7,14}$/.test(phone))
      throw Error(
        `Enter ${field.label} with its country code, for example +919876543210`,
      );
    return phone;
  }
  return raw.toLowerCase();
}
