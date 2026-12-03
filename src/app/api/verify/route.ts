import { service, fail, ok, rate } from "@/lib/server";
export async function GET(req: Request) {
  try {
    await rate(req, "verify", 60);
    const token = new URL(req.url).searchParams.get("token");
    if (!token || !/^[a-f0-9]{48}$/.test(token))
      throw Error("Coupon not found");
    const db = service();
    const { data: c } = await db
      .from("coupons")
      .select("number,status,created_at,campaigns(name,status,ends_at)")
      .eq("token", token)
      .single();
    if (!c) throw Error("Coupon not found");
    return ok(c);
  } catch (e) {
    return fail(e);
  }
}
