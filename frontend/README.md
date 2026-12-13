# AccountCopilot Frontend (NimbusCloud Portal)

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 SaaS support console for **AccountCopilot**.

## Exploring the demo

- Start with a suggested question or type your own. Trying an example keeps your draft. **More examples** lists the available recordings during startup and adds live scenarios once connected.
- Choose **Usage** to see a breakdown of API calls and storage. Stripes mark the portion over quota. **View account** also shows seats.
- Use **Copy** beside a completed answer to copy its text and citation labels.
- Select the company name to switch between sample accounts. Each switch clears the conversation and uses a separate signed session.
- Open **View account** or the initials in the header for a summary of the service, plan and latest charges. Choose **Invoices**, **API keys**, **Webhooks** or **Support tickets** to inspect the records. Key IDs and webhook event names are under **Technical details**.
- Select a citation to read the source article. **View trace** opens the permission checks, account tool results, retrieval scores and timing for that answer.
- **How it works** explains the demo and lets you switch to simulated replies when a live model is configured.

## Local Development

```bash
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:8000`) to point at the FastAPI backend.

The signed demo session enables chat independently of the optional health check. Startup reads retry for up to 90 seconds. Visitors can use labeled recordings immediately. An explicitly submitted custom question waits for a matching signed session. Stopping, clearing or switching accounts cancels it. Chat submissions and account changes are never retried automatically.

When a billing reply or the expanded **Invoices** section shows an invoice, the browser prepares a PDF from the selected account’s summary. **Download PDF** saves it directly as `<invoice_id>.pdf`. The preview uses the same file. Only the blank stationery in `public/invoice-template.pdf` is shared across accounts. Run `python scripts/invoice_template.py` with ReportLab installed to regenerate it. The data placement is in `src/lib/invoice.ts`.

## Verification

```bash
npm run lint
npm run build
```

The Pages workflow also runs `node --test tests/startup.test.mjs` against the static export before publishing. To run it locally, build with the same environment variables and generated examples as the workflow, then install Chromium with `npx playwright-core install chromium --only-shell`. The tests intercept network requests and use no API credits.
