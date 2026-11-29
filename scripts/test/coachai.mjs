// v13.0 morning coach tests: story checks on sample data, the fluke guard, and the AI tool loop against a mocked
// Anthropic API (no key, no real calls, nothing sent anywhere). Run: node scripts/test/coachai.mjs [d1-export-dir]
// With an export dir (read-only SELECTs of his D1, never committed), it also replays his last 14 real mornings.
import fs from "fs";
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, fromGarmin } from "../../public/model.js";
import { runPatterns } from "../../public/patterns.js";
import { stories, runCheck, guard, recentDays, matches } from "../../public/story.js";
import { morningCoach, codeTake, SYSTEM_COACH } from "../../src/coach.js";
import { CAP_USD } from "../../src/ai.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const DIGIT = /\d/;

const src = sampleData(dayNum(new Date("2026-11-19T12:00:00Z")));
const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} }), PAT = runPatterns(M.days, {});

// ---------- story checks ----------
const S = stories(M, PAT);
ok(S.length >= 1 && S.every((s) => s.kind && s.weight >= 0 && s.line && s.push?.title && s.push?.body), "stories: each has kind, weight, a code line and a push");
ok(S.every((s, k) => k === 0 || s.weight <= S[k - 1].weight || S[0].kind === "quiet"), "stories are ranked by weight (quiet first when nothing stands out)");
for (let i = M.days.length - 40; i < M.days.length; i++) { const T = stories(M, PAT, { i }); if (T.some((s) => DIGIT.test(s.push.title + s.push.body))) { ok(false, `push text has no figures (${M.days[i].date})`); break; } }
ok(true, "push titles and bodies carry no figures over 40 sample mornings");
ok(!JSON.stringify(S.map((s) => s.facts)).match(/undefined|NaN/), "story facts have no undefined/NaN");
const rd = recentDays(M, 7); ok(rd.length === 7 && rd.every((d) => d.date && "readiness" in d), "recent days: 7 compact rows");
// run a check + the guard
const big = runCheck(M, { when: { minStrain: 12 }, outcome: "readiness" }), none = runCheck(M, { when: { weekday: "Tuesday", activity: "zumba" }, outcome: "hrv" });
ok(big.daysWith > 0 && big.timing === "next morning" && big.verdict === "pending", "run a check: counts, timing, verdict pending before the guard");
ok(none.verdict === "too few days to test" && none.p == null, "run a check: too few days → no p, says so");
guard([big, none], 20); ok(/^(finding|not clear)/.test(big.verdict) && big.q != null, "guard: BH across the morning's checks + the library's tests gives a verdict");
ok(matches({ acts: [{ cat: "padel", start: 19 * 60, z45: 10, wStrain: 15 }], strain: 15 }, { activity: "padel", startAfter: "17:00", minZone45: 5 }) && !matches({ acts: [] }, { rest: false }), "matches(): activity, time and zone filters");
ok(/finding/.test(SYSTEM_COACH) && /RECENT MORNINGS/.test(SYSTEM_COACH) && /em dashes/.test(SYSTEM_COACH), "coach prompt: evidence rule, memory rule, the style rules");
const ct = codeTake(S); ok(ct.push_title && ct.brief && !ct.ai, "code take (AI off/late/failed): the top story's push and lines");

// ---------- the tool loop, mocked ----------
const memStore = (spent = 0) => { const rows = []; if (spent) rows.push({ month: new Date().toISOString().slice(0, 7), usd: spent, status: "ok" });
  return { rows, async spent(m) { const r = rows.filter((x) => x.month === m && x.usd > 0); return { usd: r.reduce((s, x) => s + x.usd, 0), calls: r.length }; }, async log(r) { rows.push(r); }, async cfg() { return { on: true }; } }; };
