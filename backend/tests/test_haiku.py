"""Haiku integration tests with no API calls or real credentials."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.session import DatabaseManager
from app.guardrails.rate_limiter import HaikuBudget
from app.main import create_app


def test_haiku_tool_replay_and_cost(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = Settings(
        _env_file=None,
        database_url="sqlite:///:memory:",
        llm_provider="anthropic",
        llm_model="claude-haiku-5-5",
        anthropic_api_key="test-key",
        haiku_monthly_budget_usd=0.013,
    )
    calls = []
    blocks = [
        {"type": "thinking", "thinking": "", "signature": "private-test-signature"},
        {"type": "tool_use", "id": "a", "name": "list_invoices", "input": {}},
        {"type": "tool_use", "id": "b", "name": "get_usage_metrics", "input": {}},
    ]

    async def respond(self, url, *, headers, json):
        calls.append(json)
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "content": blocks if len(calls) == 1 else [{"type": "text", "text": "Your bill is $373."}],
                "usage": {"input_tokens": 5000, "output_tokens": 200},
                "stop_reason": "tool_use" if len(calls) == 1 else "end_turn",
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", respond)
    with TestClient(create_app(settings)) as client:
        token = client.get("/api/auth/demo-accounts").json()["accounts"][0]["session_token"]
        headers = {"Authorization": f"Bearer {token}"}
        prompt = {"message": "Tell me about my latest invoice and usage"}
        first = client.post("/api/chat/stream", headers=headers, json=prompt).text
        second = client.post("/api/chat/stream", headers=headers, json=prompt).text
        traces = client.get("/api/traces/recent", headers=headers).text

    assert len(calls) == 2
    assert "temperature" not in calls[0]
    assert calls[0]["output_config"] == {"effort": "low"}
    assert calls[1]["messages"][-2]["content"] == blocks
    assert [r["tool_use_id"] for r in calls[1]["messages"][-1]["content"]] == ["a", "b"]
    assert "private-test-signature" not in first + traces
    done = json.loads(first.split("event: done\ndata: ")[1])
    assert done["provider"] == "anthropic" and done["fallback_reason"] is None
    assert done["estimated_cost_usd"] == 0.0012
    assert "Monthly Haiku budget reached" in second


def test_budget_reserves_before_spending_and_persists_across_workers() -> None:
    db = DatabaseManager("sqlite:///:memory:")
    db.create_tables()
    guard = HaikuBudget(db.session_factory, 0.013)
    other = HaikuBudget(db.session_factory, 0.013)
    month = guard.reserve()
    assert month and other.reserve() is None
    guard.settle(month, 0.0009)
    assert other.reserve() == month
    db.engine.dispose()
