// v12.3 sample-mode shots: node scripts/test/shots123.cjs <outDir> [phone,tablet,desk]. Serves public/ on :8791 with no key
// (sample data: no AI, nothing touches his D1). Today in each phase (?ph= works in sample mode only), the coach per phase,
// the fold at 412×915, a workout's prompted ✦ and its coach, Longevity's first open, Sleep's small ✦, the steps chart.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const PUB = "public", OUT = process.argv[2], only = (process.argv[3] || "phone,tablet,desk").split(",");
const T = { js: "text/javascript", css: "text/css", html: "text/html", svg: "image/svg+xml", webmanifest: "application/json", png: "image/png" };
const srv = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p === "/" || !fs.existsSync(path.join(PUB, p))) p = "/index.html"; r.writeHead(200, { "content-type": T[p.split(".").pop()] || "text/plain" }); r.end(fs.readFileSync(path.join(PUB, p))); }).listen(8791);
const VP = [["phone", 412, 915], ["tablet", 800, 1280], ["desk", 1280, 800]].filter((v) => only.includes(v[0]));
const B = process.env.U || "http://localhost:8791"; // U=<live url> checks the deployed Worker (still sample mode: no key)
(async () => {
  const b = await chromium.launch(process.env.U ? { proxy: { server: process.env.HTTPS_PROXY } } : {}); const errs = [], notes = [];
  for (const [vn, w, h] of VP) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); const pg = await ctx.newPage();
    pg.on("pageerror", (e) => errs.push(`${vn} ${pg.url()} ${e.message}`)); pg.on("console", (m) => { if (m.type() === "error" && !/fonts|Failed to load resource/.test(m.text())) errs.push(`${vn} console ${m.text()}`); });
    await pg.route("**/sw.js", (r) => r.fulfill({ body: "", contentType: "text/javascript" })); await pg.route("**/fonts.g*/**", (r) => r.abort());
    const ov = async (tag) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) errs.push(`${vn} ${tag} overflow ${o}`); };
    const sheet = async (nm) => { const el = await pg.$("#coach"); await (el ? el.screenshot({ path: `${OUT}/${vn}-${nm}.png` }) : pg.screenshot({ path: `${OUT}/${vn}-${nm}.png` })); };
    for (const ph of ["recovery", "day", "winddown"]) {
      await pg.goto(`${B}/?ph=${ph}#`); await pg.waitForTimeout(1800); await ov("today-" + ph);
      const f = await pg.evaluate(() => { const q = (s) => Math.round(document.querySelector(s)?.getBoundingClientRect().bottom || 0); return { chip: document.querySelector("#hchip")?.innerText.replace(/\s+/g, " "), hero: q(".hero"), target: q(".target"), sleepHealth: q(".pair"), tabsTop: Math.round(document.querySelector("#tabs").getBoundingClientRect().top), askBtnShown: !document.querySelector("#askBtn")?.hidden }; });
      notes.push(`${vn} ${ph}: ${JSON.stringify(f)}${vn === "phone" ? (f.sleepHealth <= f.tabsTop ? " · all four above the fold" : " · BELOW THE FOLD") : ""}`);
      await pg.screenshot({ path: `${OUT}/${vn}-today-${ph}.png` });
      await pg.click("#hchip"); await pg.waitForTimeout(500); await sheet("coach-" + ph); await pg.click("#cX");
    }
    // a workout: the ✦ prompts with a line; tap → the session's coach
    await pg.goto(`${B}/?ph=day#`); await pg.waitForTimeout(1500); const act = await pg.$eval('[data-go^="act/"]', (e) => e.dataset.go);
    await pg.goto(`${B}/#${act}`); await pg.waitForTimeout(2500); await ov("act");
    notes.push(`${vn} workout ✦: ${await pg.$eval("#askBtn", (e) => (e.classList.contains("has") ? "prompted: " : "small: ") + e.innerText.replace(/\s+/g, " "))}`);
    await pg.screenshot({ path: `${OUT}/${vn}-workout.png` }); await pg.click("#askBtn"); await pg.waitForTimeout(500); await sheet("coach-workout"); await pg.click("#cX");
    // Sleep: small ✦, nothing worked out until tapped
    await pg.goto(`${B}/#sleep`); await pg.waitForTimeout(1500); await ov("sleep");
    notes.push(`${vn} sleep ✦: ${await pg.$eval("#askBtn", (e) => (e.classList.contains("has") ? "prompted: " : "small: ") + e.innerText.replace(/\s+/g, " "))}`);
    await pg.screenshot({ path: `${OUT}/${vn}-sleep.png` });
    // Longevity: prompted on the first open after the weekly refresh, small on the next visit in a new session
    await pg.evaluate(() => { for (const k of Object.keys(localStorage)) if (/hsCoachSeen/.test(k)) localStorage.removeItem(k); });
    await pg.goto(`${B}/#healthspan`); await pg.waitForTimeout(2000); await ov("healthspan");
    notes.push(`${vn} longevity first open ✦: ${await pg.$eval("#askBtn", (e) => (e.classList.contains("has") ? "prompted: " : "small: ") + e.innerText.replace(/\s+/g, " "))}`);
    await pg.screenshot({ path: `${OUT}/${vn}-longevity.png` });
    await pg.reload(); await pg.waitForTimeout(2000);
    notes.push(`${vn} longevity next session ✦: ${await pg.$eval("#askBtn", (e) => (e.classList.contains("has") ? "prompted" : "small"))}`);
    // steps chart: scaled to his own data
    await pg.goto(`${B}/#m/steps`); await pg.waitForTimeout(2000); await ov("steps");
    notes.push(`${vn} steps y-axis: ${await pg.$$eval('[data-chart] svg text.ax, svg text.ax', (t) => [...new Set(t.map((x) => x.textContent).filter((x) => /k$/.test(x)))].join(" "))}`);
    await pg.screenshot({ path: `${OUT}/${vn}-steps.png`, fullPage: vn === "phone" });
    if (vn === "phone") { // v12.4: after the planned bedtime; and how the loading dots look (staged: sample mode has no AI)
      await pg.goto(`${B}/?ph=winddown&at=23:40#`); await pg.waitForTimeout(1800); notes.push(`phone 23:40 chip: ${await pg.$eval("#hchip", (e) => e.innerText.replace(/\s+/g, " "))}`);
      await pg.screenshot({ path: `${OUT}/phone-today-late.png` }); await pg.click("#hchip"); await pg.waitForTimeout(500); await sheet("coach-late");
      await pg.evaluate(() => { const l = document.querySelector("#cLead"); l.innerHTML = '<span class="aidots" role="status"><i></i><i></i><i></i></span>'; document.querySelector("#cNotes").hidden = true; });
      await pg.waitForTimeout(450); await sheet("coach-loading"); await pg.click("#cX"); }
    if (vn === "phone") { await pg.goto(`${B}/#about`); await pg.waitForTimeout(1200); await ov("about"); await pg.screenshot({ path: `${OUT}/${vn}-about.png`, fullPage: true }); }
    const stamp = await pg.evaluate(() => document.querySelector(".build")?.textContent); notes.push(`${vn} stamp: ${stamp}`);
    await ctx.close();
  }
  console.log(notes.join("\n")); console.log(errs.length ? errs.join("\n") : "no page errors, no sideways scroll"); await b.close(); srv.close();
})();
