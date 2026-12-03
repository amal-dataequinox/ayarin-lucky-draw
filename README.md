# Ayarin Lucky Draw

A Next.js App Router application using **PostgreSQL**, locally or hosted by Supabase, with Vercel deployment configuration. Built with the project-local Ledger React components and visual inspiration from `mls-hrms-ai` and `deqx-reos-ai`.

## Run locally

The application uses direct PostgreSQL connections everywhere, including when Supabase hosts the database. Authentication uses application-managed passwords and sessions. Supabase Auth, Storage, and API keys are not used. Coupon PDFs and PNGs render from stored coupon data on each download; no generated files are stored. Brand logos are normalized and stored once in PostgreSQL.

See [PostgreSQL and Docker setup](docs/POSTGRES.md). With `.env.docker` configured:

```bash
docker compose --env-file .env.docker build web
docker compose --env-file .env.docker up -d --no-build
```

Open http://localhost:3012. Set `NEXT_PUBLIC_BACKEND=postgres` for live database mode. Leaving it unset enables the explicitly labeled browser-local demo. Demo data is not production data.

## Deploy to Vercel

1. Push this directory to your Git provider and import it into Vercel as a Next.js project, or run the Vercel CLI from this directory.
2. Use Node 22 or a compatible supported runtime, `npm ci`, and `npm run build`.
3. Set all `.env.example` variables in Vercel. `APP_URL` must be the final HTTPS origin, without a trailing path. Never prefix database or cron secrets with `NEXT_PUBLIC_`.
4. Apply `npm run db:migrate` before collecting entries. Use a direct/session connection for migrations and provision an app-managed user.
5. `vercel.json` runs `/api/jobs` every minute. Use a Vercel plan supporting that frequency, or an authenticated external scheduler. The worker requires `Authorization: Bearer <CRON_SECRET>`.
6. Allow exact destination hostnames in `WEBHOOK_ALLOWED_HOSTS`, e.g. `api.yourcompany.com,hooks.yourcompany.com`.
7. Run a staging entry, download the PDF, scan its QR, verify webhook signature/deduplication, close the campaign, execute a draw, and complete a claim before launch.

No database, Supabase project, or Vercel deployment is provisioned by this source repository. No real credentials are bundled. `/api/health` reports configuration presence, not database connectivity or a full readiness check.

## Implemented workflows

- Authenticated organizations and owner/manager/viewer roles.
- Campaign create/edit, publish, pause/resume, close, and draw completion.
- Timezone-aware date/time controls and scheduled entry windows.
- Versioned configurable forms: text, email, phone, number, choice, checkbox, textarea; required and conditional fields.
- Transactional unique coupon issuance, idempotent retries, identity limits, hard capacity caps, and immutable form/terms/template snapshots.
- Coupon studio: layout, brand, uploaded logo with left/center/right placement, headline, subtitle, footer, colors, participant-name visibility.
- Branded PDF generation with high-correction QR codes, on-demand rendering without image storage, download and live public verification.
- Searchable records, bounded exports, revocation with a reason, and activity log.
- Single auditable draw per campaign with a frozen pool, SHA-256 seed-based scores, pool hash, immutable result, and one winner per campaign identifier.
- Private prize claim links, claim details, staff verification and fulfillment states.
- Signed outbound webhooks, durable transactional outbox, leased queue workers, retries, manual replay, destination allowlist, DNS pinning, and private-network protection.
- Optional Cloudflare Turnstile, persistent request-rate limits, honeypot, security headers, and origin checks.
- Ledger theme studio with 20 palettes, light/dark/system appearance, density settings, and responsive navigation.

See [implementation boundaries](docs/SCOPE.md), [architecture](docs/ARCHITECTURE.md), and [webhook contract](docs/WEBHOOKS.md).

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Tests execute the actual PostgreSQL business functions in PGlite with pgcrypto. Supabase Auth and Storage schemas are test fixtures. The tests verify issuance/retry/cap behavior, draw freezing, role isolation, claim-token access, audit creation, queue leasing, webhook guards, input validation, and PNG rendering. PGlite uses one connection; this is not a multi-client load or production Supabase integration test.

Browser checks cover the demo creation → publication → entry → coupon → QR verification path and 390px mobile layout. Standalone PostgreSQL HTTP integration tests additionally cover real sign-in sessions, multi-connection concurrency, on-demand images and claims. External webhook delivery and Vercel cron still need deployment credentials to verify.

## Source map

- `src/components/workspace.tsx`: administrative workflows.
- `src/components/entry.tsx`, `verify.tsx`, `claim.tsx`: public participant flows.
- `src/components/ledger`: copied project-owned Ledger components and tokens.
- `src/app/api`: authenticated administrative and public route handlers.
- `src/lib`: validation, PostgreSQL access, image rendering, and webhook transport.
- `postgres/migrations`: deployed schema, account tables, atomic business functions, hosted API restrictions. Historical `supabase/migrations` files are baseline test/generator inputs only.
- `tests`: meaningful business and security regression tests.

The entire earlier feature brainstorm is not a claim of implemented functionality. This release implements the operational core; the scope document lists advanced features that are not present.
