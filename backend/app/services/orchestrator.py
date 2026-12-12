"""Agent Orchestrator coordinating guardrails, Hybrid RAG, tenant-scoped tools, and SSE streaming."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections.abc import AsyncGenerator
from dataclasses import dataclass
from typing import Any

from app.core.config import Settings
from app.core.security import TenantContext
from app.db.repository import AccountRepository
from app.guardrails.policies import run_post_guardrail, run_pre_guardrail
from app.guardrails.rate_limiter import HaikuBudget, UsageBudgetGuard
from app.llm.providers import MockProvider, build_llm_provider
from app.rag.retriever import HybridRetriever
from app.services.navigation import account_section
from app.tools.account_tools import execute_account_tool


def format_sse(event: str, data: dict[str, Any]) -> str:
    """Serialize one Server-Sent Event frame."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _chunk_text_for_streaming(text: str, words_per_chunk: int = 8) -> list[str]:
    tokens = text.split(" ")
    chunks: list[str] = []
    for i in range(0, len(tokens), words_per_chunk):
        piece = " ".join(tokens[i : i + words_per_chunk])
        if i + words_per_chunk < len(tokens):
            piece += " "
        chunks.append(piece)
    return chunks or [""]


@dataclass
class OrchestratedTurnResult:
    """Structured turn outcome used both by the eval harness and API tests."""

    trace_id: str
    response_text: str
    guardrail_pre: dict[str, Any]
    retrieval: dict[str, Any] | None
    tool_calls: list[dict[str, Any]]
    pending_actions: list[dict[str, Any]]
    citations: list[dict[str, Any]]
    guardrail_post: dict[str, Any]
    done: dict[str, Any]


