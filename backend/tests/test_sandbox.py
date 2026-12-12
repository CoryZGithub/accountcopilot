"""Each visitor changes only their own copy of the demo data."""

from fastapi.testclient import TestClient

from app.db.models import ApiKey
from app.db.sandbox import SandboxStore


def visit(client: TestClient) -> dict[str, dict[str, str]]:
    accounts = client.get("/api/auth/demo-accounts").json()["accounts"]
    return {a["org_id"]: {"Authorization": f"Bearer {a['session_token']}"} for a in accounts}


def keys(client: TestClient, headers: dict[str, str]) -> dict[str, str]:
    summary = client.get("/api/account/summary", headers=headers).json()
    return {key["key_id"]: key["status"] for key in summary["api_keys"]}


def request_revoke(client: TestClient, headers: dict[str, str], key_id: str) -> str:
    stream = client.post(
        "/api/chat/stream", headers=headers, json={"message": f"Revoke API key {key_id}"}
    ).text
    assert "event: pending_action" in stream
    return stream.split('"action_id": "', 1)[1].split('"', 1)[0]


def test_one_visitors_changes_are_invisible_to_everyone_else(client: TestClient) -> None:
    first, second = visit(client)["org_meridian"], visit(client)["org_meridian"]
    before = keys(client, first)
    key_id = next(k for k, status in before.items() if status == "active")

    action_id = request_revoke(client, first, key_id)
    url = f"/api/actions/{action_id}/confirm"
    assert client.post(url, headers=second, json={"decision": "approve"}).status_code == 404
    assert client.post(url, headers=first, json={"decision": "approve"}).status_code == 200

    assert keys(client, first)[key_id] == "revoked"
    assert keys(client, second) == before
    assert keys(client, visit(client)["org_meridian"]) == before


def test_loading_the_account_list_does_not_create_a_copy(client: TestClient) -> None:
    visit(client)
    assert len(client.app.state.sandboxes) == 0


def revoke_all(store: SandboxStore, sandbox_id: str) -> None:
    with store.get(sandbox_id).session_factory() as session:
        session.query(ApiKey).update({"status": "revoked"})
        session.commit()


def active_keys(store: SandboxStore, sandbox_id: str) -> int:
    with store.get(sandbox_id).session_factory() as session:
        return session.query(ApiKey).filter(ApiKey.status == "active").count()


def test_idle_copies_are_deleted_but_active_ones_are_kept() -> None:
    now = [0.0]
    store = SandboxStore(idle_seconds=100, clock=lambda: now[0])
    revoke_all(store, "idle")
    revoke_all(store, "busy")
    now[0] = 60
    assert active_keys(store, "busy") == 0
    now[0] = 120
    assert active_keys(store, "busy") == 0
    assert len(store) == 1
    assert active_keys(store, "idle") > 0  # Same token, fresh data.


def test_the_number_of_copies_is_limited() -> None:
    store = SandboxStore(max_sandboxes=2)
    for name in ("a", "b", "c"):
        revoke_all(store, name)
    assert len(store) == 2
    assert len(list(store._template.parent.glob("sandbox-*.db"))) == 2
    assert active_keys(store, "c") == 0
    assert active_keys(store, "a") > 0
