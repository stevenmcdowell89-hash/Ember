// Pattern engine + planner B checks on sample data: node scripts/test/patterns.mjs
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, plannerB, sriAt, sriSeries, planner } from "../../public/model.js";
import { runPatterns, welch, bh, JOURNAL_CATALOG, JOURNAL_SECTIONS } from "../../public/patterns.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const src = sampleData(dayNum(new Date("2026-11-19T12:00:00Z")));
// Planted effects: alcohol evenings take 12 ms off that night's HRV (and 15 off next morning's readiness via the model);
// "sauna" is logged but does nothing. Journal entries list what was tracked (v11.1), so untapped = a real no.
const days0 = src.days; const J = {};
days0.slice(-120).forEach((d, i) => { const tags = []; if (i % 4 === 0) tags.push("alcohol"); if ((i * 7919) % 5 === 0) tags.push("sauna"); J[d.date] = { tags, amt: tags.includes("alcohol") ? { alcohol: 1 + (i % 3) * 2 } : {}, tracked: ["alcohol", "sauna", "caffeine"] }; });
for (let i = 0; i < days0.length - 1; i++) if (J[days0[i].date]?.tags.includes("alcohol") && days0[i + 1].hrv) days0[i + 1].hrv -= 12;
src.inputs.journal = J;
const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} });
const R = runPatterns(M.days, J);
const alc = R.findings.find((f) => f.beh === "j:alcohol");
ok(R.window === 90 && R.tests > 30, `ran ${R.tests} checks over ${R.window} days`);
ok(alc && !alc.good && R.negative.some((f) => f.beh === "j:alcohol" || f.beh === "j:alcohol3"), "planted alcohol effect is in the top negatives: " + (alc ? alc.text + " | " + alc.also : "missing"));
ok(alc && /^Alcohol evenings → (next morning's readiness|that night's)/.test(alc.text), "timing words are exact (no 'the night after')");
ok(!R.findings.some((f) => /the night after|night later/.test(f.text)), "no old lag wording anywhere");
ok(!R.findings.some((f) => f.beh === "j:sauna"), "a logged behaviour with no real effect doesn't pass the guard");
ok(!R.findings.some((f) => f.beh === "j:caffeine"), "a tracked-but-never-tapped behaviour has no 'yes' nights, so no finding");
ok(new Set(R.findings.map((f) => f.beh)).size === R.findings.length, "one finding per behaviour");
ok(!R.findings.some((f) => (f.beh === "latebed" || f.beh === "earlybed") && ["sleep", "deep", "rem", "awake"].includes(f.out)), "bedtime timing never tested against sleep length");
ok(R.positive.length <= 5 && R.negative.length <= 5 && R.positive.every((f) => f.good) && R.negative.every((f) => !f.good), "top 5 each way, right sides");
// Illness days are excluded: marking every alcohol evening + next day as ill removes the finding
const src3 = { ...src, inputs: { ...src.inputs, mode: Object.fromEntries(Object.keys(J).filter((d) => J[d].tags.includes("alcohol")).map((d) => [d + "-ill", { kind: "ill", from: d, to: new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10) }])) } };
const M3 = buildModel(src3, DEFAULT_CONFIG, { rpe: {}, checkin: {} });
ok(!runPatterns(M3.days, J).findings.some((f) => f.beh.startsWith("j:alcohol")), "illness/travel days are left out of the patterns");
ok(M3.days.some((d) => d.away === "ill" && d.target.paused === "ill" && d.target.state === null), "target paused on illness days");
// v11.2: strain vs padel (his rule), weightlifting on its own, lasting effects only when genuine
{
  const mk = (plant) => { const S = sampleData(dayNum(new Date("2026-11-19T12:00:00Z"))); const ds = S.days;
    for (let i = 0; i < ds.length - 2; i++) plant(ds, i); return buildModel(S, DEFAULT_CONFIG, { rpe: {}, checkin: {} }); };
  // A: everything high-strain lowers next HRV (padel or not) → reported as strain, no padel line
  let MA = mk(() => {}); const strainBy = Object.fromEntries(MA.days.map((d) => [d.date, d.strain])), st = MA.days.slice(-90).map((d) => d.strain).filter((x) => x != null).sort((a, b) => a - b), p75 = st[Math.floor(st.length * 0.75)];
  MA = mk((ds, i) => { if (strainBy[ds[i].date] >= p75 && ds[i + 1].hrv) ds[i + 1].hrv -= 14; });
  const RA = runPatterns(MA.days, {});
  ok(RA.findings.some((f) => f.beh === "strain" && /holds on high-strain days without/i.test(f.note || "")) && !RA.findings.some((f) => f.beh === "cat:padel"), "general strain effect → one strain line, padel dropped: " + (RA.findings.find((f) => f.beh === "strain")?.note || "none"));
  // B: only padel lowers next HRV → reported as padel, strain dropped
  const MB = mk((ds, i) => { if (ds[i].acts?.some((a) => a.cat === "padel") && ds[i + 1].hrv) ds[i + 1].hrv -= 14; });
  const RB = runPatterns(MB.days, {});
  const pad = RB.findings.find((f) => f.beh === "cat:padel");
  ok(pad && !RB.findings.some((f) => f.beh === "strain"), "padel-only effect → padel line, no strain line: " + (pad ? pad.note : "missing"));
  // C: a lasting effect (two days of lower HRV after padel) shows as "Lasts"; a one-day effect doesn't
  const MC = mk((ds, i) => { if (ds[i].acts?.some((a) => a.cat === "padel")) { if (ds[i + 1].hrv) ds[i + 1].hrv -= 16; if (ds[i + 2].hrv) ds[i + 2].hrv -= 16; } });
  const pc = runPatterns(MC.days, {}).findings.find((f) => f.lasts);
  ok(pc && /^It lasts: still .* lower/.test(pc.lasts), "a two-day effect shows a Lasts line: " + (pc ? pc.text + " | " + pc.lasts : "missing"));
  ok(!RB.findings.some((f) => f.lasts), "a one-day effect has no Lasts line anywhere");
  ok(!RB.findings.some((f) => /the night after/.test(f.text + f.lasts)), "never 'the night after'");
  ok(RB.strength === undefined, "no forced weightlifting status");
  // strength is never merged into the strain line: a planted lifting effect shows as its own line when strain also shows
  const MD = mk((ds, i) => { if (ds[i].acts?.some((a) => a.cat === "strength") && ds[i + 1].hrv) ds[i + 1].hrv -= 16; });
  const RD = runPatterns(MD.days, {});
  ok(RD.findings.some((f) => f.beh === "cat:strength") && !RD.findings.some((f) => f.beh === "strain" && /strength/.test(f.note || "")), "a lifting effect stays its own line, never folded into strain");
}
ok(JOURNAL_CATALOG.length >= 40 && JOURNAL_SECTIONS.every(([sec]) => JOURNAL_CATALOG.some((t) => t.s === sec)) && new Set(JOURNAL_CATALOG.map((t) => t.k)).size === JOURNAL_CATALOG.length, `journal catalogue: ${JOURNAL_CATALOG.length} behaviours in ${JOURNAL_SECTIONS.length} sections, unique keys`);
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
