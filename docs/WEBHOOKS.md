# Coupon webhook contract

Configure an endpoint per campaign under Integrations. Add the exact endpoint hostname to the server-side `WEBHOOK_ALLOWED_HOSTS` environment variable. Only HTTPS port 443 is accepted. DNS results must be public addresses. No redirects are followed. Save a signing secret of at least 32 characters and keep it in the receiving server's secret store.

New coupon issuance inserts an outbox record in the same transaction. The cron worker validates coupon artwork before sending. The PDF URL dynamically builds a one-page document from the issued coupon snapshot when fetched:

```json
{
  "event_id": "delivery-uuid",
  "type": "coupon.ready",
  "coupon": {
    "id": "coupon-uuid",
    "number": "FEST-0123456789ABCDEF",
    "status": "active",
    "campaign_id": "campaign-uuid",
    "verification_url": "https://your-domain/verify/opaque-token",
    "pdf_url": "https://your-domain/api/coupon?token=opaque-token",
    "image_url": "https://your-domain/api/coupon?format=png&token=opaque-token",
    "file_name": "FEST-0123456789ABCDEF.pdf",
    "mime_type": "application/pdf"
  }
}
```

Headers:

- `X-Ayarin-Event-Id`: stable delivery UUID.
- `X-Ayarin-Timestamp`: Unix seconds at delivery attempt.
- `X-Ayarin-Signature`: `v1=` followed by lowercase hex HMAC-SHA256 of `timestamp + "." + rawBody` using the shared secret.

Receiver implementation requirements:

1. Preserve the exact raw request body for signature validation.
2. Reject missing or malformed signatures and timestamps outside a short allowed clock skew (e.g. five minutes).
3. Compute and compare signatures using a constant-time comparison.
4. Atomically deduplicate event UUIDs together with the business operation.
5. Return a 2xx only after durable acceptance. Offload slow downstream work to your own queue.
6. Treat coupon PDF/verification URLs as private bearer links. Fetch the PDF server-side if sending it through your own email or messaging provider.

A failure in your notification provider must not cause new coupon issuance. Retrying this webhook uses the same coupon and event. Delivery logs retain response status/errors, not full response bodies or signing secrets. Reconfiguring an endpoint affects later attempts against that endpoint; no historic endpoint snapshot or secret rotation grace period is currently provided.

The first release emits `coupon.ready` only. Live QR verification reflects revocation. Automatic revocation/winner events and custom multipart upload connectors are not yet implemented.

`pdf_url` returns an `application/pdf` attachment; `image_url` returns an `image/png` attachment. Both use `Cache-Control: private, no-store` and the exact same artwork as the issued-coupon preview, including the saved logo, placement, colors and verification QR. The webhook sends links and PDF metadata rather than base64 bytes or multipart attachments. The default coupon endpoint format remains PDF.
