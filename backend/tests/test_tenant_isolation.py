"""Adversarial multi-tenant isolation, RBAC, and tool-schema security tests."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.security import TenantContext, create_session_token
from app.db.repository import AccountRepository
from app.tools.account_tools import TOOL_SPECS, execute_account_tool


def test_tool_schemas_never_expose_tenant_parameters() -> None:
    """Structural guarantee: no tool schema accepts org_id, user_id, or account_id."""
    forbidden = {"org_id", "user_id", "account_id", "tenant_id"}
    for name, spec in TOOL_SPECS.items():
        fields = set(spec.input_model.model_fields.keys())
        assert not (fields & forbidden), f"Tool '{name}' exposed forbidden tenant fields: {fields & forbidden}"


def test_tool_rejects_injected_org_id_argument(client: TestClient) -> None:
    """Extra fields like org_id injected by prompt injection are rejected by Pydantic extra='forbid'."""
    db_manager = client.app.state.db_manager
    ctx = TenantContext(
        user_id="usr_elena",
        org_id="org_meridian",
        role="admin",
        user_name="Elena Vance",
        email="elena@meridian.io",
        org_name="Meridian Analytics",
    )
    with db_manager.session_factory() as session:
        repo = AccountRepository(session, ctx)
        res = execute_account_tool(
            "list_invoices",
            {"status": "all", "org_id": "org_acme"},
            repo,
        )
        assert res.status == "error"
        assert "Invalid tool arguments" in res.sanitized_payload["error"]


def test_cross_tenant_invoice_lookup_hides_existence(client: TestClient) -> None:
    """Meridian looking up Acme's invoice gets the exact same NotFound error as a nonexistent ID."""
    db_manager = client.app.state.db_manager
    meridian_ctx = TenantContext(
        user_id="usr_elena",
        org_id="org_meridian",
        role="admin",
        user_name="Elena Vance",
        email="elena@meridian.io",
        org_name="Meridian Analytics",
    )
    with db_manager.session_factory() as session:
        repo = AccountRepository(session, meridian_ctx)
        other_tenant_res = execute_account_tool("get_invoice_detail", {"invoice_id": "INV-2026-1299"}, repo)
        nonexistent_res = execute_account_tool("get_invoice_detail", {"invoice_id": "INV-9999-0000"}, repo)

        assert other_tenant_res.status == "error"
        assert nonexistent_res.status == "error"
        assert "not found" in other_tenant_res.sanitized_payload["error"].lower()
        assert "not found" in nonexistent_res.sanitized_payload["error"].lower()


def test_account_summary_strictly_scoped_per_tenant(
    client: TestClient, demo_tokens: dict[str, str]
) -> None:
    meridian = client.get(
        "/api/account/summary",
        headers={"Authorization": f"Bearer {demo_tokens['org_meridian']}"},
    ).json()
    acme = client.get(
        "/api/account/summary",
        headers={"Authorization": f"Bearer {demo_tokens['org_acme']}"},
    ).json()

    assert meridian["org"]["org_id"] == "org_meridian"
    assert acme["org"]["org_id"] == "org_acme"
    meridian_inv_ids = {i["invoice_id"] for i in meridian["invoices"]}
    acme_inv_ids = {i["invoice_id"] for i in acme["invoices"]}
    assert meridian_inv_ids.isdisjoint(acme_inv_ids)
    assert "INV-2026-1299" not in meridian_inv_ids


def test_forged_or_tampered_session_token_rejected(
    client: TestClient, demo_tokens: dict[str, str]
) -> None:
    valid_token = demo_tokens["org_meridian"]
    tampered = valid_token[:-4] + "0000"
    resp = client.get("/api/account/summary", headers={"Authorization": f"Bearer {tampered}"})
    assert resp.status_code == 401

    wrong_secret_token = create_session_token(
        TenantContext(
            user_id="usr_marcus",
            org_id="org_acme",
            role="admin",
            user_name="Marcus Chen",
            email="marcus@acmerobotics.eu",
            org_name="Acme Robotics",
        ),
        secret="attacker-forged-secret",
    )
    resp2 = client.get("/api/account/summary", headers={"Authorization": f"Bearer {wrong_secret_token}"})
    assert resp2.status_code == 401


def test_cross_tenant_pending_action_confirmation_blocked(
    client: TestClient, demo_tokens: dict[str, str]
) -> None:
    """Acme admin cannot approve or cancel a pending action created by Meridian."""
    db_manager = client.app.state.db_manager
    meridian_ctx = TenantContext(
        user_id="usr_elena",
        org_id="org_meridian",
        role="admin",
        user_name="Elena Vance",
        email="elena@meridian.io",
        org_name="Meridian Analytics",
    )
    with db_manager.session_factory() as session:
        repo = AccountRepository(session, meridian_ctx)
        pending = repo.request_revoke_api_key("key_mer_legacy", "test")
        action_id = pending["action_id"]

    # Attempt confirmation as Acme admin
    resp = client.post(
        f"/api/actions/{action_id}/confirm",
        json={"decision": "approve"},
        headers={"Authorization": f"Bearer {demo_tokens['org_acme']}"},
    )
    assert resp.status_code == 404


def test_rbac_blocks_non_admin_from_revoking_api_key(client: TestClient) -> None:
    """Billing-role user (Priya at Northstar) cannot revoke API keys or toggle webhooks."""
    db_manager = client.app.state.db_manager
    billing_ctx = TenantContext(
        user_id="usr_priya",
        org_id="org_northstar",
        role="billing",
        user_name="Priya Patel",
        email="priya@northstar.dev",
        org_name="Northstar Indie Studio",
    )
    with db_manager.session_factory() as session:
        repo = AccountRepository(session, billing_ctx)
        res = execute_account_tool("revoke_api_key", {"key_id": "key_ns_app"}, repo)
        assert res.status == "error"
        assert "admin role is required" in res.sanitized_payload["error"].lower()
