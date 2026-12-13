import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright-core";

// Exercise the actual static export without contacting a provider or a live account.
const out = path.resolve(process.env.PAGES_OUTPUT || "out");
const root = "https://demo.test/accountcopilot/";
const samples = JSON.parse(await readFile(path.join(out, "examples.json"), "utf8"));
const accounts = samples.map(({ account }) => ({ ...account, session_token: "test-session" }));
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

async function openDemo(t, { healthDown = false, sessions, chat, colorScheme = "light" } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme });
  t.after(() => page.close());
  page.setDefaultTimeout(10_000);
  await page.clock.install();
  const headers = { "access-control-allow-origin": "*" };
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(root)) {
      const file = url.pathname.slice(new URL(root).pathname.length) || "index.html";
      return route.fulfill({ path: path.join(out, file) });
    }
    switch (url.pathname) {
      case "/health":
        if (healthDown) return route.abort();
        return route.fulfill({ headers, json: { status: "ok", llm_provider: "anthropic", llm_model: "test-model" } });
      case "/api/auth/demo-accounts":
        return sessions ? sessions(route, headers) : route.fulfill({ headers, json: { accounts } });
      case "/api/account/summary":
        return route.fulfill({ headers, json: samples[0].summary });
      case "/api/chat/stream":
        return chat ? chat(route, headers) : route.abort();
      default:
        return route.abort();
    }
  });
  await page.goto(root);
  return page;
}

test("night mode follows the system until overridden and preserves a draft", async t => {
  const page = await openDemo(t, { colorScheme: "dark" });
  const toggle = page.getByRole("button", { name: "Night mode" });
  const input = page.getByLabel("Ask AccountCopilot");
  await input.fill("My invoice");
  await page.getByRole("button", { name: "Night mode", pressed: true }).waitFor();
  const scheme = () => page.evaluate(() => getComputedStyle(document.body).colorScheme);
  assert.equal(await scheme(), "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "Night mode", pressed: false }).waitFor();
  assert.equal(await scheme(), "light");
  await toggle.press("Space");
  assert.equal(await scheme(), "dark");
  assert.equal(await input.inputValue(), "My invoice");
  await page.reload();
  await page.getByRole("button", { name: "Night mode", pressed: true }).waitFor();
  assert.equal(await scheme(), "dark");
  await toggle.click();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await page.locator(".suggestion:enabled").first().waitFor();
  assert.equal(await scheme(), "light");
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
});

test("night mode works for this visit if storage is unavailable", async t => {
  const page = await openDemo(t);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage blocked"); } });
  });
  await page.reload();
  await page.locator(".suggestion:enabled").first().waitFor();
  const toggle = page.getByRole("button", { name: "Night mode" });
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
});

test("a failed health check cannot block a valid session", async t => {
  const page = await openDemo(t, { healthDown: true });
  await page.getByLabel("Ask AccountCopilot").fill("My invoice");
  await page.locator("button.send:enabled").waitFor();
  assert.equal(await page.locator(".workspace [role=alert]").count(), 0);
  assert.doesNotMatch(await page.locator(".disclosure").innerText(), /simulated/i);
});

test("trying a live example preserves the draft and copies only the rendered answer", async t => {
  const page = await openDemo(t, {
    chat: (route, headers) => route.fulfill({
      headers, contentType: "text/event-stream", body: Object.values(samples[0].turns)[0],
    }),
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async text => { window.copiedText = text; },
    } });
  });
  const draft = page.getByLabel("Ask AccountCopilot");
  await draft.fill("Keep my unfinished question");
  await page.locator("button.send:enabled").waitFor();
  await page.getByRole("button", { name: /Billing/ }).click();
  await page.getByRole("button", { name: "Copy answer" }).click();
  assert.equal(await draft.inputValue(), "Keep my unfinished question");
  const copied = await page.evaluate(() => window.copiedText);
  assert.equal(copied, await page.locator(".answer .prose").innerText());
  assert.match(copied, /INV-2026-1201/);
  assert.doesNotMatch(copied, /\*\*|Download PDF|View trace/);
});

