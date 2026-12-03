# Architecture and correctness

## Database and authentication boundaries

`NEXT_PUBLIC_BACKEND=postgres` enables live mode. Next.js uses a server-only `pg` pool against PostgreSQL, whether local or hosted by Supabase. Passwords and hashed sessions reside in `app_auth`; HttpOnly session cookies authenticate requests. Next.js enforces organization membership and role checks. Credentials never reach the browser. Supabase Auth and Storage are not used. Hosted API roles are denied access to application tables/functions by migration 002.

Claim bearer tokens and webhook secrets remain server-controlled. Viewer responses omit claim tokens and details. Database owner access is trusted: browser clients never connect directly to PostgreSQL.

## Entry transaction

The entry route validates body size, origin, rate limit, optional Turnstile, honeypot, form fields, and consent. It normalizes identity and hashes the validated request. `issue_entry` locks the campaign, checks an existing idempotency key before eligibility, validates the window/version/cap/identity limit, and creates the submission, coupons, audit event, and delivery jobs in one transaction. A committed response is returned only after the RPC succeeds. Coupon numbers have 64 random bits plus a prefix, a global unique constraint, and collision retry; verification tokens contain 192 random bits.

A campaign-row lock deliberately favors correctness. Issuance is serialized within one campaign. Many campaigns can progress independently. Benchmark a hot campaign before sizing; for higher throughput replace this with a tested atomic reservation design rather than removing the lock. Identifier limits are scoped to the campaign. Email is optional unless selected as the identifier. Ownership verification is not implemented.

## Draw

`run_draw` takes the same campaign lock used by issuance and revocation. It requires closed entries. A cryptographically random 256-bit seed is generated on the trusted server. All active coupon UUIDs and SHA-256 scores are persisted in `draw_entries`. The eligible pool's ordered-ID hash, count, seed, algorithm version, actor, and timestamp are retained. The lowest-scoring coupon for each normalized campaign identifier competes for a prize. Multiple coupons increase a person's chance, but a person can win only once. One prize description applies to all configured winners.

The unique campaign draw constraint and lock ensure retries return the existing result. Revocation cannot alter a completed draw. This is auditable operational evidence, not independent public randomness certification: a privileged database/server operator remains trusted. No redraw or reserve-winner workflow is provided.

## Coupons and images

The template is copied into each coupon at issuance. `renderCouponAsset` reads coupon data and renders the artwork using Sharp and QRCode. The coupon endpoint embeds that artwork losslessly in a one-page PDF, matching its aspect ratio. PDF and PNG downloads are available; PDF is the default. No generated PNG or PDF is stored. Responses are private/no-store. Webhook workers validate artwork before announcing `coupon.ready`; the receiving service downloads `pdf_url` or `image_url`. Rendering never creates a new coupon or changes its identity.

Verification tokens are bearer capabilities. The QR page reveals limited status, not participant PII or prize claim tokens. Coupon PDF URLs may expose the configured participant name; do not publish them to public analytics or logs. The current PDF bearer URL does not expire. Status must always be checked online because an old image can be copied or revoked later.

## Worker

Postgres leases jobs with `FOR UPDATE SKIP LOCKED`; each claim has a unique lease token. A crashed worker's lease can be reclaimed after five minutes. Status updates are fenced by the lease token. Five jobs run concurrently per invocation. All outbound requests require an exact allowed HTTPS hostname and publicly routed DNS addresses; the selected DNS address is pinned for the request, TLS still verifies the hostname, and redirects are not followed. Requests time out after eight seconds. There are up to eight attempts with exponential backoff capped at one hour.

Delivery is at-least-once. A timeout after the receiver commits may cause another delivery. Receivers must deduplicate on the event UUID. Manual replay intentionally reuses that event UUID. Queue capacity is bounded by the worker batch and cron frequency; monitor backlog and increase throughput through separately tested worker configuration before high-volume campaigns.

## Operational responsibilities

Provision database backups/PITR, log retention, alerts for delivery backlog/failures, account recovery procedures, bot protection, and tested restore procedures. Do not log bearer coupon/claim URLs or secrets. Current audit tables reject ordinary browser writes but are not immutable against a database superuser. Basic admin writes and their separate audit inserts are not universally atomic; issuance, draw, revocation, campaign transitions, and public claims are atomic.

Admin list views intentionally load bounded recent data (500 coupons/winners/deliveries, 200 events). Participant grouping, recent charts, searches, and exports describe that loaded window. Campaign issued counts remain authoritative database totals. For long-term or million-row reporting, add server-side filtered pagination and asynchronous exports/analytics rather than increasing all limits indefinitely.

## Campaign setup and identity

Create campaigns through `/campaigns/new`: details and schedule, entry form, rules and prizes, coupon design, and review. `/campaigns/:id` provides campaign-specific overview, form, coupons, draw and integration views. Draft settings are editable at `/campaigns/:id/edit`; publishing locks the entry form and identifier.

New wizard drafts default to phone identity and optional email. Select an always-visible required text, email or phone field in the form builder. Text/email identifiers are trimmed and lowercased; phone identifiers remove spaces, parentheses, dots and hyphens and require a leading country code (`+` and 8–15 digits). The authoritative issuance transaction checks the selected identifier under the campaign row lock, enforcing `per_person_limit` across concurrent requests. Idempotency remains separate from duplicate detection.

Migration 003 preserves old campaigns with `identifier_field=email` and backfills each submission's normalized identity. New submissions store both the identifier field and normalized value alongside their form snapshot. Draws use that identity to prevent repeated wins, including when email is absent or shared; existing frozen draws remain unchanged. Participant reporting groups by campaign and identifier rather than merging blank emails.

## Brand logos

Migration 004 stores immutable logo assets in `brand_logos`. Authorized owners/managers upload at most 2 MB of PNG/JPEG/WebP; the server validates decoded format and pixel limits, strips metadata, and normalizes artwork to a maximum 512×256 PNG (at most 512 KB). SVG and animated inputs are rejected. Logos are public brand artwork served by an unguessable UUID URL with immutable caching. PostgreSQL API roles have no direct access.

Templates reference the asset UUID and one of `top-left`, `top-center`, or `top-right`. Every template write verifies asset ownership. Issued coupons retain their template snapshot; replacing/removing a campaign logo does not modify existing coupons. Logo assets are never deleted by removing them from a design, to preserve older snapshots. Orphaned uploads are retained; a future cleanup must verify references in both campaign and issued templates.

## Preview and download fidelity

Live previews use `/api/coupon-preview`, which invokes the same renderer used by PDF/PNG downloads. Issued previews load the coupon snapshot and canonical verification URL by bearer token; authenticated design previews render a debounced draft with sample data. They scale the artwork proportionally instead of reflowing HTML. A draft’s sample QR is not an issued coupon’s verification code.

Bundled DejaVu fonts and their license live in `assets/fonts`. Fontconfig reads the project configuration in Docker and serverless runtimes; Next output tracing includes these files. Rendering does not depend on host-installed fonts. The PDF embeds the PNG losslessly, and regression checks compare its decoded RGB pixels with both the preview and downloadable PNG. Font configuration reference: https://www.freedesktop.org/software/fontconfig/fontconfig-user.html
