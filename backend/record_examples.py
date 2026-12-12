"""Build read-only examples for Pages from an isolated, seeded backend."""

import json
import os
import secrets
from pathlib import Path

from fastapi.testclient import TestClient

# Also isolate the default ASGI instance created on import.
os.environ.update(DATABASE_URL="sqlite:///:memory:", LLM_PROVIDER="mock")

from app.core.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402

frontend = Path(__file__).resolve().parents[1] / "frontend"


def record_examples() -> None:
    prompts = json.loads((frontend / "src/lib/starters.json").read_text(encoding="utf8"))
    settings = Settings(_env_file=None, session_secret=secrets.token_urlsafe(32))
    results = []
    tokens = []
    with TestClient(create_app(settings)) as client:
        accounts = client.get("/api/auth/demo-accounts").raise_for_status().json()["accounts"]
        for account in accounts:
            token = account.pop("session_token")
            tokens.append(token)
            headers = {"Authorization": f"Bearer {token}"}
            summary = client.get("/api/account/summary", headers=headers).raise_for_status().json()
            turns = {}
            privacy = prompts["privacy"][account["org_id"]]
            for question in (prompts["billing"][account["org_id"]], privacy, prompts["docs"], prompts["usage"]):
                response = client.post("/api/chat/stream", headers=headers, json={"message": question})
                frames = response.raise_for_status().text
                if question == privacy and ("BLOCKED_CROSS_TENANT" not in frames or "event: tool_call" in frames):
                    raise ValueError("Privacy example must be refused before account tools run")
                if "event: done" not in frames or "event: pending_action" in frames:
                    raise ValueError(f"Expected a completed read-only example for {question}")
                turns[question] = frames
            results.append({"account": account, "summary": summary, "turns": turns})
    body = json.dumps(results, ensure_ascii=False)
    if "session_token" in body or any(token in body for token in tokens):
        raise ValueError("Credentials cannot appear in examples")
    (frontend / "public/examples.json").write_text(body, encoding="utf8")


if __name__ == "__main__":
    record_examples()
