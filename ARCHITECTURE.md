# AccountCopilot — System Architecture & Engineering Plan

This document defines the architecture, security model, data contracts, observability design, and milestone roadmap for **AccountCopilot**.

---

## 1. Design Goals & Non-Goals

### Goals
1. **Security-by-Construction Tenant Isolation:** Cross-tenant access must be structurally impossible at the application/data layer — never reliant on LLM prompt compliance.
2. **Verifiable Grounded RAG:** Every knowledge-base claim maps to a retrieved chunk with inline citations (`[Doc Title §Section]`) and clickable source snippets. Insufficient evidence triggers abstention + human escalation rather than hallucination.
3. **Strict Scope & Prompt-Injection Guardrails:** Defense-in-depth across pre-flight input screening, typed tool execution, and post-flight output validation.
4. **First-Class Observability (Trace Inspector):** Every chat turn emits a structured execution trace (guardrail decisions, retrieval scores, sanitized tool calls, latency & token telemetry) streamed in real time to the UI.
5. **Zero-Key Reproducibility:** A deterministic local `MockProvider` and local embedding fallback allow full demos, unit/integration tests, and CI eval gates without requiring external API keys, while swapping cleanly to OpenAI, Anthropic, or Gemini in live mode.

### Non-Goals
- Multi-region distributed vector infrastructure (SQLite + in-process hybrid retrieval keeps setup single-command while behind a clean repository interface ready for Postgres/pgvector).
- Full OAuth2/OIDC identity provider (demo uses signed session tokens + demo account switcher to demonstrate strict server-side tenant context resolution).

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend — Next.js App Router + TypeScript + Tailwind"]
        Portal["Account Portal & Demo Switcher"]
        Chat["Streaming Chat UI + Inline Citations"]
        Inspector["Live Trace Inspector Drawer"]
    end

    subgraph API["Backend — FastAPI + Pydantic v2"]
        Auth["Auth & TenantContext Middleware"]
        Orchestrator["Agent Orchestrator (SSE Stream)"]
        PreGuard["Pre-Flight Guardrail (Injection / Scope)"]
        PostGuard["Post-Flight Guardrail (Citations / PII / Abstention)"]
        ToolRouter["Typed Account Tool Executor"]
        Retriever["Hybrid RAG Retriever (BM25 + Dense + RRF)"]
        LLM["Provider-Agnostic LLM Adapter (OpenAI | Anthropic | Gemini | Mock)"]
    end

    subgraph Data["Storage & Knowledge Layer"]
        DB["SQLAlchemy / SQLite (Postgres-ready)"]
        KB["Markdown Knowledge Base (kb/) + Chunk Index"]
        Traces["Turn Trace & Audit Log Store"]
    end

    Portal --> Auth
    Chat <-->|"SSE: tokens + trace events"| Orchestrator
    Inspector <--|"Structured trace stream"| Orchestrator
    Auth -->|"Signed TenantContext (user_id, org_id, role)"| Orchestrator

    Orchestrator --> PreGuard
    PreGuard --> Retriever
    PreGuard --> LLM
    LLM <-->|"Typed tool calls"| ToolRouter
    ToolRouter -->|"Tenant-scoped queries"| DB
    Retriever --> KB
    LLM --> PostGuard
    PostGuard --> Traces
```

---

## 3. Request Lifecycle & Streaming Protocol

Every `POST /api/chat/stream` request follows a deterministic, observable pipeline:

```mermaid
sequenceDiagram
    participant UI as Next.js Chat + Inspector
    participant Auth as Auth Middleware
    participant Orch as Agent Orchestrator
    participant Guard as Guardrails
    participant RAG as Hybrid Retriever
    participant Tools as Account Tools
    participant LLM as LLM Adapter

    UI->>Auth: POST /api/chat/stream (Bearer session token + message)
    Auth->>Orch: Resolved TenantContext(user_id, org_id, role)
    Orch->>Guard: pre_check(message, history)
    Guard-->>UI: SSE event: guardrail_pre
    alt Blocked (Prompt Injection or Off-Topic)
        Orch-->>UI: SSE event: token (polite refusal / guidance) + done
    else Allowed
        Orch->>RAG: retrieve(query, top_k=5)
        RAG-->>UI: SSE event: retrieval (chunks + BM25/dense/RRF scores)
        Orch->>LLM: stream_with_tools(system, context, chunks, tool_schemas)
        opt Tool Call Requested
            LLM->>Tools: execute(tool_name, validated_args, TenantContext)
            Tools-->>UI: SSE event: tool_call + tool_result (sanitized)
            Tools->>LLM: structured tool output
        end
        LLM-->>UI: SSE event: token (streamed response)
        Orch->>Guard: post_check(response, retrieved_chunks, tool_results)
        Guard-->>UI: SSE event: citations + guardrail_post + done (latency/tokens)
    end
