// NODE_PATH=<playwright> node tests/check_session_usage_ui.cjs. Set CAPTURE to save the dialogs.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const windows = {"5h":[900,20], "24h":[3600,24], "7d":[21600,28], "30d":[86400,30]};
function history(window, extra) {
  const [step, count] = windows[window], start = Date.parse("2026-12-01T00:00:00+09:00") / 1000;
  const levels = [0,2,5,8,4,1,0,0,3,6,12,17,9,5,2,1,4,12,15,20,13,6,8,3];
  const totals = {tokens:0, requests:0, weekUsed:3.4, fiveUsed:12.6, share:0.125};
  const buckets = Array.from({length:count}, (_, i) => {
    const t = start + step * i, n = levels[i % levels.length];
    if (!n || window === "5h") return {t};
    const claude = {new:n*3000, read:n*38000, write:n*5000, out:n*4000, think:n*500, requests:n};
    if (i === 1) claude.out += extra;
    claude.tokens = claude.new + claude.read + claude.write + claude.out;
    totals.tokens += claude.tokens;
    totals.requests += claude.requests;
    return {t, claude};
  });
  if (window === "5h") Object.assign(totals, {weekUsed:null, fiveUsed:null, share:null});
  if (window === "7d") Object.assign(totals, {weekUsed:null, fiveUsed:0, share:0});
  if (window === "30d") Object.assign(totals, {weekUsed:1, fiveUsed:null, share:null});
  return {agent:"claude", window, start, end:start + (count - 0.5)*step, step, buckets,
    agents:{claude:totals}, quota:{claude:[[start,22,43]]}, codex:{}};
}

