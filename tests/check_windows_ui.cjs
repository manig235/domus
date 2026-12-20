// Exercise the first-run flow in Chromium with a simulated Windows project picker.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:850}});
    const project = "D:/Work/테스트 project";
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "domus.test") return route.abort();
      if (!url.pathname.startsWith("/api/")) {
        return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
      }
      const tools = {tmux:false,claude:false,codex:true,agy:false,ssh:false,cswap:false};
      return route.fulfill({json:{windowsLocal:true,tools,sessions:[],folders:[],profiles:[],accounts:[],
        path:url.searchParams.get("path") || project, dirs:[], same:true}});
    });
    await page.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; });
    await page.goto("http://domus.test/");
    await page.getByRole("button",{name:"New PowerShell session"}).click();
    assert.equal(await page.isVisible("#folder-picker"), false);
    assert.match(await page.inputValue("#new-name"), /^session-\d{4}-\d{6}$/);
    assert.equal(await page.isEnabled("#btn-create"), true);
    await page.route("**/api/sessions", route => route.request().method() === "POST"
      ? route.fulfill({status:409,json:{detail:"Retry with existing folder"}}) : route.fallback());
    const fresh = page.waitForRequest(r => r.method()==="POST" && r.url().endsWith("/api/sessions"));
    await page.click("#btn-create");
    assert.equal((await fresh).postDataJSON().auto_folder, true);
    await page.click("#existing-folder");
    await page.click("#pick-folder");
    await page.waitForFunction(p => document.querySelector("#new-dir").value === p, project);
    assert.equal(await page.inputValue("#new-name"), "project");
    assert.equal(await page.getAttribute('[data-acc="shell"]',"aria-pressed"),"true");
    await page.click('[data-acc="codex"]');
    const post = page.waitForRequest(r => r.method()==="POST" && r.url().endsWith("/api/sessions"));
    await page.click("#btn-create");
    const body = (await post).postDataJSON();
    assert.equal(body.auto_folder, false);
    assert.equal(body.dir, project);
    assert.equal(body.account, "codex");
    assert.deepEqual(errors, []);
    console.log("Windows setup, local folder and agent selection passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
