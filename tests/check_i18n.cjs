// NODE_PATH=<playwright> node tests/check_i18n.cjs
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
// Names and samples that stay as they are in Korean.
const SAME = new Set(["Domus", "Claude", "Codex", "Gemini", "Claude CLI · Haiku", "Codex CLI", "Gemini API · GEMINI_API_KEY",
  "Wake-on-LAN", "AA:BB:CC:DD:EE:FF", "~/EnglishStudy", "English", "한국어"]);

async function open(browser, locale, phone = false) {
  const context = await browser.newContext({locale, isMobile:phone, hasTouch:phone,
    viewport:phone ? {width:390, height:844} : {width:1280, height:800}});
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  // User data that happens to match dictionary keys must stay as it is.
  const session = {name:"Files", agent:"claude", command:"claude", path:"~/Settings", activity:1, status:{state:"done"}};
  await page.route("**/*", route => {
    const {hostname, pathname:p} = new URL(route.request().url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return route.fulfill({json:{sessions:[session]}});
    if (p.endsWith("/tokens")) return route.fulfill({status:404, json:{detail:"No such session."}});
    if (p.endsWith("/chat")) return route.fulfill({json:{transcript:true, messages:[
      {kind:"user", text:"Cancel"}, {kind:"assistant", text:"Done"}, {kind:"note", text:"Settings"}, {kind:"note", text:"Context compacted"}]}});
    return route.fulfill({json:{tools:{}, profiles:[], claude:[], folders:[]}});
  });
  await page.addInitScript(() => {
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { constructor() { setTimeout(() => this.onopen(), 0); } send() {} close() {} };
  });
  await page.goto("http://domus.test/");
  await page.locator('.ds[data-name="Files"]:visible .badge').waitFor();
  return page;
}

async function expect(page, lang) {
  const ko = lang === "ko";
  assert.equal(await page.getAttribute("html", "lang"), lang);
  const settings = ko ? "설정" : "Settings";
  assert.equal(await page.textContent("#setup-title"), settings);
  assert.equal(await page.textContent("#desk-setup"), settings);
  assert.equal(await page.getAttribute("#btn-setup", "aria-label"), settings);
  assert.equal(await page.getAttribute("#setup-close", "aria-label"), ko ? "설정 닫기" : "Close settings");
  assert.equal(await page.locator('.ds[data-name="Files"]:visible .badge').innerText(), ko ? "완료" : "Done");
  assert.equal(await page.locator('.ds[data-name="Files"]:visible .ds-main .label > span:not([class])').innerText(), "Files");
}

async function checkKeys(page) {
  const ko = await page.evaluate(() => KO);
  const app = read("static/app.js");
  const calls = app.match(/(?<![\w.$])t\((?=[^)\s])/g).length;
  const keys = [...app.matchAll(/(?<![\w.$])t\(("(?:[^"\\]|\\.)*")/g)].map(m => JSON.parse(m[1]));
  assert.equal(keys.length, calls, "t() in app.js takes a literal, so this test can find it");
  const html = await page.evaluate(source => {
    const found = [];
    eachString(new DOMParser().parseFromString(source, "text/html").body, s => found.push(s));
    return found;
  }, read("static/index.html"));
  const server = [...read("server.py").matchAll(/(?:HTTPException\(\d+, |(?:Value|Runtime)Error\()("(?:[^"\\]|\\.)*")\)/g)].map(m => JSON.parse(m[1]));
  assert.ok(keys.length > 300 && html.length > 100 && server.length > 50);
  const missing = [...new Set([...keys, ...html.filter(s => /[A-Za-z]{2}/.test(s)), ...server])]
    .filter(s => !Object.hasOwn(ko, s) && !SAME.has(s) && s !== "Invalid profile ID");
  assert.deepEqual(missing, [], "add these to KO in static/i18n.js");
  const names = s => (s.match(/\{\w+\}/g) || []).filter((x, i, all) => all.indexOf(x) === i).sort();
  for (const [en, text] of Object.entries(ko)) {
    assert.ok(text, en);
    assert.deepEqual(names(text), names(en), en);
  }
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const en = await open(browser, "en-US");
    await expect(en, "en");
    await checkKeys(en);
    assert.equal(await en.evaluate(() => tError("Folder not found: ~/x")), "Folder not found: ~/x");

    assert.deepEqual(await en.$$eval(".desk-foot > *", els => els.map(el => el.id)), ["desk-new", "desk-setup"]);
    // Settings overrides the device language, and the choice survives a reload.
    for (const lang of ["ko", "en"]) {
      await en.click("#desk-setup");
      await Promise.all([en.waitForEvent("load"), en.selectOption("#setup-lang", lang)]);
      await expect(en, lang);
      await en.reload();
      await expect(en, lang);
    }

    for (const phone of [false, true]) {
      const ko = await open(browser, "ko-KR", phone);
      await expect(ko, "ko");
      assert.equal(await ko.evaluate(() => langPref()), "system");
      assert.deepEqual(await ko.evaluate(() => ["No such session.", "Folder not found: Files", "Files already exists.",
        "Value error, Enter your native language.", "Couldn't switch: this model has no Max effort. Check the terminal.", "odd"].map(tError)),
      ["세션을 찾을 수 없어요.", "폴더를 찾을 수 없어요: Files", "같은 이름이 이미 있어요: Files", "모국어를 입력해 주세요.",
        "바꾸지 못했어요: 이 모델에는 Max 추론 강도가 없어요. 터미널을 확인해 주세요.", "odd"]);
      assert.equal(await ko.evaluate(() => t("End “{name}”?", {name:"$& {name}"})), "“$& {name}” 세션을 종료할까요?");
      await ko.evaluate(() => { openSession("Files"); if (!desk.on) setView("chat"); });
      await ko.locator(".bubble.ai:visible").waitFor();
      assert.deepEqual(await ko.locator(".chat-list:visible > :not(.copy-b)").allInnerTexts(), ["Cancel", "Done", "Settings", "컨텍스트를 압축했어요"]);
      await ko.evaluate(() => openTokenReport("Files"));
      await ko.getByText("세션을 찾을 수 없어요.").waitFor();
      await ko.click("#token-close");
      if (phone) {
        await ko.evaluate(() => openSetup());
        await Promise.all([ko.waitForEvent("load"), ko.selectOption("#setup-lang", "en")]);
        assert.equal(await ko.getAttribute("html", "lang"), "en");
      }
      assert.deepEqual(ko.errors, []);
      await ko.context().close();
    }
    assert.deepEqual(en.errors, []);
    console.log("Language default, override, placeholders and Korean coverage passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
