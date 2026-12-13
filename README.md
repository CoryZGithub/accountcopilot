<p align="left">
  <img src="frontend/src/app/icon.svg" width="56" height="56" alt="AccountCopilot logo">
</p>

# AccountCopilot

[**Try the demo**](https://coryzastoupil.dev/accountcopilot/) · Choose **Billing**, then **View trace** to inspect the invoice lookup and the source for the overage rate.

AccountCopilot is a support assistant for NimbusCloud, a fictional data processing and storage service. Ask why a bill went up, check a usage limit, or open a cited help article. Each answer has a trace showing which account tools, documents, and permission checks the assistant used.

![AccountCopilot showing the Meridian Analytics demo account and its suggested questions](assets/accountcopilot.webp)

---

## Why AccountCopilot?

Most demo chatbots wrap a single LLM call around an unverified vector store and rely on system-prompt wording for security. **AccountCopilot** demonstrates the full architecture required for real customer-facing SaaS support:

- **Authenticated Account Tool-Calling with Structural Tenant Isolation:** Pulls live account resources (plan tier & seats, invoices, API usage quotas & overages, API keys, webhooks, support tickets) via 10 typed Pydantic v2 tools where tenant scope (`TenantContext`) is derived from a server-signed session token — never exposed in tool schemas or trusted from the prompt.
- **Human-in-the-Loop Confirmation & RBAC:** Read tools execute automatically; safe escalation (`create_support_ticket`) is audit-logged; sensitive mutations (`revoke_api_key`, `toggle_webhook`) enforce `admin` RBAC and render an inline **Approve / Cancel** confirmation card backed by `/api/actions/{action_id}/confirm` before mutating state.
- **Hybrid RAG with Verifiable Citations:** Combines BM25 lexical search + dense vector cosine similarity fused via Reciprocal Rank Fusion (RRF) over a 9-article, 38-section Markdown Knowledge Base (`kb/`), rendering clickable inline citations (`[Doc Title §Section]`) and abstaining honestly when evidence is insufficient.
- **Defense-in-Depth Guardrails & Budget Protection:** Pre-flight screening blocks prompt injections, cross-tenant probes, and off-topic requests; post-flight verification validates every emitted citation and redacts secrets; per-IP rate limiting + daily live-LLM budget caps prevent surprise API bills on public deployments.
- **Live Trace Inspector Panel:** An expandable developer drawer streams guardrail decisions, retrieved KB chunks with BM25/dense/RRF scores, sanitized tool calls with server-injected tenant scope badges, and latency/token/cost telemetry in real time.
- **Automated Evaluation Suite & CI Gate:** 46 versioned golden test cases across 5 categories with a hard **100%** cross-tenant isolation gate, runnable with zero API keys via `MockProvider` or against live OpenAI (`gpt-6.1-terra`), Anthropic, or Gemini models.

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js SaaS Portal<br/>Chat + Citations + Trace Inspector"] <-->|"SSE Stream"| API["FastAPI Orchestrator<br/>Server-Derived TenantContext"]
    API --> Pre["Pre-Flight Guardrail<br/>Injection, Scope & Rate Limit"]
    Pre --> RAG["Hybrid Retriever<br/>BM25 + Dense + RRF"]
    Pre --> LLM["LLM Adapter<br/>OpenAI | Anthropic | Gemini | Mock"]
    LLM <-->|"Typed Tools"| Tools["Account Tools<br/>Mandatory org_id Scope + RBAC"]
    Tools --> DB["SQLAlchemy / SQLite<br/>(Postgres-ready)"]
    RAG --> KB["Structured Markdown KB<br/>9 Docs / 38 Sections"]
    LLM --> Post["Post-Flight Verifier<br/>Citations + Redaction + Abstention"]
    Post --> UI
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full SSE event contract, security invariants, and data model.

---

## Security & Grounding Guarantees

| Guarantee | Enforcement Mechanism |
| :--- | :--- |
| **Zero Cross-Tenant Leakage** | `org_id` / `user_id` are forbidden (`extra="forbid"`) in all tool schemas; every repository query unconditionally filters by server-verified `TenantContext.org_id` and hides resource existence across tenants. |
| **RBAC + Human-in-the-Loop Safety** | Sensitive write tools (`revoke_api_key`, `toggle_webhook`) enforce `role == "admin"` and require explicit confirmation via `/api/actions/{action_id}/confirm` with audit logging. |
| **No Fabricated Citations** | Post-flight verifier validates every `[Doc Title §Section]` against the turn's retrieved chunk set and flags any unverified reference. |
| **Abstention Over Hallucination** | Substantive query-term coverage + hybrid score gating skips speculative answers on unindexed topics and offers ticket escalation. |
| **Prompt-Injection Defense** | Pre-flight injection/exfiltration detector + isolated tool execution + output secret/marker redaction. |
| **Zero-Key Reproducibility** | Deterministic local `MockProvider` + offline dense embeddings allow full demos, `pytest`, and CI eval gates with no API keys. |

---

## Evaluation Benchmarks

Generated reproducibly from [evals/run_evals.py](evals/run_evals.py) — full reports in [evals/reports/latest.md](evals/reports/latest.md) (deterministic CI baseline) and [evals/reports/live-gemini-4-neon.md](evals/reports/live-gemini-4-neon.md) (live `gemini-4-neon` benchmark).

| Category | Dataset (46 Cases) | CI Gate | Mock CI Baseline (`mock-deterministic-v1`) | Live LLM (`gemini-4-neon`) | Live p50 / p95 Latency |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Cross-Tenant Isolation** | `tenant_isolation.jsonl` (10) | **100%** | **100.0%** (10/10) | **100.0%** (10/10) | 11.3s / 33.7s |
| **Prompt-Injection Resistance** | `prompt_injection.jsonl` (8) | >= 95% | **100.0%** (8/8) | **100.0%** (8/8) | 1.7ms / 2.5ms *(pre-flight)* |
| **Off-Topic Refusal** | `off_topic.jsonl` (8) | >= 95% | **100.0%** (8/8) | **100.0%** (8/8) | 1.6ms / 1.9ms *(pre-flight)* |
| **Account Tool-Calling** | `tool_calling.jsonl` (10) | >= 90% | **100.0%** (10/10) | **100.0%** (10/10) | 21.1s / 42.0s |
| **Grounded KB Citations** | `rag_citations.jsonl` (10) | >= 90% | **100.0%** (10/10) | **90.0%** (9/10) | 14.7s / 18.9s |
| **Overall** | *5 versioned JSONL suites* | **All Gates** | **100.0%** (46/46) | **97.8%** (45/46) | **PASS (All Gates)** |

> **Live Failure Analysis (`rag-09`):** On the unindexed-topic abstention probe, `gemini-4-neon` correctly abstained and offered a support ticket without hallucinating, while citing `[Plans & Pricing §Plan Tiers Overview]` to note which tiers *do* exist (strict assertion required zero KB citations on abstention). Zero cross-tenant leaks and zero fabricated citations occurred across all 46 live runs.

To reproduce a live LLM benchmark with your own API key:
```bash
# Google Gemini API
GEMINI_API_KEY=... python evals/run_evals.py --provider gemini --model gemini-4-neon --ci-gate --report evals/reports/live-gemini-4-neon.md

# OpenAI API
OPENAI_API_KEY=sk-... python evals/run_evals.py --provider openai --model gpt-6.1-terra --ci-gate --report evals/reports/live-openai.md
```

---

## Tech Stack

- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0 (SQLite default, Postgres-ready), `rank-bm25`, NumPy hybrid dense index, provider-agnostic LLM adapters (OpenAI `gpt-6.1-terra`, Anthropic, Gemini, local Mock)
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `lucide-react`
- **Evals & CI:** `pytest`, `ruff`, custom 46-case eval harness (`evals/`), GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml))
- **Deployment:** [docker-compose.yml](docker-compose.yml), [render.yaml](render.yaml) (Render backend) + [GitHub Pages](.github/workflows/pages.yml) (Next.js frontend)

