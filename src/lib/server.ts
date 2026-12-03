import "server-only";
import { pool } from "./db/pool";
import { postgresDatabase } from "./db/postgres";
import type { Database } from "./db/types";
import { postgresUser } from "./postgres-auth";
import { createHash } from "node:crypto";
export const appURL = () => {
  const u = process.env.APP_URL;
  if (!u) throw Error("APP_URL is not configured");
  return u.replace(/\/$/, "");
};
export function service(): Database {
  return postgresDatabase((sql, values) => pool().query(sql, values));
}
export async function identity() {
  const user = await postgresUser();
  if (!user) throw Error("Unauthorized");
  return {
    user,
    db: postgresDatabase((sql, values) => pool().query(sql, values), user.id),
  };
}
export async function membership(orgId: string, write = false) {
  const { user } = await identity();
  const db = service();
  const { data } = await db
    .from("memberships")
    .select("*")
    .eq("org_id", orgId)
    .eq("user_id", user.id)
    .single();
  if (!data || (write && data.role === "viewer")) throw Error("Forbidden");
  return { db, user, member: data };
}
export async function campaignAccess(id: string, write = false) {
  const db = service();
  const { data: c } = await db
    .from("campaigns")
    .select("*")
    .eq("id", id)
    .single();
  if (!c) throw Error("Campaign not found");
  return { ...(await membership(c.org_id, write)), campaign: c };
}
export function checkOrigin(req: Request) {
  const allowed = [
    new URL(appURL()).origin,
    ...(process.env.ADDITIONAL_APP_ORIGINS || "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  ];
  if (!allowed.includes(req.headers.get("origin") || ""))
    throw Error("Forbidden origin");
}
export async function jsonBody(req: Request) {
  const text = await req.text();
  if (text.length > 64000) throw Error("Request too large");
  return JSON.parse(text);
}
export function fail(e: unknown) {
  const message = e instanceof Error ? e.message : "Request failed";
  const status = message.startsWith("Too many requests")
    ? 429
    : message === "Unauthorized"
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : message.includes("not found")
          ? 404
          : 400;
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
export function ok(data: unknown) {
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
export async function rate(req: Request, scope: string, limit = 30) {
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0] ||
    req.headers.get("x-forwarded-for")?.split(",")[0] ||
    "unknown";
  const key = createHash("sha256")
    .update(scope + ":" + ip)
    .digest("hex");
  const { data, error } = await service().rpc("check_rate", {
    p_key: key,
    p_limit: limit,
    p_seconds: 60,
  });
  if (error) throw Error("Rate limiting unavailable");
  if (!data) throw Error("Too many requests. Try again in a minute.");
}
export async function audit(
  org: string,
  actor: string,
  action: string,
  id: string,
  metadata = {},
) {
  const { error } = await service()
    .from("audit_events")
    .insert({ org_id: org, actor_id: actor, action, entity_id: id, metadata });
  if (error) throw Error("Audit recording failed");
}
