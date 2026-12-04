import "server-only";
import { Pool } from "pg";
const shared = globalThis as typeof globalThis & { ayarinPool?: Pool };
export function pool() {
  const connectionString =
    process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) throw Error("DATABASE_URL is not configured");
  if (!shared.ayarinPool) {
    shared.ayarinPool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX || 5),
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 20000,
      statement_timeout: 30000,
      allowExitOnIdle: true,
      ...(process.env.PG_SSL_CA
        ? {
            ssl: {
              ca: process.env.PG_SSL_CA.replaceAll("\\n", "\n"),
              rejectUnauthorized: true,
            },
          }
        : {}),
    });
    shared.ayarinPool.on("error", () =>
      console.error("PostgreSQL idle connection failed"),
    );
  }
  return shared.ayarinPool;
}
