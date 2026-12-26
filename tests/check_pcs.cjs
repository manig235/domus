// NODE_PATH=<playwright> node tests/check_pcs.cjs. CAPTURE=<dir> saves desktop and phone previews.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

async function check(browser, phone, colorScheme) {
  const page = await browser.newPage({colorScheme, isMobile:phone, hasTouch:phone,
    viewport:phone ? {width:375, height:812} : {width:1200, height:800}});
  const errors = [], probes = [], posts = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(4000);
  const mac = "AA:BB:CC:DD:EE:FF";
  const pcs = [
    {name:"studio", online:true, ready:true, idle:0, mac},
    {name:"office-laptop", online:true, ready:false},
    {name:"desktop-west", online:false, mac},
    {name:"spare", online:false, last_seen:new Date(Date.now() - 31 * 86400e3).toISOString()},
  ];
  let pinned = null, linuxServer = phone ? "" : "me@server";
  const base = phone ? "/api/pcs" : "/api/linux/pcs";
  await page.route("**/*", route => {
    const req = route.request(), {hostname, pathname:p} = new URL(req.url());
    const send = json => route.fulfill({json});
    if (hostname !== "domus.test") return route.abort();
    if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
    if (p === "/api/sessions") return send({sessions:[], windowsLocal:!phone, linuxServer});
    if (p === "/api/linux/sessions") return send({sessions:[]});
    if (!p.includes("/pcs")) return send({tools:{}, profiles:[], claude:[], folders:[]});
    if (req.method() === "GET") probes.push(p);
    else {
      posts.push(p);
      if (p.endsWith("/default")) pinned = req.postDataJSON().name;
      if (p.endsWith("/wake")) pcs[2].waking = true;
      if (p.endsWith("/mac")) {
        const value = req.postDataJSON().mac;
        if (value && value !== mac) return route.fulfill({status:400, json:{detail:"Invalid MAC address."}});
        pcs[1].mac = value;
      }
    }
    return send({default:pinned, active:pinned || "studio", pcs});
  });
  await page.addInitScript(() => {
    window.EventSource = class { addEventListener() {} close() {} };
    localStorage.setItem("setupDismissed", "1");
  });
  const shot = async name => {
    if (process.env.CAPTURE) await page.screenshot({path:path.join(process.env.CAPTURE,
      `pcs-${phone ? "phone" : "desktop"}-${colorScheme}-${name}.png`)});
  };
  await page.clock.install();
  await page.goto("http://domus.test/");
  const entry = "#setup-pcs";
  await page.click(phone ? "#btn-setup" : "#desk-setup");
  await page.locator(entry, {hasText:"Auto · studio"}).waitFor();
  await page.clock.fastForward(11000);
  assert.deepEqual(probes, [base]);
  await shot("entry");
  await page.click(entry);
  await page.locator("#pcs-list .badge", {hasText:"Active"}).waitFor();
  assert.equal(await page.locator("#pcs-list :checked").inputValue(), "");
  assert.match(await page.innerText("#pcs-list"), /used 0s ago/);
  assert.equal(await page.locator('#pcs-list [value="spare"]').count(), 0);
  await shot("dialog");
  await page.click("#pcs-all");
  await page.waitForSelector('#pcs-list [value="spare"]');
  await page.click('#pcs-list [value="desktop-west"]');
  await page.locator("#pcs-list label", {hasText:/desktop-west.*Active/s}).waitFor();
  assert.equal(await page.textContent(entry + " b"), "desktop-west");
  await page.click('[data-wake="desktop-west"]');
  await page.getByText("Waking…").waitFor();
  await page.click('#pcs-list [value=""]');
  await page.locator(entry, {hasText:"Auto · studio"}).waitFor();
  await page.click('[data-mac="office-laptop"]');
  await page.fill("#mac-address", "bad");
  const count = probes.length;
  await page.clock.fastForward(11000);
  await page.waitForFunction(() => !pcsRequest);
  assert.equal(probes.length, count + 1);
  assert.equal(await page.inputValue("#mac-address"), "bad");
  await page.click("#mac-save");
  await page.getByText("Invalid MAC address.").waitFor();
  await shot("mac");
  await page.fill("#mac-address", mac);
  await page.click("#mac-save");
  await page.waitForSelector("#mac-dialog", {state:"hidden"});
  await page.click('[data-mac="office-laptop"]');
  assert.equal(await page.inputValue("#mac-address"), mac);
  await page.fill("#mac-address", "");
  await page.click("#mac-save");
  await page.waitForSelector("#mac-dialog", {state:"hidden"});
  assert.equal(pcs[1].mac, "");
  if (phone) await page.keyboard.press("Escape");
  else await page.click("#pcs-close");
  await page.waitForSelector("#setup-pcs:focus");
  const closed = probes.length;
  await page.clock.fastForward(21000);
  assert.equal(probes.length, closed);
  assert.ok(probes.every(p => p === base));
  assert.deepEqual(posts, ["/default", "/desktop-west/wake", "/default", ...Array(3).fill("/office-laptop/mac")].map(s => base + s));
  if (!phone) {
    linuxServer = "";
    await page.evaluate(() => loadSessions());
    assert.equal(await page.isVisible(entry), false);
  }
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    for (const phone of [false, true]) for (const theme of ["light", "dark"]) await check(browser, phone, theme);
    console.log("Agent PC selection, wake, MAC, polling and Linux proxy passed");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
