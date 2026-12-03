import { z } from "zod";
import { createHash } from "node:crypto";
import { backend, configured } from "@/lib/backend";
import { pool } from "@/lib/db/pool";
import { checkOrigin, jsonBody, rate, service, fail, ok } from "@/lib/server";
import {
  hashPassword,
  verifyPassword,
  dummyPasswordHash,
} from "@/lib/password";
import { createSession, endSession, postgresUser } from "@/lib/postgres-auth";
export async function GET() {
  if (!configured) return ok({ provider: backend });
  try {
    return ok({
      provider: backend,
      registration: process.env.ALLOW_REGISTRATION === "true",
      user: (await postgresUser()) || null,
    });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    if (!configured) throw Error("Standalone authentication is not enabled");
    checkOrigin(req);
    const body = await jsonBody(req);
    if (body.action === "signout") {
      await endSession();
      return ok({ success: true });
    }
    await rate(req, "auth", 10);
    const v = z
        .object({
          action: z.enum(["signup", "signin"]),
          email: z.email().max(254),
          password: z.string().min(12).max(128),
        })
        .parse(body),
      email = v.email.trim().toLowerCase();
    const accountKey = createHash("sha256")
      .update("auth-account:" + email)
      .digest("hex");
    const { data: allowed, error } = await service().rpc("check_rate", {
      p_key: accountKey,
      p_limit: 15,
      p_seconds: 900,
    });
    if (error || !allowed) throw Error("Too many requests. Try again later.");
    if (v.action === "signup") {
      if (process.env.ALLOW_REGISTRATION !== "true")
        throw Error(
          "Registration is disabled. Contact your workspace administrator.",
        );
      const hash = await hashPassword(v.password);
      await pool().query(
        "insert into app_auth.users(email,password_hash) values($1,$2) on conflict(email) do nothing",
        [email, hash],
      );
      return ok({
        message:
          "If this address was available, your account is ready. Sign in to continue.",
      });
    }
    const { rows } = await pool().query(
      "select id,password_hash,disabled from app_auth.users where email=$1",
      [email],
    );
    const user = rows[0],
      valid = await verifyPassword(
        v.password,
        user?.password_hash || dummyPasswordHash,
      );
    if (!user || !valid || user.disabled)
      throw Error("Invalid email or password");
    await endSession();
    await createSession(user.id);
    return ok({ success: true });
  } catch (e) {
    return fail(e);
  }
}