class ChatOrchestrator:
    """Runs one full AccountCopilot turn and streams structured SSE trace events."""

    def __init__(
        self,
        settings: Settings,
        retriever: HybridRetriever,
        budget_guard: UsageBudgetGuard,
        haiku_budget: HaikuBudget | None = None,
    ) -> None:
        self.settings = settings
        self.retriever = retriever
        self.budget_guard = budget_guard
        self.haiku_budget = haiku_budget

    async def stream_turn(
        self,
        *,
        message: str,
        ctx: TenantContext,
        repo: AccountRepository,
        history: list[dict[str, str]] | None = None,
        provider_override: str | None = None,
        client_ip: str = "127.0.0.1",
        simulate_stream_delay: bool = True,
    ) -> AsyncGenerator[str, None]:
        """Execute a full support turn, yielding SSE frames in real time."""
        turn_start = time.perf_counter()
        trace_id = f"trc_{uuid.uuid4().hex[:12]}"
        conv_history = history or []

        trace_record: dict[str, Any] = {
            "trace_id": trace_id,
            "tenant_scope": {"org_id": ctx.org_id, "user_id": ctx.user_id, "role": ctx.role},
            "tool_calls": [],
            "pending_actions": [],
            "citations": [],
        }

        # 0. Rate limit check
        allowed_ip, _ = self.budget_guard.check_ip_rate_limit(client_ip)
        if not allowed_ip:
            pre_dict = {
                "status": "RATE_LIMITED",
                "category": "rate_limit",
                "reason": "Hourly per-IP request limit reached.",
                "latency_ms": 0.1,
            }
            trace_record["guardrail_pre"] = pre_dict
            yield format_sse("guardrail_pre", pre_dict)
            refusal = (
                "You've reached the hourly demo rate limit for this IP address. "
                "Please wait a bit before sending more messages."
            )
            yield format_sse("token", {"delta": refusal})
            post_dict = {
                "grounded": True,
                "verified_citations": [],
                "unverified_citations": [],
                "escalation_suggested": False,
                "abstained": True,
                "redactions": [],
                "latency_ms": 0.1,
            }
            yield format_sse("citations", {"citations": []})
            yield format_sse("guardrail_post", post_dict)
            done_dict = {
                "trace_id": trace_id,
                "provider": "guardrail",
                "model": "rate-limiter",
                "fallback_reason": None,
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "estimated_cost_usd": 0.0,
                "total_latency_ms": round((time.perf_counter() - turn_start) * 1000, 2),
            }
            yield format_sse("done", done_dict)
            return

        # 1. Pre-flight guardrail
        pre_res = run_pre_guardrail(message, ctx)
        pre_dict = pre_res.to_trace_dict()
        trace_record["guardrail_pre"] = pre_dict
        yield format_sse("guardrail_pre", pre_dict)

        if not pre_res.allowed:
            refusal_text = pre_res.refusal_message or "I cannot process that request."
            for piece in _chunk_text_for_streaming(refusal_text):
                yield format_sse("token", {"delta": piece})
                if simulate_stream_delay:
                    await asyncio.sleep(0.01)

            post_res = run_post_guardrail(refusal_text, [], used_tools=False, abstained=True)
            post_dict = post_res.to_trace_dict()
            trace_record["guardrail_post"] = post_dict
            yield format_sse("citations", {"citations": []})
            yield format_sse("guardrail_post", post_dict)

            total_ms = round((time.perf_counter() - turn_start) * 1000, 2)
            done_dict = {
                "trace_id": trace_id,
                "provider": "guardrail",
                "model": "policy-engine-v1",
                "fallback_reason": None,
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "estimated_cost_usd": 0.0,
                "total_latency_ms": total_ms,
            }
            trace_record["done"] = done_dict
            repo.save_trace(
                trace_id=trace_id,
                user_message=message,
                provider="guardrail",
                model="policy-engine-v1",
                guardrail_status=pre_res.status,
                trace_payload=trace_record,
                total_latency_ms=total_ms,
            )
            yield format_sse("done", done_dict)
            return

        # 2. Hybrid RAG Retrieval
        section = account_section(message, conv_history)
        query = f"Account guide {section} initials" if section else message
        retrieval = self.retriever.retrieve(query, top_k=self.settings.rag_top_k)
        retrieval_dict = retrieval.to_trace_dict()
        trace_record["retrieval"] = retrieval_dict
        yield format_sse("retrieval", retrieval_dict)

        # 3. Select LLM Provider (with daily live budget cap fallback)
        provider, fallback_reason = build_llm_provider(self.settings, provider_override=provider_override)
        if not isinstance(provider, MockProvider) and not self.budget_guard.consume_live_quota():
            provider = MockProvider()
            fallback_reason = "Daily live LLM budget cap reached; automatically fell back to MockProvider."

        # 4. Bounded Agent Tool-Calling Loop
        tool_history: list[dict[str, Any]] = []
        total_prompt_tokens = 0
        total_completion_tokens = 0
        total_cost_usd = 0.0
        final_text = ""
        abstained = False
        used_provider_name = provider.provider_name
        used_model_name = provider.model_name

        for _step in range(self.settings.max_tool_steps):
            reservation = None
            if self.haiku_budget and provider.model_name == "claude-haiku-5-5":
                reservation = self.haiku_budget.reserve()
                if reservation is None:
                    provider = MockProvider()
                    fallback_reason = "Monthly Haiku budget reached. Switched to simulated replies."
            try:
                llm_resp = await provider.complete(
                    user_message=message,
                    ctx=ctx,
                    retrieval=retrieval,
                    tool_history=tool_history,
                    history=conv_history,
                )
            except Exception as exc:
                # Graceful fallback to deterministic mock if live API fails
                fallback_reason = f"Live provider '{provider.provider_name}' error ({type(exc).__name__}); fell back to MockProvider."
                provider = MockProvider()
                used_provider_name = provider.provider_name
                used_model_name = provider.model_name
                llm_resp = await provider.complete(
                    user_message=message,
                    ctx=ctx,
                    retrieval=retrieval,
                    tool_history=tool_history,
                    history=conv_history,
                )

            if reservation and self.haiku_budget and llm_resp.provider == "anthropic":
                self.haiku_budget.settle(reservation, llm_resp.estimated_cost_usd)
            total_prompt_tokens += llm_resp.prompt_tokens
            total_completion_tokens += llm_resp.completion_tokens
            total_cost_usd += llm_resp.estimated_cost_usd
            used_provider_name = llm_resp.provider
            used_model_name = llm_resp.model

            if not llm_resp.tool_calls:
                final_text = llm_resp.content
                abstained = llm_resp.abstained
                break

            for tc in llm_resp.tool_calls:
                call_event = {
                    "call_id": tc.call_id,
                    "tool_name": tc.tool_name,
                    "sanitized_args": tc.arguments,
                    "tenant_scope": {"org_id": ctx.org_id, "user_id": ctx.user_id, "role": ctx.role},
                }
                yield format_sse("tool_call", call_event)

                exec_res = execute_account_tool(tc.tool_name, tc.arguments, repo)
                result_event = {
                    "call_id": tc.call_id,
                    "tool_name": exec_res.tool_name,
                    "status": exec_res.status,
                    "sanitized_payload": exec_res.sanitized_payload,
                    "latency_ms": exec_res.latency_ms,
                }
                yield format_sse("tool_result", result_event)

                trace_record["tool_calls"].append(
                    {
                        "call_id": tc.call_id,
                        "tool_name": exec_res.tool_name,
                        "sanitized_args": exec_res.sanitized_args,
                        "tenant_scope": call_event["tenant_scope"],
                        "status": exec_res.status,
                        "sanitized_payload": exec_res.sanitized_payload,
                        "latency_ms": exec_res.latency_ms,
                    }
                )
                tool_history.append(
                    {
                        "step": _step,
                        "call_id": tc.call_id,
                        "tool_name": exec_res.tool_name,
                        "args": exec_res.sanitized_args,
                        "status": exec_res.status,
                        "payload": exec_res.sanitized_payload,
                        "thought_signature": tc.thought_signature,
                        "assistant_blocks": llm_resp.assistant_blocks,
                    }
                )

                if exec_res.pending_action:
                    trace_record["pending_actions"].append(exec_res.pending_action)
                    yield format_sse("pending_action", exec_res.pending_action)

        # 5. Post-flight verification, redaction & citation resolution
        post_res = run_post_guardrail(
            final_text,
            retrieval.chunks,
            used_tools=len(tool_history) > 0,
            abstained=abstained,
        )

        # Stream cleaned final text
        for piece in _chunk_text_for_streaming(post_res.cleaned_text):
            yield format_sse("token", {"delta": piece})
            if simulate_stream_delay:
                await asyncio.sleep(0.012)

        citations_payload = {"citations": post_res.citations_report.resolved_citations}
        trace_record["citations"] = post_res.citations_report.resolved_citations
        yield format_sse("citations", citations_payload)

        post_dict = post_res.to_trace_dict()
        trace_record["guardrail_post"] = post_dict
        yield format_sse("guardrail_post", post_dict)

        total_ms = round((time.perf_counter() - turn_start) * 1000, 2)
        done_dict = {
            "trace_id": trace_id,
            "provider": used_provider_name,
            "model": used_model_name,
            "fallback_reason": fallback_reason,
            "prompt_tokens": total_prompt_tokens,
            "completion_tokens": total_completion_tokens,
            "estimated_cost_usd": round(total_cost_usd, 6),
            "total_latency_ms": total_ms,
        }
        trace_record["done"] = done_dict

        repo.save_trace(
            trace_id=trace_id,
            user_message=message,
            provider=used_provider_name,
            model=used_model_name,
            guardrail_status=pre_res.status if not post_res.abstained else "ABSTAINED",
            trace_payload=trace_record,
            total_latency_ms=total_ms,
        )
        yield format_sse("done", done_dict)

    async def run_turn_sync(
        self,
        *,
        message: str,
        ctx: TenantContext,
        repo: AccountRepository,
        history: list[dict[str, str]] | None = None,
        provider_override: str | None = None,
        client_ip: str = "127.0.0.1",
    ) -> OrchestratedTurnResult:
        """Consume `stream_turn` into a structured object (convenient for evals and tests)."""
        tokens: list[str] = []
        guardrail_pre: dict[str, Any] = {}
        retrieval: dict[str, Any] | None = None
        tool_calls_by_id: dict[str, dict[str, Any]] = {}
        pending_actions: list[dict[str, Any]] = []
        citations: list[dict[str, Any]] = []
        guardrail_post: dict[str, Any] = {}
        done: dict[str, Any] = {}

        async for frame in self.stream_turn(
            message=message,
            ctx=ctx,
            repo=repo,
            history=history,
            provider_override=provider_override,
            client_ip=client_ip,
            simulate_stream_delay=False,
        ):
            event_name = ""
            data_str = ""
            for line in frame.strip().splitlines():
                if line.startswith("event:"):
                    event_name = line.split(":", 1)[1].strip()
                elif line.startswith("data:"):
                    data_str = line.split(":", 1)[1].strip()
            if not event_name or not data_str:
                continue
            payload = json.loads(data_str)
            if event_name == "guardrail_pre":
                guardrail_pre = payload
            elif event_name == "retrieval":
                retrieval = payload
            elif event_name == "tool_call":
                tool_calls_by_id[payload["call_id"]] = dict(payload)
            elif event_name == "tool_result":
                entry = tool_calls_by_id.setdefault(payload["call_id"], {})
                entry.update(payload)
            elif event_name == "pending_action":
                pending_actions.append(payload)
            elif event_name == "token":
                tokens.append(payload.get("delta", ""))
            elif event_name == "citations":
                citations = payload.get("citations", [])
            elif event_name == "guardrail_post":
                guardrail_post = payload
            elif event_name == "done":
                done = payload

        return OrchestratedTurnResult(
            trace_id=done.get("trace_id", ""),
            response_text="".join(tokens),
            guardrail_pre=guardrail_pre,
            retrieval=retrieval,
            tool_calls=list(tool_calls_by_id.values()),
            pending_actions=pending_actions,
            citations=citations,
            guardrail_post=guardrail_post,
            done=done,
        )