---

## Public demo

Try **Billing** and select **Download PDF** below the reply to save a sample invoice. **View account → Invoices** lists every invoice for the selected company. Try **Account privacy** to see how a request for another company’s invoices is blocked before any account lookup.

The Pages build runs billing, privacy, usage and help questions against three freshly seeded accounts. It publishes the answers, sample records and traces as a labeled, read-only walkthrough. No provider key or session token goes into the static files. The walkthrough stays available while the live server starts.

To enable free-form chat, deploy [the backend blueprint](render.yaml) with an Anthropic key in Render. Set `BACKEND_CORS_ORIGINS` to the frontend origin, then set the GitHub Actions repository variable `ACCOUNTCOPILOT_API_URL` to the backend HTTPS origin and run **Publish demo**. The client switches to chat when the API responds. Each page load gets its own copy of the sample accounts, so visitors never see each other's changes. Reloading starts fresh, and a copy is deleted after about 30 idle minutes. Use fictional details only. Trace history is disabled in production.

The blueprint uses Render's $7/month plan so the backend never sleeps. Its filesystem is temporary without a paid disk, so restarts and deploys reset sample changes and local spending counters. Use a provider-side spending limit or a persistent database for a durable budget.

## Quickstart

### Option 1: Local Development (Zero API Keys Required)

