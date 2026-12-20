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
    const projects = {};
    let launched = "";
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "domus.test") return route.abort();
      if (!url.pathname.startsWith("/api/")) {
        return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
      }
      if (url.pathname === "/api/projects/name") {
        const {cwd, name} = route.request().postDataJSON();
        projects[cwd] = name;
        return route.fulfill({json:{name}});
      }
      if (url.pathname === "/api/projects/explorer") {
        launched = route.request().postDataJSON().cwd;
        return route.fulfill({json:{opened:true}});
      }
      const tools = {tmux:false,claude:false,codex:true,agy:false,ssh:false,cswap:false};
      return route.fulfill({json:{windowsLocal:true,tools,projectNames:projects,sessions:[],folders:[],profiles:[],accounts:[],
        path:url.searchParams.get("path") || project, dirs:[], same:true}});
    });
    await page.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; });
    await page.goto("http://domus.test/");
    await page.getByRole("button",{name:"New PowerShell session"}).click();
    assert.equal(await page.isVisible("#folder-picker"), false);
    await page.fill("#new-project-name", "Lecture Notes");
    if (process.env.CAPTURE) {
      await page.waitForTimeout(450);
      await page.screenshot({path:process.env.CAPTURE + "/new.png"});
    }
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
    await page.evaluate(path => {
      closeSheet();
      desk.history = [{cwd:path, total:1, items:[],mtime:1}];
      renderDesk();
    },project);
    await page.click(".dg-rename");
    await page.fill(".inline-edit","수업 자료");
    await page.press(".inline-edit","Enter");
    await page.getByText("수업 자료",{exact:true}).waitFor();
    assert.equal(projects[project],"수업 자료");
    await page.click(".dg-project");
    assert.equal(launched,project);
    await page.click(".dg-fold");
    assert.equal(await page.getAttribute(".dg-fold","aria-expanded"),"true");
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/project.png"});
    assert.deepEqual(errors, []);
    console.log("Windows setup, local folder and agent selection passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
