"""The hourly message limit applies to each visitor, not to the host's proxy."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.mark.parametrize("on_render", [True, False])
def test_forwarded_address_is_trusted_only_on_render(on_render: bool) -> None:
    settings = Settings(
        database_url="sqlite:///:memory:",
        llm_provider="mock",
        render=on_render,
        rate_limit_per_ip_per_hour=1,
    )
    with TestClient(create_app(settings)) as client:
        token = client.get("/api/auth/demo-accounts").json()["accounts"][0]["session_token"]

        def limited(ip: str) -> bool:
            headers = {"Authorization": f"Bearer {token}", "CF-Connecting-IP": ip}
            stream = client.post("/api/chat/stream", headers=headers, json={"message": "My usage?"})
            return "RATE_LIMITED" in stream.text

        assert not limited("203.0.113.1")
        assert limited("203.0.113.1")
        assert limited("203.0.113.2") is not on_render
