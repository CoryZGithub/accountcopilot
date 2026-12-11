"""Hybrid RAG retriever combining BM25 lexical search + dense vector similarity via RRF."""

from __future__ import annotations

import math
import re
import time
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from rank_bm25 import BM25Okapi

from app.rag.loader import KBChunk, KBDocumentMeta, load_knowledge_base

TOKEN_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "can",
        "do",
        "does",
        "for",
        "from",
        "how",
        "i",
        "in",
        "is",
        "it",
        "me",
        "my",
        "of",
        "on",
        "or",
        "our",
        "please",
        "show",
        "tell",
        "that",
        "the",
        "their",
        "this",
        "to",
        "what",
        "when",
        "where",
        "which",
        "who",
        "why",
        "with",
        "you",
        "your",
    }
)


def tokenize(text: str) -> list[str]:
    """Tokenize preserving hyphenated error codes (e.g. nc-429, nc-webhook-timeout) and sub-parts."""
    raw_tokens = TOKEN_RE.findall(text.lower())
    expanded: list[str] = []
    for tok in raw_tokens:
        if tok in STOPWORDS or len(tok) <= 1:
            continue
        expanded.append(tok)
        if "-" in tok:
            for part in tok.split("-"):
                if part and part not in STOPWORDS and len(part) > 1:
                    expanded.append(part)
    return expanded


