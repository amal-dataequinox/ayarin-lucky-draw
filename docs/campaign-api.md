# Campaign coupon entry API

Open a campaign and select **API**. Owners and managers can create campaign-scoped keys, copy a one-time secret, review form-specific examples, validate a request, and generate coupons. Viewers can read examples but cannot manage keys or use the API tester.

Keys expire after 30, 90, or 365 days in the UI and can be revoked immediately. Create a replacement key, update your integration, then revoke the old key to rotate without downtime. Secrets are stored only as SHA-256 digests. Never put a key in public frontend code; call from your server. Up to 20 active keys per campaign are supported.

## Submit an entry

`POST /api/v1/campaigns/{campaignId}/entries`

Headers:

- `Authorization: Bearer ayr_live_...`
- `Content-Type: application/json`
- `Idempotency-Key: <UUID>` — a unique ID for each logical submission; reuse it with an unchanged request on retries.

```json
{
  "form_version": 1,
  "consent": true,
  "answers": {
    "name": "Alex Morgan",
    "phone": "+919876543210"
  }
}
```

Use the current form version and field IDs shown in the campaign API tab. Email is required only if the form requires it. Text, textarea, email, phone, number and select answers are JSON strings; checkbox answers are booleans. Conditional fields use the campaign’s existing visibility rules. Duplicate checks use the configured unique identifier. Obtain participant consent to the campaign terms before sending `consent: true`.

Add `"dry_run": true` to validate the form without creating entries, consuming capacity, or queuing webhooks. This mode does not reserve capacity or guarantee eligibility; duplicate limits, capacity, campaign status and scheduling are enforced on actual generation.

## Response

New entries return **201**. Identical retries return **200** with `replayed: true` and the same coupons. Each coupon includes `id`, `number`, `status`, `campaign_id`, `verification_url`, `pdf_url`, `image_url`, `file_name`, and `mime_type`. Both downloads use the same artwork as the issued coupon preview, including the campaign’s current logo, logo position, brand name and app-icon settings. Other design properties use the issuance snapshot. Keep the returned bearer links private.

Issuance is transactional and uses the same database procedure as public entry forms. Existing webhook delivery rules apply automatically. Replays do not create extra coupons or deliveries. CAPTCHA applies to the public form, not authenticated server integrations.

## Errors and limits

Errors have the shape `{"error":{"code":"...","message":"..."}}`.

| Status | Meaning |
| --- | --- |
| 400 | Malformed JSON |
| 401 | Missing, invalid, revoked, expired, or wrong-campaign key |
| 404 | Invalid campaign ID format |
| 409 | Campaign not accepting entries, capacity reached, duplicate limit, form version changed, or idempotency conflict |
| 413 | Request exceeds 64,000 characters |
| 422 | Invalid request, missing consent, missing UUID, or invalid form answers |
| 429 | Rate limit; honor `Retry-After` |
| 500 | Temporary processing failure; retry with the same idempotency key |

Limits are 60 successful/validated requests per minute per key, plus 120 attempts per minute per source IP. Key creation/revocation is limited to 30 operations per minute per signed-in user/source. API responses and key-management responses use `Cache-Control: no-store`.

Apply `postgres/migrations/005_campaign_api_keys.sql` with `npm run db:migrate` before deploying. The standard Docker compose migration service applies it automatically. The same migration applies to ordinary PostgreSQL and Supabase-hosted PostgreSQL with app-owned authentication.

## Editing participant forms

Use **Campaign → Entry form → Edit entry form** for draft or published campaigns. Custom fields expose an **API field key** control; keys must start with a lowercase letter and contain only lowercase letters, digits or underscores (maximum 40 characters). Built-in `name`, `email`, and `phone` keys remain fixed. Renaming a custom key updates its conditional-field references and the selected identifier reference automatically.

Every saved form revision increments `form_version`. Existing submissions retain their original answers, form snapshot and consent. API examples reflect the new keys/version. Refresh integration payloads after changing a form. New requests using an outdated version are rejected; identical retries of already-issued submissions continue to use their original snapshot.

After any entries are issued, the unique-identifier key and type cannot change, preserving duplicate checks. Duplicate limits are scoped to the campaign: the same identifier may enter a different campaign. Exhausted per-person limits return **Duplicate entry** (`duplicate_entry` for the external API).

## CORS

The v1 API currently allows all origins (`Access-Control-Allow-Origin: *`). Preflight supports POST with Authorization, Content-Type, and Idempotency-Key headers. Retry-After is exposed to callers. Cookie credentials are not enabled; API-key authentication is still required. The temporary wildcard is configured in `next.config.ts` for `/api/v1/:path*`. Signed-in admin routes retain their origin checks.
