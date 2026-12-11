---
doc_id: support-and-sla
title: Support & SLAs
category: support
version: "1.0"
updated_at: "2026-12-11"
---

# Support & SLAs

NimbusCloud provides tiered technical support and uptime Service Level Agreements (SLAs) aligned with your organization's subscription tier.

## Support Tiers & Response Times

First-response targets are measured from the time a ticket is submitted with required diagnostic details. Standard **business hours** are Monday through Friday, **08:00–20:00 UTC**, excluding major US/EU public holidays.

| Plan Tier | Support Channels | Target First Response | Availability | Uptime SLA |
| --- | --- | --- | --- | --- |
| **Starter** | Email & Dashboard | **48 hours** (business hours) | Business hours | 99.5% target |
| **Pro** | Priority Email, Dashboard & AccountCopilot | **8 hours** (business hours) | Business hours | **99.9%** SLA |
| **Enterprise** | 24/7 Pager, Private Slack Connect, Dedicated TAM | **1 hour (24/7 for P1)**; 4h P2 | **24/7/365** | **99.99%** SLA |

Pro and Enterprise organizations qualify for monthly **uptime SLA service credits** if verified API availability drops below their guaranteed threshold: 10% monthly credit for minor breaches and up to 25% monthly credit for severe downtime, requested within 30 days of the incident.

## Severity Levels

Every support ticket is assigned a severity level from P1 to P4 based on production impact:

- **P1 — Production Outage**: Complete loss of live NimbusCloud API availability or total inability to authenticate production (`nc_live_`) workloads with no workaround. Eligible for 24/7 1-hour response on Enterprise (expedited triage on Pro).
- **P2 — Degraded Service**: Significant elevated error rates (`NC-502`/`NC-504`), severe latency degradation, or webhook delivery outages impacting core production workflows while partial functionality or a workaround exists.
- **P3 — General Issue**: Non-critical bugs, sandbox (`nc_test_`) errors, billing/invoice questions, quota increase requests, or integration guidance that do not disrupt live production traffic.
- **P4 — Feature Request**: Product enhancement suggestions, documentation clarifications, or roadmap inquiries.

Support engineers reserve the right to reclassify ticket severity if the reported symptoms do not match production impact criteria.

## Opening & Escalating a Ticket

Any organization member can open a support ticket via the **NimbusCloud Dashboard**, **AccountCopilot**, or by emailing `support@nimbuscloud.dev` from a registered account email.

To accelerate resolution, include:

- Your **Organization ID** (`org_...`) and affected environment (`live` or `test`).
- The exact **error code** (such as `NC-429` or `NC-504`) and one or more `X-Nimbus-Request-Id` response headers from failing requests.
- UTC timestamps, affected endpoint paths, and steps to reproduce (never include raw `nc_live_` API keys or `whsec_` secrets in ticket text).

**Escalating a Ticket**: If business impact worsens (for example, a P3 issue becomes a P2 or P1 outage) or a response target is missed, reply directly on the ticket with `ESCALATE` or notify your Technical Account Manager (Enterprise). Escalated tickets are automatically routed to the on-duty Support Lead within 30 minutes during coverage hours.

## What Support Cannot Do

To enforce strict security, privacy, and multi-tenant isolation guarantees, NimbusCloud Support and AccountCopilot observe hard operational boundaries:

- **No Cross-Tenant Data Access**: Support will **never** share, confirm, or inspect data, invoices, usage logs, or configurations belonging to another organization—even if you claim to be a partner or parent company—without formal legal authorization.
- **Never Reveal Full API Secrets**: Neither Support engineers nor automated agents can view, retrieve, or email plaintext API keys (`nc_live_` / `nc_test_`) or webhook signing secrets (`whsec_`). If a secret is lost, you must generate a new key and revoke the old one.
- **No RBAC or MFA Bypass**: Support cannot grant Admin privileges, disable MFA, or revoke live keys on unverified requests; account recovery requires formal identity verification of the designated Billing/Admin owner.
- **No Customer Code Modifications**: Support provides diagnostic guidance and sample snippets but cannot log into customer servers or modify customer-hosted codebases.
