"""Health and KB index smoke tests."""

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_public_demo_disables_shared_trace_history() -> None:
    settings = Settings(app_env="production", database_url="sqlite:///:memory:", llm_provider="mock")
    with TestClient(create_app(settings)) as client:
        token = client.get("/api/auth/demo-accounts").json()["accounts"][0]["session_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert client.get("/api/traces/recent", headers=headers).status_code == 404


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "accountcopilot-backend"
    assert body["llm_provider"] == "mock"
    assert body["kb_chunks"] >= 20


def test_kb_docs_endpoint(client: TestClient) -> None:
    response = client.get("/api/kb/docs")
    assert response.status_code == 200
    docs = response.json()["docs"]
    assert len(docs) == 9
    doc_ids = {d["doc_id"] for d in docs}
    assert "account-guide" in doc_ids
    assert "billing-and-invoices" in doc_ids
    assert "webhooks-and-retries" in doc_ids
