// v12.0 sample-mode shots: node scripts/test/shots12.cjs <outDir> [phone,tablet,desk]. Serves public/ on :8788 with no key
// (sample data, so no AI and nothing touches his D1), opens the coach and each brief, records page errors and sideways scroll.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const BASE = process.env.U || "http://localhost:8788", PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8788);
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
const routes = ["", "@coach", "brief/morning", "brief/bedtime", "brief/workout", "week", "month", "sleep", "@coach-sleep", "training", "@coach-training", "healthspan", "@coach-healthspan", "readiness", "@coach-readiness", "about", "notify"];
(async () => {
  const b = await chromium.launch(process.env.U ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {}); const errs = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${pg.url()} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" }));
    await pg.route("**/fonts.googleapis.com/**", (r) => r.abort()); await pg.route("**/fonts.gstatic.com/**", (r) => r.abort());
    for (const rt of routes) {
      if (rt === "@coach") { await pg.goto(BASE + "/#"); await pg.waitForTimeout(1500); await pg.click("#outl"); await pg.waitForTimeout(500); }
      else if (rt.startsWith("@coach-")) { await pg.click("#askBtn"); await pg.waitForTimeout(500); }
      else { await pg.goto(BASE + "/#" + rt); await pg.waitForTimeout(rt ? 1200 : 2000); }
      const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 0) errs.push(`${vn} ${rt} overflow ${ov}`);
      const nm = (rt || "today").replace(/[\/@]/g, "_");
      const isSheet = rt.startsWith("@");
      if (isSheet) { const el = await pg.$("#coach"); await el.screenshot({ path: `${OUT}/${vn}-${nm}.png` }).catch(async () => pg.screenshot({ path: `${OUT}/${vn}-${nm}.png` }));
        if (rt === "@coach" && vn === "phone") { await pg.screenshot({ path: `${OUT}/${vn}-coach-view.png` }); await pg.click("#cQ"); await pg.fill("#cQ", "Why is my HRV low?"); await pg.click("#cAsk button"); await pg.waitForTimeout(300); await pg.$eval("#coach", (e) => (e.scrollTop = e.scrollHeight)); await pg.screenshot({ path: `${OUT}/${vn}-coach-chat.png` }); await pg.click("#cMin"); await pg.waitForTimeout(300); await pg.screenshot({ path: `${OUT}/${vn}-coach-min.png` }); await pg.click("#coachMini"); await pg.waitForTimeout(300); await pg.click("#cX"); }
        else await pg.click("#cX").catch(() => {});
      } else await pg.screenshot({ path: `${OUT}/${vn}-${nm}.png`, fullPage: vn !== "desk" });
    }
    const stamp = await pg.evaluate(() => document.querySelector(".build")?.textContent); console.log(vn, "stamp:", stamp);
    await ctx.close();
  }
  console.log(errs.length ? errs.join("\n") : "no page errors, no sideways scroll"); await b.close(); srv.close();
})();
