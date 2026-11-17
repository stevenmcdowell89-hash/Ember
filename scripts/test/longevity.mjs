import fs from "fs";
// Longevity probe: node scripts/test/longevity.mjs $PWD/public/model.js <fixtures>/data.json
// Defaults (round 15): the repo's model.js, and sample data when no data file is given.
const m = await import(process.argv[2] || new URL("../../public/model.js", import.meta.url).href);
const RAW = process.argv[3] ? RAW : m.sampleData(Math.floor(Date.now() / 864e5));
const SRC = RAW; const M = m.buildModel(SRC, { ...m.DEFAULT_CONFIG }, { rpe: {}, checkin: {} });
const H = m.healthspan(M), L = m.healthspan(M, m.weekEndIdx(M,1)); console.log(H.start, H.end, "hs", H.hsAge.toFixed(2), "last wk", L.hsAge.toFixed(2), "hs30", H.hsAge30.toFixed(2), "pace", H.pace.toFixed(2));
for (const f of m.HS_FACTORS) { const a=H.s6.parts[f.id]; console.log(f.id.padEnd(9), a.v==null?"-":a.v.toFixed(1), a.adjDt.toFixed(2), H.s30.parts[f.id].adjDt.toFixed(2), m.direction(H,f.id).dir, "lastwk", L.s6.parts[f.id].adjDt.toFixed(2)); }
console.log(m.levers(M).map(l=>l.f.id+" "+l.gain.toFixed(2)).join(" | "));
console.log(m.factorWeekly(M,"rhr",6));
