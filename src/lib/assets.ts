import "server-only";
import { service, appURL } from "./server";
import { pool } from "./db/pool";
import { couponBranding } from "./coupon-branding";
import { couponImage } from "./coupon";
/** Render saved coupon content with current campaign branding. */
export async function renderCouponAsset(token: string) {
  const { data: c } = await service()
    .from("coupons")
    .select("*,campaigns(name,template),submissions(participant_name)")
    .eq("token", token)
    .single();
  if (!c) throw Error("Coupon not found");
  const template = couponBranding(c.template, c.campaigns.template);
  let logo: Buffer | undefined;
  if (template.logoId) {
    const { rows } = await pool().query(
      "select png from brand_logos where id=$1",
      [template.logoId],
    );
    if (!rows.length) throw Error("Coupon logo not found");
    logo = rows[0].png;
  }
  const bytes = await couponImage({
    logo,
    number: c.number,
    name: c.submissions.participant_name,
    campaign: c.campaigns.name,
    url: appURL() + "/verify/" + token,
    template,
  });
  return { bytes: new Uint8Array(bytes), number: c.number };
}