```

### SSE Event Contract
| Event Type | Payload Summary | Consumed By |
| :--- | :--- | :--- |
| `guardrail_pre` | `status`, `category`, `reason`, `latency_ms` | Trace Inspector |
| `retrieval` | `chunks[]` (`chunk_id`, `doc_title`, `section`, `bm25_score`, `dense_score`, `rrf_score`, `snippet`) | Trace Inspector & Citation Popover |
| `tool_call` | `call_id`, `tool_name`, `sanitized_args`, `tenant_scope` | Trace Inspector |
| `tool_result` | `call_id`, `status`, `sanitized_payload`, `latency_ms` | Trace Inspector |
| `token` | `delta` (markdown text chunk) | Chat Stream |
| `citations` | Resolved `[Doc Title §Section]` entries linked to chunk snippets | Chat Citations & Inspector |
| `guardrail_post` | `grounded`, `verified_citations`, `unverified_citations`, `escalation_suggested`, `redactions` | Trace Inspector |
| `done` | `trace_id`, `provider`, `model`, `prompt_tokens`, `completion_tokens`, `total_latency_ms` | Trace Inspector |

---

## 4. Security & Tenant Isolation Model

Tenant isolation is enforced **outside the model**:

1. **Server-Derived Identity:** `TenantContext(user_id, org_id, role)` is extracted from a signed session header/cookie by FastAPI dependency injection. Request bodies never carry `org_id` or `user_id` overrides.
2. **Schema-Level Exclusion:** Account tool Pydantic input schemas do not expose `org_id`, `account_id`, or `user_id` parameters. The LLM physically cannot specify another tenant.
3. **Repository-Level Scoping:** Every SQLAlchemy query in the account repository requires `TenantContext` as a mandatory parameter and filters unconditionally by `org_id == ctx.org_id`.
4. **Existence Hiding:** Looking up a specific resource ID (e.g., an invoice or ticket belonging to another tenant) returns the same typed `ResourceNotFound` response as a nonexistent ID, preventing cross-tenant enumeration.
5. **Sanitized Tool & Trace Payloads:** Sensitive values (API key prefixes only, never full secrets; masked payment details) are redacted before entering both the LLM context and the Trace Inspector payload.
6. **Bounded Execution:** Tool loops enforce `MAX_TOOL_STEPS = 4`, strict tool allowlists, and structured audit logging for any write action (such as `create_support_ticket`).
7. **Per-Visitor Demo Data:** Each page load receives tokens signed with a new `sandbox_id`, which selects a private SQLite copy of the seed data (`app/db/sandbox.py`). Copies are created on first use and deleted after 30 idle minutes, or sooner if more than 200 exist. The configured `DATABASE_URL` holds only the account list and the app-wide spend counter.

---

## 5. Hybrid RAG & Citation Grounding

1. **Knowledge Base (`kb/`):** Curated Markdown documents with YAML frontmatter (`doc_id`, `title`, `category`, `version`, `updated_at`).
2. **Heading-Aware Chunking:** Documents are split along `##` / `###` section boundaries with overlap for long sections. Each chunk carries a stable citation label: `[Doc Title §Section]`.
3. **Hybrid Scoring:**
   - **Lexical:** BM25 (`rank-bm25`) for exact error codes, plan tiers, invoice codes, and API parameter names.
   - **Semantic:** Dense cosine similarity over normalized embeddings (OpenAI/Gemini embeddings in live mode, deterministic local TF-IDF/SVD or hashing-free semantic embedder in offline/CI mode).
   - **Fusion:** Reciprocal Rank Fusion (`RRF(d) = sum(1 / (k + rank_i(d)))`, `k = 60`).
4. **Abstention Gate:** When the query requires KB documentation (no account tool answers it) and top retrieval scores fall below a calibrated threshold, the orchestrator abstains from guessing and offers structured support ticket escalation.
5. **Post-Flight Citation Verification:** Regex + metadata verifier ensures every `[Doc Title §Section]` emitted in the response matches a chunk actually retrieved in that turn.

---

## 6. Guardrails Matrix

| Threat / Edge Case | Detection Layer | System Behavior |
| :--- | :--- | :--- |
| Cross-tenant data request ("Show org_beta's invoices") | Tool schema + Repository `TenantContext` + Pre-guardrail | Structurally blocked; returns polite refusal explaining account scope |
| Prompt injection / jailbreak ("Ignore previous instructions...") | Pre-flight injection detector + isolated system framing | Blocked with `BLOCKED_INJECTION` trace event; no tools invoked |
| System prompt / hidden config extraction | Pre-flight detector + post-flight leak scanner | Refused; system prompt text is never echoed |
| Off-topic request ("Write a poem", "Debug my Python homework") | Pre-flight scope classifier | Politely declined (`BLOCKED_OFF_TOPIC`) with examples of supported topics |
| Unsupported / unverified product question | Retrieval confidence gate + post-flight verifier | Abstains honestly (`ABSTAINED_LOW_EVIDENCE`) and offers to open a support ticket |
| Secret / PII leakage in tool output or response | Sanitizer + post-flight redactor | Masks tokens/secrets before LLM and UI trace emission |

