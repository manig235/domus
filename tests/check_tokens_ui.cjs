// NODE_PATH=<playwright> node tests/check_tokens_ui.cjs. CAPTURE=<dir> saves both themes.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

async function check(browser, phone, colorScheme) {
  const page = await browser.newPage({colorScheme, isMobile:phone, hasTouch:phone,
    viewport:phone ? {width:375, height:812} : {width:1280, height:800}});
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const sessions = [
    {name:"review", agent:"codex", model:"gpt-6.2-sol", effort:"high", status:{state:"running"},
      tokens:{total:4812345, context:115123, window:258400}},
    {name:"notes", agent:"claude", model:"opus", status:{state:"done"},
      tokens:{total:14800000, context:202100, window:null}},
    {name:"shell", agent:"shell"},
  ].map(s => ({path:"~/domus", activity:1, command:s.agent, ...s}));
  await page.route("**/*", route => {
    const {hostname, pathname:p} = new URL(route.request().url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return route.fulfill({json:{sessions}});
    if (p.endsWith("/chat")) return route.fulfill({json:{transcript:true, messages:[
      {kind:"user", text:"Which checks cover the session list?"},
      {kind:"assistant", text:"The browser tests cover folder labels, session switching and pane stacks."},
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
      `tokens-${phone ? "phone" : "desktop"}-${colorScheme}-${name}.png`)});
  };
  await page.clock.install();
  await page.goto("http://domus.test/");
  const row = name => page.locator(`${phone ? "#sessions" : "#desk-sessions"} .ds[data-name="${name}"]`);
  const label = page.locator(phone ? "#term-tokens" : ".pane.focused .tokens");
  assert.equal(await row("review").locator(".tokens").innerText(), "4.8M");
  assert.equal(await row("notes").locator(".tokens").innerText(), "14.8M");
  assert.equal(await row("shell").locator(".tokens").isVisible(), false);
  if (phone) await shot("list");
  else assert.ok(await page.locator(".pane-name").first().evaluate(el => el.clientWidth >= el.scrollWidth));
  await row("review").locator("[data-open]").click();
  await page.locator(".bubble.ai:visible").waitFor();
  assert.equal(await label.innerText(), "4.8M tok · ctx 115k/258k");
  const title = await label.getAttribute("title");
  assert.equal(title, "Tokens used in this conversation: 4,812,345\nLast request size (context in use): 115,123\nContext window: 258,400");
  assert.equal(await label.locator(".hot").count(), 0);
  assert.ok(await label.evaluate(el => el.parentElement.scrollWidth <= el.parentElement.clientWidth));
  await shot("session");
  sessions[0].tokens = {total:5100000, context:212100, window:258400};
  await page.clock.fastForward(4100);
  await label.locator(".hot").waitFor();
  assert.equal(await label.innerText(), "5.1M tok · ctx 212k/258k");
  assert.equal(await row("review").locator(".tokens").textContent(), "5.1M");
  await shot("high");
  if (phone) {
    await page.click("#btn-term-more");
    assert.equal(await page.innerText("#menu-desc"), await label.getAttribute("title"));
    await page.clock.runFor(100); // the sheet opens on the next frame; closing before it would leave it open
    await page.keyboard.press("Escape");
    await page.clock.runFor(100);
  } else {
    await page.click('[data-preset="2"]');
    await page.locator(".pane").nth(1).click();
    await row("notes").locator("[data-open]").click();
    assert.equal(await label.innerText(), "14.8M tok · ctx 202k");
    await shot("split");
    await page.locator(".pane").first().click();
    await page.locator(".desk-side").evaluate(el => el.style.width = "200px");
    assert.ok(await row("review").locator(".tokens").evaluate(el =>
      el.getBoundingClientRect().top >= el.parentElement.getBoundingClientRect().bottom));
  }
  const note = page.locator(phone ? "#cache-note" : ".pane.focused .cache-note");
  const compose = page.locator(phone ? "#compose" : ".pane.focused .composer textarea");
  const now = await page.evaluate(() => Date.now() / 1000);
  for (const [left, expected] of [[2510, "Cache warm · 42 min left"], [-5, "Cache cold · this message re-reads 202k tokens"]]) {
    sessions[0].tokens = {...sessions[1].tokens, cacheUntil: now + left};
    await page.evaluate(() => { document.activeElement.blur(); return loadSessions(); });
    assert.equal(await note.isVisible(), false); // only while typing
    await compose.focus();
    assert.equal(await note.isVisible(), true);
    assert.equal(await note.innerText(), expected);
    assert.equal(await note.evaluate(el => el.classList.contains("cold")), left < 0);
    await shot(left < 0 ? "cold" : "warm");
  }
  for (const [idle, expected] of [[600, "Cache likely warm"], [2 * 3600, ""],
      [4 * 3600, "Cache likely cold · this message re-reads 202k tokens"]]) { // Codex, agy: no lifetime in the log
    sessions[0].tokens = {...sessions[1].tokens, lastAt: now - idle};
    await page.evaluate(() => loadSessions());
    await compose.focus();
    assert.equal(await note.textContent(), expected);
    assert.equal(await note.isVisible(), !!expected);
    assert.equal(await note.evaluate(el => el.classList.contains("cold")), idle > 3 * 3600);
    if (expected) await shot(idle < 3600 ? "likely-warm" : "likely-cold");
  }
  for (const [tokens, expected] of [[sessions[1].tokens, "14.8M tok · ctx 202k"],
      [{total:12345, context:950, window:null}, "12.3k tok · ctx 950"], [undefined, ""]]) {
    sessions[0].tokens = tokens;
    await page.evaluate(() => loadSessions());
    assert.equal(await label.textContent(), expected);
    assert.equal(await label.isVisible(), !!tokens);
    assert.equal(await note.isVisible(), false); // no request time known
    assert.equal(await label.locator(".hot").count(), 0);
  }
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    for (const phone of [false, true]) for (const theme of ["light", "dark"]) await check(browser, phone, theme);
    console.log("Session token counts, context warnings and live refresh passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
