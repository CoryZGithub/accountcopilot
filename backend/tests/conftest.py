"""Shared pytest fixtures using an isolated in-memory SQLite database."""

from __future__ import annotations

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    settings = Settings(
        database_url="sqlite:///:memory:",
        llm_provider="mock",
        session_secret="test-secret-key-for-pytest",
        rate_limit_per_ip_per_hour=1000,
    )
    app = create_app(settings=settings)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def demo_tokens(client: TestClient) -> dict[str, str]:
    resp = client.get("/api/auth/demo-accounts")
    assert resp.status_code == 200
    accounts = resp.json()["accounts"]
    return {acct["org_id"]: acct["session_token"] for acct in accounts}