const msg = (content, stop = "tool_use") => ({ id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-5", content, stop_reason: stop, usage: { input_tokens: 3000, output_tokens: 300 } });
const res = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json", "request-id": "r" } });
const mock = (fn) => { const f = async (url, init) => { f.calls.push(JSON.parse(init.body)); return fn(f.calls.length, f.calls[f.calls.length - 1]); }; f.calls = []; return f; };
const env = { ANTHROPIC_API_KEY: "sk-test-placeholder" };
const chk = runCheck(M, { when: { minStrain: 12 }, outcome: "readiness" });
const pub = (input) => msg([{ type: "tool_use", id: "p", name: "publish", input }]);
const look = msg([{ type: "text", text: "Looking." }, { type: "tool_use", id: "t1", name: "ember_stories", input: {} }, { type: "tool_use", id: "t2", name: "run_check", input: { when: { minStrain: 12 }, outcome: "readiness" } }]);
const good = { push_title: "Yesterday's big day is still showing", push_body: "Your hard days usually cost you the next morning. Tap for what today can take.", brief: `Big days cost you: after high-strain days your readiness averages ${chk.averageWith} against ${chk.averageWithout} otherwise.\n\nKeep today easy and get to bed early.`, angle: "big day cost" };
{ const f = mock((n) => res(n === 1 ? look : pub(good))), s = memStore();
  const r = await morningCoach(env, s, { M, PAT, fetch: f, memory: [{ date: "2026-11-18", angle: "rebound", push_title: "Back to normal" }] });
  ok(r.take && r.take.ai && r.take.brief === good.brief && r.take.push_title === good.push_title && r.take.push_ai, "loop: tools → publish; brief with numbers from tool results is used");
  ok(f.calls.length === 2 && f.calls[0].tools.some((t) => t.name === "run_check") && f.calls[1].messages.at(-1).content.some((c) => c.type === "tool_result"), "loop: tools offered, results sent back");
  ok(/RECENT MORNINGS[\s\S]*rebound/.test(f.calls[0].messages[0].content) && !/Green days don't bank|Windred/.test(JSON.stringify(f.calls[0])), "first message: memory of recent mornings; no canned research lines");
  ok(r.checks.length === 1 && r.checks[0].q != null, "the run_check went through the guard");
  ok(s.rows.filter((x) => x.kind === "coach-morning" && x.status === "ok").length === 2, "each turn logged with its cost"); }
{ const f = mock((n) => res(n === 1 ? look : pub({ ...good, brief: "Your readiness will be 93 tomorrow if you rest." }))), s2 = memStore(); const r = await morningCoach(env, s2, { M, PAT, fetch: f });
  ok(!r.take && r.fail === "unchecked number" && f.calls.length === 3 && s2.rows.filter((x) => x.status === "rejected").length === 2, "a number no tool returned → one retry with the reason, then rejected (code take goes out)");
  ok(f.calls[2].messages.at(-1).content.some((c) => c.is_error && /93/.test(c.content)), "the retry tells the model which number failed"); }
{ const f = mock((n) => res(n === 1 ? look : n === 2 ? pub({ ...good, brief: "Be in bed by 21:47 tonight." }) : pub(good))); const r = await morningCoach(env, memStore(), { M, PAT, fetch: f });
  ok(r.take && r.take.brief === good.brief && f.calls.length === 3, "a failed check, then a clean retry → the retry is used"); }
{ const onlyStories = msg([{ type: "tool_use", id: "s", name: "ember_stories", input: {} }]);
  const f = mock((n) => res(n === 1 ? onlyStories : n === 2 ? pub(good) : n === 3 ? look : pub(good))); const r = await morningCoach(env, memStore(), { M, PAT, fetch: f });
  ok(r.take && f.calls.length === 4 && f.calls[2].messages.at(-1).content.some((c) => c.is_error && /look first/.test(c.content)), "stories → publish straight away is refused until it looks at his data itself");
  ok(/tonightsSuggestedBedtime":"\d\d:\d\d"/.test(f.calls[0].messages[0].content), "tonight's suggested bedtime is in HIS DATA, so it can be checked");
  ok(/No Ember labels/.test(SYSTEM_COACH) && /Clock times/.test(SYSTEM_COACH) && /publish is refused until/.test(SYSTEM_COACH), "prompt: look first, clock times, no filler or internal labels"); }
{ const f = mock((n) => res(n === 1 ? look : pub({ ...good, push_body: "Readiness 31 again. Tap." }))); const r = await morningCoach(env, memStore(), { M, PAT, fetch: f });
  ok(r.take && !r.take.push_ai && r.take.push_title === codeTake(stories(M, PAT)).push_title && r.take.brief === good.brief, "figures in the push → code push line, AI brief kept"); }
{ const f = mock(() => res(look)); const r = await morningCoach(env, memStore(), { M, PAT, fetch: f });
  ok(!r.take && r.fail === "no publish" && f.calls.length === 7, "never publishes → stops after 7 turns"); }
{ const f = mock(() => res(look)); const r = await morningCoach(env, memStore(), { M, PAT, fetch: f, deadline: 3000 });
  ok(!r.take && r.fail === "late" && f.calls.length === 0, "deadline passed → late, no call"); }
{ const f = mock(() => res(look)); const r = await morningCoach(env, memStore(CAP_USD - 0.001), { M, PAT, fetch: f });
  ok(!r.take && r.fail === "budget" && f.calls.length === 0, "over the $20 cap → no call"); }
{ const f = mock((n) => res(n === 1 ? look : pub({ ...good, brief: "This could be an infection coming on." }))); const r = await morningCoach(env, memStore(), { M, PAT, fetch: f });
  ok(r.take?.brief?.startsWith("The following is not medical advice.\n\n") && /infection coming on/.test(r.take.brief) && r.take.notMedical, "v18.15: diagnosis wording → published whole, with the not-medical-advice line in front"); }

// ---------- the cron path (morningTake) against a fake D1 ----------
{ const { morningTake } = await import("../../src/coach.js"); const { d1Store } = await import("../../src/ai.js");
  const fakeDB = (src) => { const meta = {}, log = [];
    const st = (sql, args = []) => ({ bind: (...a) => st(sql, a), async first() { if (/FROM meta WHERE key = \?/.test(sql)) return meta[args[0]] ? { value: meta[args[0]] } : null; if (/FROM meta WHERE key='ai_cfg'/.test(sql)) return null; if (/SUM\(usd\)/.test(sql)) return { s: log.reduce((a, r) => a + (r[6] || 0), 0), n: log.length }; return null; },
      async run() { if (/INSERT OR REPLACE INTO meta/.test(sql)) meta[args[0]] = args[1]; if (/INSERT INTO ai_log/.test(sql)) log.push(args); return {}; },
      async all() { if (/FROM day/.test(sql)) return { results: src.days.map((d) => ({ json: JSON.stringify(d) })) }; if (/FROM act/.test(sql)) return { results: src.acts.map((a) => ({ json: JSON.stringify(a) })) }; return { results: [] }; } });
    return { meta, log, prepare: (sql) => st(sql), batch: async () => [] }; };
  // raw (Garmin-shaped) sample rows are what D1 holds; sampleData is already model-shaped, so feed it through as-is
    const DB = fakeDB({ days: [], acts: [] }), model = { M, PAT, journal: {} }, today = M.today.date;
  let v; try { v = await morningTake({ DB }, d1Store({ DB }), today, { now: Date.now(), model }); } catch (e) { v = { err: String(e.message || e) }; }
  ok(v && !v.err, "cron path runs end to end on a fake D1" + (v?.err ? ": " + v.err : ""));
  if (v && !v.err) { ok(v.status === "done" && v.take && !v.take.ai && v.why === "no key" && !/\d/.test(v.take.push_title + v.take.push_body), "no key → the code's top story is the push (no figures), stored as done");
    const again = await morningTake({ DB }, d1Store({ DB }), today, { model }); ok(again.at === v.at, "a second cron run the same morning reuses the stored take (no spend)"); }
  // AI on: the loop runs once; a stuck "running" marker from a dead run is not retried
  const DB2 = fakeDB({ days: [], acts: [] });
  const f = mock((n) => res(n === 1 ? look : pub({ ...good, brief: "A quiet morning on your data. Keep it easy." })));
  let w; try { w = await morningTake({ DB: DB2, ANTHROPIC_API_KEY: "sk-test-placeholder" }, d1Store({ DB: DB2 }), today, { fetch: f, model }); } catch (e) { w = { err: String(e.message || e) }; }
  ok(w && w.take?.ai && w.take.push_title === good.push_title && JSON.parse(DB2.meta.coach_mem || "[]").length === 1, "AI on → the coach's take is stored, with today's angle in the 7-morning memory" + (w?.err ? ": " + w.err : ""));
  const DB3 = fakeDB({ days: [], acts: [] }); DB3.meta.coach_am = JSON.stringify({ date: today, status: "running", at: Date.now() - 600e3 });
  const f3 = mock(() => res(look)); const x = await morningTake({ DB: DB3, ANTHROPIC_API_KEY: "sk-test-placeholder" }, d1Store({ DB: DB3 }), today, { fetch: f3, model });
  ok(x.take && !x.take.ai && f3.calls.length === 0 && /did not finish/.test(x.why), "an earlier run that died mid-loop → code take, no second spend"); }

// ---------- optional: replay his real mornings from a read-only export ----------
const dir = process.argv[2];
if (dir && fs.existsSync(dir + "/day.json")) {
  const rd2 = (n) => JSON.parse(fs.readFileSync(`${dir}/${n}.json`))[0].results, meta = Object.fromEntries(rd2("meta").map((r) => [r.key, JSON.parse(r.value)]));
  const inp = { journal: {}, mode: {}, checkin: {}, rpe: {} }; for (const r of rd2("input")) if (inp[r.kind]) inp[r.kind][r.key] = JSON.parse(r.value);
  const RM = buildModel(fromGarmin({ days: rd2("day").map((r) => JSON.parse(r.json)), acts: rd2("act").map((r) => JSON.parse(r.json)), weight: [], zones: meta.zones, sleepNeed: meta.sleepNeed, vo2: meta.vo2, vo2Hist: [], inputs: inp }), DEFAULT_CONFIG, { rpe: {}, checkin: {} });
  const RP = runPatterns(RM.days, inp.journal); let bad = 0;
  for (let i = RM.days.length - 14; i < RM.days.length; i++) { const T = stories(RM, RP, { i, journal: inp.journal }); if (!T.length || DIGIT.test(T[0].push.title + T[0].push.body) || /undefined|NaN/.test(JSON.stringify(T))) bad++; }
  ok(bad === 0, "his last 14 real mornings: stories with clean facts and figure-free pushes");
}
console.log(fails ? `\n${fails} FAILED` : "\nall coach checks passed"); process.exit(fails ? 1 : 0);
