// v16.7 sample-mode shots (hypertrophy colours and scale): muscle map (hypertrophy) and its ⓘ, a lifting session page (no-tap note, short sets pooled),
// the exercise list and the KB clean page. node scripts/test/shots166.cjs <outDir> [phone,tablet,desk]
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8799);
const BASE = process.env.U || "http://localhost:8799"; // U=<live url> runs it against the deployed Worker (sample mode, no key)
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
    await pg.goto(BASE + "/#training"); await pg.waitForTimeout(1800);
    notes.push(`${vn} footer: ${await pg.$eval(".build", (e) => e.textContent)}`);
    // newest strength sessions in sample mode: pick one whose page shows "no effort tap"
    const ids = await pg.evaluate(() => [...document.querySelectorAll("[data-go^='act/']")].filter((e) => /lift|strength|kettle/i.test(e.innerText)).map((e) => e.dataset.go.slice(4)));
    let done = false;
    for (const id of ids.slice(0, 6)) { await go("act/" + id, 1200); const t = await pg.evaluate(() => document.body.innerText); if (/no effort tap/.test(t)) { await shot("session"); const sp = await pg.$("text=Sets per muscle, this session"); if (sp) { const el = await pg.$("section.panel.wide:has(.figs)"); if (el) await el.screenshot({ path: `${OUT}/${vn}-sets.png` }); }
      notes.push(`${vn} session ${id}: ${(t.match(/counts [^\n]*|no effort tap[^\n]*/g) || []).slice(0, 6).join(" | ")}`); done = true; break; } }
    if (!done) errs.push(`${vn} no session with a no-tap note among ${ids.length}`);
    await go("muscles"); await pg.click('[data-mv="hyper"]'); await pg.waitForTimeout(500); await shot("map-hyper");
    const i = await pg.$(".ptitle .info, .ptitle [data-info], .ptitle button"); if (i) { await i.click(); await pg.waitForTimeout(600); await shot("map-info", false); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); } else errs.push(`${vn} no ⓘ on map title`);
    await go("muscle/chest"); await shot("muscle-chest"); await pg.click(".ptitle .info, .ptitle [data-info], .ptitle button"); await pg.waitForTimeout(600); await shot("muscle-info", false); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); await go("muscle/rear-delts"); await shot("muscle-reardelts"); notes.push(`${vn} rear delts: ${(await pg.$eval(".psub", (e) => e.innerText)).replace(/\s+/g, " ")}`);
    await go("exercise/kb-clean"); await shot("kb-clean"); notes.push(`${vn} kb-clean: ${(await pg.$eval(".panel.wide", (e) => e.innerText)).replace(/\s+/g, " ").slice(0, 220)}`);
    await go("formulas"); const fx = await pg.evaluate(() => /set-equivalent/.test(document.body.innerText)); notes.push(`${vn} formulas page shows the pooling rule: ${fx}`);
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
