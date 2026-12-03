import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { defaultFields, defaultTemplate } from "../src/lib/types";
let db: PGlite;
const actor = randomUUID(),
  outsider = randomUUID();
let org: string;
async function campaign(overrides: Record<string, unknown> = {}) {
  const fields = {
    id: randomUUID(),
    org_id: org,
    name: "Test campaign",
    slug: randomUUID(),
    description: "",
    status: "live",
    starts_at: new Date(Date.now() - 100000).toISOString(),
    ends_at: new Date(Date.now() + 86400000).toISOString(),
    capacity: 10,
    per_person_limit: 1,
    coupons_per_entry: 1,
    prefix: "TEST",
    fields: JSON.stringify(defaultFields),
    template: JSON.stringify(defaultTemplate),
    terms: "Test terms",
    prize: "Gift",
    winner_count: 1,
    ...overrides,
  };
  const keys = Object.keys(fields);
  await db.query(
    `insert into campaigns(${keys.join(",")}) values(${keys.map((_, i) => "$" + (i + 1)).join(",")})`,
    Object.values(fields),
  );
  return fields.id;
}
async function issue(
  id: string,
  email = "test@example.com",
  key = randomUUID(),
  hash = "hash",
) {
  const result = await db.query<{
    result: {
      coupons: { id: string; number: string; token: string }[];
      replayed: boolean;
    };
  }>("select issue_entry($1,$2,$3,$4,1) as result", [
    id,
    key,
    hash,
    JSON.stringify({ name: "Test", email }),
  ]);
  return result.rows[0].result;
}
beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(
    `create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`,
  );
  await db.exec(
    readFileSync("supabase/migrations/202612030001_initial.sql", "utf8"),
  );
  await db.exec(
    "create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);",
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612030002_assets_and_access.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612030003_claim_audit.sql", "utf8"),
  );
  await db.query("insert into auth.users values($1),($2)", [actor, outsider]);
  org = randomUUID();
  await db.query("insert into organizations(id,name) values($1,$2)", [
    org,
    "Test org",
  ]);
  await db.query("insert into memberships values($1,$2,'owner')", [org, actor]);
});
afterAll(async () => await db.close());
describe("Transactional coupon issuance", () => {
  it("returns the same coupons on retry and rejects changed payload", async () => {
    const id = await campaign(),
      key = randomUUID();
    const first = await issue(id, "a@example.com", key),
      retry = await issue(id, "a@example.com", key);
    expect(retry.coupons).toEqual(first.coupons);
    expect(retry.replayed).toBe(true);
    await expect(issue(id, "a@example.com", key, "different")).rejects.toThrow(
      "different data",
    );
    const count = await db.query<{ n: number }>(
      "select issued_count as n from campaigns where id=$1",
      [id],
    );
    expect(count.rows[0].n).toBe(1);
  });
  it("enforces per-person limits and capacity atomically", async () => {
    const id = await campaign({ capacity: 2 });
    await issue(id, "one@example.com");
    await expect(issue(id, "one@example.com")).rejects.toThrow("Entry limit");
    await issue(id, "two@example.com");
    await expect(issue(id, "three@example.com")).rejects.toThrow("capacity");
  });
  it("rolls back multi-coupon issuance when capacity is insufficient", async () => {
    const id = await campaign({ capacity: 3, coupons_per_entry: 2 });
    expect((await issue(id)).coupons).toHaveLength(2);
    await expect(issue(id, "other@example.com")).rejects.toThrow("capacity");
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int n from submissions where campaign_id=$1",
      [id],
    );
    expect(rows[0].n).toBe(1);
  });
  it("rejects closed and out-of-schedule submissions", async () => {
    await expect(issue(await campaign({ status: "closed" }))).rejects.toThrow(
      "not accepting",
    );
    await expect(
      issue(
        await campaign({
          starts_at: new Date(Date.now() + 100000).toISOString(),
        }),
      ),
    ).rejects.toThrow("not accepting");
  });
  it("preserves form and template snapshots", async () => {
    const id = await campaign();
    await issue(id);
    await db.query(
      "update campaigns set template='{}',fields='[]' where id=$1",
      [id],
    );
    const { rows } = await db.query<{
      template: unknown;
      form_snapshot: unknown;
    }>(
      "select cp.template,s.form_snapshot from coupons cp join submissions s on s.id=cp.submission_id where cp.campaign_id=$1",
      [id],
    );
    expect(rows[0].template).toEqual(defaultTemplate);
    expect(rows[0].form_snapshot).toEqual(defaultFields);
  });
  it("rejects stale form versions", async () => {
    const id = await campaign({ form_version: 2 });
    await expect(issue(id)).rejects.toThrow("Form changed");
  });
  it("creates unique tokens and numbers", async () => {
    const id = await campaign({ coupons_per_entry: 10 });
    const r = await issue(id);
    expect(new Set(r.coupons.map((c) => c.number)).size).toBe(10);
    expect(new Set(r.coupons.map((c) => c.token)).size).toBe(10);
    expect(r.coupons[0].token).toHaveLength(48);
  });
});
describe("Draw integrity and authorization", () => {
  it("freezes eligible pool, excludes revoked coupons and preserves result on retry", async () => {
    const id = await campaign({ winner_count: 2 });
    const a = await issue(id, "a@example.com");
    await issue(id, "b@example.com");
    await issue(id, "c@example.com");
    await db.query("select revoke_coupon($1,$2,$3)", [
      a.coupons[0].id,
      actor,
      "Invalid entry",
    ]);
    await db.query("select transition_campaign($1,$2,$3)", [
      id,
      actor,
      "closed",
    ]);
    const { rows } = await db.query<{ id: string }>(
      "select run_draw($1,$2,$3) id",
      [id, actor, randomBytes(32).toString("hex")],
    );
    const second = await db.query<{ id: string }>(
      "select run_draw($1,$2,$3) id",
      [id, actor, randomBytes(32).toString("hex")],
    );
    expect(second.rows[0].id).toBe(rows[0].id);
    const winners = await db.query<{ coupon_id: string }>(
      "select coupon_id from winners where campaign_id=$1",
      [id],
    );
    expect(winners.rows).toHaveLength(2);
    expect(winners.rows.some((w) => w.coupon_id === a.coupons[0].id)).toBe(
      false,
    );
    await expect(
      db.query("select revoke_coupon($1,$2,$3)", [
        a.coupons[0].id,
        actor,
        "Changed mind",
      ]),
    ).rejects.toThrow("frozen");
  });
  it("rejects unauthorized draw operators", async () => {
    const id = await campaign({ status: "closed" });
    await expect(
      db.query("select run_draw($1,$2,$3)", [id, outsider, "a".repeat(64)]),
    ).rejects.toThrow("Forbidden");
  });
  it("does not select a participant twice", async () => {
    const id = await campaign({ winner_count: 2, per_person_limit: 4 });
    await issue(id, "a@example.com");
    await issue(id, "a@example.com");
    await issue(id, "b@example.com");
    await db.query("update campaigns set status='closed' where id=$1", [id]);
    await db.query("select run_draw($1,$2,$3)", [id, actor, "a".repeat(64)]);
    const { rows } = await db.query(
      "select distinct s.participant_email from winners w join coupons cp on cp.id=w.coupon_id join submissions s on s.id=cp.submission_id where w.campaign_id=$1",
      [id],
    );
    expect(rows).toHaveLength(2);
  });
  it("isolates records with RLS and denies direct public issuance", async () => {
    await db.exec(
      `set role authenticated; set request.jwt.claim.sub='${outsider}';`,
    );
    try {
      expect((await db.query("select * from campaigns")).rows).toHaveLength(0);
      await expect(
        db.query("select issue_entry($1,$2,$3,$4,1)", [
          randomUUID(),
          randomUUID(),
          "hash",
          "{}",
        ]),
      ).rejects.toThrow("permission denied");
    } finally {
      await db.exec("reset role;");
    }
  });
});
describe("Outbox and rate limiting", () => {
  it("creates delivery in the same transaction and claims it once", async () => {
    const id = await campaign();
    await db.query(
      "insert into webhook_endpoints(campaign_id,url,secret) values($1,$2,$3)",
      [id, "https://example.com/hook", "a".repeat(32)],
    );
    await issue(id);
    const first = await db.query("select * from claim_jobs(5)"),
      second = await db.query("select * from claim_jobs(5)");
    expect(first.rows).toHaveLength(1);
    expect(second.rows).toHaveLength(0);
  });
  it("limits requests using a durable counter", async () => {
    const key = randomUUID();
    expect(
      (await db.query<{ ok: boolean }>("select check_rate($1,1,60) ok", [key]))
        .rows[0].ok,
    ).toBe(true);
    expect(
      (await db.query<{ ok: boolean }>("select check_rate($1,1,60) ok", [key]))
        .rows[0].ok,
    ).toBe(false);
  });
});

