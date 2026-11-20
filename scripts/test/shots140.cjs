// v14.0 sample-mode plan shots: node scripts/test/shots140.cjs <outDir> [phone,tablet,desk]. Serves public/ on :8792 with
// no key (sample data, memory only: nothing touches his D1). Today (plan card), the plan page, a piece page, the builder,
// building a plan from a quick start, the replace confirm, the weekly review's Plan section, and the empty state.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8792);
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
const B = "http://localhost:8792";
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: vn === "phone" ? 2 : 1 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${pg.url()} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    pg.on("request", (q) => { if (/\/api\/(input|sync)/.test(q.url()) && q.method() === "POST") errs.push(`${vn} WROTE ${q.url()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`); };
    const shot = async (tag, full = true) => { await ov(tag); await pg.screenshot({ path: `${OUT}/${vn}-${tag}.png`, fullPage: full }); };
    const go = async (hash, wait = 900) => { await pg.evaluate((x) => (location.hash = x), hash); await pg.waitForTimeout(wait); };
    await pg.goto(`${B}/#`); await pg.waitForTimeout(1800);
    const card = await pg.$(".planc"); if (!card) errs.push(`${vn} no plan card on Today`); else { await card.scrollIntoViewIfNeeded(); notes.push(`${vn} card: ${(await card.innerText()).replace(/\s+/g, " ")}`); }
    await shot("today", false);
    await go("plan"); await shot("plan");
    await go("piece/0", 1200); await shot("piece-sleep"); await go("piece/2", 1200); await shot("piece-alcohol"); await go("piece/3", 1200); await shot("piece-strength");
    await go("week", 1200); notes.push(`${vn} week plan section: ${(await pg.$("#wp-keep")) ? "with keep/step up/edit" : "result only"}`); await shot("week");
    await go("planedit"); await shot("edit");
    // edit: add a piece (steps), change a value, then review and replace
    await pg.click('[data-add="steps"]'); await pg.waitForTimeout(300);
    await pg.selectOption('[data-pi="1"][data-pk="x"]', "40"); await pg.waitForTimeout(300); await shot("edit-changed");
    await pg.click("#pe-go"); await pg.waitForTimeout(600); await shot("confirm");
    await pg.click("#pc-yes"); await pg.waitForTimeout(800);
    notes.push(`${vn} after replace: ${(await pg.$eval(".hero-d", (e) => e.innerText)).replace(/\s+/g, " ")}`); await shot("plan-replaced");
    // weekly review (Plan section)
    // end the plan, then the empty state and a quick start
    await go("planedit/end"); await shot("end"); await pg.click("#pn-yes"); await pg.waitForTimeout(800); await shot("plan-empty");
    await go("planedit"); await shot("quick"); await pg.click('[data-q="0"]'); await pg.waitForTimeout(400); await shot("quick-sleep");
    await pg.click("#pe-go"); await pg.waitForTimeout(800); await shot("plan-new");
    await go(""); await pg.waitForTimeout(800); const c2 = await pg.$(".planc"); notes.push(`${vn} card after quick start: ${c2 ? (await c2.innerText()).replace(/\s+/g, " ") : "none"}`);
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(notes.join("\n")); console.log(errs.length ? "ERRORS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
