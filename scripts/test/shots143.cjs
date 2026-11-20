// v14.3 sample-mode shots: the coach chat's plan draft card (sample mode shows a labelled code-built example; no AI),
// Edit → the builder with the goal, Start → the plan page with "Aiming at". node scripts/test/shots143.cjs <outDir> [phone,tablet,desk]
// Serves public/ on :8793 with no key: nothing touches his D1 (asserted: no POST to /api/input or /api/ai).
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8793);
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
    await pg.goto("http://localhost:8793/#plan"); await pg.waitForTimeout(1800);
    await pg.evaluate(() => { const b = document.querySelector("#askBtn"); if (b) b.click(); }); await pg.waitForTimeout(700);
    if (!(await pg.$("#cQ"))) { errs.push(`${vn} coach did not open`); await ctx.close(); continue; }
    await pg.fill("#cQ", "Give me a plan to increase my VO2 max"); await pg.click("#cAsk button"); await pg.waitForTimeout(600);
    const card = await pg.$(".dcard"); if (!card) errs.push(`${vn} no draft card`); else { notes.push(`${vn} card: ${(await card.innerText()).replace(/\s+/g, " ").slice(0, 200)}`); await card.scrollIntoViewIfNeeded(); }
    await ov("card"); await pg.screenshot({ path: `${OUT}/${vn}-card.png` });
    await pg.click('[data-dact="edit"]'); await pg.waitForTimeout(800); await shot("edit-from-draft");
    notes.push(`${vn} builder goal: ${(await pg.$eval(".pgoal", (e) => e.innerText).catch(() => "none"))}`);
    await pg.click("#pe-go"); await pg.waitForTimeout(800); await shot("confirm-from-draft");
    await pg.click("#pc-yes"); await pg.waitForTimeout(900); await shot("plan-with-goal");
    notes.push(`${vn} plan goal: ${(await pg.$eval(".hero-d .pgoal", (e) => e.innerText).catch(() => "none"))}`);
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
