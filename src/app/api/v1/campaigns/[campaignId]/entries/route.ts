import { entryErrorMessage } from "@/lib/entry-errors";
import { z } from "zod";
import { createHash } from "node:crypto";
import { pool } from "@/lib/db/pool";
import { bearerApiKey, hashApiKey } from "@/lib/api-key";
import { appURL, jsonBody, rate } from "@/lib/server";
import { entryIdentity, validateAnswers } from "@/lib/validation";
import { couponReadyEvent } from "@/lib/coupon-event";
export const runtime = "nodejs";
// Preflight requires no API key; the actual POST still authenticates every request.
export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
const bodySchema = z
  .object({
    form_version: z.number().int().positive(),
    answers: z.record(z.string(), z.unknown()),
    consent: z.literal(true),
    dry_run: z.boolean().default(false),
  })
  .strict();
export async function POST(
  req: Request,
  context: { params: Promise<{ campaignId: string }> },
) {
  try {
    await rate(req, "api-entry-auth", 120);
    const { campaignId } = await context.params;
    if (!z.uuid().safeParse(campaignId).success)
      throw new ApiError(404, "campaign_not_found", "Campaign not found");
    const key = bearerApiKey(req.headers.get("authorization"));
    if (!key)
      throw new ApiError(
        401,
        "invalid_api_key",
        "A valid Bearer API key is required",
      );
    const parsed = bodySchema.safeParse(await jsonBody(req));
    if (!parsed.success)
      throw new ApiError(
        422,
        "invalid_request",
        parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      );
    const body = parsed.data;
    const idempotency = req.headers.get("idempotency-key");
    if (!body.dry_run && !z.uuid().safeParse(idempotency).success)
      throw new ApiError(
        422,
        "idempotency_key_required",
        "Set Idempotency-Key to a UUID; reuse it only when retrying the same request",
      );
    const db = await pool().connect();
    try {
      await db.query("begin");
      // Serialize requests per key; revocation waits for an in-flight issuance.
      const { rows: keys } = await db.query(
        "select id from campaign_api_keys where key_hash=$1 and campaign_id=$2 and revoked_at is null and expires_at>now() for update",
        [hashApiKey(key), campaignId],
      );
      if (!keys.length)
        throw new ApiError(
          401,
          "invalid_api_key",
          "API key is invalid, expired, revoked, or belongs to another campaign",
        );
      const keyId = keys[0].id;
      const limited = await db.query("select check_rate($1,60,60) allowed", [
        "api-key:" + keyId,
      ]);
      if (!limited.rows[0].allowed)
        throw new ApiError(
          429,
          "rate_limited",
          "Limit is 60 requests per minute per API key",
        );
      const { rows } = await db.query("select * from campaigns where id=$1", [
        campaignId,
      ]);
      const c = rows[0];
      let form = { fields: c.fields, identifier_field: c.identifier_field };
      if (c.form_version !== body.form_version) {
        const previous = !body.dry_run
          ? (
              await db.query(
                "select form_snapshot,identifier_field,form_version from submissions where campaign_id=$1 and idempotency_key=$2",
                [campaignId, idempotency],
              )
            ).rows[0]
          : null;
        if (!previous || previous.form_version !== body.form_version)
          throw new ApiError(
            409,
            "form_changed",
            "Form changed. Refresh the campaign API example",
          );
        form = {
          fields: previous.form_snapshot,
          identifier_field: previous.identifier_field,
        };
      }
      let answers;
      try {
        answers = validateAnswers(form.fields, body.answers);
        entryIdentity(form.fields, form.identifier_field, answers);
      } catch (e) {
        throw new ApiError(422, "invalid_answers", (e as Error).message);
      }
      if (body.dry_run) {
        if (c.form_version !== body.form_version)
          throw new ApiError(
            409,
            "form_changed",
            "Form changed. Refresh the campaign API example",
          );
        await db.query(
          "update campaign_api_keys set last_used_at=now() where id=$1",
          [keyId],
        );
        await db.query("commit");
        return Response.json(
          {
            valid: true,
            dry_run: true,
            campaign_id: campaignId,
            accepting_entries:
              c.status === "live" &&
              Date.parse(c.starts_at) <= Date.now() &&
              Date.parse(c.ends_at) > Date.now(),
            message:
              "Form answers validated. No entries, coupons, or webhooks created; capacity and duplicate limits are checked on submission.",
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      const hash = createHash("sha256")
        .update(
          JSON.stringify({
            answers,
            version: body.form_version,
            consent: true,
          }),
        )
        .digest("hex");
      let result;
      try {
        result = (
          await db.query("select issue_entry($1,$2,$3,$4,$5) result", [
            campaignId,
            idempotency,
            hash,
            JSON.stringify(answers),
            body.form_version,
          ])
        ).rows[0].result;
      } catch (e) {
        const message = (e as Error).message;
        if (entryErrorMessage(message) !== message)
          throw new ApiError(
            409,
            "duplicate_entry",
            entryErrorMessage(message),
          );
        if (
          /Idempotency key|Form changed|capacity reached|Entry limit|not accepting entries/.test(
            message,
          )
        )
          throw new ApiError(409, "entry_conflict", message);
        throw e;
      }
      await db.query(
        "update campaign_api_keys set last_used_at=now() where id=$1",
        [keyId],
      );
      if (!result.replayed)
        await db.query(
          "insert into audit_events(org_id,action,entity_id,metadata) values($1,'api.entry_created',$2,$3)",
          [
            c.org_id,
            campaignId,
            JSON.stringify({
              api_key_id: keyId,
              coupon_ids: result.coupons.map((x: { id: string }) => x.id),
            }),
          ],
        );
      await db.query("commit");
      return Response.json(
        {
          campaign_id: campaignId,
          replayed: result.replayed,
          coupons: result.coupons.map(
            (cp: {
              id: string;
              number: string;
              token: string;
              status: string;
            }) =>
              couponReadyEvent(appURL(), "", { ...cp, campaign_id: campaignId })
                .coupon,
          ),
        },
        {
          status: result.replayed ? 200 : 201,
          headers: { "Cache-Control": "no-store" },
        },
      );
    } catch (e) {
      await db.query("rollback");
      throw e;
    } finally {
      db.release();
    }
  } catch (e) {
    const error =
      e instanceof ApiError
        ? e
        : e instanceof SyntaxError
          ? new ApiError(400, "invalid_json", "Send a valid JSON request body")
          : e instanceof Error && e.message.startsWith("Too many requests")
            ? new ApiError(429, "rate_limited", e.message)
            : e instanceof Error && e.message === "Request too large"
              ? new ApiError(413, "request_too_large", e.message)
              : new ApiError(
                  500,
                  "internal_error",
                  "Unable to process entry. Retry with the same Idempotency-Key",
                );
    return Response.json(
      { error: { code: error.code, message: error.message } },
      {
        status: error.status,
        headers: {
          "Cache-Control": "no-store",
          ...(error.status === 429 ? { "Retry-After": "60" } : {}),
        },
      },
    );
  }
}
