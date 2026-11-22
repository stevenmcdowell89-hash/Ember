// v18.x sample-mode shots (r74, v6.0 Today · Training · Lifestyle). node scripts/test/shots180.cjs <outDir> [phone,tablet,desk] [routes]
// Local static server on public/ (sample mode, no key); asserts no writes, no page errors, no sideways scroll.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8798);
const BASE = process.env.U || "http://localhost:8798";
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
const ROUTES = (process.argv[4] || "today,training,life,sleep,healthspan,move,heart,stressp,body,habits,tweek,lweek,vo2,plan,month").split(",");
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(process.env.U ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {}); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h }, deviceScaleFactor: vn === "phone" ? 2 : 1 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    pg.on("request", (q) => { if (/\/api\/(input|sync|ai|push)/.test(q.url()) && q.method() === "POST") errs.push(`${vn} WROTE ${q.url()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    // LATE=1 (shots only): sample padel starts 22 Sep, like Steven's, to show the "since 22 Sep" rates
    if (process.env.LATE) await pg.route("**/app.js", async (r) => { const body = fs.readFileSync(path.join(PUB, "app.js"), "utf8").replace("const sportActs = (c) => M.acts.filter((a) => a.cat === c);", 'const sportActs = (c) => M.acts.filter((a) => a.cat === c && (c !== "padel" || a.date >= "2026-09-22"));'); r.fulfill({ body, contentType: "text/javascript" }); });
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`);
      const cut = await pg.evaluate(() => [...document.querySelectorAll("#view *")].filter((e) => e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible").map((e) => e.className + ":" + e.textContent.trim().slice(0, 30)).slice(0, 5));
      const out = await pg.evaluate(() => { const r = []; for (const p of document.querySelectorAll("#view .panel")) { const pr = p.getBoundingClientRect(); for (const e of p.querySelectorAll("span,b,div")) { if (e.children.length || !e.textContent.trim()) continue; const er = e.getBoundingClientRect(); if (er.width && (er.right > pr.right + 1 || er.left < pr.left - 1)) r.push(e.className + ":" + e.textContent.trim().slice(0, 30)); } } return r.slice(0, 5); });
      if (cut.length || out.length) notes.push(`${vn} ${tag} text past its box: ${[...cut, ...out].join(" | ")}`); };
    const shot = async (tag, full = true) => { await ov(tag); if (full) await pg.addStyleTag({ content: "#tabs,#askBtn,.askb,nav{visibility:hidden!important}" }); await pg.screenshot({ path: `${OUT}/${vn}-${tag}.png`, fullPage: full }); };
    const go = async (hash, wait = 900) => { await pg.evaluate((x) => (location.hash = x), hash); await pg.waitForTimeout(wait); };
    await pg.goto(BASE + "/#"); await pg.waitForTimeout(2000);
    notes.push(`${vn} footer: ${await pg.$eval(".build", (e) => e.textContent)}`);
    const past = await pg.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 3); return d.toISOString().slice(0, 10); });
    for (const r of ROUTES) {
      if (r === "man") { // a lift without a watch session on the past day at 18:30 (sample mode: memory only)
        await go("log/new", 1500); if (!(await pg.$(".lg-card"))) { await pg.selectOption("#lg-add", { index: 1 }); await pg.waitForTimeout(500); }
        await pg.$eval("#lg-md", (e, v) => { e.value = v; e.dispatchEvent(new Event("change")); }, past); await pg.$eval("#lg-mt", (e) => { e.value = "18:30"; e.dispatchEvent(new Event("change")); });
        await shot("log-manual"); await pg.click("#lg-save"); await pg.waitForTimeout(1200); notes.push(`${vn} after save → ${await pg.evaluate(() => location.hash)}`); }
      else if (r === "day") { await go("day/" + past, 2500); notes.push(`${vn} day ${past} sessions: ${(await pg.$$eval("#view .act .ks", (L) => L.map((e) => e.closest(".act").innerText.replace(/\s+/g, " ")))).join(" | ")}`); await shot("day-past"); }
      else if (r === "today") { await go("", 1500); await shot("today"); }
      else if (r === "d") { await go("d/" + past, 1500); await shot("today-past"); }
      else if (r === "health-d") { await go("d/" + past, 1200); const t = await pg.$('[data-go^="health"]'); if (t) { await t.click(); await pg.waitForTimeout(900); notes.push(`${vn} health from past day → ${await pg.evaluate(() => location.hash)} · ${(await pg.$eval("#view", (e) => e.innerText)).replace(/\s+/g, " ").slice(0, 120)}`); await shot("health-past"); } }
      else if (r === "load") { await go("load", 1200); const c = await pg.$("#view svg"); if (c) { const bb = await c.boundingBox(); await pg.mouse.move(bb.x + 40, bb.y + bb.height / 2); await pg.waitForTimeout(400); } await shot("load", false); }
      else if (r === "settings") { await go("", 900); const s = await pg.$("#gear, .gear, [data-settings], header button"); if (s) { await s.click(); await pg.waitForTimeout(800); await pg.screenshot({ path: `${OUT}/${vn}-settings.png` }); } }
      else { const [hash, wait] = r.split("@"); await go(hash, +wait || 1200); await shot(hash.replace(/\//g, "-")); }
    }
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
