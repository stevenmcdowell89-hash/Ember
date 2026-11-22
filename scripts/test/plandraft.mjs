// v14.3 (v4 round 2): AI plan drafting and plan facts for the coach, against a mocked Anthropic API (no key, no real calls,
// nothing written anywhere). Run: node scripts/test/plandraft.mjs
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum } from "../../public/model.js";
import { runPatterns } from "../../public/patterns.js";
import * as P from "../../public/plan.js";
import { draftPlan, planFactFor, markPlanFact, DRAFT } from "../../src/plans.js";
import { chatCoach, coachLoop, hisData } from "../../src/coach.js";
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
const src = sampleData(dayNum(new Date("2026-11-18T12:00:00Z")));
const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} }), PAT = runPatterns(M.days, {});
const memStore = () => { const rows = [], cache = {}; return { rows, cache, async spent() { return { usd: rows.reduce((s, x) => s + (x.usd || 0), 0), calls: rows.length }; }, async log(r) { rows.push(r); }, async cfg() { return { on: true }; }, async getCache(k) { return cache[k] ?? null; }, async putCache(k, v) { cache[k] = v; } }; };
const msg = (content, model = "claude-opus-5-5") => ({ id: "m", type: "message", role: "assistant", model, content, stop_reason: "tool_use", usage: { input_tokens: 6000, output_tokens: 900 } });
const res = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json", "request-id": "r" } });
const mock = (fn) => { const f = async (url, init) => { f.calls.push(JSON.parse(init.body)); return fn(f.calls.length, f.calls[f.calls.length - 1]); }; f.calls = []; return f; };
const env = { ANTHROPIC_API_KEY: "sk-test-placeholder", DB: { prepare: () => ({ bind() { return this; }, first: async () => null, all: async () => ({ results: [] }), run: async () => ({}) }) } };
const propose = (input) => msg([{ type: "tool_use", id: "p", name: "propose_plan", input }]);
const vo2 = { aim: "Raise VO2 max", summary: "Two harder sessions and more easy volume move VO2 max most. Interval research in trained adults shows gains within weeks.", pieces: [
  { type: "z45", x: 999, why: "Hard intervals are the strongest VO2 max stimulus." }, { type: "z13", x: 120, why: "Easy volume supports it." },
  { type: "hrv", x: 60, why: "outcome" }, { type: "act", cat: "run", n: 2, why: "Two runs give the watch a VO2 max reading." }, { type: "jno", k: "made-up", n: 3, why: "x" }, { type: "z45", x: 20, why: "dup" }] };

// 1. a draft: only catalogue pieces, clamped, duplicates and unknowns dropped, Opus used, nothing written
{ const f = mock(() => res(propose(vo2))), s = memStore();
  const r = await draftPlan(env, s, { goal: "plan to increase my VO2 max", M, fetch: f });
  ok(r.draft && r.draft.pieces.length === 3, "draft: 3 valid pieces of 6 (outcome, unknown journal key and duplicate dropped)");
  ok(r.draft.pieces[0].type === "z45" && r.draft.pieces[0].v.x === 180, "draft: values clamped to the catalogue range");
  ok(r.draft.dropped === 3, "draft: says how many were dropped");
  ok(f.calls[0].model === DRAFT.model && DRAFT.model === "claude-opus-5-5", "draft: drafted on Opus 5.5");
  ok(f.calls[0].tools[0].name === "propose_plan" && f.calls[0].tools[0].input_schema.properties.pieces.items.properties.type.enum.includes("steps"), "draft: the tool's piece types are the catalogue's");
  ok(!f.calls[0].tools[0].input_schema.properties.pieces.items.properties.type.enum.some((t) => /hrv|vo2|rhr|ready/.test(t)), "draft: no outcome types offered");
  ok(r.draft.summaryAi && r.draft.aim === "Raise VO2 max" && r.draft.pieces.every((p) => p.title && p.aimTxt), "draft: aim, summary, titles and aims");
  ok(s.rows.length === 1 && s.rows[0].kind === "plan-draft" && s.rows[0].usd > 0, "draft: one logged call with its cost");
  ok(r.usd > 0 && r.usd < 0.2, `draft: cost per draft in range (${r.usd.toFixed(3)} at 6k in / 900 out)`); }
// 2. a summary with a made-up number about him falls back to code text
{ const f = mock(() => res(propose({ ...vo2, summary: "Your VO2 max will rise to 52 in 6 weeks." })));
  const r = await draftPlan(env, memStore(), { goal: "vo2", M, fetch: f }); ok(r.draft && !r.draft.summaryAi && /A draft for/.test(r.draft.summary), "draft: unchecked number in the summary → code summary"); }
// 3. nothing valid → fail, no draft
{ const f = mock(() => res(propose({ aim: "x", summary: "x", pieces: [{ type: "hrv", x: 1, why: "" }] })));
  const r = await draftPlan(env, memStore(), { goal: "x", M, fetch: f }); ok(!r.draft && r.fail === "nothing valid", "draft: nothing valid → no draft"); }
