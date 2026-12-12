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

async function openDemo(t, { healthDown = false, sessions } = {}) {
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

test("reconnect after a gateway error and startup HTML without losing a draft", async t => {
  let calls = 0;
  const page = await openDemo(t, {
    sessions(route, headers) {
      calls++;
      if (calls === 1) return route.fulfill({ headers, status: 503 });
      if (calls === 2) return route.fulfill({ headers, contentType: "text/html", body: "Starting" });
      return route.fulfill({ headers, json: { accounts } });
    },
  });
  await page.getByText("Try a recorded example").waitFor();
  const field = page.getByLabel("Ask AccountCopilot");
  await field.fill("My invoice");
  await field.press("Enter");
  assert.equal(await page.locator(".question").count(), 0);
  await page.locator("button.send:enabled").waitFor();
  assert.equal(await field.inputValue(), "My invoice");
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
  await page.getByText("Try a recorded example").waitFor();
  await page.locator(".org-picker").click();
  await page.locator(".account-option").nth(1).click();
  await page.clock.fastForward(16_000);
  await page.getByText("Pick a question").waitFor();
  assert.equal(await page.locator(".org-picker").innerText(), accounts[1].org_name);
  assert.equal(calls, 2);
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
