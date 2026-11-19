// Coach checks (v12.0) on sample data with a planted alcohol effect: node scripts/test/coach.mjs
// Everything here is the code-written coach; no AI is involved.
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, planner } from "../../public/model.js";
import { runPatterns } from "../../public/patterns.js";
import { sleepDebt } from "../../public/insights.js";
import { outlook, brief, pageNote, pageBrief, pageKind, rotate, markSeen, weekExtras, monthly, prevMonth, monthOf, plainFinding, ROTATE_DAYS } from "../../public/coach.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const src = sampleData(dayNum(new Date("2026-11-19T12:00:00Z"))), J = {};
src.days.slice(-120).forEach((d, i) => { const tags = i % 4 === 0 ? ["alcohol"] : []; J[d.date] = { tags, tracked: ["alcohol"] }; });
for (let i = 0; i < src.days.length - 1; i++) if (J[src.days[i].date]?.tags.includes("alcohol") && src.days[i + 1].hrv) src.days[i + 1].hrv -= 12;
// make yesterday an alcohol evening so the morning brief can name it
const n = src.days.length; J[src.days[n - 2].date] = { tags: ["alcohol"], tracked: ["alcohol"] };
src.inputs.journal = J;
const M = buildModel(src, DEFAULT_CONFIG, { rpe: {}, checkin: {} }), DEBT = sleepDebt(M), PAT = runPatterns(M.days, J);
const C = { M, P: planner(M), DEBT, PAT, journal: J, custom: [], plan: null, seen: {} };
const bad = (s) => /undefined|NaN|null|\[object/.test(JSON.stringify(s));

const O = outlook(C);
ok(O.head && O.lead && O.move?.txt && O.rows.length >= 4 && !bad({ lead: O.lead, why: O.why, move: O.move, rows: O.rows }), "outlook: head, lead, numbers vs normal, move; no undefined/NaN");
ok(/30-day avg/.test(O.lead) && O.rows.some((r) => r.k === "hrv" && /30-day avg/.test(r.ref)), "outlook shows his 30-day normal");
ok(O.look.length >= 1 && O.look.every((l) => l.text && l.research), "outlook picks patterns, each with plain wording and research");
for (const k of ["morning", "bedtime", "workout"]) { const B = brief(k, C); ok(B.lead && B.move?.txt && B.question && !bad({ lead: B.lead, why: B.why, move: B.move, rows: B.rows }), `${k} brief: lead, why, one move, a question back`); }
const Bm = brief("morning", C); ok(Bm.why.some((w) => /alcohol/i.test(w)), "morning brief names last night's alcohol, because his own patterns show it costs him");
ok(Bm.why.some((w) => w.startsWith("Yesterday was an alcohol evening.")) && ![...Bm.why, ...brief("bedtime", C).why, ...brief("workout", C).why].some((w) => /counts as/.test(w)), "v12.1 wording: \"Yesterday was an alcohol evening.\", never \"counts as\"");
import("../../public/coach.js").then(({ daySentence: ds }) => { ok(ds({ beh: "strain", label: "High-strain days (12.3+)" }, "Yesterday", true) === "Yesterday was a high-strain day (12.3+)." && ds({ beh: "rest", label: "Rest days (no workout)" }, "Today", false) === "Today is a rest day.", "v12.1 wording: \"Yesterday was a high-strain day (12.3+).\" / \"Today is a rest day.\""); });
const Bb = brief("bedtime", C); ok(Bb.card && /^\d\d:\d\d$/.test(Bb.card.bed) && Bb.move.txt.includes(Bb.card.bed), "bedtime brief: one move = the bedtime card's time");
ok(brief("bedtime", { ...C, plan: "22:40" }).card.bed === "22:40", "a planned bedtime wins over the suggestion");
ok(brief("workout", C, "nope").missing, "unknown session id → says it's not in yet");
ok(pageNote("bedtime", C).line && pageNote("sleep", C) !== undefined, "page notes for bedtime and sleep");

// v12.1: each page's coach leads with its own brief, never the generic outlook
{ const ks = ["sleep", "training", "longevity", "readiness", "bedtime", "workout"], Bs = ks.map((k) => pageBrief(k, C));
  ok(Bs.every((B) => B && B.line && B.lead && B.move?.txt && !bad({ lead: B.lead, why: B.why, rows: B.rows, move: B.move })), "page briefs for sleep, training, longevity, readiness, bedtime and a workout: complete, no undefined/NaN");
  ok(new Set(Bs.map((B) => B.lead)).size === ks.length && new Set(Bs.map((B) => B.line)).size === ks.length && !Bs.some((B) => B.lead === O.lead), "every page's coach says something different, and none repeats the Daily outlook");
  ok(pageKind("healthspan") === "longevity" && pageKind("night") === "sleep" && pageKind("act") === "workout" && pageKind("m", "hrv") === "readiness" && pageKind("") === "today" && pageKind("journal") === null, "page → coach kind map"); }

// rotation: new first; a finding shown in the last 7 days waits unless it moved; topics spread
const F = [{ id: "a", beh: "strain", d: -1, score: 3 }, { id: "b", beh: "cat:padel", d: -0.9, score: 2.5 }, { id: "c", beh: "j:alcohol", d: -0.8, score: 1 }, { id: "e", beh: "latebed", d: -0.6, score: 0.5 }];
let r = rotate(F, {}, "2026-11-19", 3); ok(r.map((x) => x.f.id).join() === "a,c,e", "spreads topics: one training, one habit, one sleep-timing before a second training one");
const seen = markSeen({}, r, "2026-11-19");
r = rotate(F, seen, "2026-11-20", 3); ok(r[0].f.id === "b" && !r.some((x) => x.f.id === "a"), "the next day: shown ones wait, the unseen one comes first");
r = rotate([{ ...F[0], d: -1.5 }, ...F.slice(1)], seen, "2026-11-20", 3); ok(r.some((x) => x.f.id === "a" && x.why === "changed"), "a shown finding whose effect moved comes back as changed");
r = rotate(F, seen, "2026-11-" + (19 + ROTATE_DAYS), 4); ok(r.some((x) => x.f.id === "a"), `after ${ROTATE_DAYS} days it may come back`);
ok(plainFinding({ label: "High-strain days (12.3+)", text: "High-strain days (12.3+) → next morning's readiness 24 points lower (41 vs 65)", unit: "", yes: 41, no: 65, nYes: 29, nNo: 61 }).includes("41, against 65"), "plain wording keeps the exact numbers");

// weekly extras and the monthly report
const X = weekExtras(M, 0); ok(X.a.train > 0 && X.a.steps > 0 && X.a.bed != null && X.a.bedSd != null && X.hs.a != null, "weekly: training minutes, steps, bedtime ± and Longevity");
const ym = prevMonth(monthOf(M.today.date)), R = monthly(M, ym, { vo2Hist: src.vo2Hist, PAT });
ok(R && R.days >= 28 && R.a.sessions > 0 && R.a.hrv && R.a.rhr && R.a.bed != null && Object.keys(R.a.byCat).length && R.b, "monthly: a full month with HRV, RHR, sleep, bedtimes, training and activities against the month before");
ok(R.vo2 && R.patterns.length >= 1 && !bad(R.trends), "monthly: VO₂ max and the strongest patterns");
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
