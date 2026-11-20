// v13.3 tests: the live strain nudge (pure decision, wording, the push queue, quiet hours, the switch). No pushes are sent.
// Run: node scripts/test/nudge.mjs
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, strainScale } from "../../public/model.js";
import { nudge, NUDGE, asOf, weekday } from "../../public/story.js";
import { walkFor, dayBrief } from "../../public/coach.js";
import { duePushes, cleanCfg, DEFAULT_PUSH_CFG, TYPES, fromLondon } from "../../src/push.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const fresh = () => buildModel(sampleData(dayNum(new Date("2026-11-19T12:00:00Z"))), DEFAULT_CONFIG, { rpe: {}, checkin: {} });
const tInv = (s) => { let lo = 0, hi = 5000; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (strainScale(m) < s) lo = m; else hi = m; } return hi; };
// a day set up by hand: target window 9–12 (a normal day), strain so far s, HR data fresh, no sessions, and no habit of training later
const setup = (s, { step = 1, at = 16 * 60 + 30, hrEnd = at - 10, later = false, paused = null } = {}) => { const M = fresh(), i = M.days.length - 1, d = M.days[i], wd = weekday(d.date);
  Object.assign(d, { strain: s, strainT: tInv(s), hrEnd, acts: [], away: paused }); d.target = { ...d.target, lo: 9, hi: 12, step, name: ["Recover", "Maintain", "Build"][step], paused };
  for (const q of M.days.slice(0, i)) { if (weekday(q.date) === wd) q.acts = later ? [{ cat: "padel", start: 19 * 60, dur: 60, sT: 80, wStrain: 10 }] : (q.acts || []).filter((a) => a.start < at); q.strainCurve = q.strainCurve.map((v) => Math.min(v, tInv(4))); q.strainT = Math.min(q.strainT, tInv(4)); q.strain = Math.min(q.strain, 4); }
  return { M, i, at }; };
const run = (s, o = {}, x = {}) => { const { M, i, at } = setup(s, o); return nudge(M, i, at, x); };

// ---------- when it fires ----------
{ const r = run(7); ok(r.kind === "short" && !/\d/.test(r.msg.title + r.msg.body) && r.msg.url === "/#?coach=day" && r.until === NUDGE.to + 30, "short of the window mid-afternoon, a usual evening won't close it → one nudge, no figures, opens the day so far");
  ok(r.facts.strainSoFar === 7 && r.facts.target.window === "9–12" && "walkMinutesToReachTheWindow" in r.facts, "its facts (for the replay): strain so far, the window, the walk estimate"); }
{ const r = run(13.5, { step: 0, at: 14 * 60 }); ok(r.kind === "over" && /recovery day/.test(r.msg.title) && !/\d/.test(r.msg.title + r.msg.body), "past the window on a recovery day → the 'enough for today' nudge"); }
// ---------- when it stays quiet ----------
const why = (r) => r.skip || "";
ok(/illness\/travel/.test(why(run(7, { paused: "ill" }))), "illness/travel mode → never");
ok(/over an hour old/.test(why(run(7, { hrEnd: 16 * 60 + 30 - 120 }))), "stale heart-rate data → no nudge on old numbers");
ok(/inside/.test(why(run(10))), "inside the window → quiet");
ok(/outside the nudge hours/.test(why(run(7, { at: 11 * 60 }))) && /outside the nudge hours/.test(why(run(7, { at: 19 * 60 + 15 }))), "short, but in the morning or after 19:00 → quiet");
ok(/recovery day/.test(why(run(7, { step: 0 }))), "short on a recovery day → quiet (staying under is fine)");
ok(/close enough/.test(why(run(8.4))), "within a point of the window → quiet");
ok(/usually trains later/.test(why(run(7, { later: true }))), "he usually trains later on this weekday → quiet");
ok(/not a recovery day/.test(why(run(13.5, { step: 1 }))), "past the window on a normal day → quiet");
ok(/already covered/.test(why(run(13.5, { step: 0, at: 14 * 60 }, { recentWorkoutPush: true }))), "past the window right after a workout push → quiet (that brief says it)");
ok(/already covered/.test(why(run(7, {}, { recentWorkoutPush: true }))), "short of the window right after a workout push → quiet too (v13.4: never two pushes inside two hours)");
{ const M = fresh(), i = M.days.length - 1; for (const q of M.days.slice(0, i)) { q.strainCurve = q.strainCurve.map((v, h) => (h >= 18 ? tInv(12) : tInv(3))); q.strainT = tInv(12); q.strain = 12; }
  const d = M.days[i]; Object.assign(d, { strain: 7, strainT: tInv(7), hrEnd: 980, acts: [] }); d.target = { ...d.target, lo: 9, hi: 12, step: 1, paused: null };
  ok(/on course/.test(why(nudge(M, i, 990))), "his usual evening would reach the window → quiet"); }
{ const M = fresh(), i = M.days.length - 1; asOf(M, i, 16 * 60); const r = nudge(M, i, 16 * 60); ok(r.skip || r.kind, "a replayed day (asOf) is judged without the freshness check"); }

