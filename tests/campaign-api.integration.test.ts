import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { defaultTemplate, defaultFields } from "../src/lib/types";
import { hashPassword } from "../src/lib/password";
const base = process.env.PG_TEST_APP_URL,
  connectionString = process.env.PG_TEST_DATABASE_URL;
describe.skipIf(!base || !connectionString)(
  "Campaign API keys and external issuance",
  () => {
    let db: Pool,
      campaign: string,
      other: string,
      org: string,
      cookie: string,
      viewerCookie: string,
      outsiderCookie: string,
      key: string,
      keyId: string;
    const body = {
      form_version: 1,
      consent: true,
      answers: { name: "API Participant", phone: "+919876543210" },
    };
    async function admin(data: object, session = cookie) {
      const r = await fetch(base + "/api/api-keys", {
        method: "POST",
        headers: {
          origin: base!,
          cookie: session,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ campaignId: campaign, ...data }),
      });
      return { status: r.status, data: await r.json() };
    }
    async function entry(
      data: object = body,
      token = key,
      id: string = randomUUID(),
      target = campaign,
    ) {
      const r = await fetch(base + `/api/v1/campaigns/${target}/entries`, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "Idempotency-Key": id,
        },
        body: JSON.stringify(data),
      });
      return { status: r.status, data: await r.json(), headers: r.headers };
    }
    beforeAll(async () => {
      db = new Pool({ connectionString });
      org = randomUUID();
      await db.query(
        "insert into organizations(id,name) values($1,'API test org')",
        [org],
      );
      const password = "integration-only-password";
      async function login(role: string | null) {
        const id: string = randomUUID(),
          email = id + "@example.com";
        await db.query(
          "insert into app_auth.users(id,email,password_hash) values($1,$2,$3)",
          [id, email, await hashPassword(password)],
        );
        if (role)
          await db.query("insert into memberships values($1,$2,$3)", [
            org,
            id,
            role,
          ]);
        const r = await fetch(base + "/api/auth", {
          method: "POST",
          headers: { origin: base!, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "signin", email, password }),
        });
        expect(r.status).toBe(200);
        return r.headers
          .getSetCookie()
          .map((s) => s.split(";")[0])
          .join("; ");
      }
      cookie = await login("owner");
      viewerCookie = await login("viewer");
      outsiderCookie = await login(null);
      async function make() {
        const id = randomUUID();
        await db.query(
          "insert into campaigns(id,org_id,name,slug,description,status,starts_at,ends_at,capacity,per_person_limit,coupons_per_entry,prefix,fields,template,terms,prize,winner_count,identifier_field) values($1,$2,'API campaign',$3,'','live',now()-interval '1 day',now()+interval '1 day',10,1,2,'API',$4,$5,'Test terms','Gift',1,'phone')",
          [
            id,
            org,
            id,
            JSON.stringify(
              defaultFields.map((f) =>
                f.id === "phone" ? { ...f, required: true } : f,
              ),
            ),
            JSON.stringify(defaultTemplate),
          ],
        );
        return id;
      }
      campaign = await make();
      other = await make();
      await db.query(
        "insert into webhook_endpoints(campaign_id,url,secret) values($1,'https://example.com/hook','test-secret')",
        [campaign],
      );
    }, 30000);
    afterAll(async () => {
      if (campaign)
        await db.query(
          "update deliveries set status='delivered' where campaign_id=$1",
          [campaign],
        );
      await db?.end();
    });
    it("restricts management to campaign writers and returns a secret only on creation", async () => {
      for (const session of [viewerCookie, outsiderCookie])
        expect(
          (
            await admin(
              { action: "create", name: "Denied", expiresInDays: 90 },
              session,
            )
          ).status,
        ).toBe(403);
      const created = await admin({
        action: "create",
        name: "Integration",
        expiresInDays: 90,
      });
      expect(created.status).toBe(200);
      key = created.data.secret;
      keyId = created.data.id;
      expect(key).toMatch(/^ayr_live_/);
      const list = await fetch(base + `/api/api-keys?campaignId=${campaign}`, {
        headers: { cookie },
      });
      const rows = await list.json();
      expect(rows[0].secret).toBeUndefined();
      expect(rows[0].key_hash).toBeUndefined();
      const stored = (
        await db.query("select * from campaign_api_keys where id=$1", [keyId])
      ).rows[0];
      expect(stored.key_hash).not.toBe(key);
      expect(JSON.stringify(stored)).not.toContain(key);
    });
    it("rejects missing, wrong-campaign, expired keys and missing consent", async () => {
      expect((await entry(body, "")).status).toBe(401);
      expect((await entry(body, key, randomUUID(), other)).status).toBe(401);
      expect((await entry({ ...body, consent: false })).status).toBe(422);
      expect((await entry(body, key, "invalid")).status).toBe(422);
      expect(
        (await entry({ ...body, answers: { name: "No phone" } })).status,
      ).toBe(422);
      await db.query(
        "update campaign_api_keys set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where id=$1",
        [keyId],
      );
      expect((await entry()).status).toBe(401);
      await db.query(
        "update campaign_api_keys set expires_at=now()+interval '90 days' where id=$1",
        [keyId],
      );
    });
    it("validates without consuming capacity or queuing deliveries", async () => {
      const r = await entry({ ...body, dry_run: true });
      expect(r.status).toBe(200);
      expect(r.data.valid).toBe(true);
      expect(
        (
          await db.query("select issued_count from campaigns where id=$1", [
            campaign,
          ])
        ).rows[0].issued_count,
      ).toBe(0);
      expect(
        (
          await db.query(
            "select count(*)::int n from deliveries where campaign_id=$1",
            [campaign],
          )
        ).rows[0].n,
      ).toBe(0);
    });
    it("issues idempotently under concurrency with optional email and matching download links", async () => {
      const id = randomUUID();
      const responses = await Promise.all(
        Array.from({ length: 4 }, () => entry(body, key, id)),
      );
      expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
      expect(responses.filter((r) => r.status === 200)).toHaveLength(3);
      expect(new Set(responses.map((r) => r.data.coupons[0].number)).size).toBe(
        1,
      );
      const cp = responses[0].data.coupons[0];
      expect(cp.pdf_url).toContain("/api/coupon?token=");
      expect(cp.image_url).toContain("format=png");
      expect(cp.verification_url).toContain("/verify/");
      expect((await fetch(cp.pdf_url)).headers.get("content-type")).toBe(
        "application/pdf",
      );
      const image = Buffer.from(
        await (await fetch(cp.image_url)).arrayBuffer(),
      );
      const token = new URL(cp.pdf_url).searchParams.get("token");
      expect(
        Buffer.from(
          await (
            await fetch(base + "/api/coupon-preview?token=" + token)
          ).arrayBuffer(),
        ),
      ).toEqual(image);
      expect(
        (
          await db.query(
            "select count(*)::int n from deliveries where campaign_id=$1",
            [campaign],
          )
        ).rows[0].n,
      ).toBe(2);
      expect(
        (
          await entry(
            { ...body, answers: { ...body.answers, name: "Changed" } },
            key,
            id,
          )
        ).status,
      ).toBe(409);
      const duplicate = await entry();
      expect(duplicate.status).toBe(409);
      expect(duplicate.data.error.message).toContain("Duplicate entry");
      expect(duplicate.data.error.code).toBe("duplicate_entry");
    });
    it("edits a published form with version control while preserving earlier entries", async () => {
      const original = (
        await db.query(
          "select fields,form_version from campaigns where id=$1",
          [campaign],
        )
      ).rows[0];
      const before = (
        await db.query(
          "select answers,form_snapshot,form_version from submissions where campaign_id=$1",
          [campaign],
        )
      ).rows;
      const fields = [
        ...original.fields,
        { id: "address", label: "Address", type: "text", required: true },
      ];
      async function edit(extra: object = {}, session = cookie) {
        const r = await fetch(base + "/api/admin", {
          method: "POST",
          headers: {
            origin: base!,
            cookie: session,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "form",
            campaignId: campaign,
            version: original.form_version,
            identifier_field: "phone",
            fields,
            ...extra,
          }),
        });
        return { status: r.status, data: await r.json() };
      }
      expect((await edit({}, viewerCookie)).status).toBe(403);
      expect(
        (
          await edit({
            identifier_field: "email",
            fields: fields.map((f) =>
              f.id === "email" ? { ...f, required: true } : f,
            ),
          })
        ).status,
      ).toBe(400);
      expect((await edit()).status).toBe(200);
      expect((await edit()).status).toBe(400);
      expect(
        (
          await db.query(
            "select answers,form_snapshot,form_version from submissions where campaign_id=$1",
            [campaign],
          )
        ).rows,
      ).toEqual(before);
      expect(
        (
          await db.query(
            "select form_version,status from campaigns where id=$1",
            [campaign],
          )
        ).rows[0],
      ).toEqual({ form_version: 2, status: "live" });
      expect(
        (
          await entry({
            ...body,
            form_version: 2,
            answers: { name: "New participant", phone: "+919876543222" },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await entry({
            ...body,
            form_version: 2,
            answers: {
              name: "New participant",
              phone: "+919876543222",
              address: "Test address",
            },
          })
        ).status,
      ).toBe(201);
      expect((await edit({ version: 2, fields: original.fields })).status).toBe(
        200,
      );
      body.form_version = 3;
    });
    it("enforces form version, status, capacity, rate limits and revocation", async () => {
      const next = {
        ...body,
        answers: { name: "Next", phone: "+919876543211" },
      };
      expect((await entry({ ...next, form_version: 99 })).status).toBe(409);
      await db.query("update campaigns set status='paused' where id=$1", [
        campaign,
      ]);
      expect((await entry(next)).status).toBe(409);
      await db.query(
        "update campaigns set status='live',capacity=issued_count where id=$1",
        [campaign],
      );
      expect((await entry(next)).status).toBe(409);
      await db.query("update campaigns set capacity=10 where id=$1", [
        campaign,
      ]);
      await db.query(
        "insert into rate_limits(key,count,expires_at) values($1,60,now()+interval '1 minute') on conflict(key) do update set count=60,expires_at=excluded.expires_at",
        ["api-key:" + keyId],
      );
      const limited = await entry(next);
      expect(limited.status).toBe(429);
      expect(limited.headers.get("retry-after")).toBe("60");
      await db.query("delete from rate_limits where key=$1", [
        "api-key:" + keyId,
      ]);
      expect((await admin({ action: "revoke", id: keyId })).status).toBe(200);
      expect((await entry(next)).status).toBe(401);
      const audit = (
        await db.query("select action from audit_events where org_id=$1", [org])
      ).rows.map((r) => r.action);
      expect(audit).toContain("api_key.created");
      expect(audit).toContain("api_key.revoked");
      expect(audit).toContain("api.entry_created");
    });
  },
);
