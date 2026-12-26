// Native Windows app with a Linux server: "This PC" and "Linux server" sections, each with its folders; Linux
// sessions go through /api/linux and /ws/linux. Run: NODE_PATH=<playwright> node tests/check_linux_ui.cjs
// CAPTURE=<dir> saves desktop and phone screenshots.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

const now = Math.floor(Date.now() / 1000);
const local = [{name:"notes", path:"C:\\Users\\me\\Research", agent:"codex", command:"codex", activity:now - 60, status:null}];
const remote = [{name:"work", path:"~/domus", agent:"claude", command:"claude", activity:now - 5, status:{state:"running", ts:now}},
  {name:"win-x", path:"C:\\Users\\me\\x", agent:"claude", command:"claude", activity:now, host:"windows"}];
const past = (cwd, id, title) => ({cwd, mtime:now - 3600, total:1, items:[{agent:"claude", id, cwd, title, mtime:now - 3600}]});

async function open(browser, viewport, opts = {}) {
  const page = await browser.newPage({viewport, hasTouch:!!opts.phone, isMobile:!!opts.phone});
  const errors = [], seen = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const st = {linux:opts.linux ?? "me@srv.tailnet.example", state:{state:"connected", detail:""}, offline:false};
  await page.route("**/*", (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname !== "domus.test") return route.abort();
    if (!url.pathname.startsWith("/api/")) {
      return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
    }
    seen.push(`${req.method()} ${url.pathname}${url.search}`);
    const p = url.pathname;
    if (p.startsWith("/api/linux/") && st.offline) return route.fulfill({status:502, json:{detail:st.state?.detail || "Linux server unreachable."}});
    if (p === "/api/sessions") return route.fulfill({json:{sessions:local, windowsLocal:true, projectNames:{}, home:"C:\\Users\\me", linuxServer:st.linux, linuxState:st.linux ? st.state : null}});
    if (p === "/api/linux/sessions" && req.method() === "POST") return route.fulfill({json:{name:req.postDataJSON().name}});
    if (p === "/api/linux/sessions" && req.method() === "GET") return route.fulfill({json:{sessions:remote, projectNames:{"~/domus":"Domus"}, shareHost:"100.64.0.7", coach:{on:true, coach:""}}});
    if (p === "/api/history") return route.fulfill({json:{folders:[past("C:\\Users\\me\\Research", "11111111-1111-4111-8111-111111111111", "Lecture outline")]}});
    if (p === "/api/linux/history") return route.fulfill({json:{folders:[past("~/domus", "22222222-2222-4222-8222-222222222222", "Proxy design"),
      past("~/papers", "33333333-3333-4333-8333-333333333333", "Read the survey"), {cwd:"Windows PC", mtime:now, total:1, items:[]}]}});
    if (p === "/api/linux-server/key") { st.state = {state:"key", detail:"waiting for the password in the SSH window"}; return route.fulfill({json:{ok:true}}); }
    if (p === "/api/linux-server") {
      st.linux = req.postDataJSON().server;
      st.state = st.linux ? {state:"connecting", detail:""} : null;
      return route.fulfill({json:{server:st.linux, linuxState:st.state}});
    }
    if (p.endsWith("/chat")) return route.fulfill({json:{messages:[{kind:"user", text:"hello from Windows", ts:"1"}, {kind:"assistant", text:"Hi, this is the Linux session.", ts:"2"}], version:"v1", transcript:true, status:null}});
    if (p === "/api/linux/browse") return route.fulfill({json:{path:url.searchParams.get("path") || "~", dirs:["domus", "papers"]}});
    if (p === "/api/linux/profiles") return route.fulfill({json:{profiles:[], claude:[{number:1, label:"main", plan:"Max", fiveHour:20}]}});
    if (p === "/api/usage") return route.fulfill({json:{codex:{five:12, week:30}}});
    if (p === "/api/linux/usage") return route.fulfill({json:{claude:{five:41, week:63}}});
    return route.fulfill({json:{profiles:[], claude:[], tools:{}, folders:[], same:true}});
  });
  await page.addInitScript(() => {
    window.EventSource = class { addEventListener() {} close() {} };
    window.wsUrls = [];
    window.WebSocket = class { constructor(u) { window.wsUrls.push(u); this.readyState = 0; } send() {} close() {} };
    window.WebSocket.OPEN = 1;
    localStorage.setItem("setupDismissed", "1");
  });
  await page.goto("http://domus.test/");
  return {page, errors, seen, st};
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    // ---- desktop: two PC sections
    const {page, errors, seen, st} = await open(browser, {width:1280, height:850});
    const side = "#desk-sessions";
    await page.waitForFunction(() => document.querySelectorAll('#desk-sessions .pc[data-pc="linux"] .dg').length === 2);
    assert.deepEqual(await page.$$eval(`${side} .pc-fold span:first-of-type`, (x) => x.map((e) => e.textContent)), ["This PC", "Linux server"]);
    assert.deepEqual(await page.$$eval(`${side} .pc[data-pc="local"] .dg-path`, (x) => x.map((e) => e.textContent)), ["Research"]);
    assert.deepEqual(await page.$$eval(`${side} .pc[data-pc="linux"] .dg-path`, (x) => x.map((e) => e.textContent)), ["Domus", "papers"]);
    assert.equal(await page.getAttribute(`${side} .pc[data-pc="linux"] .dg-project`, "title"), "Open in File Explorer · ~/domus");
    assert.equal(await page.locator(`${side} .ds`).count(), 2, "the Linux server's Windows-PC session is left out");
    assert.equal(await page.textContent("#desk-linux-val"), "Connected");
    await page.click("#desk-setup");
    assert.equal(await page.isVisible("#desk-share"), true);
    assert.equal(await page.isVisible(".setup-coach"), true, "Language Coach row while a Linux server is set");
    assert.equal(await page.textContent("#setup-coach-status"), "On", "follows the Linux server's coach choice");
    assert.equal(await page.textContent("#desk-share-val"), "100.64.0.7", "the Linux server's reported Tailscale IPv4");
    assert.equal(await page.isVisible("#desk-browser"), false, "only in Domus.exe's own window");
    await page.click("#setup-coach");
    await page.waitForSelector("#coach-dialog[open]");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#setup-coach:focus");
    await page.click("#setup-close");
    await page.waitForFunction(() => document.querySelector("#desk-usage").textContent.includes("Linux server"));
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/linux-sidebar.png"});
    // open the Linux session: chat and terminal go through the proxy
    await page.click(`${side} .ds[data-name="linux:work"] [data-open]`);
    await page.getByText("Hi, this is the Linux session.").first().waitFor();
    assert.ok(seen.some((s) => s.startsWith("GET /api/linux/sessions/work/chat") && s.includes("fb=1")), "Linux chat asks the Linux coach\n" + seen.join("\n"));
    await page.waitForFunction(() => window.wsUrls.some((u) => u.includes("/ws/linux/work?")));
    // and the past conversations of a Linux folder
    await page.click(`${side} .pc[data-pc="linux"] .dg[data-dir="linux:~/papers"] [data-fold]`);
    await page.click(`${side} [data-toggle="linux:~/papers"]`);
    await page.waitForSelector(`${side} [data-past*="33333333"]`);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/linux-desktop.png"});
    // New session in a Linux folder: the Linux folder browser
    await page.click(`${side} .dg[data-dir="linux:~/domus"] [data-new]`);
    await page.waitForFunction(() => document.querySelector("#new-title").textContent === "New session on Linux server");
    await page.click("#existing-folder");
    await page.waitForFunction(() => document.querySelector("#browse-list").textContent.includes("papers"));
    assert.ok(seen.some((s) => s.startsWith("GET /api/linux/browse?path=")), seen.join("\n"));
    assert.equal(await page.isVisible("#pick-folder"), false);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/linux-new.png"});
    const post = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/linux/sessions"));
    await page.click("#btn-create");
    assert.equal((await post).postDataJSON().dir, "~/domus");
    await page.waitForFunction(() => desk.panes[0].s.name === "linux:domus");
    await page.evaluate(() => closeSheet(true));
    // collapse a PC section; it stays collapsed
    await page.click(`${side} [data-pc-fold="local"]`);
    assert.equal(await page.locator(`${side} .pc[data-pc="local"] .dg`).count(), 0);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("deskPcs"))), {local:false});
    await page.click(`${side} [data-pc-fold="local"]`);
    // Linux unreachable: a short line with ssh's reason, local sessions stay
    st.offline = true;
    st.state = {state:"offline", detail:"ssh: connect to host srv port 22: Connection timed out"};
    await page.evaluate(() => loadSessions());
    await page.waitForSelector(`${side} .pc[data-pc="linux"] .pc-off[role="status"]`);
    assert.match(await page.textContent(`${side} .pc-off[role="status"]`), /Offline · ssh: connect to host srv port 22: Connection timed out/);
    assert.equal(await page.textContent("#desk-linux-val"), "Offline");
    assert.equal(await page.locator(`${side} .ds[data-name="notes"]`).count(), 1);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/ssh-offline.png"});
    // connecting
    st.state = {state:"connecting", detail:""};
    await page.evaluate(() => loadSessions());
    await page.waitForFunction(() => document.querySelector("#desk-linux-val").textContent === "Connecting");
    assert.match(await page.textContent(`${side} .pc-off[role="status"]`), /Connecting over SSH/);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/ssh-connecting.png"});
    // the server refuses the key: "SSH key needed" with Set up key
    st.state = {state:"key", detail:"SSH key needed"};
    await page.evaluate(() => loadSessions());
    await page.waitForSelector(`${side} [data-linux-key]`);
    assert.equal(await page.textContent("#desk-linux-val"), "SSH key needed");
    assert.match(await page.textContent(`${side} .pc-key`), /^\s*SSH key needed\s*Set up key\s*$/);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE + "/ssh-key-needed.png"});
    const keyPost = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/linux-server/key"));
    await page.click(`${side} [data-linux-key]`);
    await keyPost;
    await page.getByText("Type the server password in the SSH window that opened").waitFor();
    await page.evaluate(() => loadSessions());
    await page.waitForFunction(() => document.querySelector("#desk-sessions .pc-key")?.textContent.includes("waiting for the password"));
    // the key works: connected again
    st.offline = false;
    st.state = {state:"connected", detail:""};
    await page.evaluate(() => loadSessions());
    await page.waitForFunction(() => !document.querySelector('#desk-sessions .pc-off[role="status"]'));
    assert.equal(await page.textContent("#desk-linux-val"), "Connected");
    await page.click("#desk-setup");
    // setting a server: the ssh destination goes to the local server as typed
    page.once("dialog", (d) => { assert.match(d.message(), /user@|me@my-server/); d.accept("me@other-box:2222"); });
    const setPost = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/linux-server"));
    await page.click("#desk-linux");
    assert.deepEqual((await setPost).postDataJSON(), {server:"me@other-box:2222"});
    await page.waitForFunction(() => document.querySelector("#desk-linux-val").textContent === "Connecting");
    st.state = {state:"connected", detail:""};
    // the share override still wins, and its prompt shows the automatic value
    page.once("dialog", (d) => { assert.match(d.message(), /automatic \(100\.64\.0\.7\)/); d.accept("nas"); });
    await page.click("#desk-share");
    assert.equal(await page.textContent("#desk-share-val"), "nas");
    page.once("dialog", (d) => d.accept(""));
    await page.click("#desk-share");
    assert.equal(await page.textContent("#desk-share-val"), "100.64.0.7");
    page.once("dialog", d => d.accept("bad host"));
    await page.click("#desk-share");
    await page.locator("#toast.show", {hasText:"Enter just a hostname or IP"}).waitFor();
    assert.ok(await page.locator("#toast").evaluate(el => {
      const {x, y, width, height} = el.getBoundingClientRect();
      el.style.pointerEvents = "auto";
      const above = el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      el.style.pointerEvents = "";
      return above;
    }), "toast above Settings");
    // clearing the server: no PC headers, the sidebar as before
    st.offline = false;
    page.once("dialog", (d) => d.accept(""));
    await page.click("#desk-linux");
    await page.waitForFunction(() => !document.querySelector("#desk-sessions .pc"));
    assert.equal(await page.textContent("#desk-linux-val"), "Off");
    assert.equal(await page.isVisible("#desk-share"), false);
    assert.equal(await page.isVisible(".setup-coach"), false);
    assert.equal(await page.locator(`${side} .dg-path`).first().textContent(), "Research");
    assert.deepEqual(errors, []);

    // ---- phone width: the same nesting
    const phone = await open(browser, {width:390, height:844}, {phone:true});
    await phone.page.waitForSelector('#sessions .pc[data-pc="linux"] .dg');
    assert.equal(await phone.page.locator("#sessions .pc").count(), 2);
    if (process.env.CAPTURE) await phone.page.screenshot({path:process.env.CAPTURE + "/linux-phone.png"});
    await phone.page.click("#btn-setup");
    assert.ok(await phone.page.isVisible(".setup-coach"));
    for (const selector of ["#desk-notify", "#desk-share", ".desk-keys"]) {
      assert.equal(await phone.page.isVisible(selector), false, selector);
    }
    assert.deepEqual(phone.errors, []);
    console.log("Linux server sections, proxy routes, new session, offline and off state passed");
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
