---
doc_id: plans-and-pricing
title: Plans & Pricing
category: billing
version: "1.0"
updated_at: "2026-12-11"
---

# Plans & Pricing

NimbusCloud offers three subscription tiers designed to scale from early developer prototypes to mission-critical enterprise workloads.

## Plan Tiers Overview

All NimbusCloud plans include access to the core REST API, webhook delivery, dashboard analytics, and TLS 1.3 encryption. Annual billing includes two months free compared to monthly billing.

| Feature | Starter | Pro | Enterprise |
| --- | --- | --- | --- |
| **Monthly Price** | $49 / month | $299 / month | Custom |
| **Annual Price** | $490 / year | $2,990 / year | Custom (annual / multi-year) |
| **Included Seats** | 5 seats | 25 seats | 100+ seats |
| **Monthly API Quota** | 100,000 calls | 1,000,000 calls | 10,000,000+ calls |
| **Rate Limit** | 60 req/min | 600 req/min | 5,000+ req/min |
| **Overage Billing** | Hard cap (default) | $0.40 / 1,000 calls | Custom volume tiers |
| **Support SLA** | Email (48h) | Priority (8h business) | 24/7 P1 (1h) + TAM |
| **Audit Log Retention** | 30 days | 90 days | 365 days |

Starter plans are capped at 100,000 monthly API calls unless overage protection is explicitly disabled. Pro plans unlock higher concurrency, IP allowlisting, and automatic overage billing without service interruption.

## Seat Management & Roles

Every user invited to a NimbusCloud organization occupies one seat and is assigned one of three role-based access control (RBAC) roles:

- **Admin**: Full organizational control, including creating and revoking API keys, configuring webhooks, inviting or removing members, assigning roles, updating security policies, and managing subscription plans and billing.
- **Billing**: Read and write access to subscription tiers, payment methods, invoices, receipts, tax IDs, and usage/overage reports. Billing users cannot view, create, or revoke production API keys or modify webhook configurations.
- **Member**: Developer access to view API usage metrics, test sandbox (`nc_test_`) integrations, inspect webhook delivery logs, and open support tickets. Members cannot view billing invoices, change plans, or revoke live (`nc_live_`) keys belonging to other teammates.

Organizations on the Pro plan may purchase additional seats beyond the 25 included seats at **$12 per seat per month** (or $120 per seat per year). Starter organizations are capped at 5 seats and must upgrade to Pro to add more users.

## Upgrading and Downgrading

Admins and Billing users can change plans at any time from **Settings → Billing & Plan** or through AccountCopilot.

- **Upgrades**: Plan upgrades (for example, Starter to Pro) take effect immediately. The higher API quota, rate limits, and seat allowance unlock within 60 seconds, and a prorated charge for the remainder of the current billing cycle is billed right away.
- **Downgrades**: Plan downgrades (for example, Pro to Starter) are scheduled for the end of the current billing cycle so you retain full Pro entitlements until renewal. No partial-month cash refunds are issued for mid-cycle downgrades.
- **Pre-Downgrade Checks**: Before a downgrade to Starter can take effect, active seats must be reduced to 5 or fewer and Pro-only features such as IP allowlists must be disabled. If an organization exceeds the target tier's seat limit at renewal, the downgrade is paused and Admins are notified by email.

## Enterprise Custom Contracts

Organizations requiring more than 100 seats, 10,000,000+ monthly API calls, strict regional data pinning, or custom legal terms can move to an Enterprise contract.

Enterprise agreements include:

- **Flexible Billing Terms**: Annual or multi-year commitments paid via ACH, wire transfer, or purchase order with **Net-30** invoice terms.
- **Dedicated Infrastructure & Residency**: Guaranteed regional data residency pinning (`us-east-1` or `eu-central-1`), optional single-tenant VPC deployment, and custom rate limits above 5,000 requests per minute.
- **Governance & Compliance**: SAML 2.0 SSO, SCIM user provisioning, 365-day immutable audit log retention with SIEM streaming, custom Data Processing Addenda (DPAs), and a 99.99% uptime SLA backed by service credits.
- **Account Support**: A dedicated Technical Account Manager (TAM), private Slack Connect channel, and 1-hour 24/7 response for P1 production outages.

To request a custom quote or contract amendment, contact your TAM or open an Enterprise inquiry ticket through Support.
