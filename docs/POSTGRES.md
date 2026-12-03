# Next.js with standalone PostgreSQL

The app uses one direct `pg` connection approach for local PostgreSQL and hosted PostgreSQL, including Supabase. Accounts and sessions belong to the application. Coupon PDFs render on demand from stored data without storing generated files. Uploaded brand logos are normalized and stored once in PostgreSQL. No Supabase Auth, Storage, API key, or PostgREST is required. PostgreSQL 17 is supported; migrations require the `pgcrypto` extension.

## 1. Configure

Create `.env.local` with:

```dotenv
NEXT_PUBLIC_BACKEND=postgres
DATABASE_URL=postgresql://your_user:your_password@your_host:5432/ayarin
APP_URL=http://localhost:3000
CRON_SECRET=replace-with-a-long-random-secret
WEBHOOK_ALLOWED_HOSTS=api.yourcompany.com
PG_POOL_MAX=5
ALLOW_REGISTRATION=false
```

No Supabase API variables are needed. `NEXT_PUBLIC_BACKEND` is a public build-time choice, not a credential. Rebuild after changing this variable. `DATABASE_URL` must never be public-prefixed. Setting only `DATABASE_URL` does not switch providers.

Use a dedicated database/schema owned by the application database user. No superuser, `CREATEROLE`, or `CREATEDB` privilege is required at runtime or for the tested migration; the database must already exist. Migration ownership is required to create the tables/functions. Use the same dedicated database owner login for the application. This is trusted server access, comparable to the Supabase service-role path: organization authorization happens in Next.js and privileged business functions, not by exposing PostgreSQL to browsers. Do not share this login with untrusted clients or expose a generic SQL API.

For managed databases, use the provider's TLS connection string (normally `sslmode=verify-full`). If a private CA is required, set `PG_SSL_CA` to the PEM certificate; retain certificate verification. The application never sets `rejectUnauthorized:false`.

### Optional local database

The included `compose.yaml` starts PostgreSQL 17 with a persistent volume, bound only to localhost. Set `AYARIN_POSTGRES_PASSWORD` in your shell, then:

```bash
docker compose --env-file .env.docker up -d postgres
```

Use database/user `ayarin`, port 55452, and that password in `DATABASE_URL`. The compose file does not silently supply a default password.

## 2. Apply the standalone migration

```bash
npm ci
npm run db:migrate
```

This uses `postgres/migrations`, not `supabase/migrations`. Each migration runs transactionally, is protected by a migration lock, and records a checksum. Re-running is safe; modifying an already-applied migration is rejected. Add a new migration for future changes.

The initial standalone migration contains the same coupon/draw/claim transactions as the Supabase baseline. `npm run db:generate` regenerates that baseline for development; do not run it as an upgrade against a populated database. CI checks that this baseline has not drifted from its source functions.

## 3. Create an administrator

Registration is disabled by default. Create a user with the CLI; the password is read from stdin, never from command-line arguments:

```bash
# Bash/Zsh: enter a password without echoing it or putting it in shell history.
read -s AYARIN_NEW_PASSWORD
printf '%s' "$AYARIN_NEW_PASSWORD" | npm run auth:create-user -- admin@example.com
unset AYARIN_NEW_PASSWORD
```

Use 12–128 characters. The command prints the new user UUID. Start the application, sign in, and create a workspace. That user becomes the workspace owner.

For additional team members, run the same command with their email, then add the printed UUID under Settings. Alternatively, explicitly set `ALLOW_REGISTRATION=true` to allow public account creation. Standalone registration does **not** verify ownership of an email address and sends no email. Disable it when not needed. Account recovery/email verification providers are not included in this mode.

```bash
npm run dev
```

## 4. Hosting

The app can run on Vercel or any compatible Node.js host:

```bash
npm run build
npm start
```

On Vercel, configure `NEXT_PUBLIC_BACKEND=postgres` **before building**, supply a hosted PostgreSQL connection URL (prefer a provider-managed pooler), and set the HTTPS `APP_URL`. Do not run database migrations on every serverless request; run them as a controlled deployment step. Pool limits apply per application instance, not across the whole deployment. Set `PG_POOL_MAX` according to the provider connection budget.

On a self-hosted server, place Next.js behind an HTTPS reverse proxy. The included start script binds to localhost; for a container, explicitly run `next start --hostname 0.0.0.0` and expose it through your proxy. Strip untrusted forwarded-IP headers and set the canonical client IP at that proxy, because rate limiting uses forwarded headers.

