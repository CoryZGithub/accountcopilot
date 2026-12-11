---
doc_id: api-usage-and-quotas
title: API Usage & Quotas
category: usage
version: "1.0"
updated_at: "2026-12-11"
---

# API Usage & Quotas

NimbusCloud meters API consumption per organization across monthly request quotas and per-minute rate limits to guarantee consistent low-latency performance for all tenants.

## Monthly API Quotas

Each subscription tier includes a monthly allowance of authenticated API requests that resets automatically at **00:00 UTC** on your billing anniversary date:

- **Starter**: 100,000 API calls per month
- **Pro**: 1,000,000 API calls per month
- **Enterprise**: 10,000,000+ API calls per month (custom committed volume)

**What Counts Toward Quota**: Every request hitting `/v1/*` live endpoints that returns a `2xx` or `4xx` response (including client validation errors) counts as one metered API call. Platform errors (`5xx` responses such as `NC-502` or `NC-504`), health-check probes (`/health`), and sandbox calls authenticated with `nc_test_` keys are **excluded** from billable quota (sandbox calls are capped separately at 25,000 calls/month).

**Proactive Usage Alerts**: NimbusCloud automatically sends email notifications and emits `quota.threshold_reached` webhooks when an organization reaches **75%**, **90%**, and **100%** of its monthly allowance.

## Overage Billing Rates

How NimbusCloud handles traffic above your included monthly quota depends on your subscription tier:

- **Starter (Hard Cap by Default)**: Starter accounts enforce a **hard cap** at 100,000 monthly calls via **Overage Protection** so teams never receive unexpected bills. Once the cap is reached, live API calls return HTTP `429` (`NC-429`, subcode `monthly_quota_exceeded`) until the next cycle or an upgrade. Admins may optionally disable Overage Protection in **Settings → Usage**, which enables metered Starter overages at **$0.60 per 1,000 extra requests** up to a maximum safety ceiling of 250,000 total calls.
- **Pro ($0.40 per 1,000 Extra Requests)**: Pro accounts continue serving traffic seamlessly past 1,000,000 calls. Extra usage is metered at **$0.40 per 1,000 additional requests** (pro-rated to the nearest 1,000-request block) and billed in arrears on the next monthly invoice. Admins can set an optional monthly spend cap to trigger alerts or a soft pause.
- **Enterprise**: Enterprise contracts feature custom tiered overage pricing or annual pooled request commits negotiated in the order form.

## Rate Limits & Burst Windows

In addition to monthly quotas, NimbusCloud enforces per-organization **per-minute rate limits** using a sliding-window token bucket algorithm to protect multi-tenant stability:

| Plan Tier | Sustained Rate Limit | Short Burst Allowance (10s window) |
| --- | --- | --- |
| **Starter** | 60 requests / minute | Up to 15 requests |
| **Pro** | 600 requests / minute | Up to 150 requests |
| **Enterprise** | 5,000 requests / minute | Up to 1,250 requests |

Every API response includes standard rate-limit headers so clients can self-throttle proactively:

- `X-RateLimit-Limit`: Maximum requests allowed in the current 60-second window.
- `X-RateLimit-Remaining`: Requests remaining before throttling begins.
- `X-RateLimit-Reset`: Unix epoch timestamp (seconds) when the window replenishes.

When a client exceeds its rate limit, the API returns HTTP `429 Too Many Requests` with error code `NC-429` and a `Retry-After` header specifying the exact number of seconds to wait before retrying.

## Requesting a Quota Increase

Organizations preparing for product launches, seasonal traffic spikes, or data migrations can request either a **temporary burst elevation** (up to 14 days) or a **permanent rate-limit/quota increase**.

- **Self-Service Upgrades**: Moving from Starter to Pro immediately increases your monthly quota from 100k to 1M calls and your rate limit from 60 to 600 req/min without waiting for support review.
- **Custom Limit Requests (Pro & Enterprise)**: Admins can submit a quota increase request through AccountCopilot or by opening a P3 Support ticket with:
  1. Your Organization ID (`org_...`)
  2. Target sustained requests per minute and projected monthly volume
  3. Expected start date and whether the increase is temporary or permanent
  4. Primary endpoint paths and traffic pattern (steady vs. batch)

Pro quota review requests are processed within **1 business day**; Enterprise requests are handled by your TAM within **4 hours**.
