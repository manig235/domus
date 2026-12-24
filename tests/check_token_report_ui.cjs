// NODE_PATH=<playwright> node tests/check_token_report_ui.cjs. CAPTURE=<dir> saves both themes.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

function sampleReport() {
  const turns = Array.from({length:103}, (_, i) => ({
    ts:new Date(Date.UTC(2026, 11, 22, 2, i * 4)).toISOString(),
    prompt:["Check the session list on mobile", "Run the browser tests", "Compare the two layouts"][i % 3],
    requests:2, peak:41100, new:950, cache_read:47000 + (i % 5) * 3000, cache_write:4500, output:2900, thinking:600,
  }));
  Object.assign(turns.at(-1), {
    prompt:"Can you review the cache changes and explain how they'll affect the <desktop> and phone layouts?",
    requests:3, peak:242141, new:12345, cache_read:484317, cache_write:2029, output:2288, thinking:296,
  });
  return {
    agent:"claude", window:null, session:"review", turns, thinkingKnown:true,
    compactions:[
      {ts:turns[61].ts, trigger:"manual", before:252021, after:48120},
      {ts:"2026-12-22T10:31:49.863Z", trigger:"auto", before:306964, after:null},
    ],
    ...usage(turns),
  };
}

function usage(turns) {
  const totals = {};
  for (const key of ["requests", "new", "cache_read", "cache_write", "output", "thinking"])
    totals[key] = turns.reduce((sum, t) => sum + t[key], 0);
  const input = totals.new + totals.cache_read + totals.cache_write;
  return {totals, total:input + totals.output, cacheHit:Math.round(1000 * totals.cache_read / input) / 10};
}

