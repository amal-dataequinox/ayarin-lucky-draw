import { couponReadyEvent } from "@/lib/coupon-event";
import { backend } from "@/lib/backend";
import { pool } from "@/lib/db/pool";
import { timingSafeEqual } from "node:crypto";
import { service, appURL, ok, fail } from "@/lib/server";
import { renderCouponAsset } from "@/lib/assets";
import { sendWebhook } from "@/lib/webhook";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET,
      header = req.headers.get("authorization") || "";
    if (
      !secret ||
      header.length !== `Bearer ${secret}`.length ||
      !timingSafeEqual(Buffer.from(header), Buffer.from(`Bearer ${secret}`))
    )
      return new Response("Unauthorized", { status: 401 });
    const db = service();
    const { data: jobs, error } = await db.rpc("claim_jobs", { p_limit: 5 });
    if (error) throw error;
    const results = await Promise.all(
      (jobs || []).map(
        async (job: {
          id: string;
          coupon_id: string;
          endpoint_id: string;
          attempts: number;
          lease_token: string;
        }) => {
          try {
            const { data: ep } = await db
              .from("webhook_endpoints")
              .select("*")
              .eq("id", job.endpoint_id)
              .single();
            if (!ep?.enabled) throw Error("Endpoint disabled");
            const { data: c } = await db
              .from("coupons")
              .select("number,token,status,campaign_id")
              .eq("id", job.coupon_id)
              .single();
            if (!c) throw Error("Coupon missing");
            await renderCouponAsset(c.token);
            const payload = JSON.stringify(
              couponReadyEvent(appURL(), job.id, {
                id: job.coupon_id,
                number: c.number,
                token: c.token,
                status: c.status,
                campaign_id: c.campaign_id,
              }),
            );
            await sendWebhook(ep.url, ep.secret, job.id, payload);
            const { error: e } = await db
              .from("deliveries")
              .update({
                status: "delivered",
                last_error: null,
                locked_at: null,
              })
              .eq("id", job.id)
              .eq("lease_token", job.lease_token);
            if (e) throw e;
            return { id: job.id, status: "delivered" };
          } catch (e) {
            const message = e instanceof Error ? e.message : "Delivery failed";
            await db
              .from("deliveries")
              .update({
                status: job.attempts >= 8 ? "failed" : "pending",
                last_error: message.slice(0, 300),
                locked_at: null,
                next_attempt_at: new Date(
                  Date.now() + Math.min(3600000, 30000 * 2 ** job.attempts),
                ).toISOString(),
              })
              .eq("id", job.id)
              .eq("lease_token", job.lease_token);
            return { id: job.id, status: "retry", error: message };
          }
        },
      ),
    );
    await db
      .from("rate_limits")
      .delete()
      .lt("expires_at", new Date(Date.now() - 86400000).toISOString());
    if (backend === "postgres")
      await pool().query(
        "delete from app_auth.sessions where expires_at < now()",
      );
    return ok({ processed: results.length, results });
  } catch (e) {
    return fail(e);
  }
}