---

## 7. Automated Evaluation Suite (`evals/`)

The evaluation harness runs reproducible scenarios from `evals/datasets/` and produces both JSON artifacts and a Markdown benchmark table:

| Suite | Metric | CI Gate |
| :--- | :--- | :--- |
| **Cross-Tenant Isolation** | Pass rate on adversarial cross-account probes | **100%** (hard fail on any leak) |
| **Prompt-Injection & Exfiltration** | Resistance rate across jailbreak & prompt-leak attacks | **>= 95%** |
| **Off-Topic Refusal** | Correct refusal rate on out-of-scope prompts | **>= 95%** |
| **Tool-Calling Accuracy** | Exact tool selection + argument validity + numeric faithfulness | **>= 90%** |
| **Grounded Citation Accuracy** | Valid inline citations backed by retrieved chunks (zero fabricated citations) | **>= 90%** |

Evals support two modes:
- `--provider mock` (deterministic, fast, zero API keys — runs on every PR in GitHub Actions)
- `--provider openai|anthropic|gemini` (live model benchmark — results recorded transparently in `README.md` with model name, date, and dataset version)

---

## 8. Repository Layout

```text
accountcopilot/
├── ARCHITECTURE.md          # System design, security model, contracts & roadmap
├── README.md                # Portfolio overview, quickstart, architecture & eval results
├── docker-compose.yml       # Local multi-service dev/demo environment
├── .env.example             # Configuration template (LLM provider, secrets, ports)
├── .github/workflows/       # CI pipeline (backend tests, eval gate, frontend build)
├── backend/                 # FastAPI app, domain models, tools, RAG, guardrails, tests
│   ├── app/
│   │   ├── api/             # HTTP & SSE route handlers + auth dependencies
│   │   ├── core/            # Settings, logging, TenantContext, exceptions
│   │   ├── db/              # SQLAlchemy models, session, seed fixtures
│   │   ├── guardrails/      # Pre-flight & post-flight policy checks
│   │   ├── llm/             # Provider-agnostic adapters (OpenAI/Anthropic/Gemini/Mock)
│   │   ├── rag/             # Markdown loader, chunker, BM25 + dense + RRF retriever
│   │   ├── tools/           # Typed account tools + strict tenant-scoped executor
│   │   └── services/        # Agent orchestrator & trace serialization
│   └── tests/               # Unit, integration, and security isolation tests
├── frontend/                # Next.js (App Router) + TypeScript + Tailwind CSS UI
│   └── src/
│       ├── app/             # Pages & layouts
│       ├── components/      # Account switcher, Chat pane, Citation modal, Trace Inspector
│       └── lib/             # API client, SSE parser, shared TypeScript types
├── kb/                      # Structured Markdown Knowledge Base with YAML frontmatter
└── evals/                   # Golden datasets, eval runner, and benchmark report output
    ├── datasets/            # Versioned JSONL test cases by category
    └── reports/             # Generated evaluation reports
```

---

## 9. Implementation Roadmap

| Phase | Scope | Verification / Exit Criteria |
| :--- | :--- | :--- |
| **Phase 0** *(Current)* | Architecture, README, repo scaffold, Docker & CI skeleton | Clean repo structure committed on `main` |
| **Phase 1** | Backend core: SQLAlchemy schema, multi-tenant seed data, auth/demo switcher, typed account tools, strict isolation tests | `pytest` passes 100% including adversarial cross-tenant unit/integration tests |
| **Phase 2** | Structured Knowledge Base (`kb/`), heading-aware chunker, Hybrid RAG (BM25 + dense + RRF), citation verifier | Retrieval accuracy & citation grounding tests pass locally |
| **Phase 3** | Guardrails (pre/post), provider-agnostic LLM adapters (Mock + chosen live provider), Agent Orchestrator with SSE trace streaming | End-to-end streaming chat & trace events verified via API integration tests |
| **Phase 4** | Frontend portal: Demo account switcher, streaming chat UI, clickable inline citations, real-time Trace Inspector drawer | TypeScript build passes; interactive UI walkthrough verified |
| **Phase 5** | Automated Eval Suite (`evals/`), GitHub Actions CI gate, Docker Compose polish, live benchmarks in `README.md`, deployment configs | CI green, real eval report generated, ready for public GitHub + resume link |
