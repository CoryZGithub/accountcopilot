"""Typed Pydantic v2 account tools enforced with server-side TenantContext.

SECURITY INVARIANT:
None of these tool input schemas accept `org_id`, `account_id`, or `user_id`.
All tenant scoping is injected exclusively via `AccountRepository(session, TenantContext)`.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.core.exceptions import (
    PermissionDeniedError,
    ResourceNotFoundError,
    ValidationFailureError,
)
from app.core.security import sanitize_payload
from app.db.repository import AccountRepository


class _StrictToolInput(BaseModel):
    """Forbids unexpected fields (including injected org_id/user_id attempts)."""

    model_config = ConfigDict(extra="forbid")


class EmptyToolInput(_StrictToolInput):
    pass


class ListInvoicesInput(_StrictToolInput):
    status: Literal["all", "paid", "open", "past_due"] = Field(
        default="all", description="Filter invoices by billing status."
    )
    limit: int = Field(default=6, ge=1, le=20, description="Maximum number of invoices to return.")


class GetInvoiceDetailInput(_StrictToolInput):
    invoice_id: str = Field(..., min_length=3, max_length=64, description="Invoice ID, e.g. INV-2026-1201.")


class ListApiKeysInput(_StrictToolInput):
    status: Literal["all", "active", "revoked"] = Field(
        default="all", description="Filter API keys by status."
    )


class ListWebhooksInput(_StrictToolInput):
    status: Literal["all", "active", "paused", "auto_paused"] = Field(
        default="all", description="Filter webhooks by delivery status."
    )


class ListSupportTicketsInput(_StrictToolInput):
    status: Literal["all", "open", "in_progress", "resolved"] = Field(
        default="all", description="Filter support tickets by status."
    )


class CreateSupportTicketInput(_StrictToolInput):
    subject: str = Field(..., min_length=4, max_length=200, description="Concise ticket subject.")
    description: str = Field(
        ..., min_length=10, max_length=2000, description="Detailed issue summary for support engineers."
    )
    category: Literal["billing", "usage", "security", "integrations", "compliance", "general"] = Field(
        default="general", description="Support routing category."
    )
    priority: Literal["P1", "P2", "P3", "P4"] = Field(
        default="P3", description="Incident severity: P1 critical outage through P4 low."
    )


class RevokeApiKeyInput(_StrictToolInput):
    key_id: str = Field(..., min_length=3, max_length=64, description="API key ID to revoke, e.g. key_mer_legacy.")
    reason: str = Field(
        default="Requested by account admin via AccountCopilot",
        max_length=240,
        description="Audit reason for revoking the key.",
    )


class ToggleWebhookInput(_StrictToolInput):
    webhook_id: str = Field(..., min_length=3, max_length=64, description="Webhook ID, e.g. wh_mer_events.")
    target_status: Literal["active", "paused"] = Field(
        ..., description="Desired webhook state: 'active' to resume or 'paused' to pause."
    )


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    input_model: type[BaseModel]
    mutating: bool = False
    requires_confirmation: bool = False


TOOL_SPECS: dict[str, ToolSpec] = {
    "get_account_overview": ToolSpec(
        name="get_account_overview",
        description="Get the authenticated organization's subscription plan tier, seat utilization, billing email, region, and renewal date.",
        input_model=EmptyToolInput,
    ),
    "get_usage_metrics": ToolSpec(
        name="get_usage_metrics",
        description="Get current-period API request usage, monthly quota limit, overage estimate, rate limit RPM, and storage consumption.",
        input_model=EmptyToolInput,
    ),
    "list_invoices": ToolSpec(
        name="list_invoices",
        description="List recent invoices for the authenticated organization, optionally filtered by status (paid, open, past_due).",
        input_model=ListInvoicesInput,
    ),
    "get_invoice_detail": ToolSpec(
        name="get_invoice_detail",
        description="Look up a single invoice by invoice_id within the authenticated organization.",
        input_model=GetInvoiceDetailInput,
    ),
    "list_api_keys": ToolSpec(
        name="list_api_keys",
        description="List the authenticated organization's API keys (IDs, names, masked prefixes, scopes, status, last used). Never returns full secrets.",
        input_model=ListApiKeysInput,
    ),
    "list_webhooks": ToolSpec(
        name="list_webhooks",
        description="List configured webhook endpoints, subscribed events, health status, consecutive failures, and last HTTP status code.",
        input_model=ListWebhooksInput,
    ),
    "list_support_tickets": ToolSpec(
        name="list_support_tickets",
        description="List support tickets for the authenticated organization.",
        input_model=ListSupportTicketsInput,
    ),
    "create_support_ticket": ToolSpec(
        name="create_support_ticket",
        description="Create a new support ticket for human follow-up or escalation within the authenticated organization.",
        input_model=CreateSupportTicketInput,
        mutating=True,
    ),
    "revoke_api_key": ToolSpec(
        name="revoke_api_key",
        description="Request revocation of an active API key. Requires admin role and explicit user confirmation before execution.",
        input_model=RevokeApiKeyInput,
        mutating=True,
        requires_confirmation=True,
    ),
    "toggle_webhook": ToolSpec(
        name="toggle_webhook",
        description="Request pausing or resuming a webhook endpoint. Requires admin role and explicit user confirmation before execution.",
        input_model=ToggleWebhookInput,
        mutating=True,
        requires_confirmation=True,
    ),
}


@dataclass
class ToolExecutionResult:
    tool_name: str
    status: Literal["ok", "error", "confirmation_required"]
    sanitized_args: dict[str, Any]
    sanitized_payload: dict[str, Any]
    latency_ms: float
    pending_action: dict[str, Any] | None = None


def get_openai_tool_definitions() -> list[dict[str, Any]]:
    """Export all allowed account tools in OpenAI function-calling schema format."""
    definitions: list[dict[str, Any]] = []
    for spec in TOOL_SPECS.values():
        schema = spec.input_model.model_json_schema()
        schema.pop("title", None)
        definitions.append(
            {
                "type": "function",
                "function": {
                    "name": spec.name,
                    "description": spec.description,
                    "parameters": schema,
                },
            }
        )
    return definitions


def execute_account_tool(
    tool_name: str,
    raw_args: dict[str, Any] | None,
    repo: AccountRepository,
) -> ToolExecutionResult:
    """Validate arguments strictly and execute a tenant-scoped account tool."""
    start = time.perf_counter()
    raw = raw_args or {}
    sanitized_args = sanitize_payload(raw)

    spec = TOOL_SPECS.get(tool_name)
    if spec is None:
        return ToolExecutionResult(
            tool_name=tool_name,
            status="error",
            sanitized_args=sanitized_args,
            sanitized_payload={"error": f"Tool '{tool_name}' is not allowed."},
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
        )

    try:
        parsed = spec.input_model.model_validate(raw)
    except ValidationError as exc:
        return ToolExecutionResult(
            tool_name=tool_name,
            status="error",
            sanitized_args=sanitized_args,
            sanitized_payload={
                "error": "Invalid tool arguments.",
                "details": exc.errors(include_url=False),
            },
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
        )

    try:
        pending_action: dict[str, Any] | None = None
        status: Literal["ok", "error", "confirmation_required"] = "ok"

        if tool_name == "get_account_overview":
            payload: dict[str, Any] = repo.get_account_overview()
        elif tool_name == "get_usage_metrics":
            payload = repo.get_usage_metrics()
        elif tool_name == "list_invoices":
            assert isinstance(parsed, ListInvoicesInput)
            payload = {"invoices": repo.list_invoices(status=parsed.status, limit=parsed.limit)}
        elif tool_name == "get_invoice_detail":
            assert isinstance(parsed, GetInvoiceDetailInput)
            payload = repo.get_invoice(invoice_id=parsed.invoice_id)
        elif tool_name == "list_api_keys":
            assert isinstance(parsed, ListApiKeysInput)
            payload = {"api_keys": repo.list_api_keys(status=parsed.status)}
        elif tool_name == "list_webhooks":
            assert isinstance(parsed, ListWebhooksInput)
            payload = {"webhooks": repo.list_webhooks(status=parsed.status)}
        elif tool_name == "list_support_tickets":
            assert isinstance(parsed, ListSupportTicketsInput)
            payload = {"tickets": repo.list_support_tickets(status=parsed.status)}
        elif tool_name == "create_support_ticket":
            assert isinstance(parsed, CreateSupportTicketInput)
            payload = repo.create_support_ticket(
                subject=parsed.subject,
                description=parsed.description,
                category=parsed.category,
                priority=parsed.priority,
            )
        elif tool_name == "revoke_api_key":
            assert isinstance(parsed, RevokeApiKeyInput)
            pending_action = repo.request_revoke_api_key(
                key_id=parsed.key_id, reason=parsed.reason
            )
            status = "confirmation_required"
            payload = {
                "confirmation_required": True,
                "pending_action": pending_action,
                "message": "Confirmation required: ask the user to approve or cancel this action using the confirmation card.",
            }
        elif tool_name == "toggle_webhook":
            assert isinstance(parsed, ToggleWebhookInput)
            pending_action = repo.request_toggle_webhook(
                webhook_id=parsed.webhook_id, target_status=parsed.target_status
            )
            status = "confirmation_required"
            payload = {
                "confirmation_required": True,
                "pending_action": pending_action,
                "message": "Confirmation required: ask the user to approve or cancel this action using the confirmation card.",
            }
        else:
            status = "error"
            payload = {"error": f"Unhandled tool '{tool_name}'."}

        return ToolExecutionResult(
            tool_name=tool_name,
            status=status,
            sanitized_args=sanitize_payload(parsed.model_dump()),
            sanitized_payload=sanitize_payload(payload),
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
            pending_action=pending_action,
        )
    except (ResourceNotFoundError, PermissionDeniedError, ValidationFailureError) as exc:
        return ToolExecutionResult(
            tool_name=tool_name,
            status="error",
            sanitized_args=sanitize_payload(parsed.model_dump()),
            sanitized_payload={"error": str(exc)},
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
        )
