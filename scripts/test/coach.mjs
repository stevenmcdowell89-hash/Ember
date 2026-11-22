// Coach checks (v12.0) on sample data with a planted alcohol effect: node scripts/test/coach.mjs
// Everything here is the code-written coach; no AI is involved.
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum, planner } from "../../public/model.js";
import { runPatterns } from "../../public/patterns.js";
import { sleepDebt } from "../../public/insights.js";
// v12.5: the AI's style rules live only in its prompt; this test-only list keeps Ember's own text free of the same tells
const TROPES = [[/\u2014/, "em dash"], [/\b(it'?s|this is|that'?s) not (just |only )?[^.!?]{1,50}[,;:]\s*(it'?s|it is|but)\b/i, "it's not X, it's Y"], [/\bnot (just|only) [^.!?]{1,50},? but\b/i, "not just X but Y"],
  [/\bhere'?s the (thing|kicker|deal)\b/i, "here's the thing"], [/\blet'?s (dive|unpack|look)\b/i, "let's"], [/\b(delve|journey|unlock|game[- ]changer|key takeaway|holistic|ultimately)\b/i, "AI vocabulary"], [/\?\s*$/, "closing question"]];
const tropesIn = (t) => TROPES.filter(([re]) => re.test(String(t).replace(/[\u2018\u2019]/g, "'"))).map(([, n]) => n);
import { bedPassed, outlook, brief, pageNote, pageBrief, pageKind, homePhase, homeBrief, dayBrief, chipFor, autoPrompt, KNOW, rotate, markSeen, weekExtras, monthly, prevMonth, monthOf, plainFinding, ROTATE_DAYS } from "../../public/coach.js";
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
ok(O.rows.some((r) => r.k === "hrv" && /30-day avg/.test(r.ref)), "outlook shows his 30-day normal (in the table)");
// v12.3 (Steven 23:18: "regurgitating numbers"): the numbers are in the table once; the prose says what they mean
for (const [nm, X] of [["outlook", O], ["morning", brief("morning", C)], ["bedtime", brief("bedtime", C)], ["day", dayBrief(C)]]) {
  ok(!/\d/.test(X.lead), `${nm}: the lead has no figures (meaning, not a read-back): "${X.lead}"`);
  ok(X.later?.length >= 1 && X.later.every((l) => l.when && l.txt) && X.consider?.length === 1, `${nm}: says what it means next (${X.later.map((l) => l.when).join(", ")}) and one thing to consider`);
  const tableNums = X.rows.map((r) => r.v); ok(!X.why.some((w) => tableNums.some((v) => /\d/.test(v) && w.includes(v))), `${nm}: the why lines don't repeat the table's values`); }
ok(Object.values(KNOW).flatMap(Object.values).every((t) => t.length > 40) && /Stutz|Gabbett|Windred|Kiviniemi|Mandsager/.test(JSON.stringify(KNOW) + JSON.stringify(pageBrief("longevity", C))), "the hand-written knowledge set names its research");
{ const W = brief("workout", C); ok(W.later.length >= 1 && W.consider.length === 1 && !/strain \d/.test(W.lead), "workout brief: what it means later and what to consider, no strain read-back in the lead"); }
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

// v12.3: the home screen by time of day (wake 07:00 = 420, suggested bed 23:00, push lead 90 → 21:30)
{ const P = (now, o = {}) => homePhase({ now, wake: 420, bed: 23 * 60, lead: 90, ...o });
  ok(P(430) === "recovery" && P(539) === "recovery", "07:10 and 08:59 (wake + under 2 h) → recovery and last night");
  ok(P(540) === "day" && P(1289) === "day", "09:00 (wake + 2 h) to 21:29 → the day so far");
  ok(P(1290) === "winddown" && P(1430) === "winddown" && P(60) === "winddown", "from the bedtime push (21:30) to 01:00 → wind down");
  ok(P(1290, { bed: "23:40" }) === "day" && P(1330, { bed: "23:40" }) === "winddown", "a planned 23:40 moves the switch to 22:10");
  ok(P(1340, { bed: "00:30", lead: 120 }) === "day" && P(1350, { bed: "00:30", lead: 120 }) === "winddown", "a bedtime after midnight (00:30, 120 min lead) → wind down from 22:30");
  ok(P(600, { wake: null }) === "recovery" && P(800, { wake: null }) === "day", "no sleep recorded yet: morning → recovery, afternoon → the day");
  ok(P(660, { wake: 600 }) === "recovery" && P(720, { wake: 600 }) === "day", "a late wake (10:00) keeps recovery until 12:00");
  const labels = ["recovery", "day", "winddown"].map((ph) => chipFor(ph, C)); ok(new Set(labels.map((l) => l.label)).size === 3 && labels.every((l) => l.label && l.sub && !bad(l)), "the chip's label changes with the phase: " + labels.map((l) => `${l.label} · ${l.sub}`).join(" | "));
  const H = ["recovery", "day", "winddown"].map((ph) => homeBrief(ph, C)); ok(H.every((B) => B.lead && B.move?.txt && B.later?.length && !bad({ lead: B.lead, why: B.why, rows: B.rows, later: B.later })) && new Set(H.map((B) => B.lead)).size === 3, "each phase opens its own coach: recovery, the day so far, wind down");
  ok(dayBrief(C).rows.some((r) => r.k === "strain") && dayBrief(C).rows.some((r) => r.k === "steps"), "the day so far: strain vs target and steps"); }
// v12.3: the ✦ button prompts the analysis only where it's asked for
ok(autoPrompt("act") && autoPrompt("log") && !autoPrompt("sleep") && !autoPrompt("training") && !autoPrompt("readiness") && !autoPrompt("bedtime") && !autoPrompt("m"), "auto-prompt on a workout; never on Sleep, Training, Readiness, Bedtime or a metric");
ok(autoPrompt("hs", { hsRefresh: "2026-11-15", hsSeen: "2026-11-08" }) && !autoPrompt("hs", { hsRefresh: "2026-11-15", hsSeen: "2026-11-15" }) && autoPrompt("healthspan", { hsRefresh: "2026-11-15", hsSeen: null }), "Longevity prompts on its first open after the weekly refresh only");
ok(autoPrompt("health", { health: "red" }) && autoPrompt("health", { health: "amber" }) && !autoPrompt("health", { health: "green" }) && !autoPrompt("week") && !autoPrompt("month"), "health monitor prompts only when a signal is off; the reports prompt through their own summary");

// v12.4 (Steven 23:50): less setup, no AI tropes in Ember's own text, "bed as soon as you can" once the time has passed
{ const all = [outlook(C), brief("morning", C), brief("bedtime", C), brief("workout", C), dayBrief(C), ...["sleep", "training", "longevity"].map((k) => pageBrief(k, C))];
  const txt = (X) => [X.lead, ...(X.why || []), ...(X.later || []).map((l) => l.txt), ...(X.consider || []), X.move?.txt || ""];
  const hits = all.flatMap((X) => txt(X).map((t) => [t, tropesIn(t)])).filter(([, h]) => h.length);
  ok(!hits.length && Object.values(KNOW).flatMap(Object.values).every((t) => !tropesIn(t).length), "Ember's own coach text passes the AI-trope check" + (hits.length ? ": " + JSON.stringify(hits.slice(0, 2)) : ""));
  const Bt = brief("bedtime", C); ok(Bt.why.length <= 2 && Bt.why.filter((w) => /^(Last night|Overnight):/.test(w)).length <= 1, "wind down: at most one short line on last night, two why lines in all");
  const w0 = outlook(C).why[0]; ok(/^Overnight: /.test(w0) && w0.length < 130, `last night's signals fold into one short line: "${w0}"`);
  ok(all.every((X) => (X.later || []).length <= 3) && Bt.later.length <= 2, "what it means next: at most 3 items (2 at wind down)");
  ok(bedPassed(23 * 60 + 5, "23:00") && bedPassed(30, "23:00") && !bedPassed(22 * 60 + 50, "23:00") && !bedPassed(8 * 60, "23:00") && bedPassed(40, "00:30") && !bedPassed(20, "00:30"), "bedPassed: 23:05 and 00:30 are past a 23:00 bedtime; 22:50 and 08:00 aren't; 00:30 plans work");
  const late = { ...C, plan: "23:00", nowMin: 23 * 60 + 20 };
  ok(chipFor("winddown", late).sub === "bed as soon as you can" && chipFor("winddown", { ...C, plan: "23:00", nowMin: 22 * 60 }).sub === "bed by 23:00", "chip: \"bed by 23:00\" before, \"bed as soon as you can\" after");
  ok(/as soon as you can/.test(brief("bedtime", late).move.txt) && !/by 23:00/.test(brief("bedtime", late).move.txt), "wind-down coach after 23:00: \"get to bed as soon as you can\""); }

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
// v17.0: the "worth testing" hedge is refused once, then cut out
{ const { HEDGE, dropHedges } = await import("../../src/coach.js");
  const t = "Padel last night cost you sleep. Whether that holds without padel is worth testing. Keep today easy.";
  ok(HEDGE.test(t) && dropHedges(t) === "Padel last night cost you sleep. Keep today easy." && !HEDGE.test("A test of your legs."), "hedge sentence cut (v17.0)"); }
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
