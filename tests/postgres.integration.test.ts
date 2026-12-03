import { describe, beforeAll, afterAll, it, expect } from "vitest";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import {
  defaultFields as optionalEmailFields,
  defaultTemplate,
} from "../src/lib/types";
const defaultFields = optionalEmailFields.map((f) =>
  f.id === "email" ? { ...f, required: true } : f,
);
import { hashPassword } from "../src/lib/password";
import sharp from "sharp";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFDict, PDFRawStream, PDFName } from "pdf-lib";
const base = process.env.PG_TEST_APP_URL,
  connectionString = process.env.PG_TEST_DATABASE_URL;
// Runs only against an explicitly supplied throwaway database and running Next app.
describe.skipIf(!base || !connectionString)(
  "Next.js + standalone PostgreSQL integration",
  () => {
    let pool: Pool,
      cookie = "",
      otherCookie = "",
      viewerCookie = "",
      org = "",
      campaign = "",
      number = "",
      token = "",
      claim = "",
      user = "",
      viewer = "",
      logoId = "";
    const email = `owner-${randomUUID()}@example.com`,
      password = "test-only-password-123456",
      key = randomUUID();
    async function api(path: string, body?: unknown, session = cookie) {
      const headers: Record<string, string> = {
        origin: base!,
        ...(session ? { cookie: session } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      };
      const r = await fetch(base + path, {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      return { r, data: await r.json() };
    }
    async function login(address: string) {
      const { r, data } = await api(
        "/api/auth",
        { action: "signin", email: address, password },
        "",
      );
      expect(r.status, JSON.stringify(data)).toBe(200);
      return r.headers
        .getSetCookie()
        .map((s) => s.split(";")[0])
        .filter((s) => !s.endsWith("="))
        .join("; ");
    }
    beforeAll(async () => {
      pool = new Pool({ connectionString, max: 5 });
      const hashed = await hashPassword(password);
      const owner = await pool.query(
        "insert into app_auth.users(email,password_hash) values($1,$2) returning id",
        [email, hashed],
      );
      user = owner.rows[0].id;
      cookie = await login(email);
      const outsiderEmail = `outsider-${randomUUID()}@example.com`,
        viewerEmail = `viewer-${randomUUID()}@example.com`;
      await pool.query(
        "insert into app_auth.users(email,password_hash) values($1,$2)",
        [outsiderEmail, hashed],
      );
      otherCookie = await login(outsiderEmail);
      viewer = (
        await pool.query(
          "insert into app_auth.users(email,password_hash) values($1,$2) returning id",
          [viewerEmail, hashed],
        )
      ).rows[0].id;
      viewerCookie = await login(viewerEmail);
    }, 30000);
    afterAll(async () => {
      await pool?.end();
    });
    it("renders the signed-out login sample without exposing custom designs", async () => {
      const sample = await fetch(base + "/api/coupon-preview?sample=1");
      expect(sample.status).toBe(200);
      expect(sample.headers.get("content-type")).toBe("image/png");
      expect(
        await sharp(Buffer.from(await sample.arrayBuffer())).metadata(),
      ).toMatchObject({ format: "png", width: 1428 });
      const custom = await api(
        "/api/coupon-preview",
        {
          template: defaultTemplate,
          number: "TEST",
          name: "Alex",
          campaign: "Test",
        },
        "",
      );
      expect(custom.r.status).toBe(401);
    });
    it("authenticates with HttpOnly sessions and keeps raw tokens out of the database", async () => {
      const { r, data } = await api("/api/auth");
      expect(r.status).toBe(200);
      expect(data.user.id).toBe(user);
      const sessions = await pool.query(
        "select token_hash from app_auth.sessions where user_id=$1",
        [user],
      );
      expect(sessions.rows[0].token_hash).toHaveLength(64);
      expect(cookie).not.toContain(sessions.rows[0].token_hash);
      const loginResponse = await api(
        "/api/auth",
        { action: "signin", email, password },
        "",
      );
      expect(loginResponse.r.headers.get("set-cookie")).toContain("HttpOnly");
      cookie = loginResponse.r.headers
        .getSetCookie()
        .map((s) => s.split(";")[0])
        .filter((s) => !s.endsWith("="))
        .join("; ");
    });
    it("enforces origin and unauthenticated request boundaries", async () => {
      expect((await api("/api/admin", undefined, "")).r.status).toBe(401);
      const denied = await fetch(base + "/api/admin", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "content-type": "application/json",
          cookie,
        },
        body: JSON.stringify({ action: "bootstrap", name: "Forbidden" }),
      });
      expect(denied.status).toBe(403);
    });
    it("bootstraps and creates a real campaign", async () => {
      const setup = await api("/api/admin", {
        action: "bootstrap",
        name: "Postgres integration",
      });
      expect(setup.r.status, JSON.stringify(setup.data)).toBe(200);
      org = setup.data.id;
      const logo = await sharp({
        create: { width: 320, height: 120, channels: 4, background: "#ee3355" },
      })
        .png()
        .toBuffer();
      const uploaded = await fetch(base + "/api/brand-logo?org=" + org, {
        method: "POST",
        headers: { origin: base!, cookie, "content-type": "image/png" },
        body: new Uint8Array(logo),
      });
      expect(uploaded.status).toBe(200);
      logoId = (await uploaded.json()).id;
      const publicLogo = await fetch(base + "/api/brand-logo?id=" + logoId);
      expect(publicLogo.headers.get("content-type")).toBe("image/png");
      expect(
        await sharp(Buffer.from(await publicLogo.arrayBuffer())).metadata(),
      ).toMatchObject({ format: "png" });
      const created = await api("/api/admin", {
        action: "create",
        orgId: org,
        campaign: {
          name: "Standalone integration",
          slug: "pg-" + randomUUID(),
          description: "Real PostgreSQL test",
          starts_at: new Date(Date.now() - 60000).toISOString(),
          ends_at: new Date(Date.now() + 86400000).toISOString(),
          timezone: "Asia/Kolkata",
          capacity: 3,
          per_person_limit: 1,
          coupons_per_entry: 1,
          prefix: "PG",
          fields: defaultFields,
          template: { ...defaultTemplate, logoId, logoPosition: "top-right" },
          terms: "Test campaign terms, no real prize.",
          prize: "Test prize",
          winner_count: 1,
        },
      });
      expect(created.r.status, JSON.stringify(created.data)).toBe(200);
      campaign = created.data.id;
      expect(
        (
          await api("/api/admin", {
            action: "transition",
            campaignId: campaign,
            status: "live",
          })
        ).r.status,
      ).toBe(200);
    });
    it("prevents cross-tenant reads and writes, and enforces viewer permissions", async () => {
      expect(
        (await api("/api/admin?org=" + org, undefined, otherCookie)).r.status,
      ).toBe(403);
      expect(
        (
          await api(
            "/api/admin",
            { action: "transition", campaignId: campaign, status: "closed" },
            otherCookie,
          )
        ).r.status,
      ).toBe(403);
      expect(
        (
          await api("/api/admin", {
            action: "member",
            orgId: org,
            userId: viewer,
            role: "viewer",
          })
        ).r.status,
      ).toBe(200);
      expect(
        (await api("/api/admin?org=" + org, undefined, viewerCookie)).r.status,
      ).toBe(200);
      expect(
        (
          await api(
            "/api/admin",
            { action: "transition", campaignId: campaign, status: "closed" },
            viewerCookie,
          )
        ).r.status,
      ).toBe(403);
    });
    it("issues exactly one coupon for simultaneous retries, then enforces caps across clients", async () => {
      const entry = {
        campaignId: campaign,
        key,
        version: 1,
        answers: { name: "Test Entrant", email: "entrant@example.com" },
        consent: true,
        website: "",
      };
      const attempts = await Promise.all(
        Array.from({ length: 4 }, () => api("/api/entries", entry, "")),
      );
      for (const a of attempts)
        expect(a.r.status, JSON.stringify(a.data)).toBe(200);
      expect(new Set(attempts.map((a) => a.data.coupons[0].number)).size).toBe(
        1,
      );
      ({ number, token } = attempts[0].data.coupons[0]);
      const more = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          api(
            "/api/entries",
            {
              ...entry,
              key: randomUUID(),
              answers: { name: "Other " + i, email: `other${i}@example.com` },
            },
            "",
          ),
        ),
      );
      expect(more.filter((a) => a.r.status === 200)).toHaveLength(2);
      expect(
        (
          await pool.query("select issued_count from campaigns where id=$1", [
            campaign,
          ])
        ).rows[0].issued_count,
      ).toBe(3);
    });
    it("applies current branding to existing downloads without rewriting issuance snapshots", async () => {
      const before = (
        await pool.query("select count(*)::int n from coupon_assets")
      ).rows[0].n;
      // Branding updates existing artwork while the original snapshot stays intact.
      const originalArtwork = Buffer.from(
        await (
          await fetch(base + "/api/coupon?format=png&token=" + token)
        ).arrayBuffer(),
      );
      expect(
        (
          await api("/api/admin", {
            action: "template",
            campaignId: campaign,
            template: defaultTemplate,
          })
        ).r.status,
      ).toBe(200);
      const snapshot = await pool.query(
        "select template from coupons where token=$1",
        [token],
      );
      expect(snapshot.rows[0].template.logoId).toBe(logoId);
      const r = await fetch(base + "/api/coupon?token=" + token);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe("application/pdf");
      expect(r.headers.get("content-disposition")).toBe(
        `attachment; filename="${number}.pdf"`,
      );
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      const pdf = await PDFDocument.load(await r.arrayBuffer());
      const preview = await fetch(base + "/api/coupon-preview?token=" + token);
      expect(preview.headers.get("content-type")).toBe("image/png");
      expect(preview.headers.get("cache-control")).toBe("private, no-store");
      const png = Buffer.from(await preview.arrayBuffer());
      expect(png).not.toEqual(originalArtwork);
      const xobjects = pdf
        .getPage(0)
        .node.Resources()!
        .lookup(PDFName.of("XObject"), PDFDict);
      const embedded = pdf.context.lookup(xobjects.entries()[0][1]);
      if (!(embedded instanceof PDFRawStream))
        throw Error("Missing embedded coupon artwork");
      expect(inflateSync(embedded.contents)).toEqual(
        await sharp(png).removeAlpha().raw().toBuffer(),
      );
      expect(pdf.getPageCount()).toBe(1);
      const dimensions = await sharp(png).metadata();
      expect(pdf.getPage(0).getSize()).toEqual({
        width: dimensions.width! / 2,
        height: dimensions.height! / 2,
      });
      const pngDownload = await fetch(
        base + "/api/coupon?format=png&token=" + token,
      );
      expect(pngDownload.headers.get("content-type")).toBe("image/png");
      expect(Buffer.from(await pngDownload.arrayBuffer())).toEqual(png);
      expect((await fetch(base + "/api/coupon?token=invalid")).status).toBe(
        404,
      );
      expect(
        (await pool.query("select count(*)::int n from coupon_assets")).rows[0]
          .n,
      ).toBe(before);
      const verify = await api("/api/verify?token=" + token, undefined, "");
      expect(verify.data.number).toBe(number);
      expect(JSON.stringify(verify.data)).not.toContain("entrant@example.com");
    });
    it("authorizes logo uploads and prevents cross-workspace logo references", async () => {
      const logo = await sharp({
        create: { width: 20, height: 20, channels: 4, background: "#abcdef" },
      })
        .png()
        .toBuffer();
      for (const session of ["", viewerCookie, otherCookie]) {
        const r = await fetch(base + "/api/brand-logo?org=" + org, {
          method: "POST",
          headers: { origin: base!, cookie: session },
          body: new Uint8Array(logo),
        });
        expect([401, 403]).toContain(r.status);
      }
      const invalid = await fetch(base + "/api/brand-logo?org=" + org, {
        method: "POST",
        headers: { origin: base!, cookie },
        body: "not an image",
      });
      expect(invalid.status).toBe(400);
      const foreignOrg = randomUUID(),
        foreignLogo = randomUUID();
      await pool.query(
        "insert into organizations(id,name) values($1,'Other logo owner')",
        [foreignOrg],
      );
      await pool.query(
        "insert into brand_logos(id,org_id,png) values($1,$2,$3)",
        [foreignLogo, foreignOrg, logo],
      );
      const result = await api("/api/admin", {
        action: "template",
        campaignId: campaign,
        template: { ...defaultTemplate, logoId: foreignLogo },
      });
      expect(result.r.status).toBe(400);
      expect(result.data.error).toContain("workspace");
    });
    it("persists one draw through concurrent requests and handles private prize claims", async () => {
      expect(
        (
          await api("/api/admin", {
            action: "transition",
            campaignId: campaign,
            status: "closed",
          })
        ).r.status,
      ).toBe(200);
      const draws = await Promise.all([
        api("/api/admin", { action: "draw", campaignId: campaign }),
        api("/api/admin", { action: "draw", campaignId: campaign }),
      ]);
      expect(draws[0].r.status, JSON.stringify(draws[0].data)).toBe(200);
      expect(draws[0].data.drawId).toBe(draws[1].data.drawId);
      const workspace = await api("/api/admin");
      expect(workspace.data.winners).toHaveLength(1);
      claim = workspace.data.winners[0].claim_token;
      const view = await api("/api/admin", undefined, viewerCookie);
      expect(view.data.winners[0].claim_token).toBeUndefined();
      expect(
        (
          await api(
            "/api/claim",
            {
              token: claim,
              name: "Test Winner",
              phone: "12345678",
              address: "Test address",
            },
            "",
          )
        ).r.status,
      ).toBe(200);
      expect(
        (
          await api(
            "/api/claim",
            {
              token: claim,
              name: "Test Winner",
              phone: "12345678",
              address: "Test address",
            },
            "",
          )
        ).r.status,
      ).toBe(400);
    });
    it("uses the selected phone identifier concurrently without requiring email", async () => {
      const created = await api("/api/admin", {
        action: "create",
        orgId: org,
        campaign: {
          name: "Phone identity campaign",
          slug: "phone-" + randomUUID(),
          description: "Identity integration",
          starts_at: new Date(Date.now() - 60000).toISOString(),
          ends_at: new Date(Date.now() + 86400000).toISOString(),
          timezone: "UTC",
          capacity: 10,
          per_person_limit: 1,
          coupons_per_entry: 1,
          prefix: "PHONE",
          identifier_field: "phone",
          fields: optionalEmailFields.map((f) =>
            f.id === "phone" ? { ...f, required: true } : f,
          ),
          template: defaultTemplate,
          terms: "One entry per phone identifier",
          prize: "Test prize",
          winner_count: 2,
        },
      });
      expect(created.r.status, JSON.stringify(created.data)).toBe(200);
      const id = created.data.id;
      expect(
        (
          await api("/api/admin", {
            action: "transition",
            campaignId: id,
            status: "live",
          })
        ).r.status,
      ).toBe(200);
      const enter = (phone: string) =>
        api(
          "/api/entries",
          {
            campaignId: id,
            key: randomUUID(),
            version: 1,
            answers: { name: "No email entrant", phone },
            consent: true,
            website: "",
          },
          "",
        );
      const concurrent = await Promise.all([
        enter("+91 98765-43210"),
        enter("+919876543210"),
      ]);
      expect(concurrent.filter((r) => r.r.status === 200)).toHaveLength(1);
      expect(concurrent.find((r) => r.r.status !== 200)?.data.error).toContain(
        "Duplicate entry",
      );
      expect((await enter("+919876543211")).r.status).toBe(200);
      const submissions = await pool.query(
        "select participant_email,participant_identity,identifier_field from submissions where campaign_id=$1",
        [id],
      );
      expect(submissions.rows).toHaveLength(2);
      expect(
        submissions.rows.every(
          (s) => s.participant_email === "" && s.identifier_field === "phone",
        ),
      ).toBe(true);
      expect(
        (
          await api("/api/admin", {
            action: "update",
            campaignId: id,
            campaign: { ...created.data, identifier_field: "email" },
          })
        ).r.status,
      ).not.toBe(200);
      await api("/api/admin", {
        action: "transition",
        campaignId: id,
        status: "closed",
      });
      expect(
        (await api("/api/admin", { action: "draw", campaignId: id })).r.status,
      ).toBe(200);
      expect(
        (
          await pool.query(
            "select count(*)::int n from winners where campaign_id=$1",
            [id],
          )
        ).rows[0].n,
      ).toBe(2);
    });
    it("rejects unauthorized cron calls and logs out by revoking the stored session", async () => {
      expect((await fetch(base + "/api/jobs")).status).toBe(401);
      const cron = await fetch(base + "/api/jobs", {
        headers: { authorization: "Bearer local-worker-test-only" },
      });
      expect(cron.status).toBe(200);
      expect((await api("/api/auth", { action: "signout" })).r.status).toBe(
        200,
      );
      expect((await api("/api/admin")).r.status).toBe(401);
    });
  },
);
