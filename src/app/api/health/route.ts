import { configured } from "@/lib/backend";
export async function GET() {
  const ready = Boolean(
    (process.env.DATABASE_URL || process.env.POSTGRES_URL) &&
      process.env.APP_URL &&
      process.env.CRON_SECRET,
  );
  return Response.json(
    {
      status: ready ? "configured" : configured ? "incomplete" : "demo",
      provider: "postgres",
      version: "1.2.0",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
