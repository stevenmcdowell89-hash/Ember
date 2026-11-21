// v16.8 sample-mode shots: hypertrophy on one scale (map + ⓘ, chest page + ⓘ, hamstrings page) and the body-clock window
// chart on Sleep → Consistency (3M and 6M, its ⓘ). node scripts/test/shots168.cjs <outDir> [phone,tablet,desk]; U=<live url> for live.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8799);
const BASE = process.env.U || "http://localhost:8799";
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(process.env.U ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {}); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h }, deviceScaleFactor: vn === "phone" ? 2 : 1 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    pg.on("request", (q) => { if (/\/api\/(input|sync|ai)/.test(q.url()) && q.method() === "POST") errs.push(`${vn} WROTE ${q.url()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`); };
    const shot = async (tag, full = true) => { await ov(tag); await pg.screenshot({ path: `${OUT}/${vn}-${tag}.png`, fullPage: full }); };
    const go = async (hash, wait = 900) => { await pg.evaluate((x) => (location.hash = x), hash); await pg.waitForTimeout(wait); };
    const infoShot = async (sel, tag) => { const i = await pg.$(sel); if (!i) { errs.push(`${vn} no ⓘ for ${tag}`); return; } await i.click(); await pg.waitForTimeout(600); await shot(tag, false); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); };
    await pg.goto(BASE + "/#today"); await pg.waitForTimeout(1800);
    notes.push(`${vn} footer: ${await pg.$eval(".build", (e) => e.textContent)}`);
    await go("muscles"); await pg.click('[data-mv="hyper"]'); await pg.waitForTimeout(500); await shot("map-hyper");
    await infoShot(".ptitle .info, .ptitle [data-info], .ptitle button", "map-info");
    await go("muscle/chest"); await shot("muscle-chest"); await infoShot(".ptitle .info, .ptitle [data-info], .ptitle button", "muscle-info");
    await go("muscle/hamstrings"); notes.push(`${vn} hamstrings: ${(await pg.$eval(".psub", (e) => e.innerText)).replace(/\s+/g, " ")}`);
    await go("consistency", 1200);
    for (const k of ["13", "26"]) { const btn = await pg.$(`[data-wk="${k}"]`); if (btn) { await btn.click(); await pg.waitForTimeout(700); }
      const sec = await pg.$("section.panel.wide:has([data-wk])"); if (sec) { await ov("consistency"); await sec.screenshot({ path: `${OUT}/${vn}-window-${k === "13" ? "3M" : "6M"}.png` }); notes.push(`${vn} window ${k}w: ${(await sec.innerText()).replace(/\s+/g, " ").slice(-420)}`); } else errs.push(`${vn} no window chart`); }
    await shot("consistency");
    await infoShot("section.panel.wide:has([data-wk]) .info, section.panel.wide:has([data-wk]) [data-info]", "window-info");
    await pg.click('[data-wk="13"]').catch(() => {});
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
