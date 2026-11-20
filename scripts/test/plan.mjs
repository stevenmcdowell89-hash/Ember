// v14.0 weekly plans: the engine in public/plan.js on synthetic days (no D1, no AI).
import assert from "node:assert/strict";
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum } from "../../public/model.js";
import * as P from "../../public/plan.js";

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// A fixed "today": Wednesday 18 Nov 2026 (week Sun 15 – Sat 21).
const src = sampleData(dayNum(new Date("2026-11-18T12:00:00Z")));
const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} });
ok(M.today.date === "2026-11-18" && P.weekStartOf(M.today.date) === "2026-11-15", "week starts Sunday");
const J = {}, ctx = () => P.planCtx(M, J, []);

// Validation: unknown types and journal keys dropped, values clamped to the field, duplicates and >6 dropped.
const cl = P.cleanPlan([{ type: "z45", v: { x: 999 } }, { type: "hrv", v: { x: 60 } }, { type: "jno", v: { k: "nope", n: 3 } }, { type: "z45", v: { x: 20 } },
  { type: "act", v: { cat: "padel", n: 2 } }, { type: "act", v: { cat: "run", n: 2 } }, { type: "steps", v: { x: 8000 } }, { type: "restDays", v: { n: 2 } }, { type: "sri", v: { x: 85 } }, { type: "upBy", v: { t: 420, n: 5 } }], {});
ok(cl.length === P.MAX_PIECES, "at most 6 pieces");
ok(cl[0].v.x === 180, "clamped to the field max");
ok(!cl.some((p) => p.type === "hrv"), "no outcome pieces");
ok(cl.filter((p) => p.type === "z45").length === 1, "duplicates dropped");
ok(P.CATALOG.every((c) => !/hrv|rhr|vo2|ready|recovery/i.test(c.type)), "catalogue has habits only");
ok(new Set(P.CATALOG.map((c) => c.sec)).size === 3, "three sections");

// Part week: a plan started on Wednesday scales a count of 7 to the 5 days left (Wed–Sat = 4 days → ceil(7·4/7) = 4).
const plan = { id: "a", start: "2026-11-18", end: null, pieces: [{ sec: "metrics", type: "restDays", v: { n: 7 } }, { sec: "metrics", type: "z45", v: { x: 70 } }] };
let W = P.evalWeek(plan, "2026-11-15", ctx());
ok(W.pieces[0].r.nAct === 4 && W.pieces[0].r.target === 4, "count target scales to the days in the plan");
ok(W.pieces[1].r.target === 40, "total target scales (70·4/7 = 40)");
ok(W.part, "part week flagged");

// A replaced plan's last week is "replaced", never missed; the new plan's week is its own.
const old = { id: "o", start: "2026-11-01", end: "2026-11-18", endHow: "replaced", pieces: [{ sec: "metrics", type: "steps", v: { x: 30000 } }] };
const Wo = P.evalWeek(old, "2026-11-15", ctx());
ok(Wo.status === "replaced", "replaced mid-week → replaced");
const Wo2 = P.evalWeek(old, "2026-11-08", ctx());
ok(Wo2.status === "missed", "a full week at 30,000 steps a day is missed");

// Illness/travel days leave the week: all away → paused; some away → targets scale.
for (const d of M.days) if (d.date >= "2026-11-08" && d.date <= "2026-11-14") d.away = "ill";
const Wp = P.evalWeek(old, "2026-11-08", ctx());
ok(Wp.status === "paused", "a whole week in illness mode is paused");
for (const d of M.days) if (d.date >= "2026-11-08" && d.date <= "2026-11-10") d.away = null;
const Wq = P.evalWeek({ ...plan, start: "2026-11-01" }, "2026-11-08", ctx());
ok(Wq.pieces[0].r.nAct === 3 && Wq.pieces[0].r.target === 3, "away days scale the target");
for (const d of M.days) d.away = null;

