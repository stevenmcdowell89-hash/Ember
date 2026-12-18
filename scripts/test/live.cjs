// Live check: [U=<base url>] K=<private token> node scripts/test/live.cjs <outDir>. The token comes from the session prompt; never commit it.
const { chromium } = require("playwright");
const U = process.env.U || "https://ember.steven-mcdowell-89.workers.dev", K = process.env.K, OUT = process.argv[2];
(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] }); const errs = [];
  for (const [vn, w, h] of [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${e.message}`));
    await pg.goto(U + "/?k=" + K); await pg.waitForTimeout(5000);
    const t = await pg.evaluate(() => ({ build: document.querySelector(".build")?.textContent, rings: [...document.querySelectorAll(".g3v")].map((e) => e.textContent).join(" | "), ov: document.documentElement.scrollWidth - innerWidth, chip: document.querySelector("#srcChip")?.textContent }));
    console.log(vn, JSON.stringify(t));
    await pg.screenshot({ path: `${OUT}/${vn}-today.png` });
    // sample mode (K unset or "sample", r81): no real session to open, so open the coach sheet instead (no AI call is made)
    if (!K || K === "sample") { const c = pg.locator("#askBtn:visible, #hchip:visible").first(); if (await c.count()) { await c.click().catch(() => {}); await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/${vn}-coach.png` }); console.log(vn, "coach sheet ov", await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth)); } }
    else if (vn === "phone") { await pg.goto(U + "/#act/25005934103"); await pg.waitForTimeout(9000); await pg.locator("[data-map]").scrollIntoViewIfNeeded(); await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/phone-map.png` }); console.log("map canvas:", await pg.evaluate(() => !!document.querySelector(".map canvas"))); }
    await ctx.close();
  }
  console.log(errs.join("\n") || "no page errors"); await b.close();
})();
