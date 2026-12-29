// NODE_PATH=<playwright> node tests/check_open_on_pc.cjs: links and folder names open on the Windows PC that clicked.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const WINDOWS_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

async function check(browser, {app = false, userAgent = WINDOWS_UA}) {
  const context = await browser.newContext({userAgent, viewport:{width:1280, height:850}});
  const page = await context.newPage(), posts = [], errors = [];
  let fail = false;
  page.setDefaultTimeout(5000);
  page.on("pageerror", e => errors.push(e.message));
  const pre = app ? "/api/linux" : "/api";
  await page.route("**/*", route => {
    const req = route.request(), {hostname, pathname:p, search} = new URL(req.url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/projects/explorer" || p === "/api/chat-file/open") {
      posts.push([p, p.endsWith("open") ? Object.fromEntries(new URLSearchParams(search)) : req.postDataJSON()]);
      return fail ? route.fulfill({status:400, json:{detail:"helper offline"}}) : route.fulfill({json:{opened:true}});
    }
    if (p === pre + "/chat-file/info") return route.fulfill({json:{
      path:"/home/me/project/deck.pptx", homePath:"project/deck.pptx", native:false, viewable:false}});
    if (p === pre + "/sessions") return route.fulfill({json:{shareHost:"100.64.0.7",
      sessions:[{name:"work", agent:"claude", path:"~/project", activity:1}]}});
    if (p === "/api/sessions") return route.fulfill({json:{windowsLocal:true, linuxServer:"me@server", sessions:[]}});
    if (p.endsWith("/chat")) return route.fulfill({json:{transcript:true, messages:[{kind:"assistant", text:"See [the deck](deck.pptx)"}]}});
    return route.fulfill({json:{tools:{}, profiles:[], claude:[], folders:[]}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { constructor() { setTimeout(() => this.onopen(), 0); } send() {} close() {} };
    Object.defineProperty(navigator, "clipboard", {value:{writeText:async text => { window.copied = text; }}});
  });
  await page.goto("http://domus.test/");
  const folder = page.locator("#desk-sessions .dg-project").filter({hasText:"project"});
  await folder.waitFor();
  await page.evaluate(name => openSession(name, "chat"), app ? "linux:work" : "work");
  const link = page.locator("a[data-project-file]:visible");
  const menu = page.locator("#sheet-menu.open");
  await link.click();
  if (userAgent !== WINDOWS_UA) {
    await menu.waitFor();
    assert.deepEqual(posts, []);
    assert.equal(await menu.getByRole("button", {name:"View in browser"}).count(), 0, "a .pptx has no browser view");
    return context.close();
  }
  await page.waitForTimeout(300);
  assert.equal(await menu.count(), 0, "a click opens without asking");
  await folder.click();
  await page.waitForTimeout(300);
  assert.deepEqual(posts, [
    ["/api/chat-file/open", app ? {path:"project/deck.pptx", share:"100.64.0.7"}
                                : {session:"work", path:"deck.pptx", share:"100.64.0.7"}],
    ["/api/projects/explorer", {cwd:"~/project", share:"100.64.0.7"}]]);
  assert.equal(await page.evaluate(() => window.copied), undefined);
  const paths = await page.evaluate(() => ["/p/a.tex:97", "server.py:12:5", "C:/p/a.tex:3-9", "/p/a.tex", "tel:0101234"].map(link => {
    const el = document.createElement("div");
    el.innerHTML = md(`[x](${link})`, {session:"work"});
    return el.querySelector("a") && new URL(el.querySelector("a").href).searchParams.get("path");
  }));
  assert.deepEqual(paths, ["/p/a.tex", "server.py", "C:/p/a.tex", "/p/a.tex", null], "line numbers are not part of the path");
  await link.click({button:"right"});
  await menu.getByRole("button", {name:"Open in VS Code"}).waitFor();
  await menu.getByRole("button", {name:"Cancel"}).click();
  await menu.waitFor({state:"detached"}).catch(() => {});
  fail = true;
  await link.click();
  await menu.waitFor(); // could not open: offer the other ways
  await menu.getByRole("button", {name:"Cancel"}).click();
  if (!app) {
    await folder.click();
    await page.waitForFunction(() => window.copied === "\\\\100.64.0.7\\home\\project");
  }
  assert.deepEqual(errors, []);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    await Promise.all([check(browser, {}), check(browser, {app:true}), check(browser, {userAgent:"Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0"})]);
    console.log("Open on PC passed in a browser, the Windows app and on Linux");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
