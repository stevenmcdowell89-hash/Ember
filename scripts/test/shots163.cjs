// v16.3 sample-mode shots: the exercise list (StrengthLog source tags) and one exercise's edit page (KB clean), with an
// edit saved in sample mode (memory only). node scripts/test/shots163.cjs <outDir> [phone,tablet,desk]
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8797);
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: vn === "phone" ? 2 : 1 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    pg.on("request", (q) => { if (/\/api\/(input|sync|ai)/.test(q.url()) && q.method() === "POST") errs.push(`${vn} WROTE ${q.url()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`); };
    await pg.goto("http://localhost:8797/#exercises"); await pg.waitForTimeout(1800); await ov("list"); await pg.screenshot({ path: `${OUT}/${vn}-exercises.png`, fullPage: true });
    await pg.click('[data-go="exercise/kb-clean"]'); await pg.waitForTimeout(700); await ov("edit"); await pg.screenshot({ path: `${OUT}/${vn}-edit.png`, fullPage: true });
    notes.push(`${vn} edit: ${(await pg.$eval(".panel.wide", (e) => e.innerText)).replace(/\s+/g, " ").slice(0, 200)}`);
    await pg.check('.ee-m[value="hamstrings"]'); await pg.click("#ee-save"); await pg.waitForTimeout(600);
    notes.push(`${vn} after save: ${(await pg.$eval(".psub", (e) => e.innerText))} | reset button: ${!!(await pg.$("#ee-reset"))}`);
    await pg.screenshot({ path: `${OUT}/${vn}-edited.png`, fullPage: true });
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
