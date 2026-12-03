import { service, rate, checkOrigin, jsonBody, fail, ok } from "@/lib/server";
import { z } from "zod";
export async function GET(req: Request) {
  try {
    await rate(req, "claim-read");
    const token = z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .parse(new URL(req.url).searchParams.get("token"));
    const { data } = await service()
      .from("winners")
      .select("prize,status,rank")
      .eq("claim_token", token)
      .single();
    if (!data) throw Error("Claim not found");
    return ok(data);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await rate(req, "claim", 10);
    const b = z
      .object({
        token: z.string().regex(/^[a-f0-9]{64}$/),
        name: z.string().min(2).max(100),
        phone: z.string().min(5).max(30),
        address: z.string().min(5).max(500),
      })
      .parse(await jsonBody(req));
    const { error } = await service().rpc("submit_claim", {
      p_token: b.token,
      p_details: { name: b.name, phone: b.phone, address: b.address },
    });
    if (error) throw Error(error.message);
    return ok({ success: true });
  } catch (e) {
    return fail(e);
  }
}