test("recorded usage shows overages and stays scoped when accounts change", async t => {
  const page = await openDemo(t, { sessions: route => route.abort(), colorScheme: "dark" });
  await page.getByRole("button", { name: "More examples" }).click();
  const menu = page.getByRole("dialog");
  assert.equal(await menu.locator(".library button").count(), Object.keys(samples[0].turns).length);
  await menu.getByRole("button", { name: /API quota/ }).click();
  const usage = page.getByRole("region", { name: "Plan usage" });
  await usage.waitFor();
  assert.match(await usage.innerText(), /118\.5%/);
  assert.match(await usage.innerText(), /185,000 calls over quota/);
  await page.locator(".org-picker").click();
  await page.locator(".account-option").nth(1).click();
  await page.getByRole("button", { name: "View account", exact: true }).click();
  await usage.waitFor();
  assert.match(await usage.innerText(), /42\.1%/);
  assert.doesNotMatch(await usage.innerText(), /over quota|185,000/);
});

test("account overview explains the bill and leads to readable connection and ticket details", async t => {
  const page = await openDemo(t, { sessions: route => route.abort() });
  await page.setViewportSize({ width: 1180, height: 840 });
  await page.getByRole("button", { name: "View account", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Account details" });
  const seats = panel.getByRole("listitem").filter({ hasText: "Seats" });
  assert.match(await seats.innerText(), /19 of 25/);
  assert.doesNotMatch(await seats.innerText(), /%/);
  assert.match(await panel.innerText(), /analytics reports/);
  assert.match(await panel.innerText(), /\$299 for monthly data processing and storage plus \$74 for 185,000 extra requests at \$0\.40 per 1,000/);

  await panel.getByRole("button", { name: "1 webhook is paused" }).click();
  const paused = panel.getByRole("article").filter({ hasText: "Paused automatically" });
  assert.match(await paused.innerText(), /10 failed deliveries in a row/);
  assert.match(await paused.innerText(), /Gateway timed out \(HTTP 504\)/);
  await page.setViewportSize({ width: 375, height: 812 });
  await panel.getByRole("button", { name: "API keys" }).click();
  const key = panel.getByRole("article").filter({ hasText: "Staging CI Runner" });
  assert.match(await key.innerText(), /automated checks against test data/);
  assert.doesNotMatch(await key.innerText(), /key_mer_ci/);
  await key.getByText("Technical details").click();
  assert.match(await key.innerText(), /key_mer_ci/);
  await panel.getByRole("button", { name: "Support tickets" }).click();
  assert.match(await panel.innerText(), /Our dashboard sometimes misses alerts/);
  assert.match(await panel.innerText(), /High \(P2\)/);
});

test("a submitted question waits for a session and is sent exactly once", async t => {
  let calls = 0;
  const sent = [];
  const page = await openDemo(t, {
    sessions(route, headers) {
      calls++;
      if (calls === 1) return route.fulfill({ headers, status: 503 });
      if (calls === 2) return route.fulfill({ headers, contentType: "text/html", body: "Starting" });
      return route.fulfill({ headers, json: { accounts } });
    },
    chat(route, headers) {
      sent.push(route.request().postDataJSON().message);
      return route.fulfill({ headers, contentType: "text/event-stream", body: Object.values(samples[0].turns)[0] });
    },
  });
  await page.locator(".suggestion:enabled").first().waitFor();
  assert.doesNotMatch(await page.locator("body").innerText(), /Connecting|demo server|test-model/i);
  const field = page.getByLabel("Ask AccountCopilot");
  await field.fill("My invoice");
  await field.press("Enter");
  await page.getByRole("button", { name: "Stop response" }).waitFor();
  assert.equal(sent.length, 0);
  await page.getByRole("button", { name: /View invoice PDF/ }).first().waitFor();
  assert.deepEqual(sent, ["My invoice"]);
  assert.equal(calls, 3);
});

test("a stalled request times out and reconnects without switching the selected account", async t => {
  let calls = 0;
  const page = await openDemo(t, {
    sessions(route, headers) {
      if (++calls === 1) return; // Keep the first request pending until the client aborts it.
      return route.fulfill({ headers, json: { accounts } });
    },
  });
  await page.locator(".suggestion:enabled").first().waitFor();
  await page.locator(".org-picker").click();
  await page.locator(".account-option").nth(1).click();
  const signedIn = page.waitForResponse("**/api/account/summary");
  await page.clock.fastForward(16_000);
  await signedIn;
  assert.equal(await page.locator(".org-picker").innerText(), accounts[1].org_name);
  assert.equal(calls, 2);
});

test("stopping a submitted question before sign-in prevents its delivery", async t => {
  let calls = 0;
  let sent = false;
  const page = await openDemo(t, {
    sessions(route, headers) {
      if (++calls === 1) return;
      return route.fulfill({ headers, json: { accounts } });
    },
    chat(route) {
      sent = true;
      return route.abort();
    },
  });
  await page.locator(".suggestion:enabled").first().waitFor();
  await page.getByLabel("Ask AccountCopilot").fill("Check my invoice.");
  await page.getByLabel("Send question").click();
  await page.getByLabel("Stop response").click();
  await page.getByText("Response stopped.").waitFor();
  await page.clock.fastForward(16_000);
  await page.getByRole("button", { name: "How it works" }).click();
  await page.getByLabel("Response mode").waitFor();
  assert.doesNotMatch(await page.locator("body").innerText(), /test-model|anthropic/i);
  assert.equal(sent, false);
});

test("an outage leaves recordings usable and offers a fresh connection", async t => {
  let offline = true;
  const page = await openDemo(t, {
    sessions: (route, headers) => offline ? route.abort() : route.fulfill({ headers, json: { accounts } }),
  });
  await page.locator(".suggestion").first().click();
  await page.getByText("Recorded example", { exact: true }).waitFor();
  await page.clock.fastForward(95_000);
  const retry = page.getByRole("button", { name: "Try again" });
  await retry.waitFor();
  offline = false;
  await retry.click();
  await page.getByLabel("Ask AccountCopilot").fill("My invoice");
  await page.locator("button.send:enabled").waitFor();
  assert.equal(await page.locator(".answer").count(), 1);
});

async function downloadInvoice(page, link, org, invoice) {
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  assert.equal(download.suggestedFilename(), invoice.invoice_id + ".pdf");
  const bytes = await readFile(await download.path());
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getTitle(), `NimbusCloud | ${invoice.invoice_id} | Sample invoice`);
  assert.equal(pdf.getSubject(), `${org.name} | ${invoice.period}`);
  return bytes;
}

test("recorded chat protects privacy and downloads the same invoice directly and from preview", async t => {
  const page = await openDemo(t, { sessions: route => route.abort() });
  await page.getByRole("button", { name: /Account privacy/ }).click();
  await page.getByText("Recorded example", { exact: true }).waitFor();
  assert.match(await page.locator(".answer").innerText(), /only access/i);
  assert.equal(await page.getByRole("button", { name: /View invoice PDF/ }).count(), 0);
  assert.equal(await page.locator("a[download]").count(), 0);
  await page.getByRole("button", { name: "New chat" }).click();
  await page.locator(".suggestion").first().click();
  const { org, invoices: [invoice] } = samples[0].summary;
  const direct = page.getByRole("link", { name: "Download PDF " + invoice.invoice_id });
  const bytes = await downloadInvoice(page, direct, org, invoice);
  await page.getByRole("button", { name: "View invoice PDF " + invoice.invoice_id }).click();
  const preview = page.getByRole("dialog").getByRole("link", { name: "Download PDF" });
  assert.deepEqual(await downloadInvoice(page, preview, org, invoice), bytes);
  await page.keyboard.press("Escape");
  await page.locator(".org-picker").click();
  await page.locator(".account-option").nth(1).click();
  assert.equal(await page.locator("a[download]").count(), 0);
});

test("each account can download all its invoices without a built-in PDF viewer", async t => {
  const page = await openDemo(t, { sessions: route => route.abort() });
  await page.evaluate(() => Object.defineProperty(navigator, "pdfViewerEnabled", { value: false }));
  for (const [index, { summary }] of samples.entries()) {
    if (index) {
      await page.locator(".org-picker").click();
      await page.locator(".account-option").nth(index).click();
    }
    await page.getByRole("button", { name: "View account", exact: true }).click();
    await page.getByRole("button", { name: "Invoices", exact: true }).click();
    for (const invoice of summary.invoices) {
      const link = page.getByRole("link", { name: "Download PDF " + invoice.invoice_id });
      await downloadInvoice(page, link, summary.org, invoice);
    }
    assert.equal(await page.locator("a[download]").count(), summary.invoices.length);
    await page.getByRole("button", { name: "Close account" }).click();
  }
});

test("invoice download can retry a failed stationery request", async t => {
  const page = await openDemo(t, { sessions: route => route.abort() });
  await page.route("**/invoice-template.pdf", route =>
    route.fulfill({ contentType: "text/html", body: "Starting" }), { times: 1 });
  await page.locator(".suggestion").first().click();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  const { org, invoices: [invoice] } = samples[0].summary;
  await downloadInvoice(page, page.getByRole("link", { name: "Download PDF " + invoice.invoice_id }), org, invoice);
});
