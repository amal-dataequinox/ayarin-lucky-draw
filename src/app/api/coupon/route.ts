import { fail, rate } from "@/lib/server";
import { renderCouponAsset } from "@/lib/assets";
import { couponPDF } from "@/lib/coupon-pdf";
export const runtime = "nodejs";
export async function GET(req: Request) {
  try {
    await rate(req, "coupon-download", 60);
    const params = new URL(req.url).searchParams;
    const token = params.get("token");
    const format = params.get("format") || "pdf";
    if (!["pdf", "png"].includes(format))
      throw Error("Choose PDF or PNG format");
    if (!token || !/^[a-f0-9]{48}$/.test(token))
      throw Error("Coupon not found");
    const { bytes: image, number } = await renderCouponAsset(token);
    return new Response(
      new Uint8Array(format === "pdf" ? await couponPDF(image, number) : image),
      {
        headers: {
          "Content-Type": format === "pdf" ? "application/pdf" : "image/png",
          "Content-Disposition": `attachment; filename="${number}.${format}"`,
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (e) {
    return fail(e);
  }
}
