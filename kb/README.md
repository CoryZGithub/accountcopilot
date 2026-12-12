# Knowledge Base (`kb/`)

Structured Markdown articles for **NimbusCloud** (the sample B2B Cloud & Developer API Platform) indexed by AccountCopilot's Hybrid RAG retriever (`BM25 + Dense + RRF`).

## Document Convention

Every article uses YAML frontmatter (`doc_id`, `title`, `category`, `version`, `updated_at`) and explicit `##` / `###` section headings so the heading-aware chunker produces deterministic, verifiable inline citations (for example, `[Billing & Invoices §Proration Rules]` and `[Webhooks & Retries §HMAC Signature Verification]`):

```markdown
---
doc_id: billing-and-invoices
title: Billing & Invoices
category: billing
version: "1.0"
updated_at: "2026-12-11"
---

## Proration Rules
...
```

## Article Index

| File | `doc_id` | Title | Category | Sections |
| --- | --- | --- | --- | --- |
| [Account guide](./account-guide.md) | account-guide | Account guide | account | API keys, invoices, webhooks and support tickets |
| [`plans-and-pricing.md`](./plans-and-pricing.md) | `plans-and-pricing` | Plans & Pricing | `billing` | Plan Tiers Overview; Seat Management & Roles; Upgrading and Downgrading; Enterprise Custom Contracts |
| [`billing-and-invoices.md`](./billing-and-invoices.md) | `billing-and-invoices` | Billing & Invoices | `billing` | Billing Cycle & Renewal; Proration Rules; Failed Payments & Grace Period; Refunds & Dispute Policy; Invoices, Receipts & Tax IDs |
| [`api-usage-and-quotas.md`](./api-usage-and-quotas.md) | `api-usage-and-quotas` | API Usage & Quotas | `usage` | Monthly API Quotas; Overage Billing Rates; Rate Limits & Burst Windows; Requesting a Quota Increase |
| [`api-keys-and-security.md`](./api-keys-and-security.md) | `api-keys-and-security` | API Keys & Security | `security` | Key Format & Scopes; Zero-Downtime Key Rotation; Revoking a Compromised Key; Encryption & Access Controls |
| [`webhooks-and-retries.md`](./webhooks-and-retries.md) | `webhooks-and-retries` | Webhooks & Retries | `integrations` | Supported Webhook Events; HMAC Signature Verification; Retry Schedule & Exponential Backoff; Auto-Pause Circuit Breaker |
| [`support-and-sla.md`](./support-and-sla.md) | `support-and-sla` | Support & SLAs | `support` | Support Tiers & Response Times; Severity Levels; Opening & Escalating a Ticket; What Support Cannot Do |
| [`troubleshooting-errors.md`](./troubleshooting-errors.md) | `troubleshooting-errors` | Troubleshooting & Error Codes | `troubleshooting` | Authentication Errors (NC-401 & NC-403); Rate Limit Errors (NC-429); Upstream & Gateway Errors (NC-502 & NC-504); Webhook Delivery Errors (NC-WEBHOOK-TIMEOUT) |
| [`compliance-and-data-residency.md`](./compliance-and-data-residency.md) | `compliance-and-data-residency` | Compliance & Data Residency | `compliance` | Multi-Tenant Data Isolation; Data Residency Regions; SOC 2 Type II & GDPR; Audit Logging & Retention |
