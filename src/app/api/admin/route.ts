import { pool } from "@/lib/db/pool";
import { validateLogoOwnership } from "@/lib/brand-assets";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import {
  identity,
  membership,
  campaignAccess,
  service,
  checkOrigin,
  jsonBody,
  fail,
  ok,
  audit,
} from "@/lib/server";
import { campaignSchema, templateSchema } from "@/lib/validation";
import { validateWebhookURL } from "@/lib/webhook";
export async function GET(req: Request) {
  try {
    const { user } = await identity();
    const db = service();
    let orgId = new URL(req.url).searchParams.get("org");
    if (!orgId) {
      const { data: m } = await db
        .from("memberships")
        .select("org_id")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      if (!m) return ok({ onboarding: true });
      orgId = m.org_id;
    }
    const { member } = await membership(orgId!);
    const { data: org } = await db
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .single();
    const { data: campaigns, error } = await db
      .from("campaigns")
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const ids = (campaigns || []).map((c) => c.id);
    const queries = await Promise.all([
      db
        .from("coupons")
        .select(
          "*,submissions(participant_name,participant_email,participant_identity),campaigns(name)",
        )
        .in("campaign_id", ids)
        .order("created_at", { ascending: false })
        .limit(500),
      db
        .from("winners")
        .select("*,coupons(number,submissions(participant_name))")
        .in("campaign_id", ids)
        .order("created_at", { ascending: false })
        .limit(500),
      db
        .from("deliveries")
        .select("*")
        .in("campaign_id", ids)
        .order("created_at", { ascending: false })
        .limit(500),
      db
        .from("webhook_endpoints")
        .select("id,campaign_id,url,enabled,created_at")
        .in("campaign_id", ids),
      db
        .from("audit_events")
        .select("*")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(200),
      db.from("memberships").select("*").eq("org_id", orgId),
    ]);
    for (const q of queries) if (q.error) throw q.error;
    return ok({
      org,
      role: member.role,
      campaigns,
      coupons: queries[0].data?.map((c) => ({
        ...c,
        participant_name: c.submissions.participant_name,
        participant_email: c.submissions.participant_email,
        participant_identity: c.submissions.participant_identity,
        campaign_name: c.campaigns.name,
        submissions: undefined,
        campaigns: undefined,
      })),
      winners: queries[1].data?.map((w) => ({
        ...w,
        claim_token: member.role === "viewer" ? undefined : w.claim_token,
        claim_details: member.role === "viewer" ? undefined : w.claim_details,
        number: w.coupons.number,
        participant_name: w.coupons.submissions.participant_name,
        coupons: undefined,
      })),
      deliveries: queries[2].data,
      endpoints: queries[3].data,
      audits: queries[4].data,
      members: queries[5].data,
    });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const b = await jsonBody(req);
    const { user, db: auth } = await identity();
    const db = service();
    let result: unknown = { success: true };
    if (b.action === "bootstrap") {
      const { data, error } = await auth.rpc("bootstrap_workspace", {
        p_name: z.string().min(2).max(100).parse(b.name),
      });
      if (error) throw Error(error.message);
      return ok({ id: data });
    }
    if (b.action === "create") {
      const { member } = await membership(z.uuid().parse(b.orgId), true);
      void member;
      const data = campaignSchema.parse(b.campaign);
      await validateLogoOwnership(data.template, b.orgId);
      const { data: c, error } = await db
        .from("campaigns")
        .insert({ ...data, org_id: b.orgId })
        .select()
        .single();
      if (error)
        throw Error(
          error.message.includes("duplicate")
            ? "This campaign URL is already used"
            : error.message,
        );
      if (!c) throw Error("Campaign creation failed");
      await audit(b.orgId, user.id, "campaign.created", c.id);
      return ok(c);
    }
    if (b.action === "member") {
      const { member } = await membership(z.uuid().parse(b.orgId), true);
      if (member.role !== "owner") throw Error("Forbidden");
      const uid = z.uuid().parse(b.userId),
        role = z.enum(["manager", "viewer"]).parse(b.role);
      if (uid === user.id) throw Error("You cannot change your own role");
      const { data: existing } = await db
        .from("memberships")
        .select("role")
        .eq("org_id", b.orgId)
        .eq("user_id", uid)
        .maybeSingle();
      if (existing?.role === "owner")
        throw Error("Owner role cannot be changed here");
      const { error } = await db
        .from("memberships")
        .upsert({ org_id: b.orgId, user_id: uid, role });
      if (error) throw Error("User must have a registered account");
      await audit(b.orgId, user.id, "member.updated", uid, { role });
      return ok(result);
    }
    const { campaign: c } = await campaignAccess(
      z.uuid().parse(b.campaignId),
      true,
    );
    switch (b.action) {
      case "form": {
        const client = await pool().connect();
        try {
          await client.query("begin");
          const current = (
            await client.query(
              "select * from campaigns where id=$1 for update",
              [c.id],
            )
          ).rows[0];
          if (z.number().int().parse(b.version) !== current.form_version)
            throw Error(
              "Form changed. Refresh the campaign before editing again",
            );
          const data = campaignSchema.parse({
            ...current,
            starts_at: current.starts_at.toISOString(),
            ends_at: current.ends_at.toISOString(),
            fields: b.fields,
            identifier_field: b.identifier_field,
          });
          const oldIdentity = current.fields.find(
            (f: { id: string }) => f.id === current.identifier_field,
          );
          const newIdentity = data.fields.find(
            (f) => f.id === data.identifier_field,
          );
          if (
            current.issued_count > 0 &&
            (data.identifier_field !== current.identifier_field ||
              oldIdentity.type !== newIdentity?.type)
          )
            throw Error(
              "The unique identifier key and type cannot change after entries have been issued",
            );
          await client.query(
            "update campaigns set fields=$1,identifier_field=$2,form_version=form_version+1 where id=$3",
            [JSON.stringify(data.fields), data.identifier_field, c.id],
          );
          await client.query(
            "insert into audit_events(org_id,actor_id,action,entity_id,metadata) values($1,$2,'campaign.form_updated',$3,$4)",
            [
              c.org_id,
              user.id,
              c.id,
              JSON.stringify({
                previous_version: current.form_version,
                version: current.form_version + 1,
                scope: "Future entries only",
              }),
            ],
          );
          await client.query("commit");
        } catch (e) {
          await client.query("rollback");
          throw e;
        } finally {
          client.release();
        }
        break;
      }
      case "update": {
        const data = campaignSchema.parse(b.campaign);
        await validateLogoOwnership(data.template, c.org_id);
        const { data: updated, error } = await db
          .from("campaigns")
          .update({ ...data, form_version: c.form_version + 1 })
          .eq("id", c.id)
          .eq("status", "draft")
          .eq("form_version", c.form_version)
          .select("id")
          .maybeSingle();
        if (error || !updated)
          throw Error("Only draft campaigns can be edited");
        await audit(c.org_id, user.id, "campaign.updated", c.id);
        break;
      }
      case "template": {
        const template = templateSchema.parse(b.template);
        await validateLogoOwnership(template, c.org_id);
        const { error } = await db
          .from("campaigns")
          .update({ template })
          .eq("id", c.id);
        if (error) throw error;
        await audit(c.org_id, user.id, "template.updated", c.id, {
          scope:
            "Branding applies to all coupons; other design changes apply to future coupons",
        });
        break;
      }
      case "transition": {
        const { error } = await db.rpc("transition_campaign", {
          p_id: c.id,
          p_actor: user.id,
          p_status: z
            .enum(["live", "paused", "closed", "cancelled"])
            .parse(b.status),
        });
        if (error) throw Error(error.message);
        break;
      }
      case "draw": {
        const { data, error } = await db.rpc("run_draw", {
          p_campaign: c.id,
          p_actor: user.id,
          p_seed: randomBytes(32).toString("hex"),
        });
        if (error) throw Error(error.message);
        result = { drawId: data };
        break;
      }
      case "revoke": {
        const id = z.uuid().parse(b.couponId);
        const { data: cp } = await db
          .from("coupons")
          .select("campaign_id")
          .eq("id", id)
          .single();
        if (cp?.campaign_id !== c.id) throw Error("Forbidden");
        const { error } = await db.rpc("revoke_coupon", {
          p_id: id,
          p_actor: user.id,
          p_reason: z.string().min(5).max(500).parse(b.reason),
        });
        if (error) throw Error(error.message);
        break;
      }
      case "endpoint": {
        const url = z.url().parse(b.url);
        validateWebhookURL(url);
        const secret = z.string().min(32).max(200).parse(b.secret);
        const { error } = await db.from("webhook_endpoints").upsert(
          {
            campaign_id: c.id,
            url,
            secret,
            enabled: z.boolean().parse(b.enabled),
          },
          { onConflict: "campaign_id" },
        );
        if (error) throw error;
        await audit(c.org_id, user.id, "webhook.configured", c.id);
        break;
      }
      case "retry": {
        const id = z.uuid().parse(b.deliveryId);
        const { data: updated, error } = await db
          .from("deliveries")
          .update({
            status: "pending",
            attempts: 0,
            next_attempt_at: new Date().toISOString(),
            last_error: null,
          })
          .eq("id", id)
          .eq("campaign_id", c.id)
          .in("status", ["failed", "delivered"])
          .select("id")
          .maybeSingle();
        if (error || !updated)
          throw Error("Only completed or failed deliveries can be replayed");
        await audit(c.org_id, user.id, "webhook.replayed", id);
        break;
      }
      case "winner": {
        const status = z
          .enum(["claimed", "fulfilled", "rejected"])
          .parse(b.status);
        const from =
          status === "claimed"
            ? ["selected"]
            : status === "fulfilled"
              ? ["claimed"]
              : ["selected", "claimed"];
        const { data: updated, error } = await db
          .from("winners")
          .update({ status })
          .eq("id", z.uuid().parse(b.winnerId))
          .eq("campaign_id", c.id)
          .in("status", from)
          .select("id")
          .maybeSingle();
        if (error || !updated) throw Error("Invalid claim transition");
        await audit(c.org_id, user.id, "winner." + status, b.winnerId);
        break;
      }
      default:
        throw Error("Unknown action");
    }
    return ok(result);
  } catch (e) {
    return fail(e);
  }
}
