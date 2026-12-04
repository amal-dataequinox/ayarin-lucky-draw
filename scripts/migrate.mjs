import { Pool } from "pg";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
function sessionFallback(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("pooler.supabase.com") && parsed.port === "6543") {
      parsed.port = "5432";
      return parsed.toString();
    }
  } catch {}
  return url;
}

const candidates = [
  process.env.MIGRATION_DATABASE_URL,
  process.env.POSTGRES_URL_NON_POOLING,
  process.env.DATABASE_URL,
  process.env.POSTGRES_URL ? sessionFallback(process.env.POSTGRES_URL) : undefined,
].filter(Boolean);
if (!candidates.length)
  throw Error("Set DATABASE_URL in .env.local or the environment");

const sslConfig = process.env.PG_SSL_CA
  ? {
      ssl: {
        ca: process.env.PG_SSL_CA.replaceAll("\\n", "\n"),
        rejectUnauthorized: true,
      },
    }
  : {};

function normalizeConnectionString(url) {
  if (!process.env.PG_SSL_CA) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("ssl");
    parsed.searchParams.delete("sslrootcert");
    return parsed.toString();
  } catch {
    return url;
  }
}

let pool, client;
for (let i = 0; i < candidates.length; i++) {
  const candidatePool = new Pool({
    connectionString: normalizeConnectionString(candidates[i]),
    max: 1,
    connectionTimeoutMillis: 10000,
    ...sslConfig,
  });
  try {
    client = await candidatePool.connect();
    pool = candidatePool;
    break;
  } catch (err) {
    await candidatePool.end().catch(() => {});
    const codes = new Set(
      [
        err && typeof err === "object" && "code" in err ? err.code : undefined,
        ...(err &&
        typeof err === "object" &&
        "errors" in err &&
        Array.isArray(err.errors)
          ? err.errors.map((e) => e?.code)
          : []),
      ]
        .filter(Boolean)
        .map(String),
    );
    const isNetErr = ["ENETUNREACH", "EAI_AGAIN", "ENOTFOUND", "ETIMEDOUT"].some(
      (code) => codes.has(code),
    );
    if (!isNetErr || i === candidates.length - 1) throw err;
  }
}
try {
  await client.query(
    "select pg_advisory_lock(hashtext('ayarin-schema-migrations'))",
  );
  await client.query(
    "create table if not exists public.ayarin_migrations(name text primary key,checksum text not null,applied_at timestamptz not null default now())",
  );
  for (const name of (await readdir("postgres/migrations"))
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    const sql = await readFile("postgres/migrations/" + name, "utf8"),
      hash = createHash("sha256").update(sql).digest("hex");
    const { rows } = await client.query(
      "select checksum from public.ayarin_migrations where name=$1",
      [name],
    );
    if (rows.length) {
      if (rows[0].checksum !== hash)
        throw Error("Applied migration changed: " + name);
      continue;
    }
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query(
        "insert into public.ayarin_migrations(name,checksum) values($1,$2)",
        [name, hash],
      );
      await client.query("commit");
      console.log("Applied " + name);
    } catch (e) {
      await client.query("rollback");
      throw e;
    }
  }
} finally {
  await client.query(
    "select pg_advisory_unlock(hashtext('ayarin-schema-migrations'))",
  );
  client.release();
  await pool.end();
}
