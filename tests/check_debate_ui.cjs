// NODE_PATH=<playwright> node tests/check_debate_ui.cjs. CAPTURE=<dir> saves screenshots.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

async function check(browser, phone) {
  const page = await browser.newPage({viewport:phone ? {width:390,height:844} : {width:1440,height:900},
    hasTouch:phone, isMobile:phone, locale:phone ? "ko-KR" : "en-US"});
  page.setDefaultTimeout(5000);
  const errors = [], posts = [];
  const pre = phone ? "" : "linux:", api = phone ? "/api" : "/api/linux";
  const question = "Should we keep the current layout?\nConsider phone and desktop use.";
  const live = (name, agent = "claude") => ({name, agent, command:agent, path:name.startsWith("layout") ? "~/Domus/debates" : "~/project", activity:Math.floor(Date.now()/1000)});
  let available = true, created, polls = 0;
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", async route => {
    const req = route.request(), {hostname, pathname:p} = new URL(req.url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === api + "/profiles") return route.fulfill({json:{profiles:[], claude:[], debate:available}});
    if (p === api + "/sessions") {
      if (req.method() === "POST") {
        posts.push(req.postDataJSON());
        await new Promise(resolve => setTimeout(resolve, 100));
        if (posts.length === 1) return route.fulfill({status:409,json:{detail:"A session named test already exists."}});
        const {name} = posts.at(-1);
        created = {name, debaters:["claude","codex","gemini"].map(a => name + "-" + a)};
        return route.fulfill({json:created});
      }
      const sessions = [live("old"), live("taken-codex")];
      if (created) {
        sessions.push(live(created.name, "shell"));
        if (created.name !== "failed") for (const name of created.debaters.slice(0, ++polls)) sessions.push(live(name, name.split("-").pop()));
      }
      return route.fulfill({json:{sessions}});
    }
    if (p === "/api/sessions") return route.fulfill({json:{sessions:[], windowsLocal:true, linuxServer:"mock"}});
    if (p.endsWith("/browse")) return route.fulfill({json:{path:"~/project",dirs:[]}});
    if (p.endsWith("/chat")) return route.fulfill({json:{transcript:true,messages:[{kind:"user",text:question}]}});
    return route.fulfill({json:{profiles:[], claude:[], tools:{}, folders:[], messages:[], same:true}});
  });
  await page.addInitScript(() => {
    localStorage.view = "chat";
    localStorage.setupDismissed = "1";
    window.EventSource = class { addEventListener() {} close() {} };
    window.WebSocket = class { static OPEN = 1; readyState = 1; constructor() { setTimeout(() => this.onopen?.()); } send() {} close() {} addEventListener() {} };
  });
  const shot = name => process.env.CAPTURE && page.screenshot({path:path.join(process.env.CAPTURE,
    `debate-${phone ? "phone" : "desktop"}-${name}.png`), animations:"disabled"});
  await page.goto("http://domus.test/");
  await page.waitForFunction(name => !!sessionInfo(name), pre + "old");
  const debate = page.locator('[data-acc="debate"]'), q = page.locator("#new-question");
  const create = page.locator("#btn-create"), name = page.locator("#new-name");
  if (!phone) {
    await page.click("#desk-new");
    assert.equal(await debate.count(), 0);
    await page.evaluate(() => { closeSheet(); place("linux:old"); });
  }
  const open = () => phone ? page.click("#btn-new") : page.evaluate(() => openNewSession("linux:~/project"));
  await open();
  await debate.click();
  if (phone) {
    available = undefined;
    await page.evaluate(() => loadAccounts());
    assert.equal(await debate.count(), 0);
    assert.equal(await page.getAttribute('[data-acc="claude"]', "aria-pressed"), "true");
    available = true;
    await page.evaluate(() => loadAccounts());
    await debate.click();
  } else await page.click("#auto-folder");
  assert.match(await name.inputValue(), /^debate-/);
  assert.match(await page.innerText("#workspace-preview"), /~\/Domus\/debates/);
  assert.equal(await q.getAttribute("maxlength"), "4000");
  assert.equal(await q.isVisible(), true);
  for (const id of ["agent-opts","session-profiles","project-name-field"]) assert.equal(await page.isVisible("#"+id), false);
  await q.fill("   ");
  assert.ok(await create.isDisabled());
  await q.fill(question);
  await page.click('[data-acc="codex"]');
  assert.ok(await q.isHidden());
  assert.match(await name.inputValue(), /^session-/);
  for (const id of ["agent-opts","session-profiles","project-name-field"]) assert.ok(await page.isVisible("#"+id));
  await name.fill("a".repeat(34));
  await debate.click();
  assert.match(await page.innerText("#new-name-msg"), /33/);
  assert.ok(await create.isDisabled());
  for (const used of ["old","taken"]) {
    await name.fill(used);
    assert.ok(await create.isDisabled());
  }
  await name.fill("layout");
  assert.ok(await create.isEnabled());
  for (const colorScheme of ["light","dark"]) {
    await page.emulateMedia({colorScheme});
    await page.waitForTimeout(350);
    await shot(colorScheme);
  }
  await create.dblclick();
  await page.waitForFunction(() => !form.creating);
  assert.equal(posts.length, 1);
  assert.equal(await q.inputValue(), question);
  await create.dblclick();
  await page.waitForFunction(name => (desk.on ? desk.panes[0].s : M).name === name, pre + "layout-claude");
  assert.equal(posts.length, 2);
  assert.deepEqual(posts[1], {name:"layout", account:"debate", question, auto_folder:true, dir:phone ? "~" : "~/project"});
  if (!phone) {
    await page.evaluate(() => loadSessions());
    assert.deepEqual(await page.evaluate(() => desk.panes.slice(0,desk.preset).map(p => p.s.name)), created.debaters.map(n => pre+n));
    assert.ok(await page.evaluate(() => desk.panes.some(p => p.stack.some(e => e.name === "linux:old"))));
  }
  await page.locator("#toast.show").waitFor({state:"detached"});
  await page.waitForTimeout(400);
  await shot("result");
  if (phone) await page.evaluate(() => goHome());
  await open();
  await debate.click();
  assert.equal(await q.inputValue(), "");
  if (!phone) {
    await name.fill("failed");
    await q.fill(question);
    await create.click();
    await page.waitForFunction(() => desk.panes.some(p => p.s.name === "linux:failed" && p.s.mode === "term"), null, {timeout:18000});
  }
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    await Promise.all([check(browser, false), check(browser, true)]);
    console.log("Debate form, validation, retry, delayed sessions, stacks and runner fallback passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
