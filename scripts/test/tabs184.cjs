// v18.4 (r75): measures the bottom tab widths at 412/800/1280 on a local sample-mode server (npx http-server public -p 8799). node scripts/test/tabs184.cjs <outDir>
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const out = process.argv[2];
 for (const [n,w,h] of [["phone",412,915],["tablet",800,1280],["desk",1280,800]]) {
  const p = await (await b.newContext({viewport:{width:w,height:h}})).newPage();
  await p.goto('http://localhost:8799/?sample=1#move'); await p.waitForTimeout(2500);
  const r = await p.$$eval('#tabs button', bs => bs.map(x => { const r = x.getBoundingClientRect(); return [x.textContent.trim(), Math.round(r.x), Math.round(r.width)]; }));
  console.log(n, JSON.stringify(r)); await p.screenshot({ path: `${out}/vp-${n}.png` });
  if (n==="phone") { const el = await p.$('text=Sedentary time'); if (el) { await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/vp-phone-sed.png` }); } }
 } await b.close(); })();
