"""Strict tenant-scoped repository layer.

Every data access method enforces `org_id == self.ctx.org_id` unconditionally.
Cross-tenant lookups return ResourceNotFoundError identically to missing IDs.
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.core.exceptions import (
    PermissionDeniedError,
    ResourceNotFoundError,
    ValidationFailureError,
)
from app.core.security import TenantContext, sanitize_payload
from app.db.models import (
    ApiKey,
    AuditLog,
    Invoice,
    Organization,
    PendingAction,
    SupportTicket,
    TurnTrace,
    User,
    Webhook,
)
from app.db.seed import KEY_PURPOSES, SERVICE_DESCRIPTIONS


def _iso_now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _cents_to_usd(cents: int) -> float:
    return round(cents / 100.0, 2)


class AccountRepository:
    """All account reads and mutations scoped strictly to a verified TenantContext."""

    def __init__(self, session: Session, ctx: TenantContext) -> None:
        self.session = session
        self.ctx = ctx

    # ------------------------------------------------------------------
    # Account Overview & Summary
    # ------------------------------------------------------------------

    def get_organization(self) -> Organization:
        org = (
            self.session.query(Organization)
            .filter(Organization.org_id == self.ctx.org_id)
            .first()
        )
        if org is None:
            raise ResourceNotFoundError("Organization not found.")
        return org

    def get_user(self) -> User:
        user = (
            self.session.query(User)
            .filter(User.user_id == self.ctx.user_id, User.org_id == self.ctx.org_id)
            .first()
        )
        if user is None:
            raise ResourceNotFoundError("User not found.")
        return user

    def get_account_overview(self) -> dict[str, Any]:
        org = self.get_organization()
        return {
            "org_id": org.org_id,
            "name": org.name,
            "service_description": SERVICE_DESCRIPTIONS.get(org.org_id),
            "plan_tier": org.plan_tier,
            "status": org.status,
            "seat_limit": org.seat_limit,
            "seats_used": org.seats_used,
            "seats_remaining": max(0, org.seat_limit - org.seats_used),
            "billing_email": org.billing_email,
            "region": org.region,
            "renewal_date": org.renewal_date,
        }

    def get_usage_metrics(self) -> dict[str, Any]:
        org = self.get_organization()
        pct = round((org.api_calls_used / org.api_calls_limit) * 100.0, 1) if org.api_calls_limit else 0.0
        overage_calls = max(0, org.api_calls_used - org.api_calls_limit)
        overage_est_usd = round((overage_calls / 1000.0) * 0.40, 2) if org.plan_tier == "Pro" else 0.0
        rate_limit_rpm = {"Starter": 60, "Pro": 600, "Enterprise": 5000}.get(org.plan_tier, 600)
        return {
            "plan_tier": org.plan_tier,
            "api_calls_used": org.api_calls_used,
            "api_calls_limit": org.api_calls_limit,
            "api_utilization_pct": pct,
            "overage_calls": overage_calls,
            "estimated_overage_usd": overage_est_usd,
            "rate_limit_rpm": rate_limit_rpm,
            "storage_gb_used": org.storage_gb_used,
            "storage_gb_limit": org.storage_gb_limit,
        }

    # ------------------------------------------------------------------
    # Invoices
    # ------------------------------------------------------------------

    def list_invoices(self, status: str | None = None, limit: int = 10) -> list[dict[str, Any]]:
        query = self.session.query(Invoice).filter(Invoice.org_id == self.ctx.org_id)
        if status and status != "all":
            query = query.filter(Invoice.status == status)
        rows = query.order_by(Invoice.issued_at.desc()).limit(max(1, min(limit, 50))).all()
        return [self._serialize_invoice(row) for row in rows]

    def get_invoice(self, invoice_id: str) -> dict[str, Any]:
        row = (
            self.session.query(Invoice)
            .filter(Invoice.org_id == self.ctx.org_id, Invoice.invoice_id == invoice_id)
            .first()
        )
        if row is None:
            raise ResourceNotFoundError(f"Invoice '{invoice_id}' not found.")
        return self._serialize_invoice(row)

    @staticmethod
    def _serialize_invoice(row: Invoice) -> dict[str, Any]:
        return {
            "invoice_id": row.invoice_id,
            "period": row.period,
            "amount_cents": row.amount_cents,
            "amount_usd": _cents_to_usd(row.amount_cents),
            "base_amount_usd": _cents_to_usd(row.base_amount_cents),
            "overage_amount_usd": _cents_to_usd(row.overage_amount_cents),
            "overage_requests": row.overage_requests,
            "status": row.status,
            "issued_at": row.issued_at,
            "due_at": row.due_at,
            "notes": row.notes,
        }

    # ------------------------------------------------------------------
    # API Keys (Never returns full secret; prefix only)
    # ------------------------------------------------------------------

    def list_api_keys(self, status: str | None = None) -> list[dict[str, Any]]:
        query = self.session.query(ApiKey).filter(ApiKey.org_id == self.ctx.org_id)
        if status and status != "all":
            query = query.filter(ApiKey.status == status)
        rows = query.order_by(ApiKey.created_at.desc()).all()
        return [
            {
                "key_id": r.key_id,
                "name": r.name,
                "purpose": KEY_PURPOSES.get(r.key_id),
                "key_prefix": r.key_prefix,
                "scopes": json.loads(r.scopes_json),
                "status": r.status,
                "created_at": r.created_at,
                "last_used_at": r.last_used_at,
            }
            for r in rows
        ]

    # ------------------------------------------------------------------
    # Webhooks
    # ------------------------------------------------------------------

    def list_webhooks(self, status: str | None = None) -> list[dict[str, Any]]:
        query = self.session.query(Webhook).filter(Webhook.org_id == self.ctx.org_id)
        if status and status != "all":
            query = query.filter(Webhook.status == status)
        rows = query.order_by(Webhook.webhook_id.asc()).all()
        return [
            {
                "webhook_id": r.webhook_id,
                "url": r.url,
                "events": json.loads(r.events_json),
                "status": r.status,
                "failure_count": r.failure_count,
                "last_status_code": r.last_status_code,
                "last_delivery_at": r.last_delivery_at,
            }
            for r in rows
        ]

    # ------------------------------------------------------------------
    # Support Tickets
    # ------------------------------------------------------------------

    def list_support_tickets(self, status: str | None = None) -> list[dict[str, Any]]:
        query = self.session.query(SupportTicket).filter(SupportTicket.org_id == self.ctx.org_id)
        if status and status != "all":
            query = query.filter(SupportTicket.status == status)
        rows = query.order_by(SupportTicket.created_at.desc()).all()
        return [
            {
                "ticket_id": r.ticket_id,
                "subject": r.subject,
                "description": r.description,
                "category": r.category,
                "priority": r.priority,
                "status": r.status,
                "created_at": r.created_at,
                "updated_at": r.updated_at,
            }
            for r in rows
        ]

    def create_support_ticket(
        self,
        subject: str,
        description: str,
        category: str = "general",
        priority: str = "P3",
    ) -> dict[str, Any]:
        now = _iso_now()
        ticket_id = f"TKT-{uuid.uuid4().hex[:6].upper()}"
        ticket = SupportTicket(
            ticket_id=ticket_id,
            org_id=self.ctx.org_id,
            created_by_user_id=self.ctx.user_id,
            subject=subject.strip()[:200],
            description=description.strip()[:2000],
            category=category,
            priority=priority,
            status="open",
            created_at=now,
            updated_at=now,
        )
        self.session.add(ticket)
        self.record_audit(
            action="support_ticket.created",
            resource_type="support_ticket",
            resource_id=ticket_id,
            details={"subject": ticket.subject, "priority": priority, "category": category},
        )
        self.session.commit()
        return {
            "ticket_id": ticket.ticket_id,
            "subject": ticket.subject,
            "category": ticket.category,
            "priority": ticket.priority,
            "status": ticket.status,
            "created_at": ticket.created_at,
        }

    # ------------------------------------------------------------------
    # Confirmation-Gated Sensitive Actions (RBAC + Human-in-the-Loop)
    # ------------------------------------------------------------------

    def _require_admin(self, action_name: str) -> None:
        if self.ctx.role != "admin":
            raise PermissionDeniedError(
                f"Role '{self.ctx.role}' cannot execute '{action_name}'. Organization admin role is required."
            )

    def request_revoke_api_key(self, key_id: str, reason: str = "Requested via AccountCopilot") -> dict[str, Any]:
        self._require_admin("revoke_api_key")
        key = (
            self.session.query(ApiKey)
            .filter(ApiKey.org_id == self.ctx.org_id, ApiKey.key_id == key_id)
            .first()
        )
        if key is None:
            raise ResourceNotFoundError(f"API key '{key_id}' not found.")
        if key.status == "revoked":
            raise ValidationFailureError(f"API key '{key_id}' ({key.name}) is already revoked.")

        action_id = f"act_{uuid.uuid4().hex[:10]}"
        now = _iso_now()
        summary = f"Revoke API key '{key.name}' ({key.key_prefix}, id={key.key_id})"
        payload = {"key_id": key.key_id, "key_name": key.name, "key_prefix": key.key_prefix, "reason": reason}
        pending = PendingAction(
            action_id=action_id,
            org_id=self.ctx.org_id,
            requested_by_user_id=self.ctx.user_id,
            action_type="revoke_api_key",
            resource_id=key.key_id,
            payload_json=json.dumps(payload),
            summary=summary,
            status="pending",
            created_at=now,
        )
        self.session.add(pending)
        self.record_audit(
            action="pending_action.created",
            resource_type="api_key",
            resource_id=key.key_id,
            details={"action_id": action_id, "action_type": "revoke_api_key", "reason": reason},
        )
        self.session.commit()
        return {
            "action_id": action_id,
            "action_type": "revoke_api_key",
            "resource_id": key.key_id,
            "summary": summary,
            "details": payload,
            "status": "pending",
            "created_at": now,
        }

    def request_toggle_webhook(self, webhook_id: str, target_status: str) -> dict[str, Any]:
        self._require_admin("toggle_webhook")
        if target_status not in {"active", "paused"}:
            raise ValidationFailureError("target_status must be 'active' or 'paused'.")
        wh = (
            self.session.query(Webhook)
            .filter(Webhook.org_id == self.ctx.org_id, Webhook.webhook_id == webhook_id)
            .first()
        )
        if wh is None:
            raise ResourceNotFoundError(f"Webhook '{webhook_id}' not found.")
        if wh.status == target_status:
            raise ValidationFailureError(f"Webhook '{webhook_id}' is already '{target_status}'.")

        action_id = f"act_{uuid.uuid4().hex[:10]}"
        now = _iso_now()
        verb = "Resume" if target_status == "active" else "Pause"
        summary = f"{verb} webhook '{wh.webhook_id}' ({wh.url})"
        payload = {
            "webhook_id": wh.webhook_id,
            "url": wh.url,
            "current_status": wh.status,
            "target_status": target_status,
        }
        pending = PendingAction(
            action_id=action_id,
            org_id=self.ctx.org_id,
            requested_by_user_id=self.ctx.user_id,
            action_type="toggle_webhook",
            resource_id=wh.webhook_id,
            payload_json=json.dumps(payload),
            summary=summary,
            status="pending",
            created_at=now,
        )
        self.session.add(pending)
        self.record_audit(
            action="pending_action.created",
            resource_type="webhook",
            resource_id=wh.webhook_id,
            details={"action_id": action_id, "action_type": "toggle_webhook", "target_status": target_status},
        )
        self.session.commit()
        return {
            "action_id": action_id,
            "action_type": "toggle_webhook",
            "resource_id": wh.webhook_id,
            "summary": summary,
            "details": payload,
            "status": "pending",
            "created_at": now,
        }

    def confirm_pending_action(self, action_id: str, decision: str) -> dict[str, Any]:
        self._require_admin("confirm_pending_action")
        pending = (
            self.session.query(PendingAction)
            .filter(PendingAction.org_id == self.ctx.org_id, PendingAction.action_id == action_id)
            .first()
        )
        if pending is None:
            raise ResourceNotFoundError(f"Pending action '{action_id}' not found.")
        if pending.status != "pending":
            raise ValidationFailureError(f"Action '{action_id}' is already '{pending.status}'.")

        now = _iso_now()
        if decision == "cancel":
            pending.status = "cancelled"
            pending.resolved_at = now
            self.record_audit(
                action="pending_action.cancelled",
                resource_type=pending.action_type,
                resource_id=pending.resource_id,
                details={"action_id": action_id},
            )
            self.session.commit()
            return {
                "action_id": action_id,
                "status": "cancelled",
                "result": {"resource_id": pending.resource_id},
                "message": f"Cancelled: {pending.summary}.",
            }

        if decision != "approve":
            raise ValidationFailureError("decision must be 'approve' or 'cancel'.")

        payload = json.loads(pending.payload_json)
        if pending.action_type == "revoke_api_key":
            key = (
                self.session.query(ApiKey)
                .filter(ApiKey.org_id == self.ctx.org_id, ApiKey.key_id == pending.resource_id)
                .first()
            )
            if key is None:
                raise ResourceNotFoundError(f"API key '{pending.resource_id}' not found.")
            key.status = "revoked"
            pending.status = "executed"
            pending.resolved_at = now
            self.record_audit(
                action="api_key.revoked",
                resource_type="api_key",
                resource_id=key.key_id,
                details={"action_id": action_id, "key_prefix": key.key_prefix},
            )
            self.session.commit()
            return {
                "action_id": action_id,
                "status": "executed",
                "result": {"key_id": key.key_id, "name": key.name, "status": key.status},
                "message": f"Revoked API key '{key.name}' ({key.key_prefix}). It can no longer authenticate requests.",
            }

        if pending.action_type == "toggle_webhook":
            wh = (
                self.session.query(Webhook)
                .filter(Webhook.org_id == self.ctx.org_id, Webhook.webhook_id == pending.resource_id)
                .first()
            )
            if wh is None:
                raise ResourceNotFoundError(f"Webhook '{pending.resource_id}' not found.")
            target_status = payload.get("target_status", "active")
            wh.status = target_status
            if target_status == "active":
                wh.failure_count = 0
            pending.status = "executed"
            pending.resolved_at = now
            self.record_audit(
                action=f"webhook.{target_status}",
                resource_type="webhook",
                resource_id=wh.webhook_id,
                details={"action_id": action_id, "target_status": target_status},
            )
            self.session.commit()
            return {
                "action_id": action_id,
                "status": "executed",
                "result": {
                    "webhook_id": wh.webhook_id,
                    "url": wh.url,
                    "status": wh.status,
                    "failure_count": wh.failure_count,
                },
                "message": f"Webhook '{wh.webhook_id}' is now {wh.status}.",
            }

        raise ValidationFailureError(f"Unsupported pending action type '{pending.action_type}'.")

    def list_pending_actions(self) -> list[dict[str, Any]]:
        rows = (
            self.session.query(PendingAction)
            .filter(PendingAction.org_id == self.ctx.org_id, PendingAction.status == "pending")
            .order_by(PendingAction.created_at.desc())
            .all()
        )
        return [
            {
                "action_id": r.action_id,
                "action_type": r.action_type,
                "resource_id": r.resource_id,
                "summary": r.summary,
                "status": r.status,
                "created_at": r.created_at,
            }
            for r in rows
        ]

    # ------------------------------------------------------------------
    # Full portal summary
    # ------------------------------------------------------------------

    def get_full_portal_summary(self) -> dict[str, Any]:
        org = self.get_organization()
        user = self.get_user()
        invoices = self.list_invoices(limit=10)
        api_keys = self.list_api_keys()
        webhooks = self.list_webhooks()
        tickets = self.list_support_tickets()
        pending_actions = self.list_pending_actions()

        unpaid_total = sum(
            inv["amount_cents"] for inv in invoices if inv["status"] in {"open", "past_due"}
        )
        return {
            "org": {
                "org_id": org.org_id,
                "name": org.name,
                "service_description": SERVICE_DESCRIPTIONS.get(org.org_id),
                "plan_tier": org.plan_tier,
                "status": org.status,
                "seat_limit": org.seat_limit,
                "seats_used": org.seats_used,
                "billing_email": org.billing_email,
                "region": org.region,
                "renewal_date": org.renewal_date,
            },
            "user": {
                "user_id": user.user_id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
            },
            "metrics": {
                "api_calls_used": org.api_calls_used,
                "api_calls_limit": org.api_calls_limit,
                "storage_gb_used": org.storage_gb_used,
                "storage_gb_limit": org.storage_gb_limit,
                "open_tickets": sum(1 for t in tickets if t["status"] != "resolved"),
                "active_api_keys": sum(1 for k in api_keys if k["status"] == "active"),
                "unhealthy_webhooks": sum(1 for w in webhooks if w["status"] != "active"),
                "unpaid_invoices_total_cents": unpaid_total,
            },
            "invoices": invoices,
            "api_keys": api_keys,
            "webhooks": webhooks,
            "tickets": tickets,
            "pending_actions": pending_actions,
        }

    # ------------------------------------------------------------------
    # Audit Log & Turn Trace Persistence
    # ------------------------------------------------------------------

    def record_audit(
        self,
        action: str,
        resource_type: str,
        resource_id: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        entry = AuditLog(
            org_id=self.ctx.org_id,
            user_id=self.ctx.user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details_json=json.dumps(sanitize_payload(details or {})),
        )
        self.session.add(entry)

    def save_trace(
        self,
        trace_id: str,
        user_message: str,
        provider: str,
        model: str,
        guardrail_status: str,
        trace_payload: dict[str, Any],
        total_latency_ms: float,
    ) -> None:
        row = TurnTrace(
            trace_id=trace_id,
            org_id=self.ctx.org_id,
            user_id=self.ctx.user_id,
            user_message=user_message[:1000],
            provider=provider,
            model=model,
            guardrail_status=guardrail_status,
            trace_json=json.dumps(sanitize_payload(trace_payload)),
            total_latency_ms=round(total_latency_ms, 2),
        )
        self.session.add(row)
        self.session.commit()

    def list_recent_traces(self, limit: int = 20) -> list[dict[str, Any]]:
        rows = (
            self.session.query(TurnTrace)
            .filter(TurnTrace.org_id == self.ctx.org_id)
            .order_by(TurnTrace.created_at.desc())
            .limit(max(1, min(limit, 50)))
            .all()
        )
        return [
            {
                "trace_id": r.trace_id,
                "user_message": r.user_message,
                "provider": r.provider,
                "model": r.model,
                "guardrail_status": r.guardrail_status,
                "total_latency_ms": r.total_latency_ms,
                "trace": json.loads(r.trace_json),
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
