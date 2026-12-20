// Run with NODE_PATH=<playwright> node tests/check_folder_labels.cjs
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const capture = process.env.CAPTURE || "/tmp/claude-1000/s/272123661397/scratchpad";
const home = "C:\\Users\\me";
const chats = ["2026-11-06", "2026-10-24"].map(date => home + "\\Documents\\Codex\\" + date + "\\new-chat");
const longPath = home + "\\Documents\\Research & Development\\Conference submissions\\2026\\Experiments\\Analysis\\final-review";
const now = Math.floor(Date.now() / 1000);
const live = (name, path, agent, age) => ({name, path, agent, activity:now - age});
const past = (cwd, age, total = 1) => ({cwd, mtime:now - age, total, items:[]});

async function check(browser, phone) {
  const page = await browser.newPage({viewport:phone ? {width:390,height:844} : {width:1280,height:900},
    hasTouch:phone, isMobile:phone});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const projects = {[longPath]:"Paper review"};
  await page.route("**/*", route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname;
    if (url.hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) {
      return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    }
    if (p === "/api/sessions") return route.fulfill({json:{
      windowsLocal:true, home, linuxServer:"https://linux.example", projectNames:projects,
      sessions:[live("outline", chats[0], "codex", 10), live("citations", longPath, "claude", 30)]
    }});
    if (p === "/api/history") return route.fulfill({json:{
      folders:[past(chats[1], 20), past(longPath, 35, 12), past(home, 40), past(home + "\\Research", 50)]
    }});
    if (p === "/api/linux/sessions") return route.fulfill({json:{
      sessions:[live("sidebar", "~/mobile-cc", "codex", 5)]
    }});
    if (p === "/api/linux/history") return route.fulfill({json:{
      folders:[past("~/Research", 10), past("~/a/src/docs", 20), past("/opt/b/src/docs", 30)]
    }});
    if (p === "/api/usage") return route.fulfill({json:{codex:{five:18, week:31}}});
    if (p === "/api/linux/usage") return route.fulfill({json:{claude:{five:34, week:56}}});
    if (p === "/api/projects/name") {
      const {cwd, name} = req.postDataJSON();
      projects[cwd] = name;
      return route.fulfill({json:{name}});
    }
    return route.fulfill({json:{profiles:[], claude:[], tools:{}, folders:[], same:true}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    Object.defineProperty(navigator, "clipboard", {value:{writeText:async text => { window.copied = text; }}});
  });
  await page.goto("http://domus.test/");
  const list = page.locator(phone ? "#sessions" : "#desk-sessions");
  const labels = pc => list.locator(`[data-pc="${pc}"] .dg-path`).allTextContents();
  await list.locator(".dg-details").nth(8).waitFor();
  assert.deepEqual(await labels("local"), ["2026-11-06\\new-chat", "2026-10-24\\new-chat", "Paper review", "~", "Research"]);
  assert.deepEqual(await labels("linux"), ["mobile-cc", "Research", "a/src/docs", "b/src/docs"]);
  assert.ok(await list.locator(".dg-path").evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth)),
    "The dated labels should fit alongside the folder controls");
  if (!phone) assert.equal((await page.locator(".desk-side").boundingBox()).width, 280);
  const project = list.locator(".dg-head").filter({hasText:"Paper review"});
  assert.equal(await project.locator(".dg-project").getAttribute("title"), "Open in File Explorer · " + longPath);
  const shot = name => page.screenshot({path:path.join(capture, "labels-" + name + ".png"), animations:"disabled"});
  await shot(phone ? "phone" : "desktop");

  const details = project.getByRole("button", {name:"Folder details for Paper review"});
  if (phone) await details.tap();
  else await details.press("Enter");
  const sheet = page.locator("#sheet-menu.open");
  const action = name => sheet.getByRole("button", {name, exact:true});
  await sheet.waitFor();
  assert.equal(await sheet.locator("#menu-title").textContent(), "Paper review");
  assert.equal(await sheet.locator("#menu-desc").textContent(), "1 live session · 12 past conversations");
  const full = sheet.locator(".folder-detail-path");
  assert.equal(await full.textContent(), longPath);
  assert.ok(await full.evaluate(el => getComputedStyle(el).userSelect === "text" && el.scrollWidth <= el.clientWidth));
  await shot(phone ? "phone-details" : "details");
  await action("Copy path").click();
  assert.equal(await page.evaluate(() => window.copied), longPath);

  const linux = list.locator('[data-pc="linux"] .dg-details');
  await linux.last().scrollIntoViewIfNeeded();
  if (!phone) await shot("linux");
  await linux.last().click();
  assert.equal(await sheet.locator("#menu-desc").textContent(), "0 live sessions · 1 past conversation");
  assert.equal(await action("Open in File Explorer").count(), 0);
  await action("Copy path").click();
  assert.equal(await page.evaluate(() => window.copied), "/opt/b/src/docs");
  await linux.first().click();
  const explorer = page.waitForRequest(r => r.url().endsWith("/api/projects/explorer"));
  await action("Open in File Explorer").click();
  assert.equal((await explorer).postDataJSON().cwd, "~/mobile-cc");

  await details.click();
  await action("Name project").click();
  const edit = list.locator(".inline-edit");
  assert.equal(await edit.inputValue(), "Paper review");
  await edit.fill("Drafts");
  await edit.press("Enter");
  await list.getByText("Drafts", {exact:true}).waitFor();
  assert.equal(projects[longPath], "Drafts");
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    await check(browser, false);
    await check(browser, true);
    console.log("Folder labels, details, copy, Explorer and rename passed on desktop and phone");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
