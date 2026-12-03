import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { postgresDatabase, type Executor } from "../src/lib/db/postgres";
import type { Database } from "../src/lib/db/types";
import {
  defaultFields as optionalEmailFields,
  defaultTemplate,
} from "../src/lib/types";
const defaultFields = optionalEmailFields.map((f) =>
  f.id === "email" ? { ...f, required: true } : f,
);
import { hashPassword, verifyPassword, sessionHash } from "../src/lib/password";
let pg: PGlite, db: Database, actor: string, org: string, campaign: string;
beforeAll(async () => {
  pg = new PGlite({ extensions: { pgcrypto } });
  await pg.exec(readFileSync("postgres/migrations/001_initial.sql", "utf8"));
  await pg.exec(
    readFileSync("postgres/migrations/003_campaign_identity.sql", "utf8"),
  );
  actor = randomUUID();
  await pg.query(
    "insert into app_auth.users(id,email,password_hash) values($1,$2,$3)",
    [actor, "test@example.com", "test"],
  );
  db = postgresDatabase((sql, v) => pg.query(sql, v), actor);
  const bootstrap = await db.rpc("bootstrap_workspace", {
    p_name: "Standalone test",
  });
  expect(bootstrap.error).toBeNull();
  org = bootstrap.data;
});
afterAll(async () => {
  await pg.close();
});
describe("Standalone PostgreSQL repository", () => {
  it("creates a workspace without Supabase roles or schemas", async () => {
    expect(
      (await db.from("memberships").select("*").eq("org_id", org).single()).data
        ?.role,
    ).toBe("owner");
    const schemas = await pg.query<{ n: number }>(
      "select count(*)::int n from pg_namespace where nspname in ('auth','storage')",
    );
    expect(schemas.rows[0].n).toBe(0);
  });
  it("persists JSON arrays as jsonb rather than PostgreSQL arrays", async () => {
    const r = await db
      .from("campaigns")
      .insert({
        org_id: org,
        name: "Draw'); drop table campaigns; --",
        slug: "standalone-test",
        starts_at: new Date(Date.now() - 10000).toISOString(),
        ends_at: new Date(Date.now() + 86400000).toISOString(),
        capacity: 10,
        fields: defaultFields,
        template: defaultTemplate,
        terms: "Test terms",
        prefix: "TEST",
        prize: "Test prize",
        winner_count: 1,
      })
      .select()
      .single();
    expect(r.error).toBeNull();
    campaign = r.data!.id;
    expect(r.data?.fields).toEqual(defaultFields);
    expect(r.data?.name).toContain("drop table");
  });
  it("updates with a predicate, supports optimistic guards and prevents unfiltered writes", async () => {
    const updated = await db
      .from("campaigns")
      .update({ description: "Updated" })
      .eq("id", campaign)
      .eq("status", "draft")
      .select("id")
      .single();
    expect(updated.data?.id).toBe(campaign);
    expect(
      (await db.from("campaigns").update({ name: "bad" })).error?.message,
    ).toContain("Unfiltered");
    expect(
      (
        await db
          .from("campaigns")
          .update({ name: "bad" })
          .eq("id", randomUUID())
          .select("id")
          .maybeSingle()
      ).data,
    ).toBeNull();
  });
  it("uses the same entry function and resolves nested projections", async () => {
    expect(
      (
        await db.rpc("transition_campaign", {
          p_id: campaign,
          p_actor: actor,
          p_status: "live",
        })
      ).error,
    ).toBeNull();
    const entry = await db.rpc("issue_entry", {
      p_campaign: campaign,
      p_key: randomUUID(),
      p_hash: "hash",
      p_answers: { name: "Test Person", email: "entry@example.com" },
      p_version: 1,
    });
    expect(entry.error).toBeNull();
    const r = await db
      .from("coupons")
      .select(
        "number,submissions(participant_name,participant_email),campaigns(name)",
      )
      .eq("campaign_id", campaign)
      .single();
    expect(r.error).toBeNull();
    expect(r.data?.submissions.participant_name).toBe("Test Person");
    expect(r.data?.campaigns.name).toContain("Draw");
  });
  it("supports queue leases and deeply nested winner projections", async () => {
    await db.rpc("transition_campaign", {
      p_id: campaign,
      p_actor: actor,
      p_status: "closed",
    });
    const draw = await db.rpc("run_draw", {
      p_campaign: campaign,
      p_actor: actor,
      p_seed: "a".repeat(64),
    });
    expect(draw.error).toBeNull();
    const r = await db
      .from("winners")
      .select("*,coupons(number,submissions(participant_name))")
      .eq("campaign_id", campaign)
      .single();
    expect(r.error).toBeNull();
    expect(r.data?.coupons.submissions.participant_name).toBe("Test Person");
    expect((await db.rpc("claim_jobs", { p_limit: 5 })).data).toEqual([]);
  });
  it("supports empty IN, sorting, limits, composite upserts and deletes", async () => {
    expect((await db.from("campaigns").select("*").in("id", [])).data).toEqual(
      [],
    );
    const r = await db
      .from("memberships")
      .upsert({ org_id: org, user_id: actor, role: "manager" })
      .select()
      .single();
    expect(r.error).toBeNull();
    expect(r.data?.role).toBe("manager");
    expect(
      (
        await db
          .from("campaigns")
          .select("id")
          .order("created_at", { ascending: false })
          .limit(1)
      ).data,
    ).toHaveLength(1);
    await db.rpc("check_rate", { p_key: "expired", p_limit: 1, p_seconds: -1 });
    expect(
      (
        await db
          .from("rate_limits")
          .delete()
          .lt("expires_at", new Date().toISOString())
      ).error,
    ).toBeNull();
  });
  it("rejects arbitrary tables, identifiers, relations, and functions", async () => {
    expect(() => db.from("app_auth.users")).toThrow();
    expect(
      (await db.from("campaigns").select("id;drop table campaigns")).error,
    ).not.toBeNull();
    expect(
      (await db.from("campaigns").select("users(password_hash)")).error,
    ).not.toBeNull();
    expect((await db.rpc("pg_sleep", { seconds: 10 })).error).not.toBeNull();
  });
  it("cannot bootstrap without an authenticated actor", async () => {
    const anon = postgresDatabase((sql, v) => pg.query(sql, v));
    expect(
      (await anon.rpc("bootstrap_workspace", { p_name: "Bad" })).error?.message,
    ).toBe("Unauthorized");
  });
});
describe("Standalone credentials", () => {
  it("salts password hashes and rejects wrong passwords", async () => {
    const password = "test-only-long-password";
    const a = await hashPassword(password),
      b = await hashPassword(password);
    expect(a).not.toBe(b);
    expect(await verifyPassword(password, a)).toBe(true);
    expect(await verifyPassword("incorrect", a)).toBe(false);
    expect(await verifyPassword(password, "malformed")).toBe(false);
  });
  it("hashes session secrets deterministically without storing the raw token", () => {
    expect(sessionHash("token")).toHaveLength(64);
    expect(sessionHash("token")).not.toBe("token");
    expect(sessionHash("token")).not.toBe(sessionHash("other"));
  });
});
