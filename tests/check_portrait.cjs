// Run with NODE_PATH=<playwright> node tests/check_portrait.cjs. Panes stack on a portrait monitor. CAPTURE=<dir> saves screenshots.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1080,height:1840}});
    await page.route("**/*", route => {
      const url = new URL(route.request().url()), p = url.pathname;
      if (url.hostname !== "domus.test") return route.abort();
      if (!p.startsWith("/api/")) return route.fulfill({path:path.join(__dirname, "../static", p === "/" ? "index.html" : p)});
      return route.fulfill({json:{sessions:[], profiles:[], claude:[], tools:{}, folders:[], messages:[]}});
    });
    await page.addInitScript(() => {
      localStorage.setupDismissed = "1";
      window.EventSource = class { addEventListener() {} close() {} };
    });
    await page.goto("http://domus.test/");
    const shape = async n => {
      await page.click(`#desk-presets [data-preset="${n}"]`);
      const boxes = await page.evaluate(() => [...document.querySelectorAll("#desk-grid .pane")].filter(p => p.offsetWidth).map(p => p.getBoundingClientRect()).map(r => [Math.round(r.x), Math.round(r.y)]));
      if (process.env.CAPTURE) await page.screenshot({path:path.join(process.env.CAPTURE, `portrait-${n}-${page.viewportSize().width}.png`)});
      return [new Set(boxes.map(b => b[0])).size, new Set(boxes.map(b => b[1])).size]; // columns, rows
    };
    assert.deepEqual([await shape(2), await shape(3), await shape(4)], [[1, 2], [1, 3], [2, 2]], "portrait");
    await page.setViewportSize({width:1600, height:900});
    assert.deepEqual([await shape(2), await shape(3), await shape(4)], [[2, 1], [3, 1], [2, 2]], "landscape");
    console.log("Portrait stacks 2 and 3 panes; landscape is unchanged");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