async function check(browser, phone, colorScheme) {
  const page = await browser.newPage({colorScheme, isMobile:phone, hasTouch:phone, timezoneId:"Asia/Seoul",
    viewport:phone ? {width:375, height:812} : {width:1280, height:800}});
  page.setDefaultTimeout(4500);
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(e.message));
  const report = sampleReport();
  const session = {name:"review", agent:"claude", command:"claude", path:"~/domus", activity:1,
    status:{state:"running"}, tokens:{total:report.total, context:242141, window:null}};
  const empty = {name:"notes", agent:"gemini", command:"agy", path:"~/domus", activity:2};
  const detail = "No token usage recorded for this session yet.";
  const endpoint = phone ? "/api/sessions/review/tokens" : "/api/linux/sessions/review/tokens";
  let notes;
  await page.route("**/*", route => {
    const {hostname, pathname:p} = new URL(route.request().url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return route.fulfill({json:phone ? {sessions:[session, empty]} :
      {sessions:[empty], windowsLocal:true, linuxServer:"server", linuxState:{state:"connected"}}});
    if (p === "/api/linux/sessions") return route.fulfill({json:{sessions:[session]}});
    if (p.endsWith("/tokens")) {
      requests.push(route.request().method() + " " + p);
      if (p === endpoint) return route.fulfill({json:report});
      if (p === "/api/sessions/notes/tokens" && notes) return route.fulfill({json:notes});
      return route.fulfill({status:404, json:{detail}});
    }
    if (p.endsWith("/chat")) return route.fulfill({json:{transcript:true, messages:[
      {kind:"user", text:report.turns.at(-1).prompt}, {kind:"assistant", text:"I'll check both layouts."},
    ]}});
    return route.fulfill({json:{tools:{}, profiles:[], claude:[], folders:[]}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    localStorage.view = "chat";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { constructor() { setTimeout(() => this.onopen(), 0); } send() {} close() {} };
  });
  const shot = async name => {
    if (process.env.CAPTURE) await page.screenshot({path:path.join(process.env.CAPTURE,
      `token-report-${phone ? "phone" : "desktop"}-${colorScheme}-${name}.png`)});
  };
  await page.clock.install();
  await page.goto("http://domus.test/");
  const row = name => page.locator(`${phone ? "#sessions" : "#desk-sessions"} .ds[data-name="${name}"]`);
  const menuItem = page.locator("#menu-body").getByText("Token report", {exact:true});
  const dialog = page.getByRole("dialog", {name:"Token report"});
  const turns = page.locator("#token-turns details");
  const body = page.locator("#token-body");
  const review = row(phone ? "review" : "linux:review");
  await row("notes").locator("[data-more]").click();
  assert.deepEqual(requests, []);
  await menuItem.click();
  await dialog.getByText(detail).waitFor();
  await shot("empty");
  assert.equal(await page.isVisible("#token-content"), false);
  const counts = {new:0, cache_read:0, cache_write:0, output:950, thinking:0, requests:1};
  notes = {session:"notes", agent:"gemini", thinkingKnown:false, totals:counts, cacheHit:null, total:950, window:null,
    turns:[{...counts, peak:950, ts:"", prompt:"Hello"}], compactions:[]};
  await page.clock.fastForward(10100);
  await page.locator("#token-content").waitFor();
  assert.equal(await page.innerText("#token-hit"), "—");
  assert.equal(await page.innerText('#token-breakdown [data-kind="thinking"] b'), "—");
  assert.ok(await page.isVisible("#no-compactions"));
  await turns.first().locator("summary").click();
  assert.equal(await turns.first().locator('[data-kind="thinking"] b').innerText(), "—");
  await page.keyboard.press("Escape");
  await dialog.waitFor({state:"hidden"});
  await review.locator("[data-open]").click();
  await page.locator(".bubble.ai:visible").waitFor();
  const label = page.locator(phone ? "#term-tokens" : ".pane.focused .tokens");
  if (phone) await label.tap();
  else await label.click();
  await turns.first().waitFor();
  assert.equal(requests.at(-1), "GET " + endpoint);
  assert.equal(await page.innerText("#token-session"), "review");
  assert.equal(await page.innerText("#token-agent"), "Claude");
  assert.equal(await page.innerText("#token-hit"), report.cacheHit + "%");
  assert.equal(await page.innerText("#token-requests"), String(report.totals.requests));
  assert.equal(await page.getAttribute("#token-total span", "title"), report.total.toLocaleString("en-US"));
  assert.equal(await page.locator("#token-breakdown .token-bar i").count(), 4);
  assert.equal(await page.locator("#token-breakdown .token-kinds > div").count(), 5);
  assert.equal(await page.innerText('#token-breakdown [data-kind="cache_read"] > span:last-child'), "87.1%");
  assert.match(await page.innerText(".token-compactions"), /19:31\s+Auto\s+307k → —[\s\S]*Manual\s+252k → 48.1k/);
  assert.equal(await turns.count(), 50);
  assert.equal(await turns.first().locator(".token-prompt").textContent(), report.turns.at(-1).prompt);
  assert.equal(await turns.first().locator("summary b").innerText(), "501k");
  assert.ok(await turns.first().locator(".token-prompt").evaluate(el => el.scrollWidth > el.clientWidth));
  assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth));
  if (phone) assert.deepEqual(await dialog.boundingBox(), {x:0,y:0,width:375,height:812});
  await shot("report");
  await turns.first().locator("summary").click();
  await page.locator("#turn-count").evaluate(el => el.closest("section").scrollIntoView({block:"start"}));
  assert.deepEqual(await turns.first().locator(".token-kinds b").allInnerTexts(), ["12.3k","484k","2k","2.3k","296"]);
  await shot("expanded");
  await page.click("#token-more");
  assert.equal(await turns.count(), 100);
  const expanded = page.locator("#token-turns details[open]");
  await expanded.evaluate(el => el.scrollIntoView({block:"start"}));
  const top = (await expanded.boundingBox()).y;
  report.turns.at(-1).output += 800;
  report.turns.push({...report.turns[0], prompt:"One more check"});
  Object.assign(report, usage(report.turns));
  report.compactions[1].after = 46500;
  await page.clock.fastForward(10100);
  await turns.first().getByText("One more check").waitFor();
  assert.equal(await turns.count(), 101);
  assert.equal(await page.innerText("#token-requests"), String(report.totals.requests));
  assert.equal(await expanded.locator('.token-kinds [data-kind="output"] b').innerText(), "3.1k");
  assert.ok(Math.abs((await expanded.boundingBox()).y - top) < 2, "keep the expanded turn in place");
  await page.click("#token-more");
  assert.equal(await turns.count(), 104);
  assert.ok(await page.isHidden("#token-more"));
  await page.click("#token-close");
  await page.clock.fastForward(11000);
  assert.equal(requests.length, 4, "poll only while open");
  report.agent = "codex";
  report.window = 258400;
  report.compactions[0].trigger = null;
  if (phone) await page.tap("#btn-term-more");
  else await review.locator("[data-more]").click();
  await menuItem.click();
  await turns.first().getByText("One more check").waitFor();
  assert.equal(await expanded.count(), 0);
  assert.equal(await body.evaluate(el => el.scrollTop), 0);
  assert.equal(await page.innerText("#token-agent"), "Codex");
  assert.equal(await page.locator(".token-compactions .badge").last().innerText(), "—");
  await turns.first().locator("summary").click();
  assert.match(await expanded.innerText(), /Peak context 41.1k \/ 258k/);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    for (const phone of [false, true]) for (const theme of ["light", "dark"]) await check(browser, phone, theme);
    console.log("Token report labels, menus, proxy, refresh, pagination and themes passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
