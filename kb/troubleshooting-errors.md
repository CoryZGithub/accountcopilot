---
doc_id: troubleshooting-errors
title: Troubleshooting & Error Codes
category: troubleshooting
version: "1.0"
updated_at: "2026-12-11"
---

# Troubleshooting & Error Codes

NimbusCloud returns structured JSON error responses containing a machine-readable `code` (prefixed with `NC-`), `subcode`, human-readable `message`, and `request_id` (`X-Nimbus-Request-Id`) to simplify debugging.

## Authentication Errors (NC-401 & NC-403)

Authentication and authorization failures return HTTP `401` or `403` and are never retried automatically by official SDKs:

- **`NC-401` (Unauthorized)**: Returned when the `Authorization: Bearer <api_key>` header is missing, malformed, or uses a revoked or unrecognized key. Verify that no trailing whitespace or newline was copied into your environment variable, confirm the key was not revoked in **Settings → API Keys**, and ensure you are not sending an `nc_test_` key to a live-only billing endpoint.
- **`NC-403` (Forbidden)**: Returned when the key is valid but lacks permission to execute the request. Common subcodes include:
  - `insufficient_scope`: The key lacks a required scope (`write`, `webhooks`, or `billing`). Create a new key with the needed scope rather than reusing a `read`-only key.
  - `ip_not_allowed`: The caller's egress IP is not in the organization's Pro/Enterprise IP allowlist.
  - `account_suspended`: The organization is past the 30-day overdue payment threshold. Settle unpaid invoices in Billing Settings to restore access.

## Rate Limit Errors (NC-429)

HTTP `429 Too Many Requests` with code **`NC-429`** occurs for two distinct reasons—always inspect `error.subcode` before retrying:

- **`rate_limit_exceeded`**: Your organization exceeded its per-minute sustained or burst limit (60 req/min on Starter, 600 req/min on Pro, 5,000 req/min on Enterprise). Read the `Retry-After` response header (in seconds) and pause requests until that interval elapses. Implement exponential backoff with jitter and inspect `X-RateLimit-Remaining` to smooth bursty background workers.
- **`monthly_quota_exceeded`**: Your Starter organization reached its 100,000-call monthly hard cap while Overage Protection is enabled (or a Pro account hit a user-configured spend cap). Retrying will continue returning `NC-429` until the next billing anniversary at 00:00 UTC. To resolve immediately, upgrade to Pro, adjust the spend cap, or disable Starter Overage Protection in **Settings → Usage**.

## Upstream & Gateway Errors (NC-502 & NC-504)

HTTP `502` and `504` responses indicate transient infrastructure or upstream latency issues rather than client-side syntax mistakes. These responses do **not** count against your monthly billable API quota.

- **`NC-502` (Bad Gateway)**: An upstream NimbusCloud compute node returned an invalid response or restarted mid-request. Safe to retry after a brief delay (500ms–2s with exponential backoff, up to 3 attempts).
- **`NC-504` (Gateway Timeout)**: The request exceeded NimbusCloud's **30-second** API gateway timeout. Check whether you are requesting an overly wide date range or unpaginated bulk export; reduce `limit` page sizes (recommended `<= 100` items per page) and retry.

For mutating `POST` requests, always attach a unique `Idempotency-Key` header (UUIDv4, cached for 24 hours) so retrying after `NC-502` or `NC-504` never creates duplicate records. If elevated `5xx` errors persist for more than 2 minutes, check `status.nimbuscloud.dev` and open a ticket with the failing `X-Nimbus-Request-Id` headers.

## Webhook Delivery Errors (NC-WEBHOOK-TIMEOUT)

Webhook delivery attempts fail with **`NC-WEBHOOK-TIMEOUT`** whenever your configured receiver endpoint does not return an HTTP `2xx` status code within NimbusCloud's strict **10-second endpoint timeout**.

Common causes include running heavy database migrations, calling slow third-party APIs synchronously, or performing long LLM/file-processing jobs inside the webhook HTTP handler before sending a response.

**Recommended Fix**:

1. Verify the `X-Nimbus-Signature` HMAC header and parse the event `id`.
2. Push the raw event payload onto an internal durable queue (SQS, Redis, RabbitMQ, or Celery).
3. Immediately return **`200 OK`** (ideally in under 500ms) and process business logic asynchronously in a background worker.

Other delivery errors—such as `NC-WEBHOOK-TLS` (expired or self-signed certificate) or `NC-WEBHOOK-5XX` (receiver crash)—follow the same 5-retry schedule and count toward the 10-consecutive-failure Auto-Pause Circuit Breaker. Inspect failing payloads under **Settings → Webhooks → Delivery Logs** and replay events once fixed.
