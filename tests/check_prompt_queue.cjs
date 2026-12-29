// Run with Node and Playwright Chromium. No running server or real agents needed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const paste = text => "\x1b[200~" + text + "\x1b[201~";

async function check(browser, mobile) {
  const page = await browser.newPage({ viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
    hasTouch: mobile, isMobile: mobile, userAgent: mobile ? "Android Mobile" : "Mozilla/5.0 (Windows NT 10.0)" });
  page.setDefaultTimeout(4500);
  const errors = [], rewrites = [];
  let otherAgent = "gemini";
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "domus.test") return route.abort();
    if (url.searchParams.get("transcript") === "1") return route.fulfill({json:{messages:[
      {kind:"user", text:"Where are the lecture notes?"}, {kind:"tool",text:"command"},
      {kind:"assistant",text:"The lecture notes are in main.tex."}
    ]}});
    if (url.pathname === "/api/chat-file/info") return route.fulfill({json:{
      path:"/home/test/project/example.pdf", homePath:"project/example.pdf", native:false}});
    if (url.pathname === "/api/rewrite") {
      rewrites.push(route.request().postDataJSON());
      return rewrites.length === 1 ? route.fulfill({json:{prompt:"원인을 찾아줘"}}) :
        route.fulfill({status:502,json:{detail:"offline"}});
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({json:{
      sessions: ["first", "other"].map(name => ({ name, agent:name === "other" ? otherAgent : "codex", path:"~/project", activity:1 })),
      providers:{codex:true}, folders:[], accounts:[], profiles:[], items:[], same:true,
    }});
    return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.inputs = []; window.scrolls = [];
    window.WebSocket = class {
      static OPEN = 1;
      readyState = 0;
      constructor(url) { window.socket = this; this.path = new URL(url).pathname; }
      open() { this.readyState = 1; this.onopen(); }
      send(data) {
        if (this.readyState !== 1) throw Error("closed socket");
        const msg = JSON.parse(data);
        if (msg.t === "s") scrolls.push(msg.n);
        if (msg.t === "i") inputs.push([this.path,msg.d]);
      }
      screen(text) { this.onmessage({data:new TextEncoder().encode("\x1b[2J\x1b[H"+text).buffer}); }
      close() { this.readyState = 3; this.onclose({code:1006}); }
    };
  });
  await page.goto("http://domus.test/");
  await page.waitForFunction(() => state.sessions.length);
  await page.evaluate(() => openSession("first","chat"));
  await page.waitForFunction(() => window.socket);
  const compose = page.locator(mobile ? "#compose" : ".pane:visible .composer textarea:enabled").first();
  const send = async text => {
    await compose.fill(text);
    if (mobile) await page.tap("#btn-send");
    else await compose.press("Enter");
  };
  await send("edit before sending");
  await page.locator(".term-status:visible").first().click();
  assert.equal(await compose.inputValue(), "edit before sending");
  await send("hello\n안녕");
  await page.evaluate(() => { socket.open(); socket.screen("Starting…"); });
  if (!mobile) await page.evaluate(() => desk.panes[0].s.addUpload("/tmp/notes.txt", {type:"text/plain"}));
  await send("second");
  for (const fixture of ["claude-trust","codex-approval"]) {
    await page.evaluate(text => socket.screen(text), fs.readFileSync(path.join(__dirname,"screens",fixture+".txt"),"utf8"));
    await page.waitForTimeout(250);
    assert.deepEqual(await page.evaluate(() => inputs), []);
  }
  await page.evaluate(() => socket.close());
  await page.waitForFunction(() => socket.readyState === 0);
  await page.evaluate(() => { socket.open(); socket.screen("› Ask Codex to do anything"); });
  await page.waitForFunction(() => inputs.length >= 4);
  await page.evaluate(() => socket.screen("› "));
  await page.waitForTimeout(300);
  const expected = [paste("hello\n안녕"),"\r",paste(mobile ? "second" : "second /tmp/notes.txt "),"\r"].map(d => ["/ws/first",d]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  assert.equal(await page.evaluate(() => localStorage.getItem("draft:first")),null);
  await page.evaluate(() => (desk.on ? desk.panes[0].s : M).renderChat([
    {kind:"assistant",text:"[Project notes](example.pdf)"}
  ]));
  await page.getByRole("link",{name:"Project notes"}).click({button:mobile ? "left" : "right"}); // on Windows a left click opens the file
  await page.getByText("View in browser",{exact:true}).waitFor();
  if (!mobile) {
    await page.getByText("Open in SumatraPDF",{exact:true}).waitFor();
    await page.getByText("Open in VS Code",{exact:true}).waitFor();
    if (process.env.CAPTURE) await page.waitForTimeout(350);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/menu.png"});
  }
  await page.locator("#menu-actions button").click();
  const popup = page.locator(".steer-popup:visible").first();
  assert.equal(await popup.count(),0);
  async function directAnswer(agent) {
    await page.evaluate(() => socket.screen("Choose a topic?\r\n› 1. Other\r\nEnter to submit answer"));
    await page.locator(".answer-panel:visible pre").getByText(/Choose a topic/).waitFor();
    await send("답변");
    await page.waitForFunction(n => inputs.length >= n+2, expected.length);
    expected.push([agent,paste("답변")],[agent,"\r"]);
    assert.deepEqual(await page.evaluate(() => inputs), expected);
  }
  await directAnswer("/ws/first");
  await page.evaluate(() => socket.screen("Starting…"));
  await send("codex guidance");
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => inputs), expected);
  await page.evaluate(() => socket.screen("› Ask Codex to do anything"));
  await page.waitForFunction(n => inputs.length >= n+2, expected.length);
  expected.push(["/ws/first",paste("codex guidance")],["/ws/first","\r"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  assert.equal(await page.evaluate(() => localStorage.getItem("draft:first")),null);
  await page.evaluate(() => socket.close());
  await send("keep this draft");
  await page.evaluate(() => desk.on ? assignPane(desk.panes[0],"other","chat") : openSession("other","chat"));
  await page.waitForFunction(() => socket.path === "/ws/other");
  await page.evaluate(() => { socket.open(); socket.screen("❯ "); });
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  assert.equal(await page.evaluate(() => localStorage.getItem("draft:first")),"keep this draft");
  const trust = selected => [
    "Accessing workspace:", "C:\\Work\\Project <test>", "Do you trust the contents of this", "project?",
    "Antigravity CLI requires permission to read, edit, and execute files here.",
    (selected ? "> " : "  ") + "Yes, I trust this folder", (selected ? "  " : "> ") + "No, exit",
    "  ↑/↓ Navigate · enter Confirm", "auto · Gemini Neon · high",
  ].join("\r\n");
  await page.evaluate(screen => socket.screen(screen), trust(false));
  const approve = page.getByRole("button", {name:"Yes, I trust this folder"});
  await approve.waitFor();
  assert.equal(await page.locator(".approval:visible strong").innerText(), "C:\\Work\\Project <test>");
  await send("after trust");
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => inputs), expected);
  await approve.click();
  await page.waitForTimeout(200);
  expected.push(["/ws/other","\x1b[A"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  await page.evaluate(screen => socket.screen(screen), trust(true));
  await page.waitForFunction(n => inputs.length > n, expected.length);
  expected.push(["/ws/other","\r"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  await page.evaluate(() => socket.screen("> "));
  await approve.waitFor({state:"hidden"});
  await page.waitForFunction(n => inputs.length >= n + 2, expected.length);
  expected.push(["/ws/other",paste("after trust")],["/ws/other","\r"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  assert.deepEqual(rewrites, []);
  const toggle = page.locator(".rewrite:visible").first();
  await toggle.click();
  await page.selectOption("#rewrite-provider","codex");
  await page.click("#setup-close");
  await send("원인 좀");
  await page.waitForFunction(n => inputs.length >= n + 2, expected.length);
  expected.push(["/ws/other",paste("원인을 찾아줘")],["/ws/other","\r"]);
  await send("/help");
  await page.waitForFunction(n => inputs.length >= n + 2, expected.length);
  expected.push(["/ws/other",paste("/help")],["/ws/other","\r"]);
  await send("restore me");
  await page.waitForFunction(el => el.value === "restore me", await compose.elementHandle());
  assert.deepEqual(rewrites, ["원인 좀","restore me"].map(text => ({provider:"codex",text})));
  assert.deepEqual(await page.evaluate(() => inputs), expected);
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await page.evaluate(() => socket.screen("> \r\nesc to interrupt"));
  await page.waitForTimeout(150);
  await send("agy guidance");
  await popup.locator("[data-deliver]").click();
  await page.waitForFunction(n => inputs.length >= n+2, expected.length);
  expected.push(["/ws/other",paste("agy guidance")],["/ws/other","\x1bm"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  await directAnswer("/ws/other");
  await page.evaluate(() => socket.screen("Starting…"));
  await send("waiting guidance");
  assert.equal(await popup.count(),0);
  await page.evaluate(() => socket.screen("> "));
  await page.waitForFunction(n => inputs.length >= n+2, expected.length);
  expected.push(["/ws/other",paste("waiting guidance")],["/ws/other","\r"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  assert.equal(await page.evaluate(() => localStorage.getItem("draft:other")),null);
  const links = await page.evaluate(() => {
    const el = document.createElement("div");
    el.innerHTML = md("[`notes`](file:///project/notes.sty) ![graph](figures/test%20plot.png) https://example.com [bad](javascript:alert) `https://code.test`", {session:"first"});
    return [[...el.querySelectorAll("a")].map(a => a.getAttribute("href")), el.querySelector("img").getAttribute("src")];
  });
  assert.deepEqual(links, [["/api/chat-file?session=first&path=%2Fproject%2Fnotes.sty","/api/chat-file?session=first&path=figures%2Ftest+plot.png","https://example.com"],"/api/chat-file?session=first&path=figures%2Ftest+plot.png"]);
  otherAgent = "claude"; // from the server: the 4 s poll would undo a change made in the page
  await page.evaluate(async () => { await loadSessions(); socket.screen("❯ "); });
  await page.waitForFunction(() => sessionInfo("other").agent === "claude");
  await send("claude guidance");
  await page.waitForFunction(n => inputs.length >= n+2, expected.length);
  assert.equal(await popup.count(),0);
  await page.evaluate(() => socket.screen("❯ \r\nPress up to edit queued messages, Enter to send them now"));
  await popup.waitFor();
  if (process.env.CAPTURE) await page.waitForTimeout(350);
  if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + (mobile ? "/phone.png" : "/desk.png")});
  await popup.locator("[data-deliver]").click();
  expected.push(["/ws/other",paste("claude guidance")],["/ws/other","\r"],["/ws/other","\x18\x13"]);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  assert.equal(await popup.count(),0);
  await page.evaluate(() => socket.screen("❯ "));
  await page.waitForFunction(() => (desk.on ? desk.panes[0].s : M).dismissedHint === null);
  await page.evaluate(() => socket.screen("❯ \r\n↑ to edit queued messages"));
  await popup.locator("[data-wait]").click();
  await page.waitForTimeout(200);
  assert.equal(await popup.count(),0);
  assert.deepEqual(await page.evaluate(() => inputs),expected);
  await page.evaluate(() => desk.on ? setPaneMode(desk.panes[0],"term") : setView("term"));
  const term = page.locator(mobile ? "#term" : ".pane-term:visible").first();
  await term.waitFor();
  if (mobile) {
    const client = await page.context().newCDPSession(page);
    const box = await term.boundingBox();
    for (const [type,dy] of [["touchStart",30],["touchMove",160],["touchEnd",0]]) {
      await client.send("Input.dispatchTouchEvent",{type,touchPoints:dy ? [{x:box.x+40,y:box.y+dy}] : []});
    }
  } else {
    await term.hover();
    await page.mouse.wheel(0,-180);
  }
  await page.waitForFunction(() => window.scrolls.some(n => n>0));
  await page.locator(".term-status:visible").first().click();
  await page.waitForFunction(() => window.scrolls.includes(0));
  await page.evaluate(() => {
    const s = desk.on ? desk.panes[0].s : M;
    s.scrolled = true;
    socket.onmessage({data:JSON.stringify({t:"transcript"})});
  });
  const transcript = page.locator(".terminal-history:visible");
  await transcript.getByText(/lecture notes are in/).waitFor();
  assert.equal(await transcript.textContent(),"You\nWhere are the lecture notes?\n\nAssistant\nThe lecture notes are in main.tex.");
  if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + (mobile ? "/transcript-phone.png" : "/transcript.png")});
  await page.locator(".term-status:visible").first().click();
  assert.equal(await page.locator(".terminal-history:visible").count(),0);
  assert.deepEqual(errors,[]);
  console.log(mobile ? "mobile passed" : "desktop passed");
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try { for (const mobile of [false,true]) await check(browser,mobile); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
