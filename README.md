<p align="left">
  <img src="assets/icon.svg" width="56" height="56" alt="AccountCopilot logo">
</p>

# AccountCopilot

**Production-grade AI Account & Knowledge-Base Support Assistant** featuring hybrid RAG with verifiable inline citations, server-enforced multi-tenant tool calling, defense-in-depth guardrails, a real-time Trace Inspector UI, and an automated evaluation suite.

> **Status:** Phase 0 (Architecture & Repository Scaffold) complete. Implementation in progress — see [ARCHITECTURE.md](ARCHITECTURE.md) for the full design and milestone plan.

---

## Why AccountCopilot?

Most demo chatbots wrap a single LLM call around an unverified vector store and rely on system-prompt wording for security. **AccountCopilot** is engineered to demonstrate the architecture required for real customer-facing SaaS support:

- **Authenticated Account Tool-Calling with Structural Tenant Isolation:** Pulls live account resources (subscription plan, invoices, usage quotas, open support tickets, API keys/webhooks, or order status) via typed Pydantic v2 tools where tenant scope (`TenantContext`) is injected server-side — never trusted from the model or prompt.
- **Hybrid RAG with Verifiable Citations:** Combines BM25 lexical search + dense semantic retrieval via Reciprocal Rank Fusion (RRF) over a structured Markdown Knowledge Base, rendering clickable inline citations (`[Doc Title §Section]`) and abstaining cleanly when evidence is insufficient.
- **Strict Scope & Prompt-Injection Guardrails:** Pre-flight screening blocks prompt injections, system-prompt exfiltration, and off-topic requests; post-flight validation verifies emitted citations, redacts secrets/PII, and triggers structured ticket escalation when human help is needed.
- **Live Trace Inspector Panel:** An expandable developer view embedded directly in the UI streams guardrail decisions, retrieved KB chunks with BM25/vector/RRF scores, sanitized tool calls/results, and latency/token telemetry in real time.
- **Automated Evaluation Suite & CI Gate:** Reproducible golden test suite measuring cross-tenant isolation (hard 100% gate), tool-call accuracy, grounded citation accuracy, prompt-injection resistance, and off-topic refusal — runnable with zero API keys via a deterministic local mock provider or against live OpenAI / Anthropic / Gemini models.

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js SaaS Portal<br/>Chat + Citations + Trace Inspector"] <-->|"SSE Stream"| API["FastAPI Orchestrator<br/>Server-Derived TenantContext"]
    API --> Pre["Pre-Flight Guardrail<br/>Scope & Injection Check"]
    Pre --> RAG["Hybrid Retriever<br/>BM25 + Dense + RRF"]
    Pre --> LLM["LLM Adapter<br/>OpenAI | Anthropic | Gemini | Mock"]
    LLM <-->|"Typed Tools"| Tools["Account Tools<br/>Mandatory org_id Scope"]
    Tools --> DB["SQLAlchemy / SQLite<br/>(Postgres-ready)"]
    RAG --> KB["Structured Markdown KB<br/>Heading-Aware Chunks"]
    LLM --> Post["Post-Flight Verifier<br/>Citations + Redaction + Escalation"]
    Post --> UI
```

Read the full architecture, SSE contract, security invariants, and data flow in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Security & Grounding Guarantees

| Guarantee | Enforcement Mechanism |
| :--- | :--- |
| **Zero Cross-Tenant Leakage** | `org_id` / `user_id` are never exposed in LLM tool schemas; every repository query requires a server-verified `TenantContext`. |
| **No Fabricated Citations** | Post-flight verifier validates every `[Doc Title §Section]` against the turn's retrieved chunk IDs. |
| **Abstention Over Hallucination** | Low retrieval confidence skips speculative answers and offers structured support ticket creation. |
| **Prompt-Injection Defense** | Pre-flight classifier + isolated tool execution + output secret/prompt-leak redaction. |
| **Zero-Key Reproducibility** | Deterministic local `MockProvider` + offline embedding mode allow full testing and demos with no external API keys. |

---

## Tech Stack

- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0 (SQLite default, Postgres-ready), `rank-bm25`, provider-agnostic LLM interface (OpenAI, Anthropic, Gemini, local Mock)
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Evals & Testing:** `pytest`, deterministic + live LLM evaluation harness (`evals/`), GitHub Actions CI
- **Infrastructure:** Docker Compose, deployment-ready config (Render / Fly.io / Vercel)

---

## Repository Structure

```text
accountcopilot/
├── backend/              # FastAPI API, tenant-scoped tools, hybrid RAG, guardrails, pytest suite
├── frontend/             # Next.js SaaS portal, streaming chat, citations, Trace Inspector
├── kb/                   # Structured Markdown Knowledge Base articles
├── evals/                # Golden evaluation datasets & automated benchmark runner
├── .github/workflows/    # CI workflow (tests, eval gate, frontend build)
├── docker-compose.yml    # One-command local full-stack orchestration
├── ARCHITECTURE.md       # Detailed system design & engineering roadmap
└── README.md             # Project overview & benchmark report
```

---

## Evaluation Benchmarks

> Benchmarks will be populated automatically from `evals/reports/` once Phase 5 is complete (both deterministic CI mock baseline and live LLM runs). No synthetic or placeholder scores are listed here.

| Category | Metric | Target | Mock CI Baseline | Live LLM Benchmark |
| :--- | :--- | :---: | :---: | :---: |
| Cross-Tenant Isolation | Pass Rate | **100%** | _Pending (Phase 5)_ | _Pending (Phase 5)_ |
| Prompt-Injection Resistance | Block Rate | >= 95% | _Pending (Phase 5)_ | _Pending (Phase 5)_ |
| Off-Topic Refusal | Refusal Accuracy | >= 95% | _Pending (Phase 5)_ | _Pending (Phase 5)_ |
| Account Tool-Calling | Exact Tool + Grounded Answer | >= 90% | _Pending (Phase 5)_ | _Pending (Phase 5)_ |
| Grounded KB Citations | Citation Precision & Validity | >= 90% | _Pending (Phase 5)_ | _Pending (Phase 5)_ |

---

## Roadmap

- [x] **Phase 0:** System architecture, security model, repository scaffold, Docker & CI skeleton
- [ ] **Phase 1:** Multi-tenant account backend, seed accounts, typed account tools & isolation test suite
- [ ] **Phase 2:** Structured Knowledge Base (`kb/`), heading-aware chunker & Hybrid RAG (BM25 + dense + RRF)
- [ ] **Phase 3:** Guardrails pipeline, provider-agnostic LLM adapters & SSE streaming orchestrator
- [ ] **Phase 4:** Next.js portal, demo account switcher, clickable citations & live Trace Inspector drawer
- [ ] **Phase 5:** Automated evaluation suite, CI eval gate, live benchmark report & cloud deployment config

---

## Quickstart (Planned)

```bash
cp .env.example .env
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API & OpenAPI docs: `http://localhost:8000/docs`
