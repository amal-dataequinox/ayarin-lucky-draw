import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import {
  entryIdentity,
  campaignSchema,
  validateAnswers,
} from "../src/lib/validation";
import { defaultFields, defaultTemplate } from "../src/lib/types";
let pg: PGlite, org: string, actor: string;
const fields = defaultFields.map((f) =>
  f.id === "phone" ? { ...f, required: true } : f,
);
beforeAll(async () => {
  pg = new PGlite({ extensions: { pgcrypto } });
  await pg.exec(readFileSync("postgres/migrations/001_initial.sql", "utf8"));
  await pg.exec(
    readFileSync("postgres/migrations/003_campaign_identity.sql", "utf8"),
  );
  actor = randomUUID();
  org = randomUUID();
  await pg.query(
    "insert into app_auth.users(id,email,password_hash) values($1,$2,$3)",
    [actor, "identity@example.com", "test"],
  );
  await pg.query("insert into organizations(id,name) values($1,$2)", [
    org,
    "Identity tests",
  ]);
  await pg.query("insert into memberships values($1,$2,'owner')", [org, actor]);
});
afterAll(async () => {
  await pg?.close();
});
async function campaign(identifier = "phone", limit = 1) {
  const id = randomUUID();
  const f =
    identifier === "phone"
      ? fields
      : [
          { id: "name", label: "Name", type: "text", required: true },
          { id: "member", label: "Member ID", type: "text", required: true },
          { id: "email", label: "Email", type: "email", required: false },
        ];
  await pg.query(
    `insert into campaigns(id,org_id,name,slug,status,starts_at,ends_at,capacity,per_person_limit,prefix,fields,template,terms,prize,winner_count,identifier_field) values($1,$2,'Identity campaign',$3,'live',now()-interval '1 day',now()+interval '1 day',100,$4,'ID',$5,$6,'Test terms','Prize',2,$7)`,
    [
      id,
      org,
      "id-" + id,
      limit,
      JSON.stringify(f),
      JSON.stringify(defaultTemplate),
      identifier,
    ],
  );
  return id;
}
async function issue(
  id: string,
  answers: Record<string, string>,
  key = randomUUID(),
) {
  return (
    await pg.query<{ result: any }>(
      "select issue_entry($1,$2,$3,$4,1) result",
      [id, key, JSON.stringify(answers), JSON.stringify(answers)],
    )
  ).rows[0].result;
}
describe("Campaign-selected identity", () => {
  it("accepts missing email, normalizes phone formatting and rejects missing identifiers", () => {
    const answers = validateAnswers(fields, {
      name: "Alex",
      phone: "+91 98765-43210",
    });
    expect(answers.email).toBe("");
    expect(entryIdentity(fields, "phone", answers)).toBe("+919876543210");
    expect(() =>
      entryIdentity(fields, "phone", { phone: "9876543210" }),
    ).toThrow("country code");
    expect(() => entryIdentity(fields, "phone", {})).toThrow();
  });
  it("rejects hidden, optional, missing or unsupported identity fields in campaign settings", () => {
    const value = {
      name: "Identity campaign",
      slug: "identity-campaign",
      description: "",
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 86400000).toISOString(),
      timezone: "UTC",
      capacity: 100,
      per_person_limit: 1,
      coupons_per_entry: 1,
      prefix: "ID",
      fields,
      identifier_field: "phone",
      template: defaultTemplate,
      terms: "Campaign test terms",
      prize: "Prize",
      winner_count: 1,
    };
    expect(campaignSchema.safeParse(value).success).toBe(true);
    for (const id of ["email", "missing"])
      expect(
        campaignSchema.safeParse({ ...value, identifier_field: id }).success,
      ).toBe(false);
    expect(
      campaignSchema.safeParse({
        ...value,
        fields: fields.map((f) =>
          f.id === "phone"
            ? { ...f, condition: { field: "name", value: "X" } }
            : f,
        ),
      }).success,
    ).toBe(false);
  });
  it("blocks formatted duplicates without email, preserves retries and scopes identity by campaign", async () => {
    const id = await campaign();
    const key = randomUUID();
    const answers = { name: "Alex", phone: "+91 98765-43210" };
    const first = await issue(id, answers, key);
    expect(first.coupons).toHaveLength(1);
    expect((await issue(id, answers, key)).replayed).toBe(true);
    await expect(
      issue(id, {
        name: "Alex",
        phone: "+919876543210",
        email: "different@example.com",
      }),
    ).rejects.toThrow("Entry limit");
    await expect(
      issue(id, { name: "Alex", email: "someone@example.com" }),
    ).rejects.toThrow("identifier");
    expect((await issue(await campaign(), answers)).coupons).toHaveLength(1);
  });
  it("uses a custom text identifier rather than email for entry limits and draws", async () => {
    const id = await campaign("member", 2);
    await issue(id, {
      name: "One",
      member: " MEMBER-01 ",
      email: "shared@example.com",
    });
    await issue(id, {
      name: "One",
      member: "member-01",
      email: "different@example.com",
    });
    await expect(
      issue(id, { name: "One", member: "Member-01" }),
    ).rejects.toThrow("Entry limit");
    await issue(id, {
      name: "Two",
      member: "Member-02",
      email: "shared@example.com",
    });
    await pg.query("select transition_campaign($1,$2,'closed')", [id, actor]);
    await pg.query("select run_draw($1,$2,$3)", [id, actor, "a".repeat(64)]);
    const winners = await pg.query<{ identity: string }>(
      `select s.participant_identity identity from winners w join coupons c on c.id=w.coupon_id join submissions s on s.id=c.submission_id where w.campaign_id=$1`,
      [id],
    );
    expect(new Set(winners.rows.map((w) => w.identity))).toEqual(
      new Set(["member-01", "member-02"]),
    );
  });
});