async function check(browser, phone, ko) {
  const page = await browser.newPage({locale:ko ? "ko-KR" : "en-US", colorScheme:ko ? "dark" : "light",
    isMobile:phone, hasTouch:phone, timezoneId:"Asia/Seoul",
    viewport:phone ? {width:390, height:844} : {width:1280, height:800}});
  page.setDefaultTimeout(5000);
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = {name:"review", agent:"claude", command:"claude", path:"~/domus", activity:1, status:{state:"running"}};
  const totals = {requests:260, new:780000, cache_read:9880000, cache_write:1300000, output:1040000, thinking:130000};
  const report = {agent:"claude", session:"review", thinkingKnown:true, total:13000000, cacheHit:82.6, totals,
    compactions:[], turns:[{...totals, prompt:"Review the changes to the session list", peak:121000, ts:"2026-12-01T14:10:00Z"}]};
  let extra = 0, hold = false, fail = false;
  const endpoint = phone ? "/api/sessions/review/usage" : "/api/linux/sessions/review/usage";
  await page.route("**/*", route => {
    const {hostname, pathname:p, searchParams} = new URL(route.request().url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return route.fulfill({json:phone ? {sessions:[session]} :
      {sessions:[], windowsLocal:true, linuxServer:"server", linuxState:{state:"connected"}}});
    if (p === "/api/linux/sessions") return route.fulfill({json:{sessions:[session]}});
    if (p.endsWith("/tokens")) return route.fulfill({json:report});
    if (p === endpoint) {
      const window = searchParams.get("window");
      requests.push([route.request().method(), window]);
      if (hold) return;
      if (fail) return route.fulfill({status:503, json:{detail:"Usage unavailable"}});
      return route.fulfill({json:history(window, extra)});
    }
    return route.fulfill({json:{tools:{}, profiles:[], claude:[], folders:[]}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    localStorage.usageWindow = "5h";
    window.EventSource = class { addEventListener() {} close() {} };
    const fetch = window.fetch;
    window.usageSignals = [];
    window.fetch = (url, opts) => {
      if (String(url).includes("/review/usage?")) window.usageSignals.push(opts.signal);
      return fetch(url, opts);
    };
  });
  const shot = async name => {
    if (process.env.CAPTURE) await page.screenshot({path:path.join(process.env.CAPTURE,
      `session-usage-${phone ? "phone" : "desktop"}-${ko ? "ko" : "en"}-${name}.png`)});
  };
  await page.clock.install();
  await page.goto("http://domus.test/");
  const open = async () => {
    await page.locator('.ds:visible [data-more]').click();
    await page.locator("#menu-body").getByText(ko ? "토큰 리포트" : "Token report", {exact:true}).click();
    await page.locator("#token-content").waitFor();
  };
  const bars = page.locator("#token-bars"), detail = page.locator("#token-detail"), quota = page.locator("#token-quota");
  const tab = period => page.locator(`#token-window [data-window="${period}"]`);
  const checkWindow = async period => {
    if (period === "5h") await page.locator("#token-usage .usage-empty").getByText(ko ? /기록된 토큰/ : /No tokens/).waitFor();
    else await bars.locator(`[data-bucket="${windows[period][1]-1}"]`).waitFor();
    assert.equal(await tab(period).getAttribute("aria-pressed"), "true");
    assert.deepEqual(requests.at(-1), ["GET", period]);
    assert.ok(await page.locator("#token-body").evaluate(el => el.scrollWidth <= el.clientWidth));
  };
  await open();
  await checkWindow("24h");
  assert.equal(await page.innerText("#token-usage-title"), ko ? "시간별 사용량" : "Over time");
  assert.equal(await quota.innerText(), ko ? "주간 한도의 약 3.4%p · 5시간 한도의 12.6%p · 이 기간 Claude 토큰의 12.5%" :
    "≈3.4 pts of weekly quota · 12.6 pts of 5-hour quota · 12.5% of Claude tokens in this window");
  const bucket = bars.locator('[data-bucket="1"]');
  assert.deepEqual(await bucket.locator("[data-kind]").evaluateAll(rects => rects.map(r => r.dataset.kind)),
    ["new", "cache_read", "cache_write", "output"]);
  assert.deepEqual(await bucket.locator("[data-kind]").evaluateAll(rects => rects.map(r => getComputedStyle(r).fill)),
    await page.locator("#token-breakdown .token-bar i").evaluateAll(items => items.map(i => getComputedStyle(i).backgroundColor)));
  await shot("report");
  if (phone) await bucket.locator(".usage-hit").tap();
  else await bucket.locator(".usage-hit").hover();
  await detail.waitFor();
  assert.match(await detail.innerText(), /01:00 – 02:00/);
  assert.deepEqual(await detail.locator("b").allInnerTexts(), ["100,000","6,000","76,000","10,000","8,000","2"]);
  await shot("detail");
  extra = 250;
  await page.clock.fastForward(10100);
  await detail.getByText("100,250").waitFor();
  assert.deepEqual(requests, [["GET","24h"],["GET","24h"]]);
  await bars.focus();
  await page.keyboard.press("End");
  assert.match(await detail.innerText(), /23:00 – 23:30/);
  await tab("5h").click();
  await checkWindow("5h");
  assert.ok(await detail.isHidden() && await bars.isHidden());
  assert.equal(await quota.textContent(), "");
  await tab("7d").click();
  await checkWindow("7d");
  assert.equal(await quota.innerText(), ko ? "5시간 한도의 약 0%p · 이 기간 Claude 토큰의 0%" :
    "≈0 pts of 5-hour quota · 0% of Claude tokens in this window");
  await tab("30d").click();
  await checkWindow("30d");
  assert.equal(await quota.innerText(), ko ? "주간 한도의 약 1%p" : "≈1 pt of weekly quota");
  assert.deepEqual(await page.evaluate(() => [localStorage.sessionUsageWindow, localStorage.usageWindow]), ["30d","5h"]);
  await page.click("#token-close");
  await page.clock.fastForward(11000);
  assert.equal(requests.length, 5, "refresh only while open");
  await open();
  await checkWindow("30d");
  fail = true;
  await tab("24h").click();
  await page.locator("#token-usage").getByText(ko ? "사용량을 불러올 수 없어요" : "Usage unavailable").waitFor();
  assert.ok(await page.isVisible("#token-breakdown"));
  assert.equal(await quota.textContent(), "");
  fail = false;
  await page.clock.fastForward(10100);
  await checkWindow("24h");
  hold = true;
  await Promise.all([page.waitForRequest("**/review/usage?window=7d"), tab("7d").click()]);
  await Promise.all([page.waitForRequest("**/review/usage?window=5h"), tab("5h").click()]);
  assert.ok(await page.evaluate(() => window.usageSignals.at(-2).aborted), "cancel the previous window");
  await page.click("#token-close");
  await page.waitForFunction(() => window.usageSignals.at(-1).aborted);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    for (const phone of [true, false]) for (const ko of [false, true]) await check(browser, phone, ko);
    console.log("Session usage graph, details, quota, windows, refresh, proxy and Korean UI passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
