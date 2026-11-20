// v15.1 HRV check in planFact: only with a hard piece, only on a low-HRV morning, only when the week can still carry it.
import { planCtx, planFact, hrvCheck, evalWeek, weekStartOf, isHard, hrvLow } from "../../public/plan.js";
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
// A synthetic week: Sun 15 Nov 2026 … today = Tue 17 Nov.
const dates = ["2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17"];
const mk = (low, today = "2026-11-17") => { const days = dates.filter((d) => d <= today).map((date) => ({ date, acts: [], z45: 0, z13: 0, strengthMin: 0, steps: 9000, hrv7: low && date === today ? 40 : 55, hrvBand: [48, 62] }));
  return { days, byDate: Object.fromEntries(days.map((d) => [d.date, d])), today: days[days.length - 1] }; };
const ctxOf = (M) => ({ ...planCtx(M, {}, []), today: M.today.date });
const plan = (pieces) => ({ p1: { id: "p1", v: "plans v1", pieces, start: "2026-11-15", end: null, at: "x", source: "picked" } });
const z45 = { sec: "metrics", type: "z45", v: { x: 20 } }, steps = { sec: "metrics", type: "steps", v: { x: 8000 } }, lift = { sec: "activities", type: "act", v: { cat: "strength", n: 2 } };
ok(isHard(z45) && isHard(lift) && !isHard(steps) && !isHard({ type: "act", v: { cat: "walk", n: 3 } }), "hard pieces");
let M = mk(true), C = ctxOf(M);
ok(hrvLow(M.today) && !hrvLow(mk(false).today), "low HRV = 7-day average under the band");
let f = planFact(plan([z45, steps]), C, "morning", 420);
ok(f?.kind === "hrv" && /easy day/.test(f.line) && /Wed to Sat|any day from Wed to Sat/.test(f.line) && !/miss/i.test(f.line), "low HRV + hard piece → hrv line: " + f?.line);
ok(planFact(plan([steps]), C, "morning", 420)?.kind !== "hrv", "no hard piece → no hrv line");
ok(planFact(plan([z45]), ctxOf(mk(false)), "morning", 420)?.kind !== "hrv", "normal HRV → no hrv line");
ok(planFact(plan([z45]), C, "day", 600)?.kind !== "hrv", "only the morning surface");
f = planFact(plan([lift]), C, "morning", 420);
ok(f?.kind === "hrv" && /lighter lift/.test(f.line), "lifting piece → lighter today: " + f?.line);
// Friday, 2 strength sessions still needed, one day left → can't fit: no hrv line, and no hard-piece decision either
M = mk(true, "2026-11-20"); for (const d of ["2026-11-18", "2026-11-19", "2026-11-20"]) if (!M.byDate[d]) { const x = { date: d, acts: [], z45: 0, z13: 0, strengthMin: 0, steps: 9000, hrv7: d === "2026-11-20" ? 40 : 55, hrvBand: [48, 62] }; M.days.push(x); M.byDate[d] = x; } M.today = M.byDate["2026-11-20"];
C = ctxOf(M); f = planFact(plan([lift]), C, "morning", 420);
ok(!f || (f.kind !== "hrv" && f.kind !== "decision"), "week can't carry it → silent on the hard piece: " + JSON.stringify(f));
console.log(bad ? `hrvcheck.mjs: ${bad} of ${n} FAILED` : `hrvcheck.mjs: ${n} checks passed`); if (bad) process.exit(1);
