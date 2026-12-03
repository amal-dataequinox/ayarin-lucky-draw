import { z } from "zod";
import { checkOrigin, membership, rate, fail, ok } from "@/lib/server";
import { pool } from "@/lib/db/pool";
import { normalizeLogo, readLogoUpload } from "@/lib/logo";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const org = z.uuid().parse(new URL(req.url).searchParams.get("org"));
    await membership(org, true);
    await rate(req, "logo-upload", 20);
    const png = await normalizeLogo(await readLogoUpload(req));
    const { rows } = await pool().query(
      "insert into brand_logos(org_id,png) values($1,$2) returning id",
      [org, png],
    );
    return ok({ id: rows[0].id });
  } catch (e) {
    return fail(e);
  }
}
/** Logos are public brand artwork addressed by unguessable immutable IDs. */
export async function GET(req: Request) {
  try {
    const id = z.uuid().parse(new URL(req.url).searchParams.get("id"));
    const { rows } = await pool().query(
      "select png from brand_logos where id=$1",
      [id],
    );
    if (!rows.length) throw Error("Logo not found");
    return new Response(new Uint8Array(rows[0].png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return fail(e);
  }
}