def _char_trigrams(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()
    grams: list[str] = []
    for word in cleaned.split():
        if len(word) < 3 or word in STOPWORDS:
            continue
        padded = f"^{word}$"
        for i in range(len(padded) - 2):
            grams.append(padded[i : i + 3])
    return grams


@dataclass(frozen=True)
class RetrievedChunk:
    chunk: KBChunk
    bm25_score: float
    dense_score: float
    rrf_score: float

    def to_trace_dict(self) -> dict[str, Any]:
        return {
            "chunk_id": self.chunk.chunk_id,
            "doc_id": self.chunk.doc_id,
            "doc_title": self.chunk.doc_title,
            "section": self.chunk.section,
            "citation": self.chunk.citation,
            "category": self.chunk.category,
            "bm25_score": round(self.bm25_score, 4),
            "dense_score": round(self.dense_score, 4),
            "rrf_score": round(self.rrf_score, 5),
            "snippet": self.chunk.snippet,
            "content": self.chunk.content,
        }


@dataclass(frozen=True)
class RetrievalResult:
    query: str
    chunks: list[RetrievedChunk]
    top_score: float
    sufficient_evidence: bool
    latency_ms: float

    def to_trace_dict(self) -> dict[str, Any]:
        return {
            "query": self.query,
            "chunks": [c.to_trace_dict() for c in self.chunks],
            "top_score": round(self.top_score, 5),
            "sufficient_evidence": self.sufficient_evidence,
            "latency_ms": round(self.latency_ms, 2),
        }


class HybridRetriever:
    """In-process Hybrid RAG index (BM25 + dense TF-IDF/n-gram cosine similarity + RRF)."""

    def __init__(self, kb_dir: Path, rrf_k: int = 60) -> None:
        self.kb_dir = kb_dir
        self.rrf_k = rrf_k
        self.docs: list[KBDocumentMeta] = []
        self.chunks: list[KBChunk] = []
        self._bm25: BM25Okapi | None = None
        self._vocab: dict[str, int] = {}
        self._idf: np.ndarray | None = None
        self._dense_matrix: np.ndarray | None = None
        self.rebuild()

    def rebuild(self) -> None:
        """Load Markdown KB articles and build both lexical and dense indices."""
        self.docs, self.chunks = load_knowledge_base(self.kb_dir)
        if not self.chunks:
            self._bm25 = None
            self._dense_matrix = None
            return

        corpus_texts = [
            f"{c.doc_title} {c.section} {c.category} {c.content}" for c in self.chunks
        ]
        tokenized_corpus = [tokenize(t) for t in corpus_texts]
        self._bm25 = BM25Okapi(tokenized_corpus)

        # Build dense vector matrix from word tokens + character trigrams (handles morphology & typos)
        doc_feature_counts: list[Counter[str]] = []
        df_counter: Counter[str] = Counter()
        for text, word_toks in zip(corpus_texts, tokenized_corpus, strict=True):
            feats = word_toks + _char_trigrams(text)
            counts = Counter(feats)
            doc_feature_counts.append(counts)
            df_counter.update(counts.keys())

        self._vocab = {feat: idx for idx, feat in enumerate(sorted(df_counter.keys()))}
        n_docs = len(self.chunks)
        idf = np.zeros(len(self._vocab), dtype=np.float32)
        for feat, idx in self._vocab.items():
            idf[idx] = math.log((1.0 + n_docs) / (1.0 + df_counter[feat])) + 1.0
        self._idf = idf

        matrix = np.zeros((n_docs, len(self._vocab)), dtype=np.float32)
        for row_idx, counts in enumerate(doc_feature_counts):
            for feat, count in counts.items():
                col_idx = self._vocab[feat]
                matrix[row_idx, col_idx] = (1.0 + math.log(count)) * idf[col_idx]
            norm = float(np.linalg.norm(matrix[row_idx]))
            if norm > 0:
                matrix[row_idx] /= norm
        self._dense_matrix = matrix

    def _encode_query(self, query: str) -> np.ndarray | None:
        if self._idf is None or not self._vocab:
            return None
        feats = tokenize(query) + _char_trigrams(query)
        counts = Counter(feats)
        vec = np.zeros(len(self._vocab), dtype=np.float32)
        for feat, count in counts.items():
            col_idx = self._vocab.get(feat)
            if col_idx is not None:
                vec[col_idx] = (1.0 + math.log(count)) * self._idf[col_idx]
        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec /= norm
        return vec

    def retrieve(self, query: str, top_k: int = 5) -> RetrievalResult:
        """Retrieve top_k chunks using BM25 + dense cosine similarity fused via RRF."""
        start = time.perf_counter()
        if not self.chunks or self._bm25 is None or self._dense_matrix is None:
            return RetrievalResult(
                query=query,
                chunks=[],
                top_score=0.0,
                sufficient_evidence=False,
                latency_ms=round((time.perf_counter() - start) * 1000, 2),
            )

        query_tokens = tokenize(query)
        bm25_scores = (
            np.asarray(self._bm25.get_scores(query_tokens), dtype=np.float32)
            if query_tokens
            else np.zeros(len(self.chunks), dtype=np.float32)
        )
        q_vec = self._encode_query(query)
        dense_scores = (
            self._dense_matrix @ q_vec
            if q_vec is not None
            else np.zeros(len(self.chunks), dtype=np.float32)
        )

        # Rank descending (only count positive signals in RRF so zero-match docs don't get fake ranks)
        bm25_order = [i for i in np.argsort(-bm25_scores).tolist() if bm25_scores[i] > 0]
        dense_order = [i for i in np.argsort(-dense_scores).tolist() if dense_scores[i] > 0.04]

        bm25_ranks = {doc_idx: rank + 1 for rank, doc_idx in enumerate(bm25_order)}
        dense_ranks = {doc_idx: rank + 1 for rank, doc_idx in enumerate(dense_order)}

        candidate_ids = set(bm25_ranks.keys()) | set(dense_ranks.keys())
        scored: list[RetrievedChunk] = []
        for idx in candidate_ids:
            rrf = 0.0
            if idx in bm25_ranks:
                rrf += 1.0 / (self.rrf_k + bm25_ranks[idx])
            if idx in dense_ranks:
                rrf += 1.0 / (self.rrf_k + dense_ranks[idx])
            scored.append(
                RetrievedChunk(
                    chunk=self.chunks[idx],
                    bm25_score=float(bm25_scores[idx]),
                    dense_score=float(dense_scores[idx]),
                    rrf_score=float(rrf),
                )
            )

        scored.sort(key=lambda item: (item.rrf_score, item.bm25_score, item.dense_score), reverse=True)
        top_chunks = scored[:top_k]

        top_rrf = top_chunks[0].rrf_score if top_chunks else 0.0
        top_bm25 = top_chunks[0].bm25_score if top_chunks else 0.0
        top_dense = top_chunks[0].dense_score if top_chunks else 0.0

        # Substantive query-term coverage check prevents brand/generic-word false positives
        brand_generic = {"nimbus", "nimbuscloud", "support", "help", "work", "works", "explain", "policy"}
        substantive_q = [t for t in set(query_tokens) if t not in brand_generic]
        coverage = 0.0
        if top_chunks and substantive_q:
            top_chunk = top_chunks[0].chunk
            top_doc_tokens = set(
                tokenize(f"{top_chunk.doc_title} {top_chunk.section} {top_chunk.content}")
            )
            matched = sum(1 for tok in substantive_q if tok in top_doc_tokens)
            coverage = matched / len(substantive_q)

        # Evidence sufficiency gate: require meaningful lexical/semantic overlap AND topic coverage
        sufficient = bool(top_chunks) and coverage >= 0.34 and (
            (top_bm25 >= 1.8 and top_dense >= 0.10)
            or top_dense >= 0.20
            or top_bm25 >= 3.5
        )

        return RetrievalResult(
            query=query,
            chunks=top_chunks,
            top_score=top_rrf,
            sufficient_evidence=sufficient,
            latency_ms=round((time.perf_counter() - start) * 1000, 2),
        )
