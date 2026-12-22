// Run with NODE_PATH=<playwright> node tests/check_away_ui.cjs   (CAPTURE=<dir> saves screenshots)
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

async function check(browser, phone) {
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: phone, isMobile: phone });
  page.setDefaultTimeout(5000);
  const errors = [], seen = [], ts = Math.floor(Date.now() / 1000);
  let away = false;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname;
    if (url.hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({ path: path.join(__dirname, "../static", p === "/" ? "index.html" : p) });
    if (p === "/api/sessions/work/away") { away = req.postDataJSON().on; return route.fulfill({ json: { away } }); }
    if (p.endsWith("/seen")) { seen.push(p); return route.fulfill({ json: { ok: true } }); }
    if (p === "/api/sessions") return route.fulfill({ json: { projectNames: {}, sessions: [
      { name: "work", agent: "claude", path: "~/project", activity: ts, away, status: { state: "done", ts, message: "Finished steps 1 to 4." } },
      { name: "other", agent: "codex", path: "~/project", activity: ts, status: { state: "done", ts, message: "" } }] } });
    return route.fulfill({ json: { profiles: [], claude: [], tools: {}, folders: [], messages: [], same: true } });
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { static OPEN = 1; readyState = 0; send() {} close() {} };
  });
  await page.goto("http://domus.test/");
  const row = (name) => page.locator(`${phone ? "#sessions" : "#desk-sessions"} .ds[data-name="${name}"]`);
  const item = page.locator("#menu-body .cell", { hasText: "Away:" });
  await row("other").locator("[data-more]").click();
  await page.locator("#menu-body .cell").first().waitFor();
  assert.equal(await item.count(), 0); // Claude only
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !openSheetEl);
  for (const on of [true, false, true]) {
    await row("work").locator("[data-more]").click();
    assert.match(await item.innerText(), on ? /Away: Off/ : /Away: On/);
    if (process.env.CAPTURE && !on) await page.waitForTimeout(3000), await page.screenshot({ path: `${process.env.CAPTURE}/away-menu-${phone ? "phone" : "desktop"}.png` });
    await item.click();
    await row("work").locator('[aria-label="Away"]').waitFor({ state: on ? "visible" : "detached" });
  }
  assert.deepEqual(seen, []); // nothing opened yet
  await row("work").locator("[data-open]").click();
  await page.waitForFunction(() => seenKey);
  await page.waitForTimeout(4500); // a poll later it is still reported once
  assert.deepEqual(seen, ["/api/sessions/work/seen"]);
  if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/away-open-${phone ? "phone" : "desktop"}.png` });
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try { for (const phone of [false, true]) await check(browser, phone); } finally { await browser.close(); }
  console.log("check_away_ui: ok");
})().catch((e) => { console.error(e); process.exit(1); });
