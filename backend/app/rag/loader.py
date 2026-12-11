"""Heading-aware Markdown Knowledge Base loader and chunker."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

FRONTMATTER_RE = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.DOTALL)
HEADING_RE = re.compile(r"^(#{2,3})\s+(.+?)\s*$", re.MULTILINE)


@dataclass(frozen=True)
class KBDocumentMeta:
    doc_id: str
    title: str
    category: str
    version: str
    updated_at: str
    sections: list[str]


@dataclass(frozen=True)
class KBChunk:
    chunk_id: str
    doc_id: str
    doc_title: str
    section: str
    citation: str
    category: str
    updated_at: str
    content: str
    snippet: str


def _make_snippet(text: str, max_chars: int = 240) -> str:
    compact = re.sub(r"\s+", " ", text).strip()
    if len(compact) <= max_chars:
        return compact
    return compact[: max_chars - 1].rsplit(" ", 1)[0] + "…"


def _split_long_section(text: str, max_words: int = 280, overlap_words: int = 40) -> list[str]:
    words = text.split()
    if len(words) <= max_words:
        return [text.strip()]
    pieces: list[str] = []
    start = 0
    while start < len(words):
        end = min(len(words), start + max_words)
        pieces.append(" ".join(words[start:end]).strip())
        if end == len(words):
            break
        start = max(0, end - overlap_words)
    return pieces


def parse_kb_file(path: Path) -> tuple[KBDocumentMeta, list[KBChunk]]:
    """Parse one KB Markdown file with YAML frontmatter into heading-aware chunks."""
    raw = path.read_text(encoding="utf-8")
    frontmatter: dict[str, Any] = {}
    body = raw

    match = FRONTMATTER_RE.match(raw)
    if match:
        frontmatter = yaml.safe_load(match.group(1)) or {}
        body = raw[match.end() :]

    doc_id = str(frontmatter.get("doc_id") or path.stem)
    title = str(frontmatter.get("title") or path.stem.replace("-", " ").title())
    category = str(frontmatter.get("category") or "general")
    version = str(frontmatter.get("version") or "1.0")
    updated_at = str(frontmatter.get("updated_at") or "")

    # Strip top-level H1 if present
    body = re.sub(r"^#\s+.+?\n", "", body.lstrip(), count=1)

    headings = list(HEADING_RE.finditer(body))
    sections: list[str] = []
    chunks: list[KBChunk] = []

    if not headings:
        text = body.strip()
        if text:
            sections.append("Overview")
            chunks.append(
                KBChunk(
                    chunk_id=f"{doc_id}::overview::0",
                    doc_id=doc_id,
                    doc_title=title,
                    section="Overview",
                    citation=f"[{title} §Overview]",
                    category=category,
                    updated_at=updated_at,
                    content=text,
                    snippet=_make_snippet(text),
                )
            )
    else:
        for idx, h_match in enumerate(headings):
            section_name = h_match.group(2).strip()
            start_pos = h_match.end()
            end_pos = headings[idx + 1].start() if idx + 1 < len(headings) else len(body)
            section_body = body[start_pos:end_pos].strip()
            if not section_body:
                continue
            sections.append(section_name)
            slug = re.sub(r"[^a-z0-9]+", "-", section_name.lower()).strip("-")
            pieces = _split_long_section(section_body)
            for piece_idx, piece in enumerate(pieces):
                chunks.append(
                    KBChunk(
                        chunk_id=f"{doc_id}::{slug}::{piece_idx}",
                        doc_id=doc_id,
                        doc_title=title,
                        section=section_name,
                        citation=f"[{title} §{section_name}]",
                        category=category,
                        updated_at=updated_at,
                        content=piece,
                        snippet=_make_snippet(piece),
                    )
                )

    meta = KBDocumentMeta(
        doc_id=doc_id,
        title=title,
        category=category,
        version=version,
        updated_at=updated_at,
        sections=sections,
    )
    return meta, chunks


def load_knowledge_base(kb_dir: Path) -> tuple[list[KBDocumentMeta], list[KBChunk]]:
    """Load all structured Markdown articles from `kb_dir`, ignoring README.md."""
    if not kb_dir.exists():
        return [], []
    docs: list[KBDocumentMeta] = []
    chunks: list[KBChunk] = []
    for path in sorted(kb_dir.glob("*.md")):
        if path.name.lower() == "readme.md":
            continue
        meta, file_chunks = parse_kb_file(path)
        docs.append(meta)
        chunks.extend(file_chunks)
    return docs, chunks
