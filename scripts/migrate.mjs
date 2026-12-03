import { Pool } from "pg";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL)
  throw Error("Set DATABASE_URL in .env.local or the environment");
const pool = new Pool({
  connectionString:
    process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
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
const client = await pool.connect();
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
