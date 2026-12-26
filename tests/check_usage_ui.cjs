// NODE_PATH=<playwright> node tests/check_usage_ui.cjs. CAPTURE=<dir> saves both themes.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const windows = {"5h":[900,20], "24h":[3600,24], "7d":[21600,28], "30d":[86400,30]};
function sample(window, indexing = false) {
  const [step, count] = windows[window], start = Date.parse("2026-12-01T00:00:00+09:00") / 1000;
  const agents = {}, quota = {claude:[], codex:[], gemini:[]};
  const codex = {usd:0, allowanceUsd:0, priorityTokens:0, ultrafastTokens:0, unpriced:[]};
  for (const name in quota) agents[name] = {
    tokens:0, requests:0, new:0, read:0, write:0, out:0, think:0, weekUsed:null, fiveUsed:null, weekPerMillion:null,
  };
  const buckets = Array.from({length:count}, (_, i) => {
    const t = start + i * step, bucket = {t};
    if (indexing) return bucket;
    const level = [3,6,4,1,0,0,1,3,7,12,18,14,6,9,14,20,12,5,8,15,10,7,5,2][i % 24];
    for (const name in agents) {
      const n = name === "claude" ? level : name === "codex" ? (i * 7) % 11 : i % 3;
      if (!n) continue;
      const a = bucket[name] = {new:n*15000, read:n*225000, write:name === "claude" ? n*10000 : 0,
        out:n*5000, think:n*123, requests:n*2};
      a.tokens = a.new + a.read + a.write + a.out;
      for (const key in a) agents[name][key] += a[key];
      if (name === "codex") {
        codex.usd += a.usd = n * 0.1523;
        codex.allowanceUsd += a.allowanceUsd = n * 0.1723;
      }
    }
    quota.codex.push([t, (i*8 + 12) % 84, 18 + Math.floor(i * 1.7)]);
    return bucket;
  });
  codex.usd = +codex.usd.toFixed(2);
  codex.allowanceUsd = +codex.allowanceUsd.toFixed(2);
  if (!indexing) {
    Object.assign(agents.codex, {weekUsed:39, fiveUsed:168, weekPerMillion:1.275});
    Object.assign(codex, {priorityTokens:31358, ultrafastTokens:20500, unpriced:["model-<test>"]});
  }
  return {window, start, end:start + (count - 0.5) * step, step, indexing, agents, buckets, quota, codex};
}

