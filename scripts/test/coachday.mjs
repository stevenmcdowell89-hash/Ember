// v13.2 tests: the coach on the rest of the day (day so far, evening, after a workout), stored takes, the chat's
// run-a-check tool and the replay, all against a mocked Anthropic API and a fake D1 (no key, no real calls, no pushes).
// Run: node scripts/test/coachday.mjs
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, strainScale } from "../../public/model.js";
import { runPatterns } from "../../public/patterns.js";
import { stories, soFar, daysLike, asOf, curveAt, NIGHT_TITLE, runCheck } from "../../public/story.js";
import { coachLoop, surfaceTake, chatCoach, dryRun, hisData, SURFACES, SYSTEM_COACH } from "../../src/coach.js";
import { d1Store } from "../../src/ai.js";
import { duePushes, DEFAULT_PUSH_CFG, fromLondon } from "../../src/push.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const fresh = () => { const src = sampleData(dayNum(new Date("2026-11-19T12:00:00Z"))); const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} }); return { src, M, PAT: runPatterns(M.days, {}) }; };
const { src, M, PAT } = fresh(), i = M.days.length - 1;

// ---------- wording (the AI-off push that read "A most broken night") ----------
ok(Object.values(NIGHT_TITLE).every((t) => !/^A (most|worst|best)|Your most /.test(t)) && NIGHT_TITLE["most broken"] === "A broken night", "night push titles read as English for every mark");
{ let bad = 0, n = 0; for (let k = 40; k <= i; k++) for (const s of stories(M, PAT, { i: k })) { n++; if (/^(a|your) (most|worst|least)\b/i.test(s.push.title) || /was your (least|most|best|worst)/i.test(s.line)) bad++; } ok(bad === 0 && n > 0, "no story line or push title with a broken superlative over the sample mornings"); }

// ---------- the day so far ----------
const d = M.days[i]; ok(Math.abs(strainScale(curveAt(d.strainCurve, 1440)) - strainScale(d.strainCurve[23])) < 0.01 && curveAt(d.strainCurve, 0) === 0, "curveAt: 0 at midnight, the day's total at 24:00");
{ const { M: P } = fresh(), full = P.days[i].strain; asOf(P, i, 14 * 60);
  ok(P.days[i].strain < full && P.today === P.days[i] && P.days[i].steps == null && P.days[i].acts.every((a) => a.start + a.dur <= 840), "asOf: a replayed day is cut to how it stood at 14:00 (strain, sessions; steps unknown)");
  const F = soFar(P, i, 840); ok(F.timeNow === "14:00" && F.strainSoFar === P.days[i].strain && F.usualStrainByThisTime != null && F.finishIfTheRestOfTodayIsLikeAUsualDay >= F.strainSoFar && F.target && !/undefined|NaN/.test(JSON.stringify(F)), "soFar: strain by now, his usual by this time, a projected finish and the window");
  const L = daysLike(P, i, 840); ok(L.daysLikeToday >= 6 && L.endedInsideTheirWindow + L.endedOverIt + L.endedUnderIt <= L.daysLikeToday && L.nextMorningReadiness.afterAllDays != null && /not a tested effect/.test(L.note), "days_like_today: counts of how similar days finished, the night and the next morning");
  const H = hisData("day", { M: P, PAT, i, x: { nowMin: 840 } }); ok(H.todaySoFar && H.thisMorning.readiness != null && !("strain" in H.thisMorning) && H.tonightsBedtime?.time, "HIS DATA (day): this morning, today so far, tonight's bedtime; no full-day strain leaks in"); }

