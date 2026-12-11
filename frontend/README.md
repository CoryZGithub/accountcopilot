# AccountCopilot Frontend (NimbusCloud Portal)

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 SaaS support console for **AccountCopilot**.

## Features

- **Top Header Bar**: NimbusCloud / AccountCopilot branding, live backend health & provider badge (`Mock` / live LLM), `Auto / Mock` provider toggle (when a live provider is configured), **Demo Account Switcher** (resets chat & updates server Bearer session token for live multi-tenant isolation testing), and **Trace Inspector** drawer toggle.
- **Left Sidebar (Live Account Snapshot)**: Org plan card (plan tier, seat utilization, region, renewal date), API usage & storage progress bars, unpaid invoice alert badge, and a compact tabbed resource preview (`Billing`, `Keys`, `Hooks`, `Tickets`) that automatically refreshes after tool actions or confirmed writes.
- **Center Pane (AccountCopilot Chat)**: Categorized 1-click showcase prompts, streaming markdown responses with clickable inline KB citation pills (`[Doc Title §Section]`) opening a **Citation Source Modal**, inline **Human-in-the-Loop Confirmation Cards** (`Approve Action` / `Cancel`), and turn-by-turn trace selection.
- **Right Drawer (Live Trace Inspector)**: Real-time guardrail status banner (`PASS`, `BLOCKED_INJECTION`, `BLOCKED_OFF_TOPIC`, `BLOCKED_CROSS_TENANT`, `ABSTAINED`), post-flight grounding & verified citation stats, latency/token/cost telemetry, server-scoped account tool calls with expandable sanitized JSON payloads, and Hybrid RAG retrieval chunks with visual BM25 / Dense / RRF score bars.

## Local Development

```bash
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:8000`) to point at the FastAPI backend.

## Verification

```bash
npm run lint
npm run build
```
