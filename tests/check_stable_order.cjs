// Run with Node and Playwright Chromium. The phone's folder and session lists are sorted by recency when the page
// starts and then keep still: later activity moves nothing, a new session joins the top, a reload sorts again.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  let sessions = [
    { name:"a1", agent:"claude", path:"~/alpha", activity:30 }, { name:"a2", agent:"claude", path:"~/alpha", activity:20 },
    { name:"b1", agent:"claude", path:"~/beta", activity:10 },
  ];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "domus.test") return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({json:{ sessions, folders:[], accounts:[], profiles:[], items:[], same:true }});
    return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { static OPEN = 1; readyState = 0; send() {} close() {} };
  });
  const rows = async () => {
    await page.evaluate(() => loadSessions());
    return page.evaluate(() => [...document.querySelectorAll("#sessions .dg-head, #sessions [data-open]")]
      .map(el => el.closest("[data-name]")?.dataset.name || el.closest("[data-cwd]")?.dataset.cwd || el.textContent.trim()).join(" "));
  };
  await page.goto("http://domus.test/");
  await page.waitForFunction(() => desk.historyLoaded && state.sessions.length);
  const start = await rows();
  assert.match(start, /alpha.*a1.*a2.*beta.*b1/);

  // beta and a2 become the most recent: nothing moves
  sessions = sessions.map(s => s.name === "b1" ? {...s, activity:90} : s.name === "a2" ? {...s, activity:80} : s).reverse();
  assert.equal(await rows(), start);
  // a new session and a new folder join the top
  sessions.push({ name:"b2", agent:"claude", path:"~/beta", activity:95 }, { name:"c1", agent:"claude", path:"~/gamma", activity:5 });
  assert.match(await rows(), /gamma.*c1.*alpha.*a1.*a2.*beta.*b2.*b1/);
  // reopening the app sorts by recency again
  await page.reload();
  await page.waitForFunction(() => desk.historyLoaded && state.sessions.length);
  assert.match(await rows(), /beta.*b2.*b1.*alpha.*a2.*a1.*gamma.*c1/);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log("check_stable_order: ok");
})().catch(e => { console.error(e); process.exit(1); });
