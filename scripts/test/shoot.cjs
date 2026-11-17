// Local screenshot harness: node scripts/test/shoot.cjs public <fixturesDir> <outDir> [route,route]. Fixtures: data.json, day-<date>.json, act-<id>.json
// fetched with the private token (never commit them). Serves public/ on :8787, stubs /api/* from fixtures, records page errors and overflow.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = process.argv[2], FX = process.argv[3], OUT = process.argv[4], only = process.argv[5];
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8787);
const routes = ["act/25108537421", "muscles", "muscle/shoulders", "log/25108537421", "", "d/2026-11-15", "d/2026-11-08", "m/rhr", "target", "howto", "readiness", "day/2026-11-17", "night/2026-11-17", "m/hrv", "m/strain", "load", "consistency", "sleep", "training", "act/25005934103", "about", "bedtime", "healthspan", "factor/rhr", "factor/sleepDur", "factor/steps", "factor/vo2", "factor/z45", "health", "week", "vo2", "checkin", "m/debt", "m/sHR"];
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]];
(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined;
  const b = await chromium.launch({ proxy, args: ["--ignore-certificate-errors"] }); const errs = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${pg.url()} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error") errs.push(`${vn} console ${m.text()}`); });
    await pg.addInitScript(() => { localStorage.setItem("hd.k", '"test"'); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" }));
    await pg.route("http://localhost:8787/api/**", (r) => { const u = new URL(r.request().url()); let f = null;
      if (u.pathname === "/api/data") f = "data.json"; else if (u.pathname === "/api/day") f = "day-" + u.searchParams.get("date") + ".json"; else if (u.pathname === "/api/act") f = "act-" + u.searchParams.get("id") + ".json";
      else if (u.pathname === "/api/sync") return r.fulfill({ body: '{"skipped":true}', contentType: "application/json" });
      const fp = f && path.join(FX, f); r.fulfill({ body: fp && fs.existsSync(fp) ? fs.readFileSync(fp) : '{"hr":[],"t":[],"poly":[]}', contentType: "application/json" }); });
    for (const rt of routes) { if (only && !only.split(",").includes(rt)) continue;
      await pg.goto("http://localhost:8787/#" + rt); await pg.waitForTimeout(rt.startsWith("act") ? 4500 : 900);
      const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 0) errs.push(`${vn} ${rt} overflow ${ov}`);
      const nm = (rt || "today").replace(/\//g, "_");
      await pg.screenshot({ path: `${OUT}/${vn}-${nm}.png`, fullPage: vn !== "desk" || rt === "" });
      if (rt === "" && vn === "phone") await pg.screenshot({ path: `${OUT}/${vn}-today-fold.png` });
      if (["readiness", "target", "night/2026-11-17", "healthspan", "factor/rhr", "health", "week"].includes(rt) && vn === "phone") { const btn = await pg.$("h1.ptitle button.info"); if (!btn) errs.push(`${rt} no title info`); else { await btn.click(); await pg.waitForTimeout(300); await pg.screenshot({ path: `${OUT}/${vn}-${nm}-info.png` }); await pg.keyboard.press("Escape"); } }
    }
    await ctx.close();
  }
  console.log(errs.length ? errs.join("\n") : "no errors, no overflow"); await b.close(); srv.close();
})();
