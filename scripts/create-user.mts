import { Pool } from "pg";
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { hashPassword } from "../src/lib/password.ts";
loadEnvConfig(process.cwd());
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  throw Error(
    "Usage: npm run auth:create-user -- user@example.com (password via stdin)",
  );
if (process.stdin.isTTY)
  throw Error(
    "Pipe the password via stdin; do not pass passwords as command-line arguments. See docs/POSTGRES.md.",
  );
let password = "";
for await (const part of process.stdin) {
  password += part.toString();
  if (password.length > 256) throw Error("Password too long");
}
password = password.replace(/\r?\n$/, "");
if (password.length < 12 || password.length > 128)
  throw Error("Password must be 12–128 characters");
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw Error("Set DATABASE_URL");
let normalizedUrl = connectionString;
if (process.env.PG_SSL_CA) {
  try {
    const parsed = new URL(connectionString);
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("ssl");
    parsed.searchParams.delete("sslrootcert");
    normalizedUrl = parsed.toString();
  } catch {}
}
const pool = new Pool({
  connectionString: normalizedUrl,
  max: 1,
  ...(process.env.PG_SSL_CA
    ? {
        ssl: {
          ca: process.env.PG_SSL_CA.replaceAll("\\n", "\n"),
          rejectUnauthorized: true,
        },
      }
    : {}),
});
try {
  const hash = await hashPassword(password);
  const { rows } = await pool.query(
    "insert into app_auth.users(email,password_hash) values($1,$2) returning id",
    [email, hash],
  );
  console.log("Created user " + rows[0].id);
} finally {
  await pool.end();
}
