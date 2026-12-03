import { z } from "zod";
import { identity, service, campaignAccess, ok, fail } from "@/lib/server";
export async function GET(req: Request) {
  try {
    await identity();
    const id = z.uuid().parse(new URL(req.url).searchParams.get("couponId"));
    const db = service();
    const { data: coupon } = await db
      .from("coupons")
      .select("campaign_id,submission_id")
      .eq("id", id)
      .single();
    if (!coupon) throw Error("Coupon not found");
    await campaignAccess(coupon.campaign_id);
    const { data, error } = await db
      .from("submissions")
      .select("answers,form_snapshot,form_version,terms_snapshot,consented_at")
      .eq("id", coupon.submission_id)
      .single();
    if (error) throw error;
    return ok(data);
  } catch (e) {
    return fail(e);
  }
}