// 4. chat: draft_plan tool → one Opus draft, the card comes back, the chat stops there
{ const f = mock((k, body) => res(k === 1 ? msg([{ type: "tool_use", id: "d", name: "draft_plan", input: { goal: "increase my VO2 max" } }], "claude-sonnet-5-5") : propose(vo2))), s = memStore();
  const r = await chatCoach(env, s, { messages: [{ role: "user", content: "Give me a plan to increase my VO2 max" }], facts: "", fetch: f, model: { M, PAT, journal: {}, inputs: { plan: {} } } });
  ok(r.draft && r.draft.pieces.length === 3 && f.calls.length === 2, "chat: draft_plan → one draft call, card returned");
  ok(f.calls[0].model === "claude-sonnet-5-5" && f.calls[1].model === "claude-opus-5-5", "chat on Sonnet, drafting on Opus");
  ok(f.calls[0].tools.some((t) => t.name === "draft_plan") && /PLAN:/.test(f.calls[0].system[0].text), "chat: has the draft tool and the plan summary"); }
// 5. plan facts: credit/decision, never at bedtime as a miss, none in illness mode, at most once a day
{ const today = M.today.date, ws = P.weekStartOf(today), C = P.planCtx(M, {}, []);
  const plan = { p: { id: "p", start: ws, end: null, pieces: [{ sec: "metrics", type: "z45", v: { x: 180 } }, { sec: "metrics", type: "steps", v: { x: 20000 } }] } };
  const day = P.planFact(plan, C, "day", 600), eve = P.planFact(plan, C, "evening", 1300);
  ok(day && day.kind === "decision", "fact: behind on a training piece in the day → a decision");
  ok(!eve || eve.kind !== "decision", "fact: never a decision (a miss) in the evening");
  ok(!P.planFact(plan, { ...C, byDate: { ...C.byDate, [today]: { ...C.byDate[today], away: true } } }, "day", 600), "fact: nothing in illness/travel mode");
  ok(!P.planFact({}, C, "day", 600), "fact: no plan → nothing");
  const easy = { p: { id: "p", start: ws, end: null, pieces: [{ sec: "activities", type: "act", v: { cat: "any", n: 1 } }] } };
  const s = memStore(), f1 = await planFactFor(env, s, { M, inputs: { plan }, surface: "day", nowMin: 600 });
  ok(f1, "gate: first mention of the day is given");
  await markPlanFact(s, today, "day", f1);
  ok(!(await planFactFor(env, s, { M, inputs: { plan }, surface: "day", nowMin: 700 })), "gate: at most once a day");
  const H = hisData("day", { M, PAT, i: M.days.length - 1, x: { nowMin: 600, plan: f1 } }), H0 = hisData("day", { M, PAT, i: M.days.length - 1, x: { nowMin: 600 } });
  ok(H.PLAN && H.PLAN.line && !H0.PLAN, "HIS DATA carries PLAN only when the gate gave it");
  ok(/never point out a miss/i.test(JSON.stringify(f1)) === false, "facts carry no instructions"); }
// v14.4: a summary quoting his usual rounded is kept; credit "met today" isn't repeated the next day; nothing yet = "to do"
{ const C = P.planCtx(M, {}, []), u = P.usualInfo({ type: "exMin", v: { x: 100 } }, C).med;
  const f = mock(() => res(propose({ ...vo2, summary: `You average about ${Math.round(u)} min of exercise a week now.` })));
  const r = await draftPlan(env, memStore(), { goal: "fitter", M, fetch: f }); ok(r.draft?.summaryAi, "draft: his usual, rounded, passes the number check");
  const today = M.today.date, y = M.days[M.days.length - 2].date, plan = { p: { id: "p", start: P.weekStartOf(y), end: null, pieces: [{ sec: "activities", type: "act", v: { cat: "any", n: 1 } }] } };
  const Cy = { ...C, today: y }, fy = P.planFact(plan, Cy, "day", 600), ft = P.planFact(plan, C, "day", 600);
  const metY = P.evalWeek(plan.p, P.weekStartOf(y), Cy).pieces[0].r.state === "met";
  ok(!metY || P.weekStartOf(y) !== P.weekStartOf(today) || !ft || ft.kind !== "credit", "credit 'met today' is not repeated the day after");
  const W0 = P.evalWeek({ id: "q", start: today, end: null, pieces: [{ sec: "metrics", type: "z45", v: { x: 180 } }, { sec: "metrics", type: "steps", v: { x: 9000 } }] }, P.weekStartOf(today), C);
  // v17.0: one meaning of "on track" (pace-based): a piece with nothing due yet is on track, and the header, each section and
  // each piece count it the same way
  ok(W0.pieces.every((x) => x.r.state === "on" || x.r.state === "met"), "nothing due yet is on track (v17.0)");
  ok(W0.onTrack === W0.pieces.filter((x) => x.r.state === "met" || x.r.state === "on").length, "header count = the pieces' own states"); }
console.log(`plandraft.mjs: ${n - fails} of ${n} checks passed`); if (fails) process.exit(1);
