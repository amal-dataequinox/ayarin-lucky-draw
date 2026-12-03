import { defaultTemplate } from "@/lib/types";
import { z } from "zod";
import { renderCouponAsset } from "@/lib/assets";
import { couponImage } from "@/lib/coupon";
import { templateSchema } from "@/lib/validation";
import {
  appURL,
  checkOrigin,
  fail,
  identity,
  jsonBody,
  rate,
} from "@/lib/server";
import { pool } from "@/lib/db/pool";
export const runtime = "nodejs";
function artwork(bytes: Uint8Array) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
/** Shared artwork for preview, PDF, and PNG. Public samples contain no user data. */
export async function GET(req: Request) {
  try {
    await rate(req, "coupon-preview", 120);
    if (new URL(req.url).searchParams.get("sample") === "1") {
      return artwork(
        await couponImage({
          template: defaultTemplate,
          number: "FEST-8A31-4B92",
          name: "Alex Morgan",
          campaign: "The festive lucky draw",
          url: appURL() + "/preview",
        }),
      );
    }
    const token = z
      .string()
      .regex(/^[a-f0-9]{48}$/)
      .parse(new URL(req.url).searchParams.get("token"));
    return artwork((await renderCouponAsset(token)).bytes);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const { user } = await identity();
    await rate(req, "design-preview", 120);
    const input = z
      .object({
        template: templateSchema,
        number: z.string().max(80),
        name: z.string().max(100),
        campaign: z.string().max(100),
      })
      .parse(await jsonBody(req));
    let logo: Buffer | undefined;
    if (input.template.logoId) {
      const { rows } = await pool().query(
        "select l.png from brand_logos l join memberships m on m.org_id=l.org_id where l.id=$1 and m.user_id=$2",
        [input.template.logoId, user.id],
      );
      if (!rows.length) throw Error("Forbidden logo access");
      logo = rows[0].png;
    }
    return artwork(
      await couponImage({ ...input, logo, url: appURL() + "/preview" }),
    );
  } catch (e) {
    return fail(e);
  }
}
