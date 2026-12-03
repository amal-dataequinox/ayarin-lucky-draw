# Release scope and launch boundaries

The repository implements the core campaign-to-claim application. It does not implement every optional enterprise idea from the initial requirements discussion. Do not describe the repository as production-certified or externally deployed before configuration and live acceptance testing.

| Capability | Current implementation |
| --- | --- |
| Campaign lifecycle | Draft, publish, pause/resume, irreversible close, draw completion; cancellation supported by server transition API |
| Entry form | Seven field types, required rules, earlier-field conditions, schedule and terms snapshots |
| Identity | Normalized submitted email; per-email caps; no participant OTP/email ownership verification |
| Coupons | Fixed coupons per submission; global unique numbers, secure QR tokens, revocation |
| Templates | Brand text, colors, title/subtitle/footer, portrait/landscape, name visibility; immutable issuance snapshots |
| Image output | PDF and PNG rendered on demand from stored coupon data; responsive HTML preview; PNG/JPEG/WebP logo uploads and top-left/center/right placement; no wallet passes or freeform drag/drop layout |
| Draws | One immutable draw per campaign, one prize description, multiple winners, one win per campaign identifier |
| Claims | Separate private claim tokens, contact/address collection, staff status updates; no automatic eligibility verification |
| Webhooks | One endpoint per campaign, HMAC, PDF and PNG URLs, retries, replay, destination allowlist |
| Access | Workspace owner/manager/viewer; registered-user membership by UUID; no emailed invitations or SSO/MFA UI |
| Organizations | Tenant-isolated schema and APIs; current UI opens the first workspace membership |
| Reporting | Recent bounded record views and CSV exports; campaign totals are authoritative |
| Notifications | Webhook handoff; no direct campaign email/SMS/WhatsApp provider |
| Abuse controls | Server validation, rate limits, honeypot, optional Turnstile; no fraud scoring or receipt validation |
| Audit | Core events recorded; not WORM-certified storage |
| Standalone PostgreSQL | Direct connection pool, migration runner, app-owned credentials/sessions, on-demand PDF rendering; no Supabase services required |
| Deployment | Vercel configuration and migrations for both PostgreSQL modes; external provisioning requires project credentials |

Not included: purchase/referral/loyalty rule engines, receipt/file uploads, geographic/age verification, multiple prize tiers or recurring draws, reserve winners, independent randomness witnesses, multi-approver workflows, full localization, offline scanning, redemption of non-prize coupons, POS/ecommerce connectors, instant-win games, subscription billing, cross-region write coordination, data-subject request automation, retention cleanup, large asynchronous exports, and enterprise performance certification.

Before collecting real entries, decide the participant-verification requirement and campaign terms; configure app-managed authentication/cron/bot protection; verify external delivery; test restores and realistic concurrent traffic; establish claim support and privacy handling. These are concrete deployment responsibilities, not functionality silently provided by the demo.
