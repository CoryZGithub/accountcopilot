---
doc_id: webhooks-and-retries
title: Webhooks & Retries
category: integrations
version: "1.0"
updated_at: "2026-12-11"
---

# Webhooks & Retries

NimbusCloud sends real-time HTTPS `POST` webhooks to notify your backend of billing, usage, and security lifecycle events without requiring constant polling.

## Supported Webhook Events

Webhook endpoints can subscribe to all events (`*`) or filter to specific event categories. Every webhook delivers a JSON envelope containing a unique event `id` (`evt_...`), `type`, `created_at` (ISO-8601 UTC), `org_id`, and event-specific `data` object:

- **Billing Events**: `invoice.created`, `invoice.paid`, `invoice.payment_failed`, `subscription.updated`, `subscription.canceled`.
- **Usage Events**: `quota.threshold_reached` (fired at 75%, 90%, and 100% of monthly quota) and `quota.overage_started`.
- **Security & Admin Events**: `api_key.created`, `api_key.revoked`, `member.role_updated`, `webhook.endpoint_paused`.

Webhook URLs must use **HTTPS** with a valid public TLS certificate (HTTP and localhost URLs are rejected). Because webhooks use at-least-once delivery, consumers should store processed event `id` values to ensure idempotent handling.

## HMAC Signature Verification

Every webhook request includes an `X-Nimbus-Signature` header so your server can verify payload authenticity and prevent replay attacks. The header uses a comma-separated timestamp and versioned hex digest:

```text
X-Nimbus-Signature: t=1765432800,v1=9f2c8b4e6d1a...
```

To verify a webhook delivery:

1. Extract the Unix epoch timestamp `t` and signature `v1` from `X-Nimbus-Signature`.
2. **Enforce Replay Tolerance**: Reject the request if `|now - t|` exceeds **5 minutes (300 seconds)** to block replayed payloads.
3. **Compute Expected Digest**: Construct the signed string `<t>.<raw_request_body>` using the exact raw UTF-8 request bytes (before JSON parsing) and compute an **HMAC-SHA256** digest with your endpoint's per-webhook signing secret (`whsec_...`).
4. **Constant-Time Compare**: Compare the computed hex digest to `v1` using a timing-safe comparison function (such as Python's `hmac.compare_digest` or Node's `crypto.timingSafeEqual`).

If you rotate a webhook signing secret, NimbusCloud sends both `v1` signatures for a 24-hour transition window so you can deploy without dropping events.

## Retry Schedule & Exponential Backoff

A delivery attempt succeeds only when your endpoint returns an HTTP `2xx` status code (`200`–`299`) within **10 seconds**. Any `3xx` redirect, `4xx`/`5xx` response, DNS error, TLS failure, or timeout counts as a failed delivery.

Failed deliveries are retried automatically **5 times over 24 hours** using exponential backoff:

| Retry Attempt | Delay After Previous Failure | Cumulative Elapsed Time |
| --- | --- | --- |
| Retry 1 | 1 minute | ~1 minute |
| Retry 2 | 5 minutes | ~6 minutes |
| Retry 3 | 30 minutes | ~36 minutes |
| Retry 4 | 2 hours | ~2 hours 36 minutes |
| Retry 5 (Final) | 12 hours | ~14 hours 36 minutes (within 24h window) |

Small random jitter (±10%) is added to each interval to avoid thundering-herd spikes after downstream recoveries. Events that exhaust all 5 retries are marked `failed` and retained in the delivery log for **72 hours** for manual replay.

## Auto-Pause Circuit Breaker

To protect both your infrastructure and NimbusCloud's delivery queues during prolonged endpoint outages, NimbusCloud enforces an **Auto-Pause Circuit Breaker**:

- **Trigger Condition**: If a webhook endpoint records **10 consecutive delivery failures** across any events, NimbusCloud automatically transitions the endpoint status to `paused` and halts further outbound dispatches.
- **Alerting**: Admins immediately receive an email alert summarizing the endpoint URL, last HTTP status or error code (for example, `NC-WEBHOOK-TIMEOUT`), and timestamp of the pause.
- **How to Inspect & Resume**:
  1. Open **Settings → Webhooks** (or query the endpoint via AccountCopilot) and inspect recent failed attempts and response bodies.
  2. Fix the root cause on your receiver (for example, move slow work onto a background queue so you return `200 OK` within 10 seconds).
  3. Trigger a **Test Delivery** (`webhook.test`) to verify an HTTP `200` response.
  4. Click **Resume Endpoint** (or request resumption via AccountCopilot with confirmation). You may optionally **Replay Missed Events** from the past 72 hours once resumed.
