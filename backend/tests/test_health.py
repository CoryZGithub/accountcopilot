"""Health and KB index smoke tests."""

from fastapi.testclient import TestClient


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
    assert len(docs) == 8
    doc_ids = {d["doc_id"] for d in docs}
    assert "billing-and-invoices" in doc_ids
    assert "webhooks-and-retries" in doc_ids
