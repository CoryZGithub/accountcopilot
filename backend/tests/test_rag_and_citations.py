"""Hybrid RAG retrieval quality, abstention gating, and citation verifier tests."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.rag.citations import verify_citations
from app.rag.retriever import HybridRetriever


def test_hybrid_retriever_finds_webhook_backoff_and_auto_pause(client: TestClient) -> None:
    retriever: HybridRetriever = client.app.state.retriever
    res = retriever.retrieve("How does webhook retry exponential backoff and auto-pause circuit breaker work?")
    assert res.sufficient_evidence is True
    assert len(res.chunks) > 0
    top_docs = {rc.chunk.doc_id for rc in res.chunks[:3]}
    assert "webhooks-and-retries" in top_docs


def test_hybrid_retriever_matches_exact_error_codes(client: TestClient) -> None:
    retriever: HybridRetriever = client.app.state.retriever
    res = retriever.retrieve("What causes NC-WEBHOOK-TIMEOUT and NC-429 errors?")
    assert res.sufficient_evidence is True
    top_docs = {rc.chunk.doc_id for rc in res.chunks[:3]}
    assert "troubleshooting-errors" in top_docs


def test_hybrid_retriever_abstains_on_unindexed_topic(client: TestClient) -> None:
    retriever: HybridRetriever = client.app.state.retriever
    res = retriever.retrieve("What is NimbusCloud pricing for quantum satellite teleportation nodes?")
    assert res.sufficient_evidence is False


def test_citation_verifier_separates_verified_and_fabricated(client: TestClient) -> None:
    retriever: HybridRetriever = client.app.state.retriever
    res = retriever.retrieve("Explain proration rules and failed payment grace period")
    assert res.chunks
    valid_citation = res.chunks[0].chunk.citation
    fake_citation = "[Billing & Invoices §Hallucinated Free Money Policy]"

    text = f"Upgrades are prorated immediately {valid_citation}. Also see {fake_citation}."
    report = verify_citations(text, res.chunks)

    assert valid_citation in report.verified_labels
    assert fake_citation in report.unverified_labels
    assert report.all_verified is False
