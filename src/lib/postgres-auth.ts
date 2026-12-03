import "server-only";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { pool } from "./db/pool";
import { sessionHash } from "./password";
export const sessionCookie = "ayarin_session";
export async function postgresUser() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await pool().query(
    "select u.id,u.email from app_auth.sessions s join app_auth.users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now() and not u.disabled",
    [sessionHash(token)],
  );
  return rows[0] as { id: string; email: string } | undefined;
}
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex"),
    expires = new Date(Date.now() + 7 * 86400000);
  await pool().query(
    "insert into app_auth.sessions(token_hash,user_id,expires_at) values($1,$2,$3)",
    [sessionHash(token), userId, expires],
  );
  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}
export async function endSession() {
  const jar = await cookies(),
    token = jar.get(sessionCookie)?.value;
  if (token)
    await pool().query("delete from app_auth.sessions where token_hash=$1", [
      sessionHash(token),
    ]);
  jar.set(sessionCookie, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