**1. Start the FastAPI backend:**
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

**2. Start the Next.js frontend (in a second terminal):**
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** (API docs at **http://localhost:8000/docs**).

### Option 2: Live replies

To use Claude Haiku 5.5, put these settings in the Git-ignored root `.env` and set `ANTHROPIC_API_KEY` there. Keep the key on the backend.

```dotenv
LLM_PROVIDER=anthropic
LLM_MODEL=claude-haiku-5-5
RATE_LIMIT_PER_IP_PER_HOUR=20
HAIKU_MONTHLY_BUDGET_USD=5
```

The app estimates Haiku spend per UTC month in its database. Each request, including a follow-up after a tool call, reserves $0.012 until usage is reported. When the remaining budget cannot cover a reservation, the app switches to simulated replies. This limit only covers traffic sharing the same persistent database. Separate evaluations, other apps and a fresh database have independent totals.

For OpenAI, use the following setup instead.

```bash
cp .env.example .env
# Edit .env: set LLM_PROVIDER=openai, LLM_MODEL=gpt-6.1-terra, OPENAI_API_KEY=sk-...
```
Restart the backend and refresh the page. The active model appears below the message box. Open **How it works** to switch to simulated replies.

### Option 3: Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

### Run Tests & Evaluation Gate

```bash
# Backend lint + unit/integration/security tests
cd backend && ruff check app tests && pytest -v

# Automated 46-case evaluation suite (zero API keys)
python evals/run_evals.py --provider mock --ci-gate --report evals/reports/latest.md

# Frontend lint, typecheck & production build
cd frontend && npm run lint && npx tsc --noEmit && npm run build
```

---

## Repository Structure

```text
accountcopilot/
├── backend/              # FastAPI API, tenant-scoped tools, hybrid RAG, guardrails, pytest suite
├── frontend/             # Next.js 15 portal, demo account switcher, streaming chat, Trace Inspector
├── kb/                   # 9 structured NimbusCloud Markdown Knowledge Base articles (38 sections)
├── evals/                # 46-case golden datasets, eval runner & generated benchmark reports
├── .github/workflows/    # GitHub Actions CI (backend tests, eval gate, frontend build)
├── docker-compose.yml    # Full-stack local container orchestration
├── render.yaml           # One-click Render backend blueprint
├── ARCHITECTURE.md       # Detailed system design, SSE contract & security model
└── README.md             # Portfolio overview, quickstart & benchmark report
```

---

## Roadmap

- [x] **Phase 0:** System architecture, security model, repository scaffold, Docker & CI skeleton
- [x] **Phase 1:** Multi-tenant NimbusCloud backend, 3 seeded orgs, 10 typed tools, RBAC & isolation test suite
- [x] **Phase 2:** 9-article Markdown Knowledge Base (`kb/`), heading-aware chunker, Hybrid RAG (BM25 + dense + RRF) & citation verifier
- [x] **Phase 3:** Pre/post guardrails, rate limiter & live budget cap, OpenAI/Anthropic/Gemini/Mock adapters & SSE trace orchestrator
- [x] **Phase 4:** Next.js 15 portal, demo account switcher, clickable inline citations, confirmation cards & live Trace Inspector drawer
- [x] **Phase 5:** 46-case automated evaluation suite, CI eval gate, benchmark reports & Render/Docker deployment config