async function check(browser, phone, colorScheme) {
  const page = await browser.newPage({colorScheme, isMobile:phone, hasTouch:phone, timezoneId:"Asia/Seoul",
    viewport:phone ? {width:375, height:812} : {width:1280, height:800}});
  page.setDefaultTimeout(5000);
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(e.message));
  let remote = !phone, indexing = true, empty = false;
  await page.route("**/*", route => {
    const {hostname, pathname:p, searchParams} = new URL(route.request().url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return route.fulfill({json:{sessions:[], windowsLocal:!phone,
      linuxServer:remote ? "server" : "", linuxState:{state:"connected"}}});
    if (p === "/api/linux/sessions") return route.fulfill({json:{sessions:[]}});
    if (p.endsWith("/usage")) return route.fulfill({json:{claude:{five:35, week:16}, codex:{five:67, week:24}}});
    if (p.endsWith("/usage/history")) {
      const window = searchParams.get("window");
      requests.push([route.request().method(), p, window]);
      const data = sample(window, indexing);
      if (empty) {
        data.quota.codex = [];
        Object.assign(data.agents.codex, {weekUsed:null, fiveUsed:null, weekPerMillion:null});
      }
      if (window === "7d") {
        data.quota.claude = [[data.start, 30, null]];
        data.quota.gemini = [[data.start + 3600, null, 75]];
      }
      return route.fulfill({json:data});
    }
    return route.fulfill({json:{tools:{}, profiles:[], claude:[], folders:[]}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
  });
  const shot = async name => {
    if (process.env.CAPTURE) await page.screenshot({path:path.join(process.env.CAPTURE,
      `usage-${phone ? "phone" : "desktop"}-${colorScheme}-${name}.png`)});
  };
  await page.clock.install();
  await page.goto("http://domus.test/");
  const dialog = page.getByRole("dialog", {name:"Usage", exact:true});
  const bars = page.locator("#usage-bars"), detail = page.locator("#usage-detail");
  const body = page.locator("#usage-body"), cards = page.locator("#usage-cards");
  const choose = async window => {
    await page.locator("#usage-window").getByText(window, {exact:true}).click();
    await bars.locator(`[data-bucket="${windows[window][1]-1}"]`).waitFor();
    assert.equal(await bars.locator("[data-bucket]").count(), windows[window][1]);
    assert.equal(await page.innerText("#usage-window [aria-pressed=true]"), window);
    assert.deepEqual(requests.at(-1), ["GET", remote ? "/api/linux/usage/history" : "/api/usage/history", window]);
    assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth));
  };
  const strip = page.locator(phone ? "#home-usage" : "#desk-usage");
  if (remote) await strip.getByText("Linux server").waitFor();
  else await strip.waitFor();
  assert.deepEqual(requests, []);
  if (phone) await strip.tap();
  else await strip.click();
  await dialog.waitFor();
  await dialog.getByText(/Indexing CLI logs/).waitFor();
  assert.equal(await page.innerText("#usage-tokens"), "0 tokens");
  assert.ok(await page.isVisible("#usage-empty"));
  assert.equal(await cards.locator("section dd:nth-of-type(2)").first().innerText(), "—");
  assert.equal(await page.innerText("#usage-quota"), "No quota readings yet");
  assert.equal(await page.innerText("#usage-window [aria-pressed=true]"), "24h");
  if (phone) assert.deepEqual(await dialog.boundingBox(), {x:0,y:0,width:375,height:812});
  else assert.ok((await dialog.boundingBox()).width > 800);
  await shot("indexing");
  indexing = false;
  await page.clock.fastForward(60100);
  await page.locator("#usage-status").waitFor({state:"hidden"});
  assert.equal(requests.length, 2);
  assert.equal(await cards.getByText("No quota readings yet").count(), 2);
  assert.match(await cards.innerText(), /Recording quota since Dec 1, 00:00/);
  assert.match(await cards.innerText(), /90%/);
  assert.match(await cards.innerText(), /39 pts/);
  assert.match(await cards.innerText(), /≈1.275% of weekly quota per 1M tokens/);
  const costs = await page.innerText("#usage-cost");
  for (const key of ["usd", "allowanceUsd"]) assert.ok(costs.includes("$" + sample("24h").codex[key].toFixed(2)));
  assert.match(costs, /31,358 priority tokens/);
  assert.match(costs, /model-<test>/);
  assert.equal(await page.locator("#usage-quota polyline").count(), 2);
  assert.equal(await page.locator("#usage-quota [stroke-dasharray]").count(), 1);
  const ticks = selector => page.locator(selector + " svg g text").evaluateAll(labels =>
    labels.map(label => [label.getAttribute("x"), label.textContent]));
  assert.deepEqual(await ticks("#usage-bars"), await ticks("#usage-quota"));
  await shot("report");
  const bar = bars.locator('[data-bucket="1"] .usage-hit');
  if (phone) await bar.tap();
  else await bar.hover();
  await detail.waitFor();
  assert.match(await detail.innerText(), /Dec 1, 01:00 – 02:00/);
  assert.match(await detail.innerText(), /Claude\s+1,530,000\s+12 requests/);
  assert.match(await detail.innerText(), /\$1\.0661/);
  await shot("detail");
  await bars.focus();
  await page.keyboard.press("End");
  assert.match(await detail.innerText(), /23:00 – 23:30/);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await bars.getAttribute("aria-valuenow"), "23");
  await page.keyboard.press("Home");
  assert.match(await detail.innerText(), /Codex\s+0\s+0 requests/);
  assert.match(await detail.innerText(), /\$0\.00/);
  await dialog.getByText("By kind").click();
  assert.ok(await detail.isHidden());
  assert.equal(await bars.locator('[data-bucket="1"] [data-kind]').count(), 4);
  assert.equal(await page.locator('#usage-legend [data-kind="output"] b span').getAttribute("title"),
    Object.values(sample("24h").agents).reduce((n, a) => n + a.out, 0).toLocaleString("en-US"));
  await shot("kind");
  await body.evaluate(el => el.scrollTop = el.scrollHeight);
  await shot("summary");
  await choose("5h");
  assert.equal(await bars.locator("[data-agent]").count(), 0);
  await shot("five");
  await choose("7d");
  assert.equal(await page.locator("#usage-quota circle").count(), 4);
  await dialog.getByText("By agent").click();
  await shot("week");
  empty = true;
  await choose("30d");
  assert.equal(await page.innerText("#usage-quota"), "No quota readings yet");
  await shot("empty");
  await page.click("#usage-close");
  await dialog.waitFor({state:"hidden"});
  await page.clock.fastForward(61000);
  assert.equal(requests.length, 5, "poll only while open");
  empty = false;
  remote = false;
  await page.reload();
  await page.click(phone ? "#btn-setup" : "#desk-setup");
  await page.click("#desk-usage-report");
  await bars.locator('[data-bucket="29"]').waitFor();
  assert.deepEqual(requests.at(-1), ["GET", "/api/usage/history", "30d"]);
  if (phone) await page.click("#usage-close");
  else await page.keyboard.press("Escape");
  await dialog.waitFor({state:"hidden"});
  await page.waitForSelector("#desk-usage-report:focus");
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    for (const phone of [false, true]) for (const theme of ["light", "dark"]) await check(browser, phone, theme);
    console.log("Usage history, windows, proxy, refresh and themes passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
