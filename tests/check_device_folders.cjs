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
    if (p === "/api/sessions") return route.fulfill({json:{sessions:[live("one", "~/mine"), live("two", "~/theirs")]}});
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
  const folders = async () => (await list.locator(".dg-path").allTextContents()).sort();
  const shot = name => process.env.CAPTURE && page.screenshot({path:path.join(process.env.CAPTURE, `device-${phone ? "phone" : "desktop"}-${name}.png`), animations:"disabled"});
  await list.locator(".dg").nth(2).waitFor();
  assert.deepEqual(await folders(), ["mine", "old", "theirs"], "off by default");
  await filter.scrollIntoViewIfNeeded();
  await shot("off");

  await filter.click();
  assert.deepEqual(await folders(), []);
  assert.match(await filter.textContent(), /3/);
  await shot("empty");

  // opening a session doesn't make its folder this device's; sending input does
  await filter.click();
  await list.locator('.ds[data-name="one"] [data-open]').click();
  await page.waitForFunction(() => (desk.on ? desk.panes[desk.focused].s : M).name === "one");
  assert.equal(await page.evaluate(() => localStorage.myFolders), undefined);
  await page.evaluate(() => useFolder("no-such-session"));
  await page.evaluate(() => (desk.on ? desk.panes[desk.focused].s : M).sendInput("hi"));
  assert.equal(await page.evaluate(() => localStorage.myFolders), '["~/mine"]');
  await page.reload();
  if (phone) await page.evaluate(() => goHome());
  await filter.click();
  assert.deepEqual(await folders(), ["mine"]);
  assert.match(await filter.textContent(), /2/);
  await shot("on");
  await page.reload();
  if (phone) await page.evaluate(() => goHome());
  await list.locator(".dg").first().waitFor();
  assert.deepEqual(await folders(), ["mine"], "the choice is kept");

  // by hand, from the folder menu
  await filter.click();
  await list.locator('[data-details="~/old"]').click();
  await page.waitForTimeout(400); // the sheet slides in
  await shot("menu");
  await page.locator("#sheet-menu.open #menu-body button").last().click();
  await filter.click();
  assert.deepEqual(await folders(), ["mine", "old"]);
  await list.locator('[data-details="~/old"]').click();
  await page.locator("#sheet-menu.open #menu-body button").last().click();
  assert.deepEqual(await folders(), ["mine"]);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    await Promise.all([check(browser, false, "en-US"), check(browser, true, "ko-KR")]);
    console.log("This device's folders: default off, recording, filter, reload and manual add/remove passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
