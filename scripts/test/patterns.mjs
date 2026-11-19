// Pattern engine + planner B checks on sample data: node scripts/test/patterns.mjs
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, plannerB, sriAt, sriSeries, planner } from "../../public/model.js";
import { runPatterns, welch, bh } from "../../public/patterns.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const src = sampleData(dayNum(new Date("2026-11-19T12:00:00Z")));
// A planted effect: "alcohol" evenings take 12 ms off the next night's HRV; the engine must find it, and only on the right lag
const days0 = src.days; const J = {};
days0.slice(-150).forEach((d, i) => { const yes = i % 4 === 0; J[d.date] = { tags: yes ? ["alcohol"] : [] }; });
for (let i = 0; i < days0.length - 1; i++) if (J[days0[i].date]?.tags.includes("alcohol") && days0[i + 1].hrv) days0[i + 1].hrv -= 12;
src.inputs.journal = J;
const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} });
const R = runPatterns(M.days, J);
const alc = R.findings.find((f) => f.id === "pair:j:alcohol|hrv");
ok(R.tests > 200, `ran ${R.tests} checks`);
ok(alc && alc.lag === 0 && alc.diff < -8 && !alc.good, "planted alcohol → HRV effect found on the night after: " + (alc ? alc.text : "missing"));
ok(!R.findings.some((f) => f.id === "pair:j:screens|hrv"), "no finding for a tag never used");
// Null check: shuffle a fake tag with no effect; the FDR guard should keep it out nearly always
const J2 = {}; M.days.slice(-150).forEach((d, i) => { J2[d.date] = { tags: (i * 7919) % 5 === 0 ? ["sauna"] : [] }; });
ok(!runPatterns(M.days, J2).findings.some((f) => f.beh === "j:sauna"), "a tag with no real effect doesn't pass the guard");
// Illness days are excluded: marking every alcohol evening + next day as ill removes the finding
const src3 = { ...src, inputs: { ...src.inputs, mode: Object.fromEntries(Object.keys(J).filter((d) => J[d].tags.length).map((d) => [d + "-ill", { kind: "ill", from: d, to: new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10) }])) } };
const M3 = buildModel(src3, DEFAULT_CONFIG, { rpe: {}, checkin: {} });
ok(!runPatterns(M3.days, J).findings.some((f) => f.beh === "j:alcohol"), "illness/travel days are left out of the patterns");
ok(M3.days.some((d) => d.away === "ill" && d.target.paused === "ill" && d.target.state === null), "target paused on illness days");
// stats helpers
const w = welch([1, 2, 3, 4, 5, 6], [11, 12, 13, 14, 15, 16]); ok(w.p < 0.001 && w.d < -3, "welch sees a big difference");
const q = bh([0.01, 0.04, 0.03, 0.5]); ok(Math.abs(q[0] - 0.04) < 1e-9 && q[3] === 0.5, "Benjamini–Hochberg q-values");
// SRI fast path = slow path
const S = sriSeries(M.days, M.days.length - 90, M.days.length - 1); let mx = 0; for (let i = M.days.length - 90; i < M.days.length; i++) { const a = sriAt(M.days, i); if (a != null) mx = Math.max(mx, Math.abs(a - S[i])); }
ok(mx < 1e-9, "sriSeries equals sriAt");
// Planner B: night-to-night ≤ 15 min, weekly anchor ≤ 15 min, nudge ≤ 30
let prevB = null, prevA = null, maxStep = 0, maxA = 0, maxN = 0;
for (let k = M.days.length - 60; k < M.days.length; k++) { const P = plannerB(M.days.slice(0, k + 1)); if (!P) continue; if (prevB != null) maxStep = Math.max(maxStep, Math.abs(P.bedtime - prevB)); if (prevA != null) maxA = Math.max(maxA, Math.abs(P.anchor - prevA)); maxN = Math.max(maxN, P.nudge); prevB = P.bedtime; prevA = P.anchor; }
ok(maxStep <= 15 + 1e-9, `bedtime moves ≤ 15 min a night (max ${maxStep.toFixed(1)})`);
ok(maxA <= 15 + 1e-9, `anchor moves ≤ 15 min (max ${maxA.toFixed(1)})`);
ok(maxN <= 30 + 1e-9, `nudge ≤ 30 min (max ${maxN.toFixed(1)})`);
const P = planner(M); ok(P.bedtime != null && P.anchor != null && P.need > 300, `planner(M) for the app: bed ${Math.round(P.bedtime)} anchor ${Math.round(P.anchor)} nudge ${Math.round(P.nudge)}`);
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
