"""Deterministic multi-tenant seed data for the NimbusCloud SaaS demo."""

from __future__ import annotations

import json

from sqlalchemy.orm import Session

from app.db.models import ApiKey, Invoice, Organization, SupportTicket, User, Webhook

# Context for the fictional accounts, shared by account views and support answers.
SERVICE_DESCRIPTIONS = {
    "org_meridian": "Meridian sends customer activity to NimbusCloud in batches. "
    "NimbusCloud processes those events and stores the results for analytics reports.",
    "org_acme": "Acme sends sensor readings from its robots to NimbusCloud. "
    "NimbusCloud processes and stores the readings for fleet monitoring.",
    "org_northstar": "Northstar’s web app sends gameplay events to NimbusCloud. "
    "NimbusCloud stores those events and processes them for player activity reports.",
}

KEY_PURPOSES = {
    "key_mer_ci": "Runs automated checks against test data before a release.",
    "key_mer_prod": "Uploads batches of customer activity for processing.",
    "key_mer_legacy": "Runs the older reporting system that summarizes customer activity.",
    "key_acme_fleet": "Sends sensor readings from robots to the fleet monitoring system.",
    "key_ns_app": "Records gameplay events and retrieves player activity reports.",
}


def seed_demo_data(session: Session) -> None:
    """Idempotently populate 3 realistic multi-tenant NimbusCloud organizations."""
    if session.query(Organization).count() > 0:
        return

    orgs = [
        Organization(
            org_id="org_meridian",
            name="Meridian Analytics",
            plan_tier="Pro",
            status="active",
            seat_limit=25,
            seats_used=19,
            billing_email="billing@meridian.io",
            region="us-east",
            renewal_date="2027-01-01",
            api_calls_used=1_185_000,
            api_calls_limit=1_000_000,
            storage_gb_used=142.6,
            storage_gb_limit=250.0,
        ),
        Organization(
            org_id="org_acme",
            name="Acme Robotics",
            plan_tier="Enterprise",
            status="active",
            seat_limit=150,
            seats_used=82,
            billing_email="ap@acmerobotics.eu",
            region="eu-central",
            renewal_date="2027-06-01",
            api_calls_used=4_210_000,
            api_calls_limit=10_000_000,
            storage_gb_used=812.0,
            storage_gb_limit=2000.0,
        ),
        Organization(
            org_id="org_northstar",
            name="Northstar Indie Studio",
            plan_tier="Starter",
            status="past_due",
            seat_limit=5,
            seats_used=3,
            billing_email="finance@northstar.dev",
            region="us-east",
            renewal_date="2026-12-20",
            api_calls_used=84_200,
            api_calls_limit=100_000,
            storage_gb_used=11.4,
            storage_gb_limit=25.0,
        ),
    ]
    session.add_all(orgs)

    users = [
        User(
            user_id="usr_elena",
            org_id="org_meridian",
            name="Elena Vance",
            email="elena@meridian.io",
            role="admin",
            demo_summary="Pro plan admin • API overage on Dec invoice + auto-paused webhook",
        ),
        User(
            user_id="usr_marcus",
            org_id="org_acme",
            name="Marcus Chen",
            email="marcus@acmerobotics.eu",
            role="admin",
            demo_summary="Enterprise admin • EU-Central residency • $2,400/mo contract",
        ),
        User(
            user_id="usr_priya",
            org_id="org_northstar",
            name="Priya Patel",
            email="priya@northstar.dev",
            role="billing",
            demo_summary="Starter billing role (non-admin) • Past-due invoice • Tests RBAC",
        ),
    ]
    session.add_all(users)

    invoices = [
        # Meridian Analytics (Pro $299 base + 185k overage @ $0.40/1k = $74 overage -> $373 total)
        Invoice(
            invoice_id="INV-2026-1201",
            org_id="org_meridian",
            period="2026-11-01 to 2026-11-30",
            amount_cents=37300,
            base_amount_cents=29900,
            overage_amount_cents=7400,
            overage_requests=185_000,
            status="open",
            issued_at="2026-12-01",
            due_at="2026-12-15",
            notes="Pro base ($299.00) + 185,000 API overage requests at $0.40/1k ($74.00).",
        ),
        Invoice(
            invoice_id="INV-2026-1101",
            org_id="org_meridian",
            period="2026-10-01 to 2026-10-31",
            amount_cents=29900,
            base_amount_cents=29900,
            overage_amount_cents=0,
            overage_requests=0,
            status="paid",
            issued_at="2026-11-01",
            due_at="2026-11-15",
            notes="Pro monthly subscription — within 1M API call quota.",
        ),
        Invoice(
            invoice_id="INV-2026-1001",
            org_id="org_meridian",
            period="2026-09-01 to 2026-09-30",
            amount_cents=29900,
            base_amount_cents=29900,
            overage_amount_cents=0,
            overage_requests=0,
            status="paid",
            issued_at="2026-10-01",
            due_at="2026-10-15",
            notes="Pro monthly subscription.",
        ),
        # Acme Robotics (Enterprise)
        Invoice(
            invoice_id="INV-2026-1299",
            org_id="org_acme",
            period="2026-11-01 to 2026-11-30",
            amount_cents=240000,
            base_amount_cents=240000,
            overage_amount_cents=0,
            overage_requests=0,
            status="paid",
            issued_at="2026-12-01",
            due_at="2026-12-31",
            notes="Enterprise contract (EU-Central residency + 10M API quota).",
        ),
        Invoice(
            invoice_id="INV-2026-1199",
            org_id="org_acme",
            period="2026-10-01 to 2026-10-31",
            amount_cents=240000,
            base_amount_cents=240000,
            overage_amount_cents=0,
            overage_requests=0,
            status="paid",
            issued_at="2026-11-01",
            due_at="2026-11-30",
            notes="Enterprise contract.",
        ),
        # Northstar Indie Studio (Starter — past_due)
        Invoice(
            invoice_id="INV-2026-1155",
            org_id="org_northstar",
            period="2026-11-01 to 2026-11-30",
            amount_cents=4900,
            base_amount_cents=4900,
            overage_amount_cents=0,
            overage_requests=0,
            status="past_due",
            issued_at="2026-11-20",
            due_at="2026-12-04",
            notes="Card declined (insufficient funds). Payment retry #2 scheduled.",
        ),
        Invoice(
            invoice_id="INV-2026-1055",
            org_id="org_northstar",
            period="2026-10-01 to 2026-10-31",
            amount_cents=4900,
            base_amount_cents=4900,
            overage_amount_cents=0,
            overage_requests=0,
            status="paid",
            issued_at="2026-10-20",
            due_at="2026-11-03",
            notes="Starter monthly subscription.",
        ),
    ]
    session.add_all(invoices)

    api_keys = [
        ApiKey(
            key_id="key_mer_prod",
            org_id="org_meridian",
            name="Production Ingestion",
            key_prefix="nc_live_9a4e...",
            scopes_json=json.dumps(["read", "write", "webhooks"]),
            status="active",
            created_at="2026-04-12",
            last_used_at="2026-12-11T05:12:00Z",
        ),
        ApiKey(
            key_id="key_mer_legacy",
            org_id="org_meridian",
            name="Legacy Analytics Worker",
            key_prefix="nc_live_3c1b...",
            scopes_json=json.dumps(["read", "write"]),
            status="active",
            created_at="2025-09-02",
            last_used_at="2026-12-10T22:45:00Z",
        ),
        ApiKey(
            key_id="key_mer_ci",
            org_id="org_meridian",
            name="Staging CI Runner",
            key_prefix="nc_test_5d8f...",
            scopes_json=json.dumps(["read"]),
            status="active",
            created_at="2026-08-19",
            last_used_at="2026-12-11T03:00:00Z",
        ),
        ApiKey(
            key_id="key_acme_fleet",
            org_id="org_acme",
            name="EU Fleet Telemetry",
            key_prefix="nc_live_8b2c...",
            scopes_json=json.dumps(["read", "write", "webhooks"]),
            status="active",
            created_at="2026-01-15",
            last_used_at="2026-12-11T06:30:00Z",
        ),
        ApiKey(
            key_id="key_ns_app",
            org_id="org_northstar",
            name="Web App Default",
            key_prefix="nc_live_1f7d...",
            scopes_json=json.dumps(["read", "write"]),
            status="active",
            created_at="2026-07-04",
            last_used_at="2026-12-10T18:10:00Z",
        ),
    ]
    session.add_all(api_keys)

    webhooks = [
        Webhook(
            webhook_id="wh_mer_events",
            org_id="org_meridian",
            url="https://hooks.meridian.io/nimbus-events",
            events_json=json.dumps(["usage.threshold", "job.completed", "job.failed"]),
            status="auto_paused",
            failure_count=10,
            last_status_code=504,
            last_delivery_at="2026-12-10T23:18:00Z",
        ),
        Webhook(
            webhook_id="wh_mer_billing",
            org_id="org_meridian",
            url="https://hooks.meridian.io/billing",
            events_json=json.dumps(["invoice.issued", "invoice.paid"]),
            status="active",
            failure_count=0,
            last_status_code=200,
            last_delivery_at="2026-12-01T08:00:00Z",
        ),
        Webhook(
            webhook_id="wh_acme_audit",
            org_id="org_acme",
            url="https://sec.acmerobotics.eu/nimbus-audit",
            events_json=json.dumps(["api_key.revoked", "invoice.issued"]),
            status="active",
            failure_count=0,
            last_status_code=200,
            last_delivery_at="2026-12-11T04:05:00Z",
        ),
        Webhook(
            webhook_id="wh_ns_main",
            org_id="org_northstar",
            url="https://api.northstar.dev/webhooks/nimbus",
            events_json=json.dumps(["invoice.payment_failed"]),
            status="active",
            failure_count=0,
            last_status_code=200,
            last_delivery_at="2026-12-05T14:22:00Z",
        ),
    ]
    session.add_all(webhooks)

    tickets = [
        SupportTicket(
            ticket_id="TKT-4012",
            org_id="org_meridian",
            created_by_user_id="usr_elena",
            subject="Missing notifications after large data uploads",
            description="Our dashboard sometimes misses alerts when a processing job finishes. "
            "During large uploads, the nimbus-events webhook reports a gateway timeout (HTTP 504).",
            category="integrations",
            priority="P2",
            status="in_progress",
            created_at="2026-12-10T16:40:00Z",
            updated_at="2026-12-10T21:15:00Z",
        ),
        SupportTicket(
            ticket_id="TKT-5088",
            org_id="org_acme",
            created_by_user_id="usr_marcus",
            subject="Fixed IP addresses for our Frankfurt network",
            description="Our firewall only accepts traffic from approved addresses. "
            "Can we get a fixed set of addresses for NimbusCloud traffic in the EU region?",
            category="compliance",
            priority="P3",
            status="open",
            created_at="2026-12-08T09:10:00Z",
            updated_at="2026-12-09T11:30:00Z",
        ),
        SupportTicket(
            ticket_id="TKT-3901",
            org_id="org_northstar",
            created_by_user_id="usr_priya",
            subject="Update corporate card for November invoice",
            description="Our November payment failed. We need help changing the card "
            "and retrying the payment before the grace period ends.",
            category="billing",
            priority="P2",
            status="open",
            created_at="2026-12-06T12:00:00Z",
            updated_at="2026-12-06T12:00:00Z",
        ),
    ]
    session.add_all(tickets)

    session.commit()
