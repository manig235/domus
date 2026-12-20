// Run with Node and Playwright Chromium. Text typed in a choice card's "Other" field, or sent from the
// composer, must arrive complete and in order or stay where the user typed it.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const paste = text => "\x1b[200~" + text + "\x1b[201~";
const choices = { title:"Which one? Don't guess", cursor:0, multi:false,
  options:[{n:1,label:"Keep it"},{n:2,label:"Type something.",other:true}] };

async function check(browser, mobile) {
  const page = await browser.newPage({ viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
    hasTouch: mobile, isMobile: mobile });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "domus.test") return route.abort();
    if (url.pathname.endsWith("/chat")) return route.fulfill({json:{same:true, status:{state:"waiting"}, choices}});
    if (url.pathname.startsWith("/api/")) return route.fulfill({json:{
      sessions:[{ name:"first", agent:"claude", path:"~/project", activity:1 }],
      folders:[], accounts:[], profiles:[], items:[], same:true,
    }});
    return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.inputs = [];
    window.WebSocket = class {
      static OPEN = 1;
      readyState = 0;
      constructor(url) { window.socket = this; }
      open() { this.readyState = 1; this.onopen(); }
      send(data) {
        if (this.readyState !== 1) throw Error("closed socket");
        const msg = JSON.parse(data);
        if (msg.t === "i") inputs.push(msg.d);
        if (window.dropAfter && inputs.length >= dropAfter) { dropAfter = 0; this.close(); }
      }
      close() { this.readyState = 3; this.onclose({code:1006}); }
    };
  });
  await page.goto("http://domus.test/");
  await page.waitForFunction(() => state.sessions.length);
  await page.evaluate(() => openSession("first","chat"));
  await page.waitForFunction(() => window.socket);
  const other = page.locator(".other-in:visible").first();
  const sendBtn = page.locator("[data-other-send]:visible").first();

  // polling re-renders must not wipe what is being typed (the title has an apostrophe)
  await other.fill("my own answer");
  await page.waitForTimeout(2600);
  assert.equal(await other.inputValue(), "my own answer");

  // closed socket: nothing sent, text kept
  await sendBtn.click();
  await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => inputs), []);
  assert.equal(await other.inputValue(), "my own answer");

  // socket drops after the arrow: the rest is not sent, text kept
  await page.evaluate(() => { window.dropAfter = 1; socket.open(); });
  await sendBtn.click();
  await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => inputs), ["\x1b[B"]);
  assert.equal(await other.inputValue(), "my own answer");

  // open socket: arrow, whole paste, Enter, in order
  await page.waitForFunction(() => socket.readyState === 0);
  await page.evaluate(() => { inputs.length = 0; socket.open(); });
  await sendBtn.click();
  await page.waitForFunction(() => inputs.length >= 3);
  assert.deepEqual(await page.evaluate(() => inputs), ["\x1b[B", paste("my own answer"), "\r"]);

  // composer direct send (no Enter) into a closed socket keeps the text
  await page.evaluate(() => { socket.close(); inputs.length = 0; });
  const kept = await page.evaluate(() => {
    const s = desk.on ? desk.panes[0].s : M;
    s.el.compose.value = "draft 안녕";
    s.sendCompose(false);
    return s.el.compose.value;
  });
  assert.equal(kept, "draft 안녕");
  assert.deepEqual(await page.evaluate(() => inputs), []);
  assert.deepEqual(errors, []);
  console.log(mobile ? "mobile passed" : "desktop passed");
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try { for (const mobile of [false,true]) await check(browser,mobile); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
