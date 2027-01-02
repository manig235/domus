// NODE_PATH=<playwright> node tests/check_debate_ui.cjs. CAPTURE=<dir> saves screenshots.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const prompts = JSON.parse(execFileSync("python3", ["-c", `import json, debate as d
print(json.dumps([d.RULES.format(me="Claude", question="SECRET"), d.NEXT.format(n=2, others="SECRET", main="x"), d.JUDGE.format(n=3, rounds=5, replies="SECRET")]))`],
  {cwd:path.join(__dirname, ".."), encoding:"utf8"}));

async function check(browser, phone) {
  const page = await browser.newPage({viewport:phone ? {width:390,height:844} : {width:1440,height:900},
    hasTouch:phone, isMobile:phone, locale:phone ? "ko-KR" : "en-US"});
  page.setDefaultTimeout(5000);
  const errors = [], posts = [];
  const pre = phone ? "" : "linux:", api = phone ? "/api" : "/api/linux";
  const live = (name, agent = "claude") => ({name, agent, command:agent, path:name.startsWith("layout") ? "~/Domus/debates" : "~/project", activity:Math.floor(Date.now()/1000)});
  let available = true, created, rows, polls = 0;
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", async route => {
    const req = route.request(), {hostname, pathname:p} = new URL(req.url());
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === api + "/profiles") return route.fulfill({json:{profiles:[], claude:[], debate:available}});
    if (p.endsWith("/rename")) {
      assert.equal(p, api + "/sessions/layout-codex/rename");
      rows.find(s => s.agent === "codex").name = req.postDataJSON().name;
      return route.fulfill({json:{}});
    }
    if (p === api + "/sessions") {
      if (req.method() === "POST") {
        posts.push(req.postDataJSON());
        await new Promise(resolve => setTimeout(resolve, 100));
        if (posts.length === 1) return route.fulfill({status:409,json:{detail:"A session named test already exists."}});
        const {name} = posts.at(-1);
        created = {name, debaters:["main","claude","codex","gemini"].map(a => name + "-" + a)};
        return route.fulfill({json:created});
      }
      if (rows) return route.fulfill({json:{sessions:rows}});
      const sessions = [live("old"), live("taken-codex")];
      if (created) {
        sessions.push(live(created.name, "shell"));
        if (created.name !== "failed") for (const name of created.debaters.slice(0, ++polls)) sessions.push(({...live(name, name.split("-").pop().replace("main", "claude")), debate:created.name})) ;
      }
      return route.fulfill({json:{sessions}});
    }
    if (p === "/api/sessions") return route.fulfill({json:{sessions:[], windowsLocal:true, linuxServer:"mock"}});
    if (p.endsWith("/browse")) return route.fulfill({json:{path:"~/project",dirs:[]}});
    if (p.endsWith("/chat")) return route.fulfill({json:{transcript:null,messages:[]}});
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
  const debate = page.locator('[data-acc="debate"]');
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
  for (const id of ["agent-opts","session-profiles","project-name-field"]) assert.equal(await page.isVisible("#"+id), false);
  assert.ok(await create.isEnabled()); // the question comes later, in Main
  await page.click('[data-acc="codex"]');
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
  await create.dblclick();
  await page.waitForFunction(name => (desk.on ? desk.panes[0].s : M).name === name, pre + "layout-main");
  assert.equal(posts.length, 2);
  assert.deepEqual(posts[1], {name:"layout", account:"debate", auto_folder:true, dir:phone ? "~" : "~/project"});
  if (!phone) {
    await page.evaluate(() => loadSessions());
    assert.deepEqual(await page.evaluate(() => desk.panes.slice(0,desk.preset).map(p => p.s.name)), created.debaters.map(n => pre+n));
    assert.ok(await page.evaluate(() => desk.panes.some(p => p.stack.some(e => e.name === "linux:old"))));
  }
  await page.locator("#toast.show").waitFor({state:"detached"});
  await page.waitForTimeout(400);
  const empty = page.getByText(phone ? "무엇을 토론할까요?" : "What should they debate?");
  await empty.first().waitFor();
  assert.equal(await empty.count(), 1); // Main only, not the Claude debater
  await shot("result");
  const chat = await page.evaluate(prompts => {
    const s = desk.on ? desk.panes[0].s : M;
    s.renderChat([{kind:"user",text:"Tabs or spaces?"}, {kind:"assistant",text:"Tabs or spaces, for a team?\n\n**NEXT: START**"},
      ...prompts.flatMap(text => [{kind:"user",text}, {kind:"assistant",text:"Answer (1).\n\nNEXT: CONTINUE"}])]);
    return s.el.list.innerText;
  }, prompts);
  assert.doesNotMatch(chat, /SECRET|word for word|NEXT:/);
  assert.match(chat, /Tabs or spaces\?/); // what the user typed stays
  for (const n of [1, 2, 3]) assert.ok(chat.includes(phone ? n + "라운드" : "Round " + n), chat);
  assert.equal(chat.split("Answer (1).").length, 4);
  await shot("rounds");
  if (phone) await page.evaluate(() => goHome());

  const member = (agent, state) => ({...live(agent === "shell" ? "layout" : "layout-"+agent, agent),
    debate:"layout", status:{state}});
  const runner = member("shell"), claude = member("claude","done"), codex = member("codex","waiting"), gemini = member("gemini","running");
  const main = {...claude, name:"layout-main"}; // same agent as Claude, listed first
  const old = live("old"), other = {...live("notes"), debate:""};
  rows = [old, runner, other, gemini, codex, claude, main];
  for (const s of rows) s.path = "~/project";
  const refresh = () => page.evaluate(() => loadSessions());
  await refresh();
  const list = page.locator(phone ? "#sessions" : "#desk-sessions");
  const parent = list.locator("[data-debate]"), fold = parent.locator(".dg-toggle"), heading = parent.locator(".ds-main");
  const children = list.locator(".debaters .ds"), labels = children.locator(".label > span:nth-child(2)");
  const panes = () => page.evaluate(() => desk.panes.slice(0,desk.preset).map(p => p.s.name));
  assert.deepEqual(await list.locator(".ds, [data-debate]").evaluateAll(els => els.map(e => e.dataset.name || e.dataset.debate)),
    // "old" was listed before: it keeps its place and the new sessions join above it
    ["notes","layout","layout-main","layout-claude","layout-codex","layout-gemini","layout","old"].map(n => pre+n));
  assert.deepEqual(await labels.allTextContents(), phone ? ["메인","Claude","Codex","Gemini","진행 상황"] : ["Main","Claude","Codex","Gemini","Progress"]);
  assert.equal(await children.first().locator("[data-open]").getAttribute("aria-label"), "layout-main");
  assert.equal(await list.locator(".dg > .ds").count(), 2);
  assert.equal(await parent.locator(".badge.cautionary").count(), 1);
  await children.nth(2).locator("[data-rename]").click();
  await list.locator(".inline-edit").fill("review");
  await list.locator(".inline-edit").press("Enter");
  await list.locator(`[data-name="${pre}review"]`).waitFor();
  assert.equal(await labels.nth(2).innerText(), "review");
  await children.nth(2).locator("[data-more]").click();
  await page.waitForSelector("#sheet-menu.open");
  assert.equal(await page.innerText("#menu-title"), pre+"review");
  await page.evaluate(() => closeSheet());
  for (const colorScheme of ["light","dark"]) {
    await page.emulateMedia({colorScheme});
    await page.waitForTimeout(350);
    await shot("list-"+colorScheme);
  }
  await page.evaluate(n => { desk.alerts.add(n); renderDesk(); }, pre+"review");
  await fold.click();
  assert.equal(await children.count(), 0);
  assert.ok(await parent.evaluate(e => e.classList.contains("alert")));
  if (!phone) assert.deepEqual(await parent.locator(".brand").allTextContents(), ["1","2","3","4"]);
  await shot("folded");
  await page.reload();
  await fold.waitFor();
  assert.equal(await fold.getAttribute("aria-expanded"), "false");
  if (!phone) await page.evaluate(() => setPreset(1));
  await heading.click();
  if (phone) {
    assert.equal(await children.count(), 5);
    await heading.click();
  } else assert.deepEqual(await panes(), ["linux:layout-main","linux:layout-claude","linux:review","linux:layout-gemini"]);
  assert.equal(await children.count(), 0);
  await fold.click();
  codex.status.state = gemini.status.state = "done";
  await refresh();
  assert.equal(await parent.locator(".running").count(), 1);
  rows = [old, gemini, claude];
  gemini.status.state = "running";
  await refresh();
  assert.equal(await parent.locator(".running").count(), 1);
  if (!phone) {
    await heading.click();
    assert.deepEqual(await panes(), ["linux:layout-claude","linux:layout-gemini"]);
  }
  rows = [old, claude];
  await refresh();
  assert.equal(await parent.locator(".positive").count(), 1);
  assert.equal(await children.count(), 1);
  await fold.click();
  rows = [old];
  await refresh();
  rows.push(claude);
  await refresh();
  assert.equal(await children.count(), 1);
  rows = undefined;
  await open();
  await debate.click();
  if (!phone) {
    await name.fill("failed");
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
    console.log("Debate form, grouping, status, folding, rename, menus, pane layouts and runner fallback passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
