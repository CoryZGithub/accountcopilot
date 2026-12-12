# AccountCopilot Frontend (NimbusCloud Portal)

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 SaaS support console for **AccountCopilot**.

## Exploring the demo

- Start with a suggested question or type your own. **More examples** includes permission checks and a key revocation that requires confirmation.
- Select the company name to switch between sample accounts. Each switch clears the conversation and uses a separate signed session.
- Open **View account** or the initials in the header for billing, usage, keys, webhooks and tickets.
- Select a citation to read the source article. **View trace** opens the permission checks, account tool results, retrieval scores and timing for that answer.
- **How it works** explains the demo and lets you switch to simulated replies when a live model is configured.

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
