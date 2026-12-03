import { z } from "zod";
import { pool } from "@/lib/db/pool";
import { newApiKey } from "@/lib/api-key";
import {
  campaignAccess,
  checkOrigin,
  fail,
  jsonBody,
  ok,
  rate,
} from "@/lib/server";
export const runtime = "nodejs";
const columns =
  "id,name,key_prefix,created_at,expires_at,revoked_at,last_used_at";
export async function GET(req: Request) {
  try {
    const id = z.uuid().parse(new URL(req.url).searchParams.get("campaignId"));
    await campaignAccess(id, true);
    return ok(
      (
        await pool().query(
          `select ${columns} from campaign_api_keys where campaign_id=$1 order by created_at desc limit 100`,
          [id],
        )
      ).rows,
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const input = z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("create"),
          campaignId: z.uuid(),
          name: z.string().trim().min(1).max(80),
          expiresInDays: z.number().int().min(1).max(365),
        }),
        z.object({
          action: z.literal("revoke"),
          campaignId: z.uuid(),
          id: z.uuid(),
        }),
      ])
      .parse(await jsonBody(req));
    const { user, campaign } = await campaignAccess(input.campaignId, true);
    await rate(req, "api-key-management:" + user.id, 30);
    const db = await pool().connect();
    try {
      await db.query("begin");
      if (input.action === "create")
        await db.query("select id from campaigns where id=$1 for update", [
          input.campaignId,
        ]);
      let result;
      if (input.action === "create") {
        const active = await db.query(
          "select count(*)::int n from campaign_api_keys where campaign_id=$1 and revoked_at is null and expires_at>now()",
          [input.campaignId],
        );
        if (active.rows[0].n >= 20)
          throw Error(
            "Revoke an unused key before creating another (20 active keys maximum)",
          );
        const key = newApiKey();
        const { rows } = await db.query(
          `insert into campaign_api_keys(campaign_id,name,key_hash,key_prefix,created_by,expires_at) values($1,$2,$3,$4,$5,now()+($6::int*interval '1 day')) returning ${columns}`,
          [
            input.campaignId,
            input.name,
            key.hash,
            key.prefix,
            user.id,
            input.expiresInDays,
          ],
        );
        result = { ...rows[0], secret: key.secret };
      } else {
        const { rows } = await db.query(
          `update campaign_api_keys set revoked_at=coalesce(revoked_at,now()) where id=$1 and campaign_id=$2 returning ${columns}`,
          [input.id, input.campaignId],
        );
        if (!rows.length) throw Error("API key not found");
        result = rows[0];
      }
      await db.query(
        "insert into audit_events(org_id,actor_id,action,entity_id,metadata) values($1,$2,$3,$4,$5)",
        [
          campaign.org_id,
          user.id,
          "api_key." + (input.action === "create" ? "created" : "revoked"),
          result.id,
          JSON.stringify({ campaign_id: input.campaignId }),
        ],
      );
      await db.query("commit");
      return ok(result);
    } catch (e) {
      await db.query("rollback");
      throw e;
    } finally {
      db.release();
    }
  } catch (e) {
    return fail(e);
  }
}