// Journal pieces: unlogged evenings don't count; "no alcohol" counts logged evenings without it.
J["2026-11-15"] = { tags: ["alcohol"], tracked: ["alcohol"] }; J["2026-11-16"] = { tags: [], tracked: ["alcohol"] }; J["2026-11-17"] = { tags: ["caffeine"], tracked: ["alcohol", "caffeine"] };
J["2026-11-18"] = { tags: [], tracked: ["caffeine"] }; // alcohol not tracked that evening → doesn't count
const jp = { id: "j", start: "2026-11-15", end: null, pieces: [{ sec: "behaviours", type: "jno", v: { k: "alcohol", n: 3 } }, { sec: "behaviours", type: "jyes", v: { k: "caffeine", n: 1 } }] };
W = P.evalWeek(jp, "2026-11-15", ctx());
ok(W.pieces[0].r.has === 2, "two logged evenings without alcohol");
ok(W.pieces[0].r.state === "on" || W.pieces[0].r.state === "behind", "still reachable mid-week");
ok(W.pieces[1].r.state === "met", "caffeine ticked once → met");
const jp2 = { ...jp, pieces: [{ sec: "behaviours", type: "jno", v: { k: "alcohol", n: 7 } }] };
ok(P.evalWeek(jp2, "2026-11-15", ctx()).pieces[0].r.state === "out", "out of reach when too few evenings are left");

// Activities: sessions by type count sessions, not days; "any" leaves walks out.
const acts = M.days.filter((d) => d.date >= "2026-11-08" && d.date <= "2026-11-14").flatMap((d) => d.acts);
const ap = { id: "x", start: "2026-11-01", end: null, pieces: [{ sec: "activities", type: "act", v: { cat: "any", n: 1 } }] };
ok(P.evalWeek(ap, "2026-11-08", ctx()).pieces[0].r.has === acts.filter((a) => a.cat !== "walk").length, "any session = all but walks");

// Store: starting a plan closes the current one the same day as replaced; nothing is removed.
const inp = { a: { ...plan, start: "2026-11-01", at: "1" } };
const w = P.startPlan(inp, [{ sec: "metrics", type: "steps", v: { x: 8000 } }], "2026-11-18", "now");
ok(w.length === 2 && w[0][1].end === "2026-11-18" && w[0][1].endHow === "replaced" && w[1][1].start === "2026-11-18", "replace writes old (ended) + new");
const inp2 = { ...inp, [w[0][0]]: w[0][1], [w[1][0]]: w[1][1] };
ok(P.currentPlan(inp2).id === w[1][0] && P.planList(inp2).length === 2, "one current plan, old kept");

// History and weeks met; usual and step up.
const H = P.planHistory(inp2, ctx());
ok(H.weeks.every((x) => x.ws < "2026-11-15" || x.status === "replaced"), "this week only shows for the replaced plan");
ok(H.scored.every((x) => x.status === "met" || x.status === "missed"), "only met/missed are scored");
const sp = P.suggestPiece("z45", ctx());
ok(sp.v.x >= 5 && sp.v.x % 5 === 0, "suggested value on the field's step");
ok(P.stepUp({ type: "restDays", v: { n: 7 } }).v.n === 7 && P.stepUp({ type: "z45", v: { x: 30 } }).v.x === 35, "step up");
ok(Array.isArray(P.planWarnings([P.stepUp(P.stepUp(P.suggestPiece("z45", ctx()))), P.stepUp(P.suggestPiece("exMin", ctx()))], ctx(), M)), "warnings are a list (never block)");
// Sample plan is valid against the catalogue
const S = P.samplePlan(M.days), sp0 = Object.values(S.plan)[0];
ok(P.cleanPlan(sp0.pieces, {}).length === sp0.pieces.length, "sample plan passes validation");
// v14.2: a steps plan started today (his 20 Nov plan) shows today's steps so far, not "no data yet"
{ const pl = { id: "s", start: M.today.date, end: null, pieces: [{ sec: "metrics", type: "steps", v: { x: 10000 } }, { sec: "activities", type: "act", v: { cat: "any", n: 1 } }, { sec: "metrics", type: "strainDays", v: { n: 1 } }] };
  const W2 = P.evalWeek(pl, P.weekStartOf(M.today.date), ctx()), x0 = W2.pieces[0];
  ok(x0.r.has == null && x0.r.sofar === M.today.steps, "steps started today: today's value so far is carried");
  ok(/so far today/.test(P.paceLine(x0, ctx())) && !/No data/.test(P.paceLine(x0, ctx())), "steps started today: no 'no data yet'");
  ok(/session/.test(P.paceLine(W2.pieces[1], ctx())) && !/session of/.test(P.paceLine(W2.pieces[1], ctx())), "sessions pace line names the unit once");
  ok(!/of 1 days/.test(P.paceLine(W2.pieces[2], ctx())), "a target of 1 is singular");
  ok(P.CATALOG.every((D) => typeof D.title === "function"), "every piece has a plain title");
  ok(P.aimTxt({ type: "steps", v: { x: 10000 } }) === "10,000 a day, on average", "aim text"); }
console.log(`plan.mjs: ${n} checks passed`);