// ---------- the loop on each surface, mocked ----------
const memStore = () => { const rows = [], cache = {}; return { rows, cache, async spent(m) { const r = rows.filter((x) => x.month === m && x.usd > 0); return { usd: r.reduce((s, x) => s + x.usd, 0), calls: r.length }; }, async log(r) { rows.push(r); }, async cfg() { return { on: true }; }, async getCache(k) { return cache[k] ?? null; }, async putCache(k, t) { cache[k] = t; } }; };
const msg = (content, stop = "tool_use") => ({ id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-5", content, stop_reason: stop, usage: { input_tokens: 3000, output_tokens: 300 } });
const res = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json", "request-id": "r" } });
const mock = (fn) => { const f = async (url, init) => { f.calls.push(JSON.parse(init.body)); return fn(f.calls.length, f.calls[f.calls.length - 1]); }; f.calls = []; return f; };
const env = { ANTHROPIC_API_KEY: "sk-test-placeholder" };
const use = (name, input = {}, id = name) => msg([{ type: "tool_use", id, name, input }]);
const pub = (input) => use("publish", input, "p");
const dayTake = { brief: "Today is tracking like one of your ordinary days.\n\nA walk this afternoon would bring you into the window.", angle: "on track" };
{ const f = mock((n) => res(n === 1 ? use("days_like_today") : pub(dayTake))), s = memStore(); const r = await coachLoop(env, s, { surface: "day", M, PAT, x: { nowMin: 840 }, fetch: f, earlier: [{ surface: "morning", angle: "rebound after padel" }] });
  ok(r.take?.ai && r.take.brief === dayTake.brief && !("push_body" in r.take) && f.calls.length === 2, "day: looks (days_like_today), then publishes a brief; no push fields");
  ok(/Your day so far/.test(f.calls[0].system[0].text) && /todaySoFar/.test(f.calls[0].messages[0].content) && /EARLIER TODAY[\s\S]*rebound after padel/.test(f.calls[0].messages[0].content), "day: its own question, today-so-far in HIS DATA, and what he was already told this morning");
  ok(!f.calls[0].tools.some((t) => t.name === "ember_stories") && f.calls[0].tools.some((t) => t.name === "run_check"), "day: tools are the look tools + run_check (no Ember stories)");
  ok(s.rows.every((x) => x.kind === "coach-day"), "day: spend logged under its own kind"); }
{ const f = mock(() => res(pub(dayTake))); const r = await coachLoop(env, memStore(), { surface: "day", M, PAT, x: { nowMin: 840 }, fetch: f, deadline: 60000 });
  ok(!r.take && r.fail === "no publish" && f.calls[1].messages.at(-1).content.some((c) => c.is_error && /look first/.test(c.content)), "day: publish without looking is refused every time → no take"); }
{ const eve = { push_body: "A solid day behind you. Tonight is about keeping it regular.", brief: "You did what the morning asked.\n\nKeep tonight regular.", angle: "day on plan" };
  const f = mock((n) => res(n === 1 ? use("run_check", { when: { minStrain: 12 }, outcome: "sleep" }) : pub(eve))); const r = await coachLoop(env, memStore(), { surface: "evening", M, PAT, x: { nowMin: 1290, bed: "23:15", mine: true }, fetch: f });
  ok(r.take?.push_ai && r.take.push_body === eve.push_body && r.checks.length === 1 && r.checks[0].timing === "that night", "evening: a run_check on that night's sleep, then push body + brief");
  ok(/"time":"23:15","whose":"his own plan/.test(f.calls[0].messages[0].content), "evening: tonight's bedtime (his plan) is in HIS DATA");
  const f2 = mock((n) => res(n === 1 ? use("recent_days") : pub({ ...eve, push_body: "Bed by 23:15 tonight." }))); const r2 = await coachLoop(env, memStore(), { surface: "evening", M, PAT, x: { nowMin: 1290, bed: "23:15" }, fetch: f2 });
  ok(r2.take && !r2.take.push_ai && r2.take.push_body == null && r2.take.brief, "evening: figures in the push body → the code's body goes out, the brief is kept"); }
const act = M.acts[M.acts.length - 1];
{ const wo = { push_body: "An ordinary session by your standards. Tap for what tonight needs.", brief: "About your usual.\n\nKeep the rest of today easy.", angle: "ordinary session" };
  const f = mock((n) => res(n === 1 ? use("session_history", { activity: act.cat }) : pub(wo))); const r = await coachLoop(env, memStore(), { surface: "workout", M, PAT, i: M.days.findIndex((q) => q.date === act.date), x: { nowMin: 1300, act }, fetch: f });
  ok(r.take?.push_ai && /theSession/.test(f.calls[0].messages[0].content) && f.calls[0].tools[0].name === "session_history", "workout: THE SESSION in HIS DATA, session history first, push body + brief"); }
// morning: Ember's stories only open after it has looked itself
{ const good = { push_title: "A steady one", push_body: "Nothing unusual. Tap for today.", brief: "A quiet morning.\n\nTrain as planned.", angle: "quiet" };
  const f = mock((n) => res(n === 1 ? use("ember_stories") : n === 2 ? use("recent_days") : n === 3 ? use("ember_stories") : pub(good))); const r = await coachLoop(env, memStore(), { surface: "morning", M, PAT, fetch: f });
  const first = f.calls[1].messages.at(-1).content[0].content, later = f.calls[3].messages.at(-1).content[0].content;
  ok(r.take && /Not yet/.test(first) && /"kind"/.test(later), "morning: ember_stories is withheld until the coach has looked at his data itself, then opens as a cross-check");
  ok(/needs backing/.test(SYSTEM_COACH) && /research suggests/.test(SYSTEM_COACH) && /two of the last three/.test(SYSTEM_COACH), "prompt: claims need backing (run the check), no research padding, subject variety"); }

// ---------- stored takes (surfaceTake) on a fake D1 ----------
const fakeDB = (acts = 1) => { const meta = {}, cache = {}, log = [];
  const st = (sql, args = []) => ({ bind: (...a) => st(sql, a), async first() { if (/FROM ai_cache/.test(sql)) return cache[args[0]] != null ? { text: cache[args[0]] } : null; if (/FROM meta WHERE key/.test(sql)) { const k = (sql.match(/key='(\w+)'/) || [])[1] || args[0]; return meta[k] ? { value: meta[k] } : null; } if (/SUM\(usd\)/.test(sql)) return { s: log.reduce((a, r) => a + (r[6] || 0), 0), n: log.length }; if (/COUNT\(\*\) AS n FROM act/.test(sql)) return { n: acts }; return null; },
    async run() { if (/INTO ai_cache/.test(sql)) cache[args[0]] = args[1]; if (/INSERT OR REPLACE INTO meta/.test(sql)) meta[args[0]] = args[1]; if (/INSERT INTO ai_log/.test(sql)) log.push(args); return {}; }, async all() { return { results: [] }; } });
  return { meta, cache, log, prepare: (sql) => st(sql), batch: async () => [] }; };
const now = fromLondon(M.today.date, 14 * 60 + 10), model = { M, PAT, journal: {} };
{ const DB = fakeDB(), e = { DB, ANTHROPIC_API_KEY: "sk-test-placeholder" }, f = mock((n) => res(n % 2 ? use("days_like_today") : pub(dayTake)));
  const v = await surfaceTake(e, d1Store(e), "day", { fetch: f, now, model });
  ok(v.take?.ai && v.take.brief === dayTake.brief && Object.keys(DB.cache).some((k) => k.startsWith(`coach|day|${M.today.date}|4|1`)), "day take: written on open and stored under date | 3-hour block | sessions so far");
  const again = await surfaceTake(e, d1Store(e), "day", { fetch: f, now: now + 20 * 60e3, model }); ok(again.take?.brief === dayTake.brief && f.calls.length === 2, "a repeat open in the same block reuses it (no spend)");
  const later = await surfaceTake(e, d1Store(e), "day", { fetch: f, now: now + 3 * 3600e3, model }); ok(later.take && f.calls.length === 4, "a later block is a new take");
  ok(JSON.parse(DB.cache[`coachlog|${M.today.date}`]).length === 2 && JSON.parse(DB.cache["coachmem|day"]).length >= 1, "takes are remembered for later surfaces today and for coming days");
  const DBn = fakeDB(), en = { DB: DBn }; const off = await surfaceTake(en, d1Store(en), "day", { now, model }); ok(!off.take && off.why === "no key" && !Object.keys(DBn.cache).length, "no key → no take, nothing stored: the phone shows Ember's own text"); }
{ const DB = fakeDB(), e = { DB, ANTHROPIC_API_KEY: "sk-test-placeholder" }, f = mock(() => res(pub(dayTake))), nowE = fromLondon(M.today.date, 21 * 60 + 45);
  const v = await surfaceTake(e, d1Store(e), "evening", { eve: M.today.date, bed: "23:15", fetch: f, now: nowE, model, deadline: 30000 });
  const n1 = f.calls.length, v2 = await surfaceTake(e, d1Store(e), "evening", { fetch: f, now: nowE + 600e3, model });
  ok(!v.take && v.why === "no publish" && !v2.take && f.calls.length === n1, "evening: a failed run is stored and not retried (the code text and push go out)");
  DB.cache[`coach|workout|${act.id}`] = JSON.stringify({ status: "running", at: nowE - 600e3 }); const w = await surfaceTake(e, d1Store(e), "workout", { id: act.id, fetch: f, now: nowE, model });
  ok(!w.take && /did not finish/.test(w.why) && f.calls.length === n1, "workout: a run that died mid-loop is not retried");
  const p = await surfaceTake(e, d1Store(e), "nudge", { now: nowE, model }); ok(p.why === "bad surface", "unknown surface refused"); }

// ---------- pushes carry what the take needs ----------
{ const nowB = fromLondon("2026-11-19", 21 * 60 + 50), due = duePushes({ now: nowB, cfg: { ...DEFAULT_PUSH_CFG, quiet: { from: "23:30", to: "07:00" } }, today: null, plans: { "2026-11-19": "23:15" } });
  const b = due.find((x) => x.type === "bedtime"); ok(b && b.bed === "23:15" && b.mine === true && /Bed at 23:15/.test(b.msg.title), "bedtime push: Ember's title with the time; bed and whose plan passed to the evening coach"); }

// ---------- chat with the run-a-check tool ----------
{ const e = { DB: fakeDB(), ANTHROPIC_API_KEY: "sk-test-placeholder" }, s = memStore();
  const f = mock((n, body) => { if (n === 1) return res(use("run_check", { when: { minStrain: 12 }, outcome: "readiness" })); const c = JSON.parse(body.messages.at(-1).content[0].content); return res(msg([{ type: "text", text: `After your bigger days your readiness averages ${c.averageWith} against ${c.averageWithout} otherwise, over ${c.daysWith} days.` }], "end_turn")); });
  const r = await chatCoach(e, s, { messages: [{ role: "user", content: "Do big days cost me the next morning?" }], facts: "Readiness 68", fetch: f, model });
  ok(r.ai && r.checks.length === 1 && /^(finding|not clear)/.test(r.checks[0].verdict) && r.unchecked == null && r.calls === 2, "chat: asks Ember's code for a comparison, then explains it; numbers from the check pass the guard");
  ok(f.calls[0].tools.map((t) => t.name).join() === "daily_data,query_data,recent_days,session_history,run_check,days_like_today,draft_plan" && /PATTERNS/.test(f.calls[0].system[0].text), "chat: the look tools, run_check and draft_plan (v14.3) are offered (no publish), with his patterns; v18.13: daily_data and query_data first");
  const f2 = mock(() => res(msg([{ type: "text", text: "Your readiness will be 97 tomorrow." }], "end_turn"))); const r2 = await chatCoach(e, memStore(), { messages: [{ role: "user", content: "Tomorrow?" }], facts: "Readiness 68", fetch: f2, model });
  ok(r2.unchecked?.includes("97"), "chat: a figure from nowhere is still flagged");
  const r3 = await chatCoach({ DB: fakeDB() }, { ...memStore(), async cfg() { return { on: true }; } }, { messages: [{ role: "user", content: "Hi" }], model }); ok(r3.off === "no key" && /needs AI/.test(r3.text), "chat without AI says so plainly"); }
// ---------- v18.15: no GP swap; when the word list fires, the answer is kept with a not-medical-advice line (Steven 22:35) ----------
{ const Q = "How many times in past year have I landed in my strain target? How many below and how many above";
  const e = { DB: fakeDB(), ANTHROPIC_API_KEY: "sk-test-placeholder" }, s = memStore();
  const f = mock((n, body) => { if (n === 1) return res(use("daily_data", { metrics: ["targetResult"], days: 365, group: "all" })); const c = JSON.parse(body.messages.at(-1).content[0].content), t = c.overall.targetResult.counts;
    return res(msg([{ type: "text", text: `In the past year you landed in your strain target on ${t.in.days} days, below it on ${t.below.days} and above it on ${t.over.days}.\n\nMost misses are below, so the training dose on easy days is a little light. Depressed HRV mornings set a lower window.` }], "end_turn")); });
  const r = await chatCoach(e, s, { messages: [{ role: "user", content: Q }], facts: "Readiness 68", fetch: f, model });
  ok(r.ai && /^In the past year you landed in your strain target on \d+ days, below it on \d+ and above it on \d+/.test(r.text) && /training dose/.test(r.text) && r.unchecked == null && f.calls.length === 2, "his exact question (20:15) gets the whole data answer, no prefix: " + r.text.split("\n")[0]);
  const { medicalGuard, NOT_MED } = await import("../../src/ai.js");
  for (const a of ["You were in the window on 14 of 153 days, below on 101 and over on 38.", "Since 1 Jul 2026: 14 in, 101 below, 38 over. Most misses are below, so the training dose on easy days is light.", "Below on 101 days. Depressed HRV mornings set a lower window, so the target drops.", "October had 5 days in the window and November 3."])
    ok(medicalGuard(a).text === a && !medicalGuard(a).word, `data answer comes through unprefixed: "${a.slice(0, 50)}…"`);
  for (const [q, a] of [["Do I have sleep apnoea?", "Ember can't tell you that, but loud snoring with daytime sleepiness is a classic sign of sleep apnoea worth raising with your GP."], ["Should I take a higher dose of melatonin?", "Melatonin dosage is one to check with a pharmacist; on your data, nights after a fixed bedtime run longer."], ["Could my high resting HR be an infection?", "A resting HR 5 bpm over your normal can come with an infection, or with hard training and short sleep."], ["Is my HRV a sign of depression?", "Low HRV has been linked with depression in studies, but on its own it says little about one person."]]) {
    const f3 = mock(() => res(msg([{ type: "text", text: a }], "end_turn"))), s3 = memStore();
    const r3 = await chatCoach(e, s3, { messages: [{ role: "user", content: q }], facts: "", fetch: f3, model });
    ok(r3.text === `${NOT_MED}\n\n${a}` && !/GP rather than a coach/.test(r3.text) && s3.rows.some((x) => x.status === "flagged" && /^medical wording: /.test(x.detail || "")), `a real health question: the coach's whole answer, with the prefix, and the word logged: "${q}"`); } }

// ---------- v18.13: the coach sees all of his data (daily_data, query_data) ----------
{ const e = { DB: fakeDB(), ANTHROPIC_API_KEY: "sk-test-placeholder" }, s = memStore();
  const f = mock((n, body) => { if (n === 1) return res(use("daily_data", { metrics: ["targetResult"], group: "all" })); const c = JSON.parse(body.messages.at(-1).content[0].content), t = c.overall.targetResult.counts.in;
    return res(msg([{ type: "text", text: `Since ${c.firstDayWithData.targetResult} you landed in your target window on ${t.days} of ${c.overall.targetResult.daysWithData} days (${t.pct}%).` }], "end_turn")); });
  const r = await chatCoach(e, s, { messages: [{ role: "user", content: "How often have I hit my strain target window, all time?" }], facts: "Readiness 68", fetch: f, model });
  ok(r.ai && r.unchecked == null && /\d+ of \d+ days \(\d+%\)/.test(r.text), "chat: an all-time target-window count comes from daily_data and passes the 'not from your data' check: " + r.text);
  ok(/Before you ever say you "can't"/.test(f.calls[0].system[0].text) && /all-day heart rate/.test(f.calls[0].system[0].text), "chat prompt: look before saying can't; says plainly where Garmin's data runs out");
  let ran = null; const e2 = { ...e, DB: { ...e.DB, prepare: (sql) => (/^SELECT \* FROM \(/.test(sql) ? { all: async () => { ran = sql; return { results: [{ yr: "2024", n: 13 }] }; } } : e.DB.prepare(sql)) } };
  const f2 = mock((n, body) => n === 1 ? res(use("query_data", { sql: "SELECT substr(start_local,1,4) yr, count(*) n FROM act GROUP BY yr" })) : n === 2 ? res(use("query_data", { sql: "SELECT value FROM meta WHERE key='token'" }, "q2")) : res(msg([{ type: "text", text: "You have 13 sessions from 2024 stored." }], "end_turn")));
  const r2 = await chatCoach(e2, memStore(), { messages: [{ role: "user", content: "Sessions before 2025?" }], facts: "", fetch: f2, model });
  const res2 = JSON.parse(f2.calls[1].messages.at(-1).content[0].content), res3 = JSON.parse(f2.calls[2].messages.at(-1).content[0].content);
  ok(/LIMIT 201$/.test(ran) && res2.result[0].n === 13 && r2.unchecked == null, "chat: query_data runs one capped SELECT and its numbers pass the check");
  ok(/not allowed/.test(res3.error), "chat: query_data refuses the meta table (Garmin login) and anything but SELECT"); }

// ---------- replay (dry run) of a day, an evening and a session ----------
{ const e = { DB: fakeDB(), ANTHROPIC_API_KEY: "sk-test-placeholder" }, modelAt = () => { const { M: P, PAT: PP } = fresh(); return { M: P, PAT: PP, journal: {} }; }, date = M.today.date;
  const f = mock((n) => res(n % 2 ? use("days_like_today", { session: false }) : pub(dayTake)));
  const r = await dryRun(e, d1Store(e), date, { surface: "day", at: "14:00", fetch: f, modelAt });
  ok(r.ai?.brief === dayTake.brief && r.at === "14:00" && r.his.todaySoFar.timeNow === "14:00" && r.his.todaySoFar.strainSoFar < M.today.strain && JSON.parse(f.calls[1].messages.at(-1).content[0].content).matchedOn?.includes("14:00"), "replay of a day at 14:00: the coach sees the day as it stood then");
  const ev = await dryRun(e, d1Store(e), [date], { surface: "evening", fetch: f, modelAt });
  ok(ev.runs[0].ai && /^\d\d:\d\d$/.test(ev.runs[0].at) && ev.runs[0].his.tonightsBedtime.time && ev.summary[0].surface === "evening" && ev.usd > 0, "replay of an evening: 90 minutes before that evening's suggested bedtime, with a batch summary and cost");
  const withAct = M.days.slice().reverse().find((q) => (q.acts || []).length), modelW = () => { const { M: P, PAT: PP } = fresh(); const k = P.days.findIndex((q) => q.date === withAct.date); P.days = P.days.slice(0, k + 1); P.today = P.days[k]; return { M: P, PAT: PP, journal: {} }; };
  const wo = await dryRun(e, d1Store(e), withAct.date, { surface: "workout", fetch: mock((n) => res(n % 2 ? use("session_history", { activity: withAct.acts[0].cat }) : pub({ ...dayTake, push_body: "Tap for what tonight needs." }))), modelAt: modelW });
  ok(wo.ai?.push_ai && wo.his.theSession && wo.his.todaySoFar.sessionsSoFar.length >= 1, "replay of a session: as the day stood when it ended, THE SESSION in HIS DATA");
  const none = await dryRun(e, d1Store(e), date, { surface: "workout", id: "nope", fetch: f, modelAt }); ok(none.why === "no session on that date" && !none.ai && none.calls === 0, "replay of a session that isn't there: says so, no spend");
  ok(!Object.keys(e.DB.cache).some((k) => k.startsWith("coach|")) && Object.keys(SURFACES).join() === "morning,day,evening,workout", "dry runs store no takes; they cover morning, day, evening and workout"); }
// ---------- v13.4: the take's own move; "without an activity" in run_check; the prompts ----------
{ const f = mock((n) => res(n === 1 ? use("days_like_today") : pub({ ...dayTake, move: "An easy walk before dinner, then bed on time" }))); const r = await coachLoop(env, memStore(), { surface: "day", M, PAT, x: { nowMin: 840 }, fetch: f });
  ok(r.take?.move === "An easy walk before dinner, then bed on time" && Object.values(SURFACES).every((S) => S.tools.find((t) => t.name === "publish").input_schema.required.includes("move")), "every surface publishes its own one move, stored with the take");
  const g = mock((n) => res(n === 1 ? use("days_like_today") : pub({ ...dayTake, move: "Add 47.3 strain before dinner" }))); const r2 = await coachLoop(env, memStore(), { surface: "day", M, PAT, x: { nowMin: 840 }, fetch: g });
  ok(!r2.take && /47\.3/.test(JSON.stringify(g.calls[2]?.messages.at(-1).content || "")), "a number in the move that isn't in his data is refused like one in the brief"); }
{ const all = runCheck(M, { when: { minStrain: 10 }, outcome: "readiness" }), wo = runCheck(M, { when: { minStrain: 10, without: "padel" }, outcome: "readiness" });
  const padelDays = M.days.filter((q) => (q.acts || []).some((a) => a.cat === "padel")).length;
  ok(padelDays > 0 && wo.daysWith + wo.daysWithout < all.daysWith + all.daysWithout && wo.daysWith <= all.daysWith, "run_check when.without: days with that activity leave both sides (the library's strain-or-activity test)"); }
{ const f = mock(() => res(msg([{ type: "text", text: "ok" }], "end_turn"))); await chatCoach(env, memStore(), { messages: [{ role: "user", content: "Does strain cost me?" }], fetch: f, model: { M, PAT } });
  const sys = f.calls[0].system[0].text; ok(/when\.without/.test(sys) && /research suggests/.test(sys) && /when\.without/.test(SURFACES.morning.job + f.calls[0].system[0].text) && /test the likeliest one with run_check/.test(SURFACES.morning.job), "prompts: strain-or-activity from the library note, no research padding in chat, a concrete check for the morning"); }
console.log(fails ? `\n${fails} FAILED` : "\nall v13.2 coach checks passed"); process.exit(fails ? 1 : 0);