describe("Private claim security", () => {
  it("records a claim once and writes an audit event atomically", async () => {
    const id = await campaign();
    await issue(id);
    await db.query("update campaigns set status='closed' where id=$1", [id]);
    await db.query("select run_draw($1,$2,$3)", [id, actor, "b".repeat(64)]);
    const { rows } = await db.query<{ claim_token: string; id: string }>(
      "select claim_token,id from winners where campaign_id=$1",
      [id],
    );
    await db.query("select submit_claim($1,$2)", [
      rows[0].claim_token,
      JSON.stringify({
        name: "Winner",
        phone: "12345",
        address: "Test address",
      }),
    ]);
    await expect(
      db.query("select submit_claim($1,$2)", [rows[0].claim_token, "{}"]),
    ).rejects.toThrow("already submitted");
    expect(
      (
        await db.query(
          "select * from audit_events where action='claim.submitted' and entity_id=$1",
          [rows[0].id],
        )
      ).rows,
    ).toHaveLength(1);
  });
  it("does not expose claim tokens to authenticated direct reads", async () => {
    await db.exec(
      `set role authenticated; set request.jwt.claim.sub='${actor}';`,
    );
    try {
      await expect(db.query("select claim_token from winners")).rejects.toThrow(
        "permission denied",
      );
    } finally {
      await db.exec("reset role");
    }
  });
});
