// v15.0 sample-mode shots: muscle map (Recovery, then the switch to Hypertrophy), a muscle page, a lift's session page,
// Log sets with the effort picker and a KB timed block, the exercise list. node scripts/test/shots150.cjs <outDir> [phone,tablet,desk]
// Serves public/ on :8794 with no key: nothing touches his D1 (asserted: no POST to /api/input, /api/sync or /api/ai).
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8794);
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: vn === "phone" ? 2 : 1 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    pg.on("request", (q) => { if (/\/api\/(input|sync|ai)/.test(q.url()) && q.method() === "POST") errs.push(`${vn} WROTE ${q.url()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`); };
    const shot = async (tag, full = true) => { await ov(tag); await pg.screenshot({ path: `${OUT}/${vn}-${tag}.png`, fullPage: full }); };
    const go = async (hash, wait = 900) => { await pg.evaluate((x) => (location.hash = x), hash); await pg.waitForTimeout(wait); };
    await pg.goto("http://localhost:8794/#training"); await pg.waitForTimeout(1800);
    await shot("training", false);
    await go("muscles"); await shot("map-recovery");
    notes.push(`${vn} regions: ${await pg.$$eval(".bodymap .mreg", (e) => e.length)}`);
    await pg.click('[data-mv="hyper"]'); await pg.waitForTimeout(500); await shot("map-hyper");
    notes.push(`${vn} hyper on: ${await pg.$eval('[data-mv="hyper"]', (e) => e.classList.contains("on"))}, hash ${await pg.evaluate(() => location.hash)}`);
    await pg.click('.bodymap .mreg[data-go="muscle/glutes"] ellipse'); await pg.waitForTimeout(800); await shot("muscle-glutes");
    notes.push(`${vn} muscle page: ${await pg.evaluate(() => location.hash)} ${(await pg.$eval(".ptitle", (e) => e.innerText)).slice(0, 30)}`);
    await pg.click("#ms-sore"); await pg.waitForTimeout(500); notes.push(`${vn} sore: ${await pg.$eval("#ms-sore", (e) => e.innerText)}`);
    await pg.click('[data-mv="recovery"]').catch(() => {}); await go("muscles"); await pg.click('[data-mv="recovery"]'); await pg.waitForTimeout(400);
    notes.push(`${vn} glutes after sore: ${await pg.$eval('.mreg[data-go="muscle/glutes"]', (e) => e.getAttribute("aria-label"))}`);
    const id = await pg.evaluate(() => { const a = [...document.querySelectorAll("[data-go^='act/']")]; return null; });
    await go("training"); const lift = await pg.$$eval("[data-go^='act/']", (as) => as.map((a) => a.dataset.go).find((g) => /act\/s\d+-/.test(g)));
    // find a strength session with a sample log
    const sid = await pg.evaluate(() => { const els = [...document.querySelectorAll("[data-go^='act/']")]; const t = els.find((e) => /lift|strength|kettle/i.test(e.innerText)); return t ? t.dataset.go.slice(4) : null; });
    if (sid) { await go("act/" + sid); await shot("session"); await go("log/" + sid); await shot("log");
      const kb = await pg.$$eval(".lg-card", (cs) => cs.findIndex((c) => /KB|Kettlebell/.test(c.innerText) && c.querySelector('[data-act="mode"]')));
      if (kb >= 0) { await pg.click(`.lg-card[data-i="${kb}"] [data-act="mode"][data-v="block"]`); await pg.waitForTimeout(500); await pg.click(`.lg-card[data-i="${kb}"] [data-act="eff"][data-v="7"]`); await pg.waitForTimeout(300); const el = await pg.$(`.lg-card[data-i="${kb}"]`); await el.scrollIntoViewIfNeeded(); await ov("block"); await el.screenshot({ path: `${OUT}/${vn}-block.png` }); notes.push(`${vn} block: ${(await el.innerText()).replace(/\s+/g, " ").slice(0, 160)}`); }
      else errs.push(`${vn} no KB card`);
    } else errs.push(`${vn} no strength session found`);
    await go("exercises"); await shot("exercises");
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
