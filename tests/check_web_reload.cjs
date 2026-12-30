// NODE_PATH=<playwright> node tests/check_web_reload.cjs: an open phone page reloads after a web update, only from an idle home.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

async function check(browser, phone) {
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: phone, isMobile: phone });
  page.setDefaultTimeout(5000);
  let web = 1, loads = 0;
  await page.route("**/*", (route) => {
    const { hostname, pathname: p } = new URL(route.request().url());
    if (hostname !== "domus.test") return route.abort();
    if (p === "/") loads++;
    if (!p.startsWith("/api/")) return route.fulfill({ path: path.join(__dirname, "../static", p === "/" ? "index.html" : p) });
    if (p === "/api/sessions") return route.fulfill({ json: { web, sessions: [{ name: "work", agent: "claude", path: "~/project", activity: 1 }] } });
    return route.fulfill({ json: { profiles: [], claude: [], tools: {}, folders: [], messages: [], same: true } });
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { static OPEN = 1; readyState = 0; send() {} close() {} };
  });
  const resume = async () => {
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForTimeout(400);
  };
  await page.goto("http://domus.test/");
  await page.waitForFunction(() => state.web === 1);
  await resume();
  assert.equal(loads, 1); // nothing new
  web = 2;
  if (phone) {
    await page.click("#btn-new");
    await resume();
    assert.equal(loads, 1); // the form is open
    await page.evaluate(() => { closeSheet(); openSession("work"); });
    await page.waitForFunction(() => state.current === "work");
    await resume();
    assert.equal(loads, 1); // a session is open
    await page.evaluate(() => goHome());
    await page.waitForFunction(() => state.web === 2);
    await resume();
    assert.equal(loads, 2); // once, no loop
  } else {
    await resume();
    assert.equal(loads, 1); // desktop panes stay
  }
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try { await Promise.all([check(browser, true), check(browser, false)]); } finally { await browser.close(); }
  console.log("check_web_reload: ok");
})().catch((e) => { console.error(e); process.exit(1); });
