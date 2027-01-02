// Run with NODE_PATH=<playwright> node tests/check_device_folders.cjs. CAPTURE=<dir> saves screenshots.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const now = Math.floor(Date.now() / 1000);
const live = (name, path) => ({name, path, agent:"claude", activity:now});

async function check(browser, phone, locale) {
  const page = await browser.newPage({viewport:phone ? {width:390,height:844} : {width:1280,height:900}, hasTouch:phone, isMobile:phone, locale});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url()), p = url.pathname;
    if (url.hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return route.fulfill({json:{sessions:[live("one", "~/mine"), {...live("two", "~/theirs"), status:{state:"waiting", ts:now}}]}});
    if (p === "/api/history") return route.fulfill({json:{folders:[{cwd:"~/old", mtime:now - 90, total:1, items:[]}]}});
    return route.fulfill({json:{profiles:[], claude:[], tools:{}, folders:[], messages:[], same:true}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { static OPEN = 1; readyState = 1; constructor() { setTimeout(() => this.onopen?.()); } send() {} close() {} addEventListener() {} };
  });
  await page.goto("http://domus.test/");
  const list = page.locator(phone ? "#sessions" : "#desk-sessions"), filter = list.locator("[data-mine]");
  const box = cwd => page.locator(`#sheet-menu.open #menu-body input[value="${cwd}"]`);
  const choose = async () => { await list.locator("[data-choose]").click(); await page.waitForTimeout(400); }; // the sheet slides in
  const done = async () => { await page.locator("#menu-actions button").click(); await page.waitForTimeout(400); };
  const folders = async () => (await list.locator(".dg-path").allTextContents()).sort();
  const shot = name => process.env.CAPTURE && page.screenshot({path:path.join(process.env.CAPTURE, `device-${phone ? "phone" : "desktop"}-${name}.png`), animations:"disabled"});
  await list.locator(".dg").nth(2).waitFor();
  assert.deepEqual(await folders(), ["mine", "old", "theirs"], "off by default");
  assert.equal(await filter.count(), 0, "nothing to filter by yet");
  await shot("off");

  // sending input doesn't pick a folder: only the user does
  await page.evaluate(() => openSession("two"));
  await page.evaluate(() => (desk.on ? desk.panes[desk.focused].s : M).sendInput("hi"));
  assert.equal(await page.evaluate(() => localStorage.myFolders), undefined);
  await page.evaluate(() => desk.on ? desk.panes[desk.focused].close?.() : goHome());

  await choose();
  await box("~/mine").check();
  await box("~/old").check();
  await shot("choose");
  await box("~/old").uncheck();
  await done();
  assert.ok((await folders()).includes("mine") && !(await folders()).includes("old"));
  await page.evaluate(() => { localStorage.removeItem("desk"); });
  await page.reload();
  if (phone) await page.evaluate(() => goHome());
  await list.locator(".dg").first().waitFor();
  assert.ok((await folders()).includes("mine") && !(await folders()).includes("old"), "the choice is kept");
  assert.match(await filter.textContent(), /[12]/);
  assert.equal(await list.locator("[data-mine].waiting").count(), 1, "a hidden session that waits for the user is marked");
  await shot("on");

  await filter.click();
  assert.deepEqual(await folders(), ["mine", "old", "theirs"]);
  await list.locator('[data-details="~/old"]').click();
  await page.waitForTimeout(400);
  await page.locator("#sheet-menu.open #menu-body button").last().click();
  await filter.click();
  assert.ok((await folders()).includes("old"), "added from the folder menu");
  // starting a session in a folder picks it, or the new session would be hidden
  await page.evaluate(() => useFolder("two"));
  assert.ok((await folders()).includes("theirs"));
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    await Promise.all([check(browser, false, "en-US"), check(browser, true, "ko-KR")]);
    console.log("My folders: default off, checklist, reload, waiting mark and folder menu passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
