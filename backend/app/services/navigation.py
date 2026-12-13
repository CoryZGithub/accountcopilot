"""Recognize requests for directions separately from requests for account records."""

import re

_SECTIONS = {
    "API keys": re.compile(r"\b(?:api[ -]?)?keys?\b"),
    "Invoices": re.compile(r"\b(?:invoices?|bills?)\b"),
    "Webhooks": re.compile(r"\bwebhooks?\b"),
    "Support tickets": re.compile(r"\btickets?\b"),
}
_DIRECTIONS = re.compile(
    r"\bwhere (?:is|are|do|can|would|should|to|did)\b|\bwhere['’]s\b"
    r"|\bhow (?:do i|can i|do we|can we|to|would i) (?:find|locate|see|access|view|check|get|retrieve|copy)\b"
    r"|\b(?:help me find|can['’]?t find|cannot find|looking for|take me to|show me where)\b"
    r"|\b(?:what is|what['’]s|show me|give me) (?:my|our) api[ -]?key[?.!]*$"
)
_SECRET = re.compile(r"\b(?:full|unmasked|plain[ -]?text|lost|forgot|recover|reveal|copy|secret)\b")


def account_section(message: str, history: list[dict[str, str]]) -> str | None:
    """Use only the previous user topic for a short follow-up, never its action or IDs."""
    text = " ".join(message.lower().split())
    if re.fullmatch(
        r"(?:what is nimbuscloud|what does nimbuscloud do|what is nimbuscloud used for|"
        r"what service (?:does nimbuscloud provide|am i (?:using|paying for)|is being used))[?.!]*",
        text,
    ):
        return "NimbusCloud service"
    directions = _DIRECTIONS.search(text)
    secret = _SECRET.search(text)
    if not directions and not secret:
        return None
    if re.search(r"\b(?:revoke|rotate|replace|delete|create|disable|pause|resume|download|generate|new)\b", text):
        return None
    topics = [name for name, pattern in _SECTIONS.items() if pattern.search(text)]
    if not topics and re.search(r"\b(?:it|them|that|the full (?:value|string|secret))\b", text):
        previous = next((h["content"].lower() for h in reversed(history) if h["role"] == "user"), "")
        topics = [name for name, pattern in _SECTIONS.items() if pattern.search(previous)]
    if len(topics) != 1 or (not directions and topics[0] != "API keys"):
        return None
    return topics[0]
