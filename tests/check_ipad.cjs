// Run with Node and Playwright Chromium. Sessions, sockets and the keyboard are simulated.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

async function open(browser, platform, width, height, errors) {
  const page = await browser.newPage({viewport:{width,height}, hasTouch:true, isMobile:true});
  page.setDefaultTimeout(4000);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "domus.test") return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({json:{
      sessions:["review","notes","draft","tests"].map(name => ({name, agent:"codex", path:"~/work", activity:1,
        model:"gpt-6.3-astra", effort:"medium", status:{state:"running"}, tokens:{total:4812345, context:115123, window:258400}})),
      folders:[], profiles:[], accounts:[], same:true, path:"/work/notes.txt",
    }});
    return route.fulfill({path:path.join(__dirname,"../static",url.pathname === "/" ? "index.html" : url.pathname)});
  });
  await page.addInitScript(platform => {
    Object.defineProperty(navigator, "platform", {value:platform});
    Object.defineProperty(navigator, "maxTouchPoints", {value:5});
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.inputs = [];
    window.WebSocket = class {
      static OPEN = 1;
      readyState = 1;
      constructor(url) {
        this.path = new URL(url).pathname;
        setTimeout(() => {
          this.onopen();
          this.onmessage({data:new TextEncoder().encode("› ").buffer});
        }, 0);
      }
      send(data) {
        const msg = JSON.parse(data);
        if (msg.t === "i") inputs.push([this.path, msg.d]);
      }
      close() {}
    };
  }, platform);
  await page.goto("http://domus.test/");
  await page.locator(".ds:visible").first().waitFor();
  return page;
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const errors = [];
    const page = await open(browser, "MacIntel", 1180, 820, errors);
    const panes = page.locator(".pane"), first = panes.nth(0), second = panes.nth(1);
    const compose = first.locator(".composer textarea");
    const keyboard = height => page.evaluate(height => {
      if (height) Object.defineProperty(visualViewport, "height", {configurable:true, value:height});
      else delete visualViewport.height;
      visualViewport.dispatchEvent(new Event("resize"));
    }, height);
    assert.ok(await page.isVisible("body.ipad.desktop #desk"));
    await page.tap('[data-preset="2"]');
    assert.ok((await second.boundingBox()).x > (await first.boundingBox()).x);
    await page.tap('.ds[data-name="review"] [data-open]');
    assert.equal(await first.locator(".pane-name").innerText(), "review");
    assert.ok(!await compose.evaluate(el => el === document.activeElement));
    assert.ok(!await second.locator(".keybar").isVisible());
    await page.tap('.ds[data-name="notes"] [data-open]');
    await second.locator('[data-mode="term"]').tap();
    await second.locator('[data-key="1"]').tap();
    await page.keyboard.press("Alt+1");
    await first.locator('[data-key="3"]').tap();
    assert.ok(await compose.evaluate(el => el === document.activeElement));
    assert.deepEqual(await page.evaluate(() => inputs), [["/ws/notes","\x1b"],["/ws/review","\x1b[A"]]);

    await compose.fill("안녕");
    await compose.dispatchEvent("keydown", {key:"Enter", keyCode:229});
    assert.equal(await compose.inputValue(), "안녕");
    await compose.press("Enter");
    await page.waitForFunction(() => inputs.length === 4);
    assert.deepEqual(await page.evaluate(() => inputs.slice(2)), [["/ws/review","\x1b[200~안녕\x1b[201~"],["/ws/review","\r"]]);
    await keyboard(480);
    assert.ok(await page.isVisible("body.kb #desk"));
    await compose.fill("line");
    await compose.press("Enter");
    assert.equal(await compose.inputValue(), "line\n");
    assert.equal(await page.evaluate(() => inputs.length), 4);
    await keyboard();
    await second.locator('[data-key="0"]').tap();
    await page.locator("[data-sc]").first().tap();
    await page.waitForFunction(() => inputs.length === 5);
    assert.deepEqual(await page.evaluate(() => inputs.at(-1)), ["/ws/notes","\x1b[C"]);
    await first.locator('[data-key="0"]').tap();
    await page.locator("[data-sc]").filter({hasText:"Transcript"}).tap();
    await first.locator(".terminal-history").waitFor();
    await first.locator('[data-mode="chat"]').tap();
    const picker = page.waitForEvent("filechooser");
    await second.locator("[data-attach]").tap();
    await (await picker).setFiles({name:"notes.txt", mimeType:"text/plain", buffer:Buffer.from("notes")});
    await second.locator(".up-chip").waitFor();

    await page.setViewportSize({width:820,height:1180});
    assert.ok(await page.isVisible("body.desktop #desk"));
    assert.ok((await second.boundingBox()).y > (await first.boundingBox()).y);
    await page.tap('[data-preset="4"]');
    await page.tap('.ds[data-name="draft"] [data-open]');
    await keyboard(780);
    assert.deepEqual(await panes.evaluateAll(els => els.map(el => !!el.offsetHeight)), [false,false,true,true]);
    assert.equal((await panes.nth(2).boundingBox()).height, 780 - 16);
    await keyboard();
    await page.setViewportSize({width:744,height:1133});
    await page.tap('.ds[data-name="tests"] [data-open]');
    assert.equal(await page.locator(".pane:visible").count(), 4);
    assert.ok(await page.locator(".desk-side, .pane, .pane-head, .pane-actions, .composer").evaluateAll(els =>
      els.every(el => el.scrollWidth <= el.clientWidth)));
    assert.ok((await compose.boundingBox()).width >= 100);
    await page.setViewportSize({width:590,height:820});
    await page.waitForSelector("body.ipad #view-home.active");
    assert.ok(!await page.isVisible("#desk"));

    const phone = await open(browser, "iPhone", 390, 844, errors);
    assert.ok(await phone.isVisible("body:not(.ipad) #view-home.active"));
    assert.ok(!await phone.isVisible("#desk"));
    assert.deepEqual(errors, []);
    console.log("iPad touch layout passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
