import fs from "fs";
// Behaviour → outcome probe on real data: node scripts/test/insights.mjs $PWD/public/model.js <fixtures>/data.json
// Defaults (round 15): the repo's model.js, and sample data when no data file is given.
const m = await import(process.argv[2] || new URL("../../public/model.js", import.meta.url).href);
const RAW = process.argv[3] ? RAW : m.sampleData(Math.floor(Date.now() / 864e5));
const M = m.buildModel(RAW, { ...m.DEFAULT_CONFIG }, { rpe: {}, checkin: {} });
const D = M.days.filter(d => d.date >= "2026-03-01"), nx = (i) => D[i + 1];
const grp = (name, pred, val) => { const a = [], b = []; D.forEach((d, i) => { const n = nx(i); if (!n) return; const v = val(d, n); if (v == null || Number.isNaN(v)) return; (pred(d, n) ? a : b).push(v); }); console.log(name.padEnd(40), "yes", a.length, m.mean(a)?.toFixed(2), "| no", b.length, m.mean(b)?.toFixed(2)); };
const hrvZ = (d, n) => n.hrv && d.hrvBand ? (Math.log(n.hrv) - Math.log((n.hrvBand?.[0] + n.hrvBand?.[1]) / 2 || n.hrv)) * 10 : null;
grp("evening session (start>=19:00) → next HRV", (d) => d.acts.some(a => a.start >= 19 * 60), (d, n) => n.hrv);
grp("evening session → next RHR", (d) => d.acts.some(a => a.start >= 19 * 60), (d, n) => n.rhr);
grp("late bed (onset > 00:00) → that night HRV", (d) => d.onset != null && ((d.onset + 1440) % 1440) < 600 && ((d.onset + 1440) % 1440) > 0, (d) => d.hrv);
grp("strain >= 11 → next readiness", (d) => d.strain >= 11, (d, n) => n.ready?.score);
grp("sleep < 6.5h → next-day strain", (d) => d.total != null && d.total < 390, (d) => d.strain);
grp("weekend (Fri/Sat night) → sleep h", (d) => d.dow === 6 || d.dow === 0, (d) => d.total / 60);
grp("high stress day (avg>=35) → that night HRV", (d) => d.stress >= 35, (d, n) => n.hrv);
console.log("n days", D.length);