Vercel's included cron configuration still works. On another host, schedule `GET /api/jobs` every minute with `Authorization: Bearer <CRON_SECRET>`. No Supabase scheduler is required. The cron worker also removes expired standalone sessions.

## Security and operational details

- Passwords use salted scrypt with N=131072, r=8, p=1. No plaintext passwords are stored.
- Session cookies are HttpOnly, SameSite=Lax, and Secure in production. Sessions expire after seven days and are revocable in PostgreSQL. Only SHA-256 hashes of random 256-bit session tokens are stored.
- Authentication is rate-limited per IP and normalized email. Login errors do not reveal whether an email exists. Public registration is opt-in.
- No password/session credentials are returned by workspace APIs. Next.js enforces membership and owner/manager/viewer permissions.
- Queries use bound values and validated identifiers. The repository only permits explicitly supported tables, relationships, and business functions.
- PDFs render on demand using the immutable coupon template snapshot and current stored data. Responses use private/no-store caching. The legacy `coupon_assets` table is retained for migration compatibility but the application does not write images to it.
- Historical Supabase migrations are source/test fixtures, not an alternative deployment path. Use `postgres/migrations` on a fresh dedicated database.

## Tests

```bash
npm test
npm run typecheck
npm run build
```

Real PostgreSQL + running Next.js integration tests are opt-in. Use a **throwaway** database already migrated with the standalone migration, and a Next dev server pointed at it. These tests create users, campaigns, entries, winners, and claims and intentionally keep their records for inspection; they are not safe to run against production.

```dotenv
PG_TEST_APP_URL=http://127.0.0.1:3110
PG_TEST_DATABASE_URL=postgresql://test_user:test_password@localhost:5432/test_database
```

Use `APP_URL` matching `PG_TEST_APP_URL` and `CRON_SECRET=local-worker-test-only` on that test server, then run `npm run test:postgres`. Each rerun creates a separate workspace. The test account IP/email limits still apply.

The integration suite tests real HTTP authentication, tenant and viewer authorization, concurrent idempotent issuance, hard caps across connections, scannable PDF generation without generated-file storage, immutable concurrent draws, private claims, cron authorization, and session revocation.

Implementation references: [node-postgres connection pooling](https://node-postgres.com/features/pooling) and [Node.js scrypt API](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback).

## Use Supabase as the PostgreSQL host (same data-access code)

Keep `NEXT_PUBLIC_BACKEND=postgres`. Set `DATABASE_URL` to the Supabase **transaction pooler** URI for Vercel/serverless application requests. Set `MIGRATION_DATABASE_URL` to the direct or **session pooler** URI for migrations: the migration runner uses a session-scoped advisory lock. Use the exact URLs from the Supabase Connect dialog and verified TLS. The `pg` adapter uses parameterized queries without named prepared statements.

This path keeps application-managed accounts and on-demand image rendering. It does not enable Supabase Auth/Storage. Use a fresh/dedicated Supabase project; do not apply the standalone schema over this app's existing Supabase-mode tables. `002_hosted_postgres_permissions.sql` explicitly removes inherited access for Supabase API roles from this app's tables and functions, so the direct-pg mode does not accidentally expose records through Supabase's data API.

Reference: [Supabase PostgreSQL connections](https://supabase.com/docs/guides/database/connecting-to-postgres).

## Full local Docker stack

The repository's Compose stack now includes PostgreSQL, a one-shot migration service, Next.js in local development mode, and a scheduled webhook worker. Configure `.env.docker` with the variables in `.env.example`, plus `AYARIN_POSTGRES_PASSWORD`, `AYARIN_WEB_PORT=3012`, and `AYARIN_PG_PORT=55452`. Inside the containers, use PostgreSQL hostname `postgres`, port `5432`, database/user `ayarin`. Set `APP_URL=http://localhost:3012`.

```bash
docker compose --env-file .env.docker build web
docker compose --env-file .env.docker up -d --no-build
docker compose --env-file .env.docker ps
docker compose --env-file .env.docker logs --tail=50 web worker
```

Open http://localhost:3012. The database host port is localhost:55452. PostgreSQL data persists in the Compose volume. `.env.docker` and `.local/` credentials are git-ignored and excluded from the Docker image. This is a localhost-only development stack; keep production on HTTPS with a production build.

Stop without deleting data:

```bash
docker compose --env-file .env.docker down
```

Do not add `--volumes` unless you intentionally want to erase the local database.