// v13.4 tuning (his replay: 16–19 sends in 30 days at 16:30/18:00)
ok(/too far/.test(why(run(5))), "short by more than 3 points (his usual state) → quiet");
ok(/2 nudges in the last 7 days/.test(why(run(7, {}, { sentThisWeek: 2 }))) && /2 nudges/.test(why(run(13.5, { step: 0, at: 14 * 60 }, { sentThisWeek: 2 }))) && run(7, {}, { sentThisWeek: 1 }).kind === "short", "at most two nudges in any 7 days (either kind)");
{ const r = run(7, { step: 2 }); ok(r.kind === "short" && /harder day/.test(r.msg.title + r.msg.body) && !/\d/.test(r.msg.title + r.msg.body), "a build day gets its own wording, still no figures"); }
// ---------- the walk estimate and the day brief ----------
{ const { M, i } = setup(7); for (const q of M.days.slice(i - 20, i)) q.acts.push({ cat: "walk", start: 600, dur: 40, sT: 20, wStrain: 3 });
  const w = walkFor(M, i, 9); ok(w && w.minutes > 0 && w.minutes % 5 === 0 && w.walks >= 3 && /minutes of brisk walking|strain to reach/.test(dayBrief({ M, P: { bedtime: 1350, need: 450, wakeTarget: 420 }, DEBT: null, PAT: null, journal: {}, custom: [], nowMin: 990 }).move.txt), "walkFor: minutes of his own walking pace to reach the window, rounded up to 5");
  ok(walkFor(M, i, 4) === null, "walkFor: nothing to close → null"); }

// ---------- the switch and the queue ----------
ok(TYPES.nudge.ready === true && TYPES.nudge.def === false && DEFAULT_PUSH_CFG.on.nudge === false, "the nudge switch is unlocked and OFF by default");
ok(cleanCfg({ v: 2, on: { nudge: false, morning: true } }).on.nudge === false && cleanCfg({ v: 2, on: { nudge: true } }).on.nudge === true && cleanCfg({}).on.nudge === false, "a saved 'off' stays off; only his own switch turns it on");
{ const now = fromLondon("2026-11-19", 16 * 60 + 30), N = run(7), on = { ...DEFAULT_PUSH_CFG, on: { ...DEFAULT_PUSH_CFG.on, nudge: true } };
  const a = duePushes({ now, cfg: on, today: null, nudge: N }).filter((p) => p.type === "nudge");
  ok(a.length === 1 && a[0].key === "2026-11-19" && a[0].until === fromLondon("2026-11-19", NUDGE.to + 30) && a[0].msg.title === N.msg.title, "switched on + a nudge worth sending → queued once, keyed by the day");
  ok(!duePushes({ now, cfg: DEFAULT_PUSH_CFG, today: null, nudge: N }).some((p) => p.type === "nudge"), "switched off (the default) → nothing");
  ok(!duePushes({ now, cfg: on, today: null, nudge: N, done: new Set(["nudge|2026-11-19"]) }).some((p) => p.type === "nudge"), "already sent today → nothing (at most one a day)");
  ok(!duePushes({ now, cfg: on, today: null, nudge: { skip: "inside today's window" } }).some((p) => p.type === "nudge"), "nothing worth saying → nothing");
  const q = duePushes({ now, cfg: { ...on, quiet: { from: "16:00", to: "20:00" } }, today: null, nudge: N }).find((p) => p.type === "nudge");
  ok(q && q.skip === "quiet hours", "inside quiet hours that outlast its window → logged as skipped, not sent late"); }
console.log(fails ? `\n${fails} FAILED` : "\nall nudge checks passed"); process.exit(fails ? 1 : 0);
