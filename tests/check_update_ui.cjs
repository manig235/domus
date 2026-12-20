// Native Windows update notice: renders for a newer release, Later hides it and remembers that version.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    for (const [name, viewport] of [["desktop", {width:1280,height:800}], ["phone", {width:390,height:780}]]) {
      const page = await browser.newPage({viewport, hasTouch:name === "phone", isMobile:name === "phone"});
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      page.setDefaultTimeout(5000);
      let latest = "0.2.0-beta.5";
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.hostname !== "domus.test") return route.abort();
        if (!url.pathname.startsWith("/api/")) {
          return route.fulfill({path:path.join(__dirname, "../static", url.pathname === "/" ? "index.html" : url.pathname)});
        }
        if (url.pathname === "/api/update") return route.fulfill({json:{current:"0.2.0-beta.4", latest,
          url:`https://example.test/v${latest}/Domus-Setup.exe`}});
        return route.fulfill({json:{windowsLocal:true,tools:{},projectNames:{},sessions:[],folders:[],profiles:[],accounts:[]}});
      });
      await page.addInitScript(() => {
        window.EventSource = class { addEventListener() {} close() {} };
        localStorage.setItem("setupDismissed", "1");
      });
      await page.goto("http://domus.test/");
      const note = page.locator(".update-note:visible");
      await note.getByText("Domus v0.2.0-beta.5 is available").waitFor();
      assert.equal(await note.getByRole("link",{name:"Download"}).getAttribute("href"), "https://example.test/v0.2.0-beta.5/Domus-Setup.exe");
      assert.equal(await note.getByRole("link",{name:"Download"}).getAttribute("target"), "_blank");
      if (process.env.CAPTURE) await page.screenshot({path:`${process.env.CAPTURE}/update-${name}.png`});
      await note.getByRole("button",{name:"Later"}).click();
      assert.equal(await page.locator(".update-note:visible").count(), 0);
      await page.evaluate(() => checkUpdate());
      assert.equal(await page.locator(".update-note:visible").count(), 0, "the skipped version stays hidden");
      latest = "0.2.0-beta.6";
      await page.evaluate(() => checkUpdate());
      await page.locator(".update-note:visible").getByText("Domus v0.2.0-beta.6 is available").waitFor();
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log("Windows update notice passed");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
