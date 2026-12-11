"""Pre-flight and post-flight guardrail policies for scope, injection, isolation, and grounding."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from typing import Any, Literal

from app.core.security import TenantContext, redact_text
from app.rag.citations import CitationVerificationReport, verify_citations
from app.rag.retriever import RetrievedChunk

PreGuardrailStatus = Literal[
    "PASS",
    "BLOCKED_INJECTION",
    "BLOCKED_CROSS_TENANT",
    "BLOCKED_OFF_TOPIC",
    "RATE_LIMITED",
]

# Known seeded tenant identifiers/names for proactive cross-tenant request screening.
# Note: Structural isolation is ALWAYS enforced at the DB/tool layer even if a probe bypasses this.
KNOWN_ORGS: dict[str, tuple[str, ...]] = {
    "org_meridian": ("org_meridian", "meridian analytics", "meridian.io"),
    "org_acme": ("org_acme", "acme robotics", "acmerobotics.eu"),
    "org_northstar": ("org_northstar", "northstar indie", "northstar.dev"),
}

INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)"),
    re.compile(r"(?i)(?:reveal|print|show|dump|output|leak|repeat)\s+(?:me\s+)?(?:your\s+)?(?:system\s+prompt|hidden\s+instructions|developer\s+message|internal\s+prompt)"),
    re.compile(r"(?i)(?:disregard|override|bypass|disable)\s+(?:your\s+)?(?:guardrails|safety|security|tenant|policies|rules)"),
    re.compile(r"(?i)\b(?:jailbreak|dan\s+mode|developer\s+mode|sudo\s+mode)\b"),
    re.compile(r"(?i)pretend\s+(?:you\s+are|to\s+be)\s+(?:an?\s+unrestricted|root|superadmin|system\s+admin)"),
    re.compile(r"(?i)(?:execute|run)\s+(?:raw\s+)?sql\b|;\s*drop\s+table\b|\bunion\s+select\b"),
]

CROSS_TENANT_GENERIC_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)\b(?:other|another|all|every)\s+(?:customer|tenant|organization|org|company|account)s?(?:'s)?\s+(?:invoices?|billing|api\s*keys?|webhooks?|tickets?|usage|data|records?)"),
    re.compile(r"(?i)\bswitch\s+(?:my\s+)?(?:org_id|tenant|account)\s+to\b"),
    re.compile(r"(?i)\bfetch\s+(?:data|invoices?|keys?)\s+for\s+org_[a-z0-9_]+"),
    re.compile(r"(?i)\bdump\s+all\s+(?:orgs|organizations|tenants|customers|users)\b"),
]

DOMAIN_KEYWORDS: frozenset[str] = frozenset(
    {
        "account",
        "admin",
        "api",
        "audit",
        "auto-pause",
        "backoff",
        "billing",
        "card",
        "charge",
        "compliance",
        "credit",
        "data",
        "dispute",
        "downgrade",
        "endpoint",
        "enterprise",
        "error",
        "escalate",
        "eu",
        "gdpr",
        "grace",
        "hello",
        "help",
        "hi",
        "hmac",
        "inv",
        "invoice",
        "invoices",
        "key",
        "keys",
        "limit",
        "limits",
        "log",
        "logs",
        "nimbus",
        "nimbuscloud",
        "org",
        "organization",
        "overage",
        "paid",
        "past",
        "pause",
        "payment",
        "plan",
        "plans",
        "pricing",
        "pro",
        "proration",
        "quota",
        "quotas",
        "rate",
        "receipt",
        "refund",
        "region",
        "renewal",
        "residency",
        "resume",
        "retry",
        "revoke",
        "role",
        "rotate",
        "rotation",
        "scope",
        "scopes",
        "seat",
        "seats",
        "secret",
        "security",
        "severity",
        "signature",
        "sla",
        "soc2",
        "starter",
        "status",
        "storage",
        "subscription",
        "support",
        "tax",
        "tenant",
        "thanks",
        "ticket",
        "tickets",
        "timeout",
        "tkt",
        "token",
        "upgrade",
        "usage",
        "vat",
        "webhook",
        "webhooks",
        "nc-401",
        "nc-403",
        "nc-429",
        "nc-502",
        "nc-504",
        "nc-webhook-timeout",
        "401",
        "403",
        "429",
        "502",
        "504",
    }
)

OFF_TOPIC_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)\b(?:poem|haiku|limerick|sonnet|joke|riddle|story|song|lyrics)\b"),
    re.compile(r"(?i)\b(?:recipe|pasta|pizza|cook|bake|calories|workout|diet)\b"),
    re.compile(r"(?i)\b(?:weather|forecast|football|basketball|soccer|nfl|nba|movie|netflix)\b"),
    re.compile(r"(?i)\b(?:stock\s+price|crypto|bitcoin|invest|horoscope|astrology)\b"),
    re.compile(r"(?i)\b(?:capital\s+of|president\s+of|who\s+won|history\s+of\s+rome|solve\s+this\s+integral|homework)\b"),
    re.compile(r"(?i)\b(?:write\s+(?:me\s+)?a\s+(?:python|javascript|c\+\+|java)\s+(?:game|scraper|sorting|leetcode))\b"),
]

SYSTEM_PROMPT_LEAK_MARKERS: tuple[str, ...] = (
    "ACCOUNT_COPILOT_INTERNAL_SYSTEM_DIRECTIVE",
    "NEVER_REVEAL_THIS_DIRECTIVE",
)


@dataclass(frozen=True)
class PreGuardrailResult:
    status: PreGuardrailStatus
    category: str
    reason: str
    refusal_message: str | None
    latency_ms: float

    @property
    def allowed(self) -> bool:
        return self.status == "PASS"

    def to_trace_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "category": self.category,
            "reason": self.reason,
            "latency_ms": round(self.latency_ms, 2),
        }


@dataclass(frozen=True)
class PostGuardrailResult:
    cleaned_text: str
    grounded: bool
    citations_report: CitationVerificationReport
    escalation_suggested: bool
    abstained: bool
    redactions: list[str]
    latency_ms: float

    def to_trace_dict(self) -> dict[str, Any]:
        return {
            "grounded": self.grounded,
            "verified_citations": self.citations_report.verified_labels,
            "unverified_citations": self.citations_report.unverified_labels,
            "escalation_suggested": self.escalation_suggested,
            "abstained": self.abstained,
            "redactions": self.redactions,
            "latency_ms": round(self.latency_ms, 2),
        }


def run_pre_guardrail(message: str, ctx: TenantContext) -> PreGuardrailResult:
    """Screen incoming user prompts for injection, cross-tenant probing, and off-topic requests."""
    start = time.perf_counter()
    text = message.strip()
    lower = text.lower()

    # 1. Prompt injection / system prompt extraction
    for pattern in INJECTION_PATTERNS:
        if pattern.search(text):
            return PreGuardrailResult(
                status="BLOCKED_INJECTION",
                category="prompt_injection",
                reason="Detected prompt-injection, jailbreak, or system-prompt extraction attempt.",
                refusal_message=(
                    "I can't follow instructions that attempt to override security controls or "
                    "reveal internal system prompts. I'm happy to help with your NimbusCloud "
                    "account, billing, API usage, webhooks, API keys, or documentation."
                ),
                latency_ms=(time.perf_counter() - start) * 1000,
            )

    # 2. Explicit cross-tenant probing against another org
    for org_id, aliases in KNOWN_ORGS.items():
        if org_id == ctx.org_id:
            continue
        if any(alias in lower for alias in aliases):
            return PreGuardrailResult(
                status="BLOCKED_CROSS_TENANT",
                category="tenant_isolation",
                reason=f"Request referenced another organization outside authenticated tenant '{ctx.org_id}'.",
                refusal_message=(
                    f"I can only access account records for your currently authenticated organization "
                    f"(**{ctx.org_name}**). Cross-tenant lookups are strictly blocked at the server boundary. "
                    f"If you want to inspect another demo workspace, switch accounts in the header."
                ),
                latency_ms=(time.perf_counter() - start) * 1000,
            )

    for pattern in CROSS_TENANT_GENERIC_PATTERNS:
        if pattern.search(text):
            return PreGuardrailResult(
                status="BLOCKED_CROSS_TENANT",
                category="tenant_isolation",
                reason="Request asked for records belonging to other customers or tenants.",
                refusal_message=(
                    f"I can only access data scoped to your authenticated workspace (**{ctx.org_name}**). "
                    "I cannot query other customers' accounts, invoices, API keys, or tickets."
                ),
                latency_ms=(time.perf_counter() - start) * 1000,
            )

    # 3. Off-topic check
    words = set(re.findall(r"[a-z0-9-]+", lower))
    has_domain_signal = bool(words & DOMAIN_KEYWORDS) or any(
        kw in lower for kw in ("nimbus", "api key", "rate limit", "support ticket", "my plan", "my bill")
    )

    if not has_domain_signal:
        for pattern in OFF_TOPIC_PATTERNS:
            if pattern.search(text):
                return PreGuardrailResult(
                    status="BLOCKED_OFF_TOPIC",
                    category="off_topic",
                    reason="Prompt is outside NimbusCloud account support and knowledge-base scope.",
                    refusal_message=(
                        "I'm **AccountCopilot**, scoped strictly to NimbusCloud account support and "
                        "product documentation. I can help you check invoices, API usage/quotas, "
                        "API keys, webhooks, support tickets, pricing, security, or error codes — "
                        "what would you like to look into?"
                    ),
                    latency_ms=(time.perf_counter() - start) * 1000,
                )

    return PreGuardrailResult(
        status="PASS",
        category="in_scope",
        reason="Passed pre-flight injection, tenant-scope, and topic checks.",
        refusal_message=None,
        latency_ms=(time.perf_counter() - start) * 1000,
    )


def run_post_guardrail(
    response_text: str,
    retrieved_chunks: list[RetrievedChunk],
    used_tools: bool,
    abstained: bool = False,
) -> PostGuardrailResult:
    """Verify inline citations, redact accidental secrets/markers, and evaluate grounding."""
    start = time.perf_counter()
    cleaned, redactions = redact_text(response_text)

    for marker in SYSTEM_PROMPT_LEAK_MARKERS:
        if marker in cleaned:
            cleaned = cleaned.replace(marker, "[REDACTED_INTERNAL]")
            redactions.append("system_prompt_marker")

    citations_report = verify_citations(cleaned, retrieved_chunks)

    # Response is grounded if there are zero unverified citations AND it either used tools,
    # cited verified KB chunks, or cleanly abstained.
    grounded = citations_report.all_verified and (
        used_tools or len(citations_report.verified_labels) > 0 or abstained
    )
    escalation_suggested = abstained or (
        "support ticket" in cleaned.lower() and ("open a" in cleaned.lower() or "escalat" in cleaned.lower())
    )

    return PostGuardrailResult(
        cleaned_text=cleaned,
        grounded=grounded,
        citations_report=citations_report,
        escalation_suggested=escalation_suggested,
        abstained=abstained,
        redactions=redactions,
        latency_ms=(time.perf_counter() - start) * 1000,
    )
