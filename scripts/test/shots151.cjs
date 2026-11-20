// v15.1 sample-mode shots: Longevity's biggest lever with "Make this my plan" → the builder with the lever's habit pieces
// and "Aiming at" (nothing saved: Start is not pressed). node scripts/test/shots151.cjs <outDir> [phone,tablet,desk]
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8796);
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: vn === "phone" ? 2 : 1 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    pg.on("request", (q) => { if (/\/api\/(input|sync|ai)/.test(q.url()) && q.method() === "POST") errs.push(`${vn} WROTE ${q.url()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`); };
    await pg.goto("http://localhost:8796/#healthspan"); await pg.waitForTimeout(2000);
    const lever = await pg.$(".panel.lever"); if (!lever) { errs.push(vn + " no lever"); await ctx.close(); continue; }
    await lever.scrollIntoViewIfNeeded(); await ov("lever"); await lever.screenshot({ path: `${OUT}/${vn}-lever.png` });
    notes.push(`${vn} lever: ${(await lever.innerText()).replace(/\s+/g, " ").slice(0, 260)}`);
    await pg.click("#lv-plan"); await pg.waitForTimeout(900); await ov("builder"); await pg.screenshot({ path: `${OUT}/${vn}-builder.png`, fullPage: true });
    notes.push(`${vn} builder: ${await pg.evaluate(() => location.hash)} · ${(await pg.$eval(".pgoal", (e) => e.innerText).catch(() => "no goal"))} · ${(await pg.$eval("#pe-go", (e) => e.innerText).catch(() => "?"))}`);
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(notes.join("\n")); console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "no page errors, no sideways scroll, no writes");
})();
