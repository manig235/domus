// Run with Node and Playwright Chromium. On the phone, Android's Back closes what is on top instead of the app,
// and a text selection dragged out of the chat stays in the chat.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const long = Array.from({length:60}, (_, i) => `Paragraph ${i} lorem ipsum dolor sit amet consectetur.`).join("\n\n");
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "domus.test") return route.abort();
    if (url.pathname.endsWith("/chat")) return route.fulfill({json: url.searchParams.get("since") === "v1" ? {same:true, status:{state:"done"}} :
      {version:"v1", transcript:true, status:{state:"done"},
      messages:[{kind:"user",text:"hello",ts:1},{kind:"assistant",text:long,ts:2}]}});
    if (url.pathname.startsWith("/api/")) return route.fulfill({json:{
      sessions:[{ name:"first", agent:"claude", path:"~/project", activity:1 }],
      folders:[], accounts:[], profiles:[], items:[], same:true }});
    return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { static OPEN = 1; readyState = 0; send() {} close() {} };
  });
  const back = () => page.evaluate(() => domusBack());

  // opened straight into a session (an alert): Back goes home, and Back at home is left to Android
  await page.goto("http://domus.test/#/s/first");
  await page.waitForFunction(() => state.current === "first");
  assert.equal(await back(), true);
  await page.waitForFunction(() => homeOn());
  assert.equal(await back(), false);

  // New session sheet, then a dialog over the home screen
  await page.click("#btn-new");
  await page.waitForFunction(() => openSheetEl);
  assert.equal(await back(), true);
  assert.equal(await page.evaluate(() => openSheetEl), null);
  await page.waitForTimeout(100); // closed within the frame that opened it: it must not slide in afterwards
  assert.equal(await page.evaluate(() => $("#sheet-new").classList.contains("open")), false);
  await page.evaluate(() => $("#usage-dialog").showModal());
  assert.equal(await back(), true);
  assert.equal(await page.evaluate(() => $("#usage-dialog").open), false);
  assert.equal(await back(), false);

  // Accounts opens over the setup guide, and Back closes it first
  await page.evaluate(() => openSetup());
  await page.click("#setup-accounts");
  assert.equal(await back(), true);
  assert.deepEqual(await page.evaluate(() => [accountDialog.open, setupDialog.open]), [false, true]);
  assert.equal(await back(), true);

  // a selection dragged over the top bar or the composer keeps to what the chat shows
  await page.evaluate(() => openSession("first", "chat"));
  await page.waitForSelector(".bubble.ai p");
  await page.evaluate(() => { chat.scrollTop = 900; });
  const all = await page.evaluate(() => chat.textContent.length);
  const selected = () => page.evaluate(() => [getSelection().toString().length, !!getSelection().focusNode.parentElement.closest("#chat")]);
  await page.mouse.move(150, 400); await page.mouse.down();
  for (const y of [30, 820]) {
    const top = await page.evaluate(() => chat.scrollTop);
    await page.mouse.move(150, y, {steps:3});
    const [n, inside] = await selected();
    assert.ok(inside && n > 0 && n < all / 3, `selection spilled at y=${y}: ${n} of ${all}`);
    assert.notEqual(await page.evaluate(() => chat.scrollTop), top, "the chat should scroll with the selection");
    await page.mouse.move(150, 400, {steps:3});
    await page.waitForTimeout(80);
  }
  await page.mouse.up();
  // Select all is not a drag: it keeps the whole chat
  await page.evaluate(() => getSelection().selectAllChildren(chat));
  await page.waitForTimeout(100);
  assert.ok((await selected())[0] > all * 0.9, "Select all was cut short");
  await page.evaluate(() => getSelection().removeAllRanges());
  // long press on a label selects nothing
  assert.equal(await page.evaluate(() => getComputedStyle($("#term-title")).userSelect), "none");
  assert.equal(await page.evaluate(() => getComputedStyle($(".bubble.ai")).userSelect), "text");

  assert.deepEqual(errors, []);
  await browser.close();
  console.log("ok");
})().catch(e => { console.error(e); process.exit(1); });
