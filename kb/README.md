# Knowledge Base (`kb/`)

Structured Markdown articles indexed by AccountCopilot's Hybrid RAG retriever (`BM25 + Dense + RRF`).

## Document Convention

Every article uses YAML frontmatter and explicit `##` / `###` section headings so the chunker can produce deterministic, verifiable inline citations (`[Doc Title §Section]`):

```markdown
---
doc_id: billing-and-invoices
title: Billing & Invoices
category: billing
version: "1.0"
updated_at: "2026-12-09"
---

## Plan Upgrades and Proration
...
```

> Domain-specific articles will be populated in **Phase 2** once the sample SaaS domain is selected.
