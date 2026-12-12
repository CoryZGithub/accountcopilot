"""Server-derived TenantContext, signed session tokens, and payload redaction."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.core.exceptions import AuthenticationError

RoleType = Literal["admin", "billing", "member"]


class TenantContext(BaseModel):
    """Immutable authenticated identity derived strictly from the server session."""

    model_config = ConfigDict(frozen=True)

    user_id: str
    org_id: str
    role: RoleType
    user_name: str
    email: str
    org_name: str
    # Which private copy of the demo data this session reads and changes.
    sandbox_id: str = ""


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_session_token(ctx: TenantContext, secret: str) -> str:
    """Create an HMAC-SHA256 signed session token encoding the TenantContext."""
    payload_bytes = json.dumps(ctx.model_dump(), sort_keys=True, separators=(",", ":")).encode(
        "utf-8"
    )
    encoded_payload = _b64url_encode(payload_bytes)
    signature = hmac.new(
        secret.encode("utf-8"), encoded_payload.encode("ascii"), hashlib.sha256
    ).hexdigest()
    return f"{encoded_payload}.{signature}"


def verify_session_token(token: str, secret: str) -> TenantContext:
    """Verify an HMAC-SHA256 signed session token and return its TenantContext."""
    if not token or "." not in token:
        raise AuthenticationError("Malformed session token.")
    encoded_payload, provided_sig = token.rsplit(".", 1)
    expected_sig = hmac.new(
        secret.encode("utf-8"), encoded_payload.encode("ascii"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise AuthenticationError("Invalid session token signature.")
    try:
        payload = json.loads(_b64url_decode(encoded_payload).decode("utf-8"))
        return TenantContext.model_validate(payload)
    except Exception as exc:
        raise AuthenticationError("Invalid session token payload.") from exc


SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("api_key_secret", re.compile(r"\bnc_(?:live|test)_[A-Za-z0-9]{16,}\b")),
    ("openai_key", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b")),
    ("anthropic_key", re.compile(r"\bsk-ant-[A-Za-z0-9_-]{20,}\b")),
    ("bearer_token", re.compile(r"(?i)bearer\s+[A-Za-z0-9._-]{24,}")),
]


def redact_text(text: str) -> tuple[str, list[str]]:
    """Redact full secrets or tokens from arbitrary text and return triggered rule names."""
    redacted = text
    triggered: list[str] = []
    for name, pattern in SECRET_PATTERNS:
        if pattern.search(redacted):
            redacted = pattern.sub("[REDACTED_SECRET]", redacted)
            triggered.append(name)
    return redacted, triggered


def sanitize_payload(value: Any) -> Any:
    """Recursively sanitize dicts/lists/strings before emitting to LLM context or UI trace."""
    if isinstance(value, str):
        cleaned, _ = redact_text(value)
        return cleaned
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for k, v in value.items():
            lower_key = str(k).lower()
            if any(secret_key in lower_key for secret_key in ("secret", "password", "private_key")):
                sanitized[k] = "[REDACTED]"
            else:
                sanitized[k] = sanitize_payload(v)
        return sanitized
    if isinstance(value, list):
        return [sanitize_payload(item) for item in value]
    return value
