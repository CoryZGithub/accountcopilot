"""Post-flight inline citation extraction and verification against retrieved KB chunks."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.rag.retriever import RetrievedChunk

CITATION_RE = re.compile(r"\[([^\[\]§]+?)\s*§\s*([^\[\]]+?)\]")


def _normalize_label(label: str) -> str:
    return re.sub(r"\s+", " ", label.strip().lower())


@dataclass(frozen=True)
class CitationVerificationReport:
    resolved_citations: list[dict[str, Any]]
    verified_labels: list[str]
    unverified_labels: list[str]

    @property
    def all_verified(self) -> bool:
        return len(self.unverified_labels) == 0


def verify_citations(
    response_text: str, retrieved_chunks: list[RetrievedChunk]
) -> CitationVerificationReport:
    """Validate every `[Doc Title §Section]` emitted in the response against retrieved chunks."""
    chunk_lookup: dict[str, RetrievedChunk] = {}
    for rc in retrieved_chunks:
        key = _normalize_label(f"{rc.chunk.doc_title} § {rc.chunk.section}")
        chunk_lookup[key] = rc

    seen: set[str] = set()
    resolved: list[dict[str, Any]] = []
    verified_labels: list[str] = []
    unverified_labels: list[str] = []

    for match in CITATION_RE.finditer(response_text):
        raw_doc = match.group(1).strip()
        raw_section = match.group(2).strip()
        canonical_key = _normalize_label(f"{raw_doc} § {raw_section}")
        display_label = f"[{raw_doc} §{raw_section}]"
        if canonical_key in seen:
            continue
        seen.add(canonical_key)

        matched = chunk_lookup.get(canonical_key)
        if matched is not None:
            verified_labels.append(matched.chunk.citation)
            resolved.append(
                {
                    "citation": matched.chunk.citation,
                    "doc_id": matched.chunk.doc_id,
                    "doc_title": matched.chunk.doc_title,
                    "section": matched.chunk.section,
                    "chunk_id": matched.chunk.chunk_id,
                    "snippet": matched.chunk.snippet,
                    "content": matched.chunk.content,
                    "verified": True,
                }
            )
        else:
            unverified_labels.append(display_label)
            resolved.append(
                {
                    "citation": display_label,
                    "doc_id": "unknown",
                    "doc_title": raw_doc,
                    "section": raw_section,
                    "chunk_id": "unverified",
                    "snippet": "Citation was not found in this turn's retrieved chunks.",
                    "content": "",
                    "verified": False,
                }
            )

    return CitationVerificationReport(
        resolved_citations=resolved,
        verified_labels=verified_labels,
        unverified_labels=unverified_labels,
    )
