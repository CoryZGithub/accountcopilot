---
doc_id: compliance-and-data-residency
title: Compliance & Data Residency
category: compliance
version: "1.0"
updated_at: "2026-12-11"
---

# Compliance & Data Residency

NimbusCloud is architected from the ground up for regulated B2B workloads, providing strict tenant isolation, regional data residency controls, independent security attestations, and immutable audit trails.

## Multi-Tenant Data Isolation

Every customer organization is assigned an immutable `org_id` that enforces strict logical data isolation across all API gateways, databases, caches, webhook queues, and AI support workflows:

- **Row-Level & Tenant-Scoped Isolation**: Every database query, storage object prefix, and search index filter is cryptographically bound to the authenticated session's `org_id`, preventing cross-tenant reads or writes even in the event of an application-layer query bug.
- **Isolated Encryption Contexts**: Sensitive customer payloads and secrets are encrypted at rest using AES-256-GCM with per-tenant key derivation contexts managed in FIPS 140-2 Level 3 hardware security modules (HSMs).
- **Support & Copilot Boundaries**: AccountCopilot and internal support tools strictly scope retrieval and live tool calls to the authenticated caller's `org_id`. No customer's API payloads, tickets, or usage telemetry are ever used to train shared foundation models.
- **Enterprise Single-Tenant Option**: Enterprise plans can additionally provision dedicated single-tenant VPC compute and isolated database clusters.

## Data Residency Regions

NimbusCloud operates two primary sovereign-aligned cloud regions:

- **US-East (`us-east-1`)** — Northern Virginia, United States (default region for Starter and Pro organizations).
- **EU-Central (`eu-central-1`)** — Frankfurt, Germany (designed for European Economic Area data residency requirements).

**Enterprise Regional Pinning**: Enterprise customers may pin their organization to either **US-East** or **EU-Central** at provisioning time. When regional pinning is enabled, all primary API processing, transactional databases, webhook payloads, audit logs, and encrypted backups remain strictly within the designated geographic region and never cross regional boundaries.

Starter and Pro organizations default to `us-east-1`. Migrating an existing organization between `us-east-1` and `eu-central-1` requires an Enterprise agreement and a scheduled maintenance window coordinated with your Technical Account Manager.

## SOC 2 Type II & GDPR

NimbusCloud maintains continuous independent security audits and global privacy compliance frameworks:

- **SOC 2 Type II**: Audited annually by an independent AICPA-accredited CPA firm covering the Security, Availability, and Confidentiality Trust Services Criteria. Current SOC 2 Type II reports, penetration test summaries, and architecture diagrams are available through the NimbusCloud Trust Center under NDA for Pro and Enterprise customers.
- **GDPR Compliance**: NimbusCloud acts as a Data Processor for customer-submitted data and provides a pre-signed **Data Processing Addendum (DPA)** incorporating EU Standard Contractual Clauses (SCCs) and the UK International Data Transfer Addendum.
- **Data Subject Rights**: Verified GDPR access, export, and erasure requests submitted via `privacy@nimbuscloud.dev` or your Admin console are fulfilled within **30 calendar days** (and typically within 7 business days).
- **Subprocessors**: A live subprocessor registry is published on our Trust Center with 30-day advance email notice before onboarding any new material subprocessor.

## Audit Logging & Retention

NimbusCloud automatically records an immutable, tamper-evident audit trail of security-sensitive and administrative actions across your organization.

**Logged Events**: User logins and SSO events, role changes, API key creation and revocation, IP allowlist edits, webhook endpoint creation/pausing/resumption, plan changes, and billing configuration updates. Each log entry captures the UTC timestamp, actor user ID (or API key ID), source IP address, target resource ID, and action outcome.

**Retention Windows by Tier**:

- **Starter**: **30 days** searchable in the dashboard.
- **Pro**: **90 days** searchable in the dashboard, with on-demand JSON and CSV exports.
- **Enterprise**: **365 days** hot retention in the dashboard, plus real-time **SIEM log streaming** (Datadog, Splunk, AWS S3, or Snowflake) and custom cold-archive retention extensions up to 7 years.
