const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://127.0.0.1:8040/");
    await p.waitForSelector("tbody");
    assert.match(await p.innerText("body"), /416.16B/);
    await p.screenshot({ path: "desktop.png", fullPage: true });
    await p.getByText("Free cash flow", { exact: true }).click();
    await p.click("#trace");
    assert.match(await p.innerText("dialog"), /98767000000/);
    await p.click("#closeBtn");
    await p.click("#review");
    await p.click("[value=Approved]");
    assert.match(await p.innerText("#log"), /No decisions/);
    await p.fill(
      "textarea",
      "Checked cash flow statements and different fiscal periods.",
    );
    await p.check("input");
    await p.click("[value=Approved]");
    await p.reload();
    await p.waitForSelector("tbody");
    await p.click("#review");
    assert.match(await p.innerText("#log"), /Approved/);
    await p.screenshot({ path: "brief.png" });
    for (const id of ["download", "exportBtn"]) {
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        p.click("#" + id),
      ]);
      const s = fs.readFileSync(await d.path(), "utf8");
      if (id === "download") {
        assert.equal(JSON.parse(s).events.length, 1);
        await p.click("#closeBtn");
      } else assert.equal(s.split("\n").length, 43);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await p.screenshot({ path: "mobile.png", fullPage: true });
    await p.click("#refresh");
    await p.waitForSelector("#refresh:enabled", { timeout: 70000 });
    console.log(await p.innerText("#status"));
    assert.match(
      await p.innerText("#status"),
      process.env.LIVE ? /SEC · 1h cache/ : /configure SEC_USER_AGENT/,
    );
    await p.click("#review");
    assert.equal(await p.isDisabled("[value=Approved]"), !process.env.LIVE);
    assert.match(await p.innerText("#log"), /No decisions/);
    await p.fill("textarea", "Reconcile the capital spending change.");
    await p.check("input");
    await p.click("[value=Returned]");
    assert.match(await p.innerText("#log"), /Returned/);
    assert.deepEqual(errors, []);
    console.log("PASS browser workflow");
  } finally {
    await browser.close();
  }
})();
