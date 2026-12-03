import { entryErrorMessage } from "@/lib/entry-errors";
import { service, fail, ok, rate, jsonBody, checkOrigin } from "@/lib/server";
import { validateAnswers, entryIdentity } from "@/lib/validation";
import { createHash } from "node:crypto";
import { z } from "zod";
export async function GET(req: Request) {
  try {
    await rate(req, "campaign", 90);
    const slug = new URL(req.url).searchParams.get("slug");
    const { data, error } = await service()
      .from("campaigns")
      .select(
        "id,name,slug,description,status,starts_at,ends_at,timezone,fields,terms,form_version,prize,coupons_per_entry,template,identifier_field",
      )
      .eq("slug", slug)
      .neq("status", "draft")
      .single();
    if (error || !data) throw Error("Campaign not found");
    return ok(data);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await rate(req, "entry", 15);
    const body = await jsonBody(req);
    const v = z
      .object({
        campaignId: z.uuid(),
        key: z.uuid(),
        version: z.number().int(),
        answers: z.record(z.string(), z.unknown()),
        consent: z.literal(true),
        website: z.string().max(0),
        challenge: z.string().optional(),
      })
      .parse(body);
    if (process.env.TURNSTILE_SECRET_KEY) {
      const res = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          body: new URLSearchParams({
            secret: process.env.TURNSTILE_SECRET_KEY,
            response: v.challenge || "",
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const result = await res.json();
      if (
        !result.success ||
        result.hostname !== new URL(process.env.APP_URL!).hostname
      )
        throw Error("Please complete the anti-bot check");
    }
    const db = service();
    const { data: c } = await db
      .from("campaigns")
      .select("fields,identifier_field,form_version")
      .eq("id", v.campaignId)
      .single();
    if (!c) throw Error("Campaign not found");
    let form = { fields: c.fields, identifier_field: c.identifier_field };
    if (c.form_version !== v.version) {
      const { data: previous } = await db
        .from("submissions")
        .select("form_snapshot,identifier_field,form_version")
        .eq("campaign_id", v.campaignId)
        .eq("idempotency_key", v.key)
        .maybeSingle();
      if (!previous || previous.form_version !== v.version)
        throw Error("Form changed. Reload and try again");
      form = {
        fields: previous.form_snapshot,
        identifier_field: previous.identifier_field,
      };
    }
    const answers = validateAnswers(form.fields, v.answers);
    entryIdentity(form.fields, form.identifier_field, answers);
    const hash = createHash("sha256")
      .update(
        JSON.stringify({ answers, version: v.version, consent: v.consent }),
      )
      .digest("hex");
    const { data, error } = await db.rpc("issue_entry", {
      p_campaign: v.campaignId,
      p_key: v.key,
      p_hash: hash,
      p_answers: answers,
      p_version: v.version,
    });
    if (error) throw Error(entryErrorMessage(error.message));
    return ok(data);
  } catch (e) {
    return fail(e);
  }
}
