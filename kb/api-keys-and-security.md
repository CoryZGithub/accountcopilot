---
doc_id: api-keys-and-security
title: API Keys & Security
category: security
version: "1.0"
updated_at: "2026-12-11"
---

# API Keys & Security

NimbusCloud authenticates all programmatic API requests using scoped Bearer API keys. Follow these key lifecycle, rotation, and encryption practices to protect your organization's workloads.

## Key Format & Scopes

Every NimbusCloud API key uses a clear environment prefix so automated secret scanners and developers can immediately distinguish production credentials from test credentials:

- **`nc_live_`**: Production keys authorized to access live organizational data and billable API quotas.
- **`nc_test_`**: Sandbox keys restricted exclusively to isolated test data; they cannot access production resources or incur overage charges.

Keys follow the principle of least privilege and must be assigned one or more granular **scopes** at creation:

- `read`: Read-only access to core API resources, telemetry, and usage metrics.
- `write`: Create, update, and delete core API resources (implies `read` on those resources).
- `webhooks`: Create, inspect, test, pause, and resume webhook endpoints and view delivery logs.
- `billing`: Programmatic read access to invoices, subscription state, and usage summaries.

**One-Time Secret Visibility**: The full API key string is displayed **exactly once** immediately upon creation. NimbusCloud never stores plaintext keys; afterward, only the key ID, prefix, and final 4 characters (for example, `nc_live_••••••••a9f2`) remain visible in the dashboard and API. Organizations may hold up to 10 active keys on Starter, 50 on Pro, and 250 on Enterprise.

## Zero-Downtime Key Rotation

NimbusCloud recommends rotating all production `nc_live_` API keys every **90 days** and immediately whenever a team member with secret access departs. Because organizations can run multiple active keys concurrently, rotation requires zero service downtime:

1. **Create a Replacement Key**: As an Admin, generate a new key with the identical environment prefix (`nc_live_`) and scopes, naming it with a date tag (e.g., `prod-backend-2026-12`).
2. **Deploy to Secrets Manager**: Store the new key in your secrets manager (AWS Secrets Manager, HashiCorp Vault, or GCP Secret Manager) and roll out application instances.
3. **Verify Traffic Cutover**: Check **Settings → API Keys** to confirm the new key's `last_used_at` timestamp is updating and the old key's request count has dropped to zero over an overlap window (typically 1–24 hours).
4. **Revoke the Retired Key**: Permanently revoke the old key once no live traffic depends on it.

Never share a single wildcard key across multiple microservices; issue distinct keys per service so any rotation or revocation remains tightly scoped.

## Revoking a Compromised Key

If an API key is accidentally committed to a public repository, exposed in client-side code, or suspected of unauthorized use, revoke it immediately:

- **Immediate Global Invalidation**: Revoking a key invalidates it across all NimbusCloud edge PoPs in **under 5 seconds**. All subsequent requests using the revoked key fail with HTTP `401` (`NC-401`).
- **Explicit Confirmation Required**: Because revocation is permanent and cannot be undone, both the NimbusCloud dashboard and AccountCopilot require explicit confirmation of the exact Key ID and name before executing revocation.
- **Audit Logging**: Every key creation and revocation is recorded in the immutable organization audit log with the acting user ID, source IP, timestamp, key ID, and reason, and emits an `api_key.revoked` webhook event.
- **Post-Incident Check**: After revoking a compromised key, inspect recent audit logs and API usage spikes for anomalies, then provision a fresh key with minimal scopes.

## Encryption & Access Controls

NimbusCloud protects API credentials and customer traffic through layered transport, storage, and access controls:

- **Encryption in Transit & at Rest**: All API and webhook traffic requires **TLS 1.2 or TLS 1.3** (plain HTTP is rejected). Stored data is encrypted at rest with **AES-256-GCM**, and API keys are stored strictly as **salted SHA-256 hashes** so neither NimbusCloud engineers nor Support can ever recover a plaintext secret.
- **IP Allowlisting (Pro & Enterprise)**: Restrict `nc_live_` key usage to approved CIDR blocks. Requests originating from unlisted IPs receive HTTP `403` (`NC-403`).
- **Account Security**: Two-factor authentication (TOTP or WebAuthn) is supported on all plans and can be enforced organization-wide by Admins. Enterprise plans additionally support SAML 2.0 Single Sign-On (Okta, Entra ID, Google Workspace) and automated SCIM deprovisioning.
