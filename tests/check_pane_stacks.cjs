// Run with Node and Playwright Chromium. Sessions and sockets are simulated.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(4000);
    const errors = [];
    const live = new Set("abcdefghij".split(""));
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "domus.test") return route.abort();
      if (url.pathname.startsWith("/api/")) return route.fulfill({json:{
        sessions:[...live].map(name => ({name, agent:"codex", path:"~/work", activity:1})),
        folders:[], profiles:[], accounts:[], same:true,
      }});
      return route.fulfill({path:path.join(__dirname,"../static",url.pathname === "/" ? "index.html" : url.pathname)});
    });
    await page.addInitScript(() => {
      localStorage.setupDismissed = "1";
      window.EventSource = class { addEventListener() {} close() {} };
      window.WebSocket = class { static OPEN = 1; close() {} }; // never open, so the page must not send
      window.open = url => { window.popupURL = url; return {}; };
    });
    const ready = () => page.waitForFunction(() => desk.built && state.sessions.length);
    const layout = () => page.evaluate(() => desk.panes.slice(0,desk.preset).map(p =>
      [p.s,...p.stack].map(x => x.name || x.past?.title || null)));
    const preset = n => page.click(`[data-preset="${n}"]`);
    const open = name => page.evaluate(name => openSession(name), name);
    await page.goto("http://domus.test/");
    await ready();
    await open("a");
    const first = page.locator(".pane").first();
    await first.locator(".composer textarea").fill("keep this");
    await first.locator('[data-mode="term"]').click();
    await open("b");
    await first.locator("[data-pop]").click();
    assert.deepEqual(await layout(), [["a"]]);
    assert.equal(await first.locator(".composer textarea").inputValue(), "keep this");
    assert.equal(await page.evaluate(() => desk.panes[0].s.mode), "term");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage["desk:"+popupURL.split("=")[1]]).panes[0].name), "b");
    await open("c");
    await open("d");
    await first.locator("[data-stack]").click();
    await page.locator('[data-recall="1"]').click();
    assert.deepEqual(await layout(), [["a","d","c"]]);
    await first.locator("[data-back]").click();
    assert.deepEqual(await layout(), [["d","a","c"]]);
    await page.keyboard.press("Alt+Backquote");
    await first.locator("[data-x]").click();
    assert.deepEqual(await layout(), [["d","c"]]);
    await preset(2);
    assert.deepEqual(await layout(), [["d"],["c"]]);
    await preset(4);
    await open("a");
    await open("b");
    await page.evaluate(() => {
      for (const [i,name] of [..."efgh"].entries()) placeIn(desk.panes[i], name);
    });
    const four = [["e","d"],["f","c"],["g","a"],["h","b"]];
    assert.deepEqual(await layout(), four);
    await preset(1);
    assert.equal((await layout())[0][0], "h");
    await page.reload();
    await ready();
    await preset(2);
    await preset(4);
    assert.deepEqual(await layout(), four);
    await page.evaluate(() => placeIn(desk.panes[0],"h"));
    assert.deepEqual(await layout(), [["h","e","d"],["f","c"],["g","a"],["b"]]);
    live.delete("e");
    await page.evaluate(() => loadSessions());
    assert.deepEqual(await layout(), [["h","d"],["f","c"],["g","a"],["b"]]);
    await page.evaluate(() => {
      placePast({agent:"codex",id:"01234567-1111-2222-3333-444444444444",title:"Earlier"});
    });
    await first.locator("[data-x]").click();
    assert.deepEqual(await layout(), [["h","d"],["f","c"],["g","a"],["b"]]);
    await page.evaluate(() => {
      for (const name of "abcdfghij") placeIn(desk.panes[0], name);
    });
    assert.deepEqual((await layout())[0], ["j","i","h","g","f","d"]);
    const active = await page.evaluateHandle(() => desk.panes[0].s.ws);
    await first.locator("[data-stack]").click();
    const target = page.locator(".pane").nth(1);
    const prior = (await layout())[1];
    await page.locator('[data-recall="1"]').dragTo(target.locator(".pane-body"));
    assert.deepEqual((await layout())[0], ["j","i","g","f","d"]);
    assert.deepEqual((await layout())[1], ["h", ...prior.filter(Boolean)]);
    assert.ok(await page.evaluate(s => desk.panes[0].s.ws === s, active));
    await first.locator("[data-stack]").click();
    await page.getByLabel("Remove i from stack").click();
    await page.keyboard.press("Escape");
    await page.reload();
    await ready();
    assert.deepEqual((await layout())[0], ["j","g","f","d"]);
    assert.equal((await layout())[1][0],"h");
    // a drag dropped outside the window tears off; one ending inside does not
    const dragEnd = (sel, x) => page.evaluate(([sel, x]) => {
      window.popupURL = null;
      document.querySelector(sel).dispatchEvent(new DragEvent("dragend", {bubbles:true, screenX:x, screenY:300, dataTransfer:new DataTransfer()}));
      return window.popupURL && JSON.parse(localStorage["desk:"+popupURL.split("=")[1]]).panes[0].name;
    }, [sel, x]);
    assert.equal(await dragEnd('#desk-sessions .ds[data-name="j"]', 300), null);
    assert.equal(await dragEnd('#desk-sessions .ds[data-name="j"]', 5000), "j");
    await first.locator("[data-stack]").click();
    assert.equal(await dragEnd('[data-recall="0"]', 5000), "g");
    assert.deepEqual((await layout())[0], ["j","f","d"]);
    assert.deepEqual(errors, []);
    console.log("Pane stacks passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
