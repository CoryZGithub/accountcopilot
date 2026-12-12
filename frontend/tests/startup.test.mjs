import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";

// Exercise the actual static export without contacting a provider or a live account.
const out = path.resolve(process.env.PAGES_OUTPUT || "out");
const root = "https://demo.test/accountcopilot/";
const samples = JSON.parse(await readFile(path.join(out, "examples.json"), "utf8"));
const accounts = samples.map(({ account }) => ({ ...account, session_token: "test-session" }));
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

async function openDemo(t, { healthDown = false, sessions, chat } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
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

test("a failed health check cannot block a valid session", async t => {
  const page = await openDemo(t, { healthDown: true });
  await page.getByLabel("Ask AccountCopilot").fill("My invoice");
  await page.locator("button.send:enabled").waitFor();
  assert.equal(await page.locator(".workspace [role=alert]").count(), 0);
  assert.doesNotMatch(await page.locator(".disclosure").innerText(), /simulated/i);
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
  await page.clock.fastForward(16_000);
  await page.getByText("More examples").waitFor();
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

test("recorded examples protect privacy and expose only the selected account's PDFs", async t => {
  const page = await openDemo(t, { sessions: route => route.abort() });
  await page.getByRole("button", { name: /Account privacy/ }).click();
  await page.getByText("Recorded example", { exact: true }).waitFor();
  assert.match(await page.locator(".answer").innerText(), /only access/i);
  assert.equal(await page.getByRole("button", { name: /View invoice PDF/ }).count(), 0);
  await page.getByRole("button", { name: "New chat" }).click();
  await page.locator(".suggestion").first().click();
  await page.getByRole("button", { name: /View invoice PDF/ }).first().click();
  const link = page.getByRole("link", { name: "Download" });
  await link.waitFor();
  assert.equal(await link.getAttribute("download"), samples[0].summary.invoices[0].invoice_id + ".pdf");
  assert.equal(await link.evaluate(async el => (await (await fetch(el.href)).text()).slice(0, 5)), "%PDF-");
  await page.keyboard.press("Escape");
  await page.locator(".org-picker").click();
  await page.locator(".account-option").nth(1).click();
  await page.getByRole("button", { name: "View account", exact: true }).click();
  await page.locator("summary").first().click();
  assert.equal(await page.getByRole("button", { name: /View invoice PDF/ }).count(), samples[1].summary.invoices.length);
  assert.doesNotMatch(await page.locator("body").innerText(), /INV-2026-1201/);
});
