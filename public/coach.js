// The coach (v12.0, v3 round 3). Everything here is Ember's own code: it decides what to say, works out every number and
// writes the plain version. Nothing in this file calls AI. When AI is on, src/ai.js may only re-word a text that this file
// wrote, using only the numbers this file put in it (checked one by one), and anything it can't back goes out as written here.
// Steven's rule (19 Nov 20:04): nothing depends on AI; chat is the only AI-only part.
import { mean, sd, circMean, circSD, healthspan, weekEndIdx, levers, direction, HS_FACTORS, strainScale } from "./model.js";
import { behaviours } from "./patterns.js";

const ok = (x) => x != null && Number.isFinite(x);
const pad = (n) => String(n).padStart(2, "0");
export const clk = (m) => { if (!ok(m)) return "–"; const v = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`; };
export const dur = (min) => { if (!ok(min)) return "–"; const m = Math.round(Math.abs(min)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`; };
const r0 = (x) => (ok(x) ? String(Math.round(x)) : "–"), r1 = (x) => (ok(x) ? (Math.round(x * 10) / 10).toFixed(1) : "–");
const steps = (x) => (ok(x) ? Math.round(x).toLocaleString("en-GB") : "–");
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0] || "");
export const GP = "Ember is coaching, not medical advice. If you feel unwell, or a signal stays off for several days, speak to your GP.";
export const AVG_N = 30;

// v12.4: once tonight's bedtime has passed (until 6 h after), the coach says "as soon as you can", not "bed by 23:00".
// nowMin = minutes from local midnight (the app passes it as C.nowMin); bed = "HH:MM" (before noon = after midnight).
export function bedPassed(nowMin, bed) {
  const b = toM(bed); if (!ok(nowMin) || !ok(b)) return false;
  let bn = ((b % 1440) + 1440) % 1440; if (bn < 720) bn += 1440; const nowN = nowMin < 300 ? nowMin + 1440 : nowMin;
  return nowN >= bn && nowN < bn + 360;
}
const bedTo = (C, bed) => (bedPassed(C.nowMin, bed) ? "get to bed as soon as you can" : `be in bed by ${bed}`);

// ---------- your numbers vs your normal ----------
// d = the day the brief is for; the "normal" is the 30 days before it (illness/travel days left out, like every normal in Ember).
export function vsNormal(M, P, DEBT) {
  const n = M.days.length, d = M.today, y = M.days[n - 2], sl = d.total != null ? d : y;
  const prior = M.days.slice(Math.max(0, n - 1 - AVG_N), n - 1).filter((q) => !q.away);
  const avg = (f) => mean(prior.map(f));
  return { date: d.date, sleepDate: sl.date,
    ready: { v: d.ready?.score ?? null, avg: avg((q) => q.ready?.score) },
    hrv: { v: sl.hrv ?? null, avg: avg((q) => q.hrv), band: d.hrvBand || null },
    rhr: { v: d.rhr ?? y?.rhr ?? null, avg: avg((q) => q.rhr), band: d.rhrBand || null },
    sleep: { v: sl.total ?? null, need: sl.sleepNeedG || P.need, avg: avg((q) => q.total) },
    debt: { v: DEBT?.debt7 ?? null },
    strain: { v: d.strain ?? null, T: d.target || null },
    health: d.health || null, away: d.away || null };
}
const word = (s) => (s == null ? "no score yet" : s >= 67 ? "good" : s >= 34 ? "moderate" : "low");
// v12.3: the prose says what the state means; the numbers are in the table below it, once
// v17.0 (Steven 22 Nov 08:34): yellow (34–66) is about normal, not low; only red is low
const MEANING = { low: "Your body is still catching up on the last day or two, so make today an easy one.",
  ok: "An ordinary morning for you: recovered enough for your usual training.",
  good: "You've recovered well: this is the kind of day when hard training pays back most.",
  none: "Last night's data isn't in yet, so today's readiness isn't worked out." };
export const tone = (V) => (V.ready.v == null ? "none" : V.ready.v < 34 ? "low" : V.ready.v >= 67 ? "good" : "ok");
// One row per number: value, your normal and a plain good / ok / poor placing (the brief's table)
export function rows(V) {
  const out = [], cmp = (v, a, up, tol) => (!ok(v) || !ok(a) ? "" : Math.abs(v - a) <= tol ? "ok" : (v > a) === up ? "good" : "poor");
  if (ok(V.ready.v)) out.push({ k: "ready", l: "Readiness", v: V.ready.v + "%", ref: ok(V.ready.avg) ? `30-day avg ${r0(V.ready.avg)}%` : "", tone: cmp(V.ready.v, V.ready.avg, true, 5), go: "readiness" });
  if (ok(V.debt.v)) out.push({ k: "debt", l: "Sleep debt", v: dur(V.debt.v), ref: "aim under 30 min", tone: V.debt.v <= 30 ? "good" : V.debt.v <= 90 ? "ok" : "poor", go: "m/debt" });
  if (ok(V.hrv.v)) out.push({ k: "hrv", l: "HRV", v: r0(V.hrv.v) + " ms", ref: ok(V.hrv.avg) ? `30-day avg ${r0(V.hrv.avg)} ms` : "", tone: V.hrv.band ? (V.hrv.v < V.hrv.band[0] ? "poor" : V.hrv.v > V.hrv.band[1] ? "good" : "ok") : cmp(V.hrv.v, V.hrv.avg, true, 3), go: "m/hrv" });
  if (ok(V.rhr.v)) out.push({ k: "rhr", l: "Resting HR", v: r0(V.rhr.v) + " bpm", ref: ok(V.rhr.avg) ? `30-day avg ${r0(V.rhr.avg)} bpm` : "", tone: V.rhr.band ? (V.rhr.v > V.rhr.band[1] ? "poor" : V.rhr.v < V.rhr.band[0] ? "good" : "ok") : cmp(V.rhr.v, V.rhr.avg, false, 2), go: "m/rhr" });
  if (ok(V.sleep.v)) out.push({ k: "sleep", l: "Sleep last night", v: dur(V.sleep.v), ref: ok(V.sleep.need) ? `need ${dur(V.sleep.need)}` : "", tone: !ok(V.sleep.need) ? "" : V.sleep.v >= V.sleep.need ? "good" : V.sleep.v >= V.sleep.need - 45 ? "ok" : "poor", go: "night/" + V.sleepDate });
  return out;
}

// ---------- behaviours on a day, against the stored pattern findings ----------
// Which of the behaviours the pattern engine tests happened on day i (with the night after it, if there is one).
export function didOn(M, i, journal = {}, custom = []) {
  const days = M.days, B = behaviours(days.slice(Math.max(0, days.length - 181)), journal, custom), d = days[i], n = days[i + 1];
  const out = new Set(); if (!d) return out;
  for (const b of B) { try { if (b.f(d, n) === true) out.add(b.k); } catch {} }
  return out;
}
const TOPIC = (beh) => (beh.startsWith("j:") ? "habits" : beh === "latebed" || beh === "earlybed" ? "sleep timing" : beh.startsWith("steps") ? "movement" : "training");
// One day's behaviour as a natural phrase: "Yesterday was a high-strain day (12.3+)." / "Today is a rest day."
const PHRASE = { rest: "a rest day", evening: "an evening training day", morning: "a morning training day", hard: "a hard session day (10+ min in zones 4–5)",
  long: "a long-session day (90+ min)", steps12k: "a very active day (12,000+ steps)", steps5k: "a low-movement day (under 5,000 steps)", latebed: "a late night (asleep after midnight)",
  earlybed: "an early night (asleep before 22:30)", "cat:padel": "a padel day", "cat:strength": "a strength day", "cat:run": "a run day", "cat:ride": "a ride day", "cat:walk": "a day with a 30+ min walk" };
// "Alcohol evenings" → "an alcohol evening"; "Days with pain" → "a day with pain"; "Late TV/gaming nights" → "a late TV/gaming night"
export function singular(label) {
  let t = label.replace(/ \((?![\d.]+\+\)).*\)$/, "").trim(), m;
  if ((m = t.match(/^(Days|Evenings|Nights) (.+)$/))) t = m[1].slice(0, -1).toLowerCase() + " " + m[2];
  else if ((m = t.match(/^(.+) (days|evenings|nights)$/i))) t = (/^[A-Z]{2}/.test(m[1]) ? m[1] : lc(m[1])) + " " + m[2].slice(0, -1).toLowerCase();
  else t = lc(t);
  return (/^[aeiou]/i.test(t) ? "an " : "a ") + t;
}
export function daySentence(f, when, past) {
  const p = f.beh === "strain" ? `a high-strain day${(f.label.match(/\(([\d.]+\+)\)/) || [])[1] ? ` (${f.label.match(/\(([\d.]+\+)\)/)[1]})` : ""}` : PHRASE[f.beh] || singular(f.label);
  return `${when} ${past ? "was" : "is"} ${p}.`;
}
const effectOf = (f) => f.text.split("→")[1].trim().replace(/ \(.*\)$/, "");

// Plain physiology for each kind of behaviour: general, research-backed wording (no figures). The AI may expand it.
export const RESEARCH = {
  strain: "Hard days keep the fight-or-flight side of your nervous system switched on for hours afterwards, so HRV tends to dip and resting HR to rise that night while the body repairs. That's the normal cost of training; the easier days around it are where you recover.",
  hard: "Time in zones 4–5 is the most taxing kind of training, and recovering from it often takes more than one night.",
  long: "Long sessions use up stored carbohydrate and add fatigue that a single night doesn't always clear.",
  evening: "Hard exercise in the few hours before bed keeps heart rate and core temperature up, which can delay deep sleep.",
  morning: "Morning training leaves the whole day to settle before bed, which tends to protect that night's sleep.",
  rest: "Easy days let the nervous system settle: HRV usually rebounds and resting HR falls after them.",
  latebed: "Going to sleep late shortens the night from the end, and the end of the night is where most REM sleep happens, so it's the part you lose.",
  earlybed: "An earlier night gives more room for the REM-rich last part of sleep.",
  steps12k: "Very active days add load even without a workout; on top of training they can tip recovery down.",
  steps5k: "Days with little movement build less sleep pressure, which can make sleep lighter.",
  "cat:padel": "Padel mixes sprints and stops, so it's harder on the heart than it feels, and games often finish late.",
  "cat:strength": "Lifting loads muscles more than the heart, so its cost shows up differently from cardio, often in soreness and next-day HRV rather than that night.",
  "cat:run": "Running is high-impact and usually hard on the heart, so recovery costs show the next morning.",
  "j:alcohol": "Alcohol helps you fall asleep but raises overnight heart rate and suppresses REM sleep, mostly in the second half of the night; HRV is usually lower.",
  "j:alcohol3": "Three or more units make the alcohol effect bigger: heart rate stays up for longer into the night.",
  "j:caffeine": "Caffeine takes around five hours to halve in the body, so an afternoon coffee can still be blocking sleep pressure at bedtime.",
  "j:meal": "A big meal close to bed keeps digestion and heart rate up during the first hours of sleep.",
  "j:stress": "Stress keeps the fight-or-flight system on, which shows as lower HRV and lighter sleep.",
  "j:screens": "Screens in bed keep the brain engaged and push sleep later, more through what you're doing than the light itself.",
  "j:travel": "Travel days disrupt routine and often sleep timing, which shows in HRV and sleep for a night or two.",
  "j:ill": "Illness raises resting HR and lowers HRV as the immune system works; rest is the training.",
};
export const researchFor = (beh) => RESEARCH[beh] || (beh.startsWith("j:") ? "Ember only sees this through your journal, so it's your logging that makes this pattern visible." : "This is a pattern in your own data; the journal helps tell it apart from things that happen on the same days.");
// A finding in plain words (code-written; the same numbers the Patterns page shows)
export function plainFinding(f) {
  const u = f.unit === "min" ? (v) => dur(v) : f.unit ? (v) => `${r1(v)} ${f.unit}` : (v) => r0(v);
  const lbl = f.label.replace(/ \((your top quarter)\)/, "");
  return `${lbl}: ${f.text.split("→")[1]?.trim().replace(/ \(.*\)$/, "") || ""}. On those days it averaged ${u(f.yes)}, against ${u(f.no)} on other days (${f.nYes} days vs ${f.nNo}).`;
}

// ---------- rotation (Steven: "not the same handful of insights") ----------
// seen: { findingId: { at: "YYYY-MM-DD", d } } kept on the phone. New or changed findings first; one shown in the last 7 days
// waits unless its effect has moved materially (|Δd| ≥ 0.3); topics are spread (one per topic before doubling up).
export const ROTATE_DAYS = 7, MOVED_D = 0.3;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export function rotate(findings, seen = {}, today, n = 3) {
  const scored = (findings || []).map((f) => {
    const s = seen[f.id], moved = s && ok(s.d) && Math.abs(Math.abs(f.d) - Math.abs(s.d)) >= MOVED_D, recent = s && daysBetween(s.at, today) < ROTATE_DAYS;
    const why = !s ? (f.emerging ? "new" : "not shown before") : moved ? "changed" : recent ? null : "worth a reminder";
    return { f, why, recent: !!recent && !moved, rank: (f.score || 0) + (f.emerging ? 1 : 0) + (!s ? 0.8 : moved ? 0.6 : 0) - (s ? Math.max(0, 30 - daysBetween(s.at, today)) / 100 : 0), topic: TOPIC(f.beh || "") };
  }).filter((x) => !x.recent).sort((a, b) => b.rank - a.rank);
  const out = [], topics = new Set();
  for (const x of scored) if (out.length < n && !topics.has(x.topic)) { out.push(x); topics.add(x.topic); }
  for (const x of scored) if (out.length < n && !out.includes(x)) out.push(x);
  return out;
}
export const markSeen = (seen, picked, today) => { for (const x of picked) seen[x.f.id] = { at: today, d: x.f.d }; return seen; };

// ---------- wider knowledge (v12.3, Steven 23:18: "pull in wider knowledge … what X will mean later, or to consider") ----------
// A small hand-written set, so the code-only coach (no AI) also says what a state means later and what to consider.
// General figures here are attributed to the research they come from; Steven's own numbers stay in the table.
export const KNOW = {
  hrvLow: { tomorrow: "A dipped HRV usually comes back within 24–48 hours of easier load and a full night. If it's still low in two mornings, back off for longer.",
    consider: "In HRV-guided training studies (Kiviniemi 2007 and later trials), people who went hard only on normal-HRV days improved fitness at least as much as those on a fixed plan, with fewer bad days." },
  rhrHigh: { tomorrow: "A resting HR a few beats above normal is one of the earliest signs of unfinished recovery, heat, alcohol or a bug coming on, often a day before you feel it.",
    consider: "If it stays raised for two or three mornings alongside a low HRV, keep training light and think about illness mode, so those days don't skew your normals." },
  short: { tonight: "After a short night the same effort feels harder and appetite runs higher. Sleep research puts most adults' need at 7–9 hours; yours is set from your own data.",
    consider: "Sleep-restriction studies show one long night doesn't repay several short ones; two or three regular nights do. An earlier bedtime works better than a lie-in." },
  debt: { week: "Debt carried through the week shows up as flatter HRV and lower readiness by the weekend. Going to bed 20–30 minutes earlier each night clears it." },
  low: { today: "Fitness is built while you recover. A hard session today adds load your body can't absorb yet, and one bad day can turn into three.",
    tomorrow: "An easy day today usually means a better score tomorrow. Recovery tends to bounce back within a night or two once load drops." },
  good: { today: "Good recovery is the window where hard training pays back most. It doesn't keep: an unused green day followed by a short night is back to amber.",
    tonight: "To bank today's session, protect tonight's sleep: most of the repair after hard training happens in deep sleep early in the night." },
  steady: { today: "Enough in reserve for normal training. Finishing inside the window keeps tomorrow open." },
  strainHi: { tonight: "Big days raise sleep need. Going to bed 20–30 minutes earlier gives the body the extra repair time.",
    consider: "Refuel with protein and carbohydrate the same day: sports-nutrition guidance (ISSN, ACSM) puts recovery fuel ahead of exact timing, and a hard day without it shows up as a flatter next morning." },
  strainLo: { today: "A light day builds less sleep pressure. A 20–30 minute walk later in the day adds a little strain and helps you fall asleep, without costing tomorrow's recovery.",
    week: "One light day is recovery; four or five in a row is detraining, and fitness markers like VO₂ max start to slip after about two weeks of much lower load." },
  inWin: { tomorrow: "Finishing inside the window is what keeps tomorrow's readiness steady: on your data it's the days past the window that cost the next morning." },
  evening: { tonight: "Evening exercise rarely hurts sleep if it ends an hour before bed (Stutz 2019 meta-analysis). Hard efforts closer to bed can delay sleep and cut deep sleep.",
    consider: "A cool shower and dim light after a late session help you cool down for sleep." },
  winddown: { tonight: "Dim the lights and keep the room cool for the last hour (16–19 °C is the usual advice). Both help the drop in core temperature that starts sleep.",
    consider: "Regular timing matters as much as length. In UK Biobank data (Windred 2024), sleep regularity predicted mortality risk better than sleep duration." },
  ramp: { week: "Load that rises faster than you're used to builds fitness, but team-sport studies (Gabbett 2016) link weeks well above your usual, around 1.5× and higher, with more injuries. Hold it here for now." },
  lightWk: { week: "A light week is a good reset; more than one or two in a row and the fitness built before it starts to fade." },
  z45: { week: "VO₂ max responds best to hard intervals: most training studies use one or two sessions a week of 3–5 minute efforts in zones 4–5." },
};
const KN = (k, f) => KNOW[k]?.[f] || null;
// Ember's own patterns, used to extrapolate: "you did X today; on your data X → next morning's readiness N lower"
function patternAhead(C, i, when) {
  const { M, PAT } = C, did = didOn(M, i, C.journal, C.custom), out = [];
  for (const f of [...(PAT?.negative || []), ...(PAT?.positive || [])]) if (did.has(f.beh) && out.length < 2) {
    const eff = effectOf(f), nextAm = /next morning/.test(eff);
    out.push({ when: nextAm ? "Tomorrow" : "Tonight", txt: `${daySentence(f, when, when !== "Today").replace(/\.$/, "")}, and on your own data that goes with ${eff}. ${f.good ? "Worth repeating." : nextAm ? "Expect tomorrow's score to dip and plan the easier session for then." : "Give tonight's sleep a little extra room."}` });
  }
  return out;
}
// What the state means later (tonight / tomorrow / this week) and what to consider, from the knowledge set and his patterns.
export function ahead(C, V, phase) {
  const { M } = C, n = M.days.length, d = M.today, T = d.target, t = tone(V), later = [], consider = [], add = (when, txt) => { if (txt && !later.some((x) => x.txt === txt)) later.push({ when, txt }); };
  const hrvLow = V.hrv.band && ok(V.hrv.v) && V.hrv.v < V.hrv.band[0], rhrHi = V.rhr.band && ok(V.rhr.v) && V.rhr.v > V.rhr.band[1];
  const short = ok(V.sleep.v) && ok(V.sleep.need) && V.sleep.v < V.sleep.need - 45, debt = ok(V.debt.v) && V.debt.v >= 90;
  const sHi = T && !T.paused && ok(d.strain) && d.strain > T.hi, sIn = T && !T.paused && ok(d.strain) && d.strain >= T.lo && !sHi, sLo = T && !T.paused && ok(d.strain) && d.strain < T.lo;
  const ry = T?.ratioY, wk = M.days.slice(Math.max(0, n - 7)), z45 = wk.flatMap((q) => q.acts || []).reduce((s, a) => s + (a.z45 || 0), 0), late = (d.acts || []).some((a) => a.start >= 19 * 60);
  if (phase === "recovery") {
    add("Today", KN(t === "low" ? "low" : t === "good" ? "good" : "steady", "today"));
    for (const x of patternAhead(C, n - 2, "Yesterday")) if (x.when === "Tomorrow") add("Today", x.txt.replace("Expect tomorrow's score to dip and plan the easier session for then.", "That's part of this morning's picture."));
    if (short) add("Tonight", KN("short", "tonight")); else if (t === "good") add("Tonight", KN("good", "tonight"));
    if (hrvLow) add("Tomorrow", KN("hrvLow", "tomorrow")); else if (rhrHi) add("Tomorrow", KN("rhrHigh", "tomorrow")); else if (t === "low") add("Tomorrow", KN("low", "tomorrow"));
    if (debt) add("This week", KN("debt", "week"));
    consider.push(hrvLow ? KN("hrvLow", "consider") : rhrHi ? KN("rhrHigh", "consider") : short || debt ? KN("short", "consider") : KN("winddown", "consider"));
  } else if (phase === "day") {
    add("Today", sLo ? KN("strainLo", "today") : sHi ? null : KN(t === "low" ? "low" : t === "good" ? "good" : "steady", "today"));
    for (const x of patternAhead(C, n - 1, "Today")) add(x.when, x.txt);
    if (sHi || late) add("Tonight", late ? KN("evening", "tonight") : KN("strainHi", "tonight"));
    if (sIn) add("Tomorrow", KN("inWin", "tomorrow"));
    if (ok(ry) && ry > 1.3) add("This week", KN("ramp", "week")); else if (sLo && ok(ry) && ry < 0.8) add("This week", KN("strainLo", "week"));
    consider.push(sHi ? KN("strainHi", "consider") : late ? KN("evening", "consider") : z45 < 10 ? KN("z45", "week") : KN("winddown", "consider"));
  } else { // winddown (bedtime)
    add("Tonight", late ? KN("evening", "tonight") : sHi ? KN("strainHi", "tonight") : KN("winddown", "tonight")); // one Tonight line (v12.4)
    for (const x of patternAhead(C, n - 1, "Today")) if (x.when !== "Tonight") add(x.when, x.txt);
    if (t === "low" || debt) add("Tomorrow", KN("low", "tomorrow"));
    if (debt) add("This week", KN("debt", "week"));
    consider.push(late ? KN("evening", "consider") : short || debt ? KN("short", "consider") : KN("winddown", "consider"));
  }
  return { later: later.slice(0, phase === "winddown" ? 2 : 3), consider: consider.filter(Boolean).slice(0, 1) };
}

// ---------- why: the likely reasons, in plain words ----------
// v12.3: the numbers are in the table once; these lines say what they mean instead of repeating them.
function whyLines(C, V, { evening = false } = {}) {
  const { M, PAT } = C, n = M.days.length, out = [];
  // v12.4 (Steven 23:50: "a lot of setup"): last night's signals in ONE short line, then what matters
  const sig = [V.hrv.band && ok(V.hrv.v) && V.hrv.v < V.hrv.band[0] ? "HRV low" : null, V.rhr.band && ok(V.rhr.v) && V.rhr.v > V.rhr.band[1] ? "resting HR up" : null,
    ok(V.sleep.v) && ok(V.sleep.need) && V.sleep.v < V.sleep.need - 45 ? "a short night" : null, ok(V.debt.v) && V.debt.v >= 90 ? "sleep debt building" : null, V.health && (V.health.level === "red" || V.health.level === "amber") ? `${V.health.off} health-monitor signal${V.health.off > 1 ? "s" : ""} off` : null].filter(Boolean);
  if (sig.length) out.push(`${evening ? "Last night" : "Overnight"}: ${list(sig)}. ${sig.length >= 2 ? "Your body is still in recovery mode." : sig[0] === "HRV low" ? "Your nervous system hasn't settled yet." : sig[0] === "resting HR up" ? "Usually hard training, alcohol, stress, heat or a bug coming on." : sig[0] === "a short night" ? "Short nights cut REM most, since it builds towards morning." : "Readiness counts it, so the ceiling is lower even after a decent night."}`);
  // the behaviours that your own patterns say cost you (or help)
  const yi = evening ? n - 1 : n - 2, did = didOn(M, yi, C.journal, C.custom), when = evening ? "Today" : "Yesterday";
  for (const f of [...(PAT?.negative || []), ...(PAT?.positive || [])]) if (did.has(f.beh) && out.length < 2) out.push(`${daySentence(f, when, !evening)} On your data that goes with ${effectOf(f)}.`);
  // the week's strain against its targets
  const wk = M.days.slice(Math.max(0, n - 8), n - 1).filter((q) => q.target && !q.target.paused && ok(q.strain));
  const under = wk.filter((q) => q.strain < q.target.lo).length, over = wk.filter((q) => q.strain > q.target.hi).length;
  if (!evening && wk.length >= 5 && under >= 4) out.push(`${under} of the last ${wk.length} days finished under their strain target. Light days build less sleep pressure.`);
  else if (!evening && wk.length >= 5 && over >= 4) out.push(`${over} of the last ${wk.length} days went over their strain target: load is stacking up faster than you recover.`);
  if (!out.length) out.push(V.ready.v != null && V.ready.v >= 67 ? "Nothing in last night's data or yesterday stands out." : "Nothing clear stands out: last night was close to your normal.");
  return out.slice(0, evening ? 2 : 3);
}

// ---------- the Daily Outlook (Today → coach) ----------
export function outlook(C) {
  const { M, P, DEBT } = C, V = vsNormal(M, P, DEBT), T = M.today.target, t = tone(V);
  const tgt = !T ? "" : T.paused ? `Today's target is paused (${T.paused === "ill" ? "illness" : "travel"} mode): move as you feel.` : "";
  const lead = [MEANING[t], tgt].filter(Boolean).join(" ");
  const bed = C.plan || clk(P.bedtime);
  const move = !T || T.paused ? { txt: `Keep today easy and ${bedTo(C, bed)}.`, go: "bedtime" }
    : t === "low" ? { txt: `Keep it light: stay under ${r1(T.hi)} strain and ${bedTo(C, bed)}.`, go: "target" }
    : t === "good" ? { txt: `A good day to train: aim for ${r1(T.lo)}–${r1(T.hi)} strain.`, go: "target" }
    : { txt: `Train to the middle of the window (about ${r1(T.point)}), not past ${r1(T.hi)}.`, go: "target" };
  const head = t === "low" ? "Recovery first today" : t === "good" ? "Ready to push today" : t === "ok" ? "A steady day" : "Waiting on last night's data";
  const look = rotate(C.PAT?.findings || [], C.seen || {}, M.today.date, 3).map((x) => ({ id: x.f.id, good: x.f.good, why: x.why, text: plainFinding(x.f), research: researchFor(x.f.beh), topic: x.topic, x }));
  const rs = rows(V); if (T && !T.paused) rs.push({ k: "target", l: "Strain target", v: `${r1(T.lo)}–${r1(T.hi)}`, ref: ["Recover", "Maintain", "Build"][T.step], tone: "", go: "target" });
  return { kind: "outlook", head, lead, rows: rs, why: whyLines(C, V), ...ahead(C, V, "recovery"), move, look, gp: V.health?.level === "red" ? GP : "", V,
    question: t === "low" ? "Anything behind it the data can't see: a late night, a drink, stress at work?" : "What's the plan for training today?" };
}

// ---------- push → its own brief (WHOOP reference, 19 Nov 21:40) ----------
// kind: morning | workout (arg = activity id) | bedtime. Each has: lead, numbers vs normal, likely why, ONE move, a question back.
export function brief(kind, C, arg) {
  const { M, P, DEBT } = C, V = vsNormal(M, P, DEBT), t = tone(V), T = M.today.target, bed = C.plan || clk(P.bedtime), wake = clk(P.wakeTarget);
  const card = { bed, wake, planned: !!C.plan, need: dur(P.need), txt: C.plan ? "Your plan for tonight." : `Getting to bed by this time gives you about ${dur(P.need)} of sleep before ${wake}.` };
  if (kind === "workout") {
    const a = M.acts.find((q) => String(q.id) === String(arg)) || (arg ? null : M.acts[M.acts.length - 1]);
    if (!a) return { kind, title: "After your session", lead: "This session isn't in Ember's data yet. It shows once Garmin has it.", rows: [], why: [], move: null, card, missing: true };
    const same = M.acts.filter((q) => q.cat === a.cat && q.id !== a.id && q.date < a.date).slice(-5), avg = (k) => mean(same.map((q) => q[k]));
    const d = M.byDate[a.date] || M.today, Td = d.target, nm = a.name || a.cat.charAt(0).toUpperCase() + a.cat.slice(1);
    const r = [
      { k: "strain", l: "Session strain", v: r1(a.wStrain), ref: same.length ? `your last ${same.length}: ${r1(avg("wStrain"))}` : "", tone: "" },
      { k: "dur", l: "Duration", v: dur(a.dur), ref: same.length ? `usual ${dur(avg("dur"))}` : "", tone: "" },
      ok(a.avgHR) ? { k: "hr", l: "Average HR", v: r0(a.avgHR) + " bpm", ref: same.length && ok(avg("avgHR")) ? `usual ${r0(avg("avgHR"))} bpm` : "", tone: "" } : null,
      ok(a.z45) ? { k: "z45", l: "Zones 4–5", v: dur(a.z45), ref: same.length && ok(avg("z45")) ? `usual ${dur(avg("z45"))}` : "", tone: "" } : null,
      a.lift ? { k: "hard", l: "Hard sets", v: r1(a.lift.hard), ref: "", tone: "" } : null,
      Td && ok(d.strain) ? { k: "day", l: "Day strain so far", v: r1(d.strain), ref: Td.paused ? "target paused" : `target ${r1(Td.lo)}–${r1(Td.hi)}`, tone: Td.paused ? "" : d.strain > Td.hi ? "poor" : d.strain >= Td.lo ? "good" : "ok" } : null,
    ].filter(Boolean);
    const why = [], bigger = same.length >= 3 && ok(a.wStrain) && a.wStrain > avg("wStrain") * 1.15, lighter = same.length >= 3 && ok(a.wStrain) && a.wStrain < avg("wStrain") * 0.85;
    if (bigger) why.push(`Harder than your usual ${lc(nm)}.${ok(a.z45) && ok(avg("z45")) && a.z45 > avg("z45") ? " More of it was in zones 4–5, the most taxing kind of effort, so it costs more recovery than the strain number alone suggests." : " Expect it to show in tonight's HRV and tomorrow's readiness."}`);
    else if (lighter) why.push(`Lighter than your usual ${lc(nm)}: a maintenance session, which is how most of a week should feel.`);
    else if (same.length >= 3) why.push(`About your usual for ${lc(nm)}: a known cost your recovery is used to absorbing.`);
    const pk = [...(C.PAT?.negative || []), ...(C.PAT?.positive || [])], did = didOn(M, M.days.indexOf(d), C.journal, C.custom);
    for (const f of pk) if (did.has(f.beh) && why.length < 3) why.push(`${daySentence(f, "Today", false).replace(/ is /, " is now ")} On your data that goes with ${effectOf(f)}. ${researchFor(f.beh)}`);
    const late = a.start >= 19 * 60;
    if (late) why.push(RESEARCH.evening);
    const move = late ? { txt: `Wind down now and ${bedTo(C, bed)}: an evening session needs the sleep.`, go: "bedtime" }
      : Td && !Td.paused && ok(d.strain) && d.strain >= Td.lo ? { txt: d.strain > Td.hi ? `You're past today's window (${r1(Td.hi)}). Keep the rest of the day easy and refuel.` : `You're in today's window. Keep the rest of the day easy so it stays there.`, go: "target" }
      : Td && !Td.paused && ok(d.strain) ? { txt: `${r1(Td.lo - d.strain)} strain left to reach today's window: a walk would cover it.`, go: "target" } : { txt: "Refuel and keep the rest of today easy.", go: "act/" + a.id };
    const later = [], consider = [], dHi = Td && !Td.paused && ok(d.strain) && d.strain > Td.hi;
    if (late) later.push({ when: "Tonight", txt: KNOW.evening.tonight }); else if (bigger || dHi) later.push({ when: "Tonight", txt: KNOW.strainHi.tonight });
    for (const x of patternAhead(C, M.days.indexOf(d), "Today")) if (!later.some((y) => y.txt === x.txt)) later.push(x);
    if (!later.some((x) => x.when === "Tomorrow")) later.push({ when: "Tomorrow", txt: bigger || dHi ? "Expect a lower HRV and readiness tomorrow morning. That's the normal cost of a big day, so make tomorrow the easier one." : KNOW.inWin.tomorrow });
    consider.push(late ? KNOW.evening.consider : bigger || dHi ? KNOW.strainHi.consider : a.lift ? "For strength, the stimulus is in the hard sets close to failure; heart-rate strain under-reads lifting, so log your sets for a fair picture." : KNOW.z45.week);
    const lead = `${nm}, ${dur(a.dur)}: ${bigger ? "a harder session than your usual" : lighter ? "a lighter session than your usual" : same.length >= 3 ? "about your usual" : "logged"}${dHi ? ", and it takes your day past its window" : ""}.`;
    return { kind, title: "After your session", sub: nm, act: a, lead, rows: r, why, later: later.slice(0, 3), consider, move, card: late ? card : null, question: a.lift ? "How did the lifts feel: anything that felt heavier than usual?" : "How hard did that feel, 1 to 10?" };
  }
  const why = whyLines(C, V, { evening: kind === "bedtime" }), rws = rows(V);
  if (kind === "bedtime") {
    const lead = V.ready.v == null ? `Bed by ${bed} tonight.` : t === "low" ? "Today was a low-recovery day: tonight's sleep is the most useful thing you can do for tomorrow." : t === "good" ? "You recovered well today: a regular night is what keeps it there." : ok(V.debt.v) && V.debt.v >= 90 ? "A middling day with sleep debt behind it: tonight is a chance to take some of it back." : "A steady day: a regular night keeps tomorrow open.";
    if (ok(M.today.strain) && T && !T.paused) rws.push({ k: "strain", l: "Strain today", v: r1(M.today.strain), ref: `target ${r1(T.lo)}–${r1(T.hi)}`, tone: M.today.strain > T.hi ? "poor" : M.today.strain >= T.lo ? "good" : "ok" });
    return { kind, title: "Tonight", lead, rows: rws, why, ...ahead(C, V, "winddown"), move: { txt: bedPassed(C.nowMin, bed) ? `It's past ${bed}, so get to bed as soon as you can.` : `Be in bed by ${bed}.${C.plan ? " That's your plan." : ` That gives you about ${dur(P.need)} of sleep before ${wake}.`}`, go: "bedtime" }, card, gp: V.health?.level === "red" ? GP : "",
      question: why.some((w) => /under their strain target/.test(w)) ? "What kept your days light this week: travel, work, or a planned easy stretch?" : "Anything tonight that might get in the way of that bedtime?" };
  }
  // morning
  const O = outlook(C);
  if (C.hrvPlan) O.later = [{ when: "Your plan", txt: C.hrvPlan }, ...(O.later || [])].slice(0, 3); // v15.1 HRV check (code-gated, no miss language)
  return { kind: "morning", title: "This morning", lead: V.ready.v == null ? "Last night's sleep is in; readiness is still being worked out." : "This morning, " + lc(MEANING[t]), rows: O.rows, why, later: O.later, consider: O.consider, move: O.move, card: null, gp: O.gp, question: O.question };
}

// ---------- each page's own coaching (v12.1, Steven 22:43: "Every page gives the same information") ----------
// The coach opened from a page leads with that page's brief: its numbers vs normal, the likely why, one move and its own
// patterns. The Daily outlook belongs to Today. Returns null for pages with nothing of their own (journal, settings…).
export const PAGE_KIND = { sleep: "sleep", night: "sleep", consistency: "sleep", bedtime: "bedtime", training: "training", target: "training", load: "training", day: "training", muscles: "training", muscle: "training",
  act: "workout", log: "workout", healthspan: "longevity", hs: "longevity", factor: "longevity", readiness: "readiness", health: "readiness", "": "today", d: "today" };
const METRIC_KIND = { hrv: "readiness", rhr: "readiness", sHR: "readiness", resp: "readiness", sStress: "readiness", sleep: "sleep", debt: "sleep", sri: "sleep", deep: "sleep", rem: "sleep", strain: "training", steps: "training", bb: "readiness" };
export const pageKind = (r, arg) => (r === "m" ? METRIC_KIND[arg] || null : PAGE_KIND[r] ?? null);
const SLEEP_OUT = ["score", "sleep", "deep", "rem", "awake", "hrv"];
const relM = (m) => (m > 720 ? m - 1440 : m);
const pick = (C, pred, n = 2) => rotate((C.PAT?.findings || []).filter(pred), C.seen || {}, C.M.today.date, n).map((x) => ({ id: x.f.id, good: x.f.good, why: x.why, text: plainFinding(x.f), research: researchFor(x.f.beh), topic: x.topic, x }));
export function pageBrief(kind, C, arg) {
  const { M, P, DEBT } = C, n = M.days.length, V = vsNormal(M, P, DEBT), bed = C.plan || clk(P.bedtime);
  if (kind === "workout") { const B = brief("workout", C, arg); return { ...B, line: B.missing ? "This session isn't in yet" : B.move?.txt || B.lead, look: pick(C, (f) => !f.beh.startsWith("j:") && f.beh !== "latebed" && f.beh !== "earlybed") }; }
  if (kind === "bedtime") { const B = brief("bedtime", C); return { ...B, title: "Tonight's bedtime", line: `Bed by ${bed}: here's why`, look: pick(C, (f) => SLEEP_OUT.includes(f.out) || f.beh === "latebed" || f.beh === "earlybed" || f.beh.startsWith("j:")) }; }
  if (kind === "readiness") { const B = brief("morning", C); return { ...B, title: "Your recovery", line: V.ready.v == null ? "Recovery: waiting for last night" : `Readiness ${V.ready.v}%: the why and today's move`, look: pick(C, (f) => f.out === "ready" || f.out === "hrv" || f.out === "rhr") }; }
  if (kind === "sleep") {
    const sl = M.days.find((q) => q.date === V.sleepDate) || M.today, i = M.days.indexOf(sl), prior = M.days.slice(Math.max(0, i - 30), i).filter((q) => !q.away);
    const avg = (k) => mean(prior.map((q) => q[k])), on = prior.map((q) => q.onset).filter(ok), onAvg = on.length >= 7 ? relM(circMean(on)) : null, sri = M.today.sri, sriAvg = mean(prior.map((q) => q.sri));
    const cmp = (v, a, up, tol) => (!ok(v) || !ok(a) ? "" : Math.abs(v - a) <= tol ? "ok" : (v > a) === up ? "good" : "poor");
    const rows = [
      ok(sl.total) ? { k: "sleep", l: "Asleep", v: dur(sl.total), ref: ok(V.sleep.need) ? `need ${dur(V.sleep.need)}` : "", tone: !ok(V.sleep.need) ? "" : sl.total >= V.sleep.need ? "good" : sl.total >= V.sleep.need - 45 ? "ok" : "poor", go: "night/" + sl.date } : null,
      ok(sl.deep) ? { k: "deep", l: "Deep", v: dur(sl.deep), ref: ok(avg("deep")) ? `30-day avg ${dur(avg("deep"))}` : "", tone: cmp(sl.deep, avg("deep"), true, 10), go: "m/deep" } : null,
      ok(sl.rem) ? { k: "rem", l: "REM", v: dur(sl.rem), ref: ok(avg("rem")) ? `30-day avg ${dur(avg("rem"))}` : "", tone: cmp(sl.rem, avg("rem"), true, 10), go: "m/rem" } : null,
      ok(sl.awake) ? { k: "awake", l: "Awake in the night", v: dur(sl.awake), ref: ok(avg("awake")) ? `30-day avg ${dur(avg("awake"))}` : "", tone: cmp(sl.awake, avg("awake"), false, 10), go: "night/" + sl.date } : null,
      ok(sl.onset) ? { k: "onset", l: "Asleep at", v: clk(sl.onset), ref: ok(onAvg) ? `usually ${clk(onAvg)}` : "", tone: ok(onAvg) ? (Math.abs(relM(sl.onset) - onAvg) <= 30 ? "good" : "ok") : "", go: "consistency" } : null,
      ok(sri) ? { k: "sri", l: "Regularity (SRI)", v: r0(sri), ref: ok(sriAvg) ? `30-day avg ${r0(sriAvg)}` : "", tone: sri >= 80 ? "good" : sri >= 70 ? "ok" : "poor", go: "consistency" } : null,
      ok(V.debt.v) ? { k: "debt", l: "Sleep debt", v: dur(V.debt.v), ref: "aim under 30 min", tone: V.debt.v <= 30 ? "good" : V.debt.v <= 90 ? "ok" : "poor", go: "m/debt" } : null,
    ].filter(Boolean);
    const why = [];
    if (ok(sl.onset) && ok(onAvg) && relM(sl.onset) - onAvg >= 30) why.push(`You fell asleep at ${clk(sl.onset)}, later than your usual ${clk(onAvg)}. With the same wake time that comes off the end of the night, where most REM is.`);
    if (ok(sl.total) && ok(V.sleep.need) && sl.total < V.sleep.need - 30) why.push(`${dur(sl.total)} asleep against a need of ${dur(V.sleep.need)}.`);
    if (ok(sl.deep) && ok(avg("deep")) && sl.deep < avg("deep") - 15) why.push(`Deep sleep was ${dur(sl.deep)} against your usual ${dur(avg("deep"))}. Deep sleep comes early in the night; alcohol, a late meal or a hard late session tend to cut it.`);
    if (ok(sl.rem) && ok(avg("rem")) && sl.rem < avg("rem") - 15) why.push(`REM was ${dur(sl.rem)} against your usual ${dur(avg("rem"))}. REM builds towards the morning, so a late night or an early alarm costs it most.`);
    if (ok(sl.awake) && ok(avg("awake")) && sl.awake > avg("awake") + 15) why.push(`You were awake ${dur(sl.awake)} in the night, more than your usual ${dur(avg("awake"))}.`);
    const did = didOn(M, i - 1, C.journal, C.custom);
    for (const f of [...(C.PAT?.negative || []), ...(C.PAT?.positive || [])]) if (did.has(f.beh) && SLEEP_OUT.includes(f.out) && why.length < 5) why.push(`${daySentence(f, "The day before", true)} On your data that goes with ${effectOf(f)}. ${researchFor(f.beh)}`);
    if (ok(V.debt.v) && V.debt.v >= 60) why.push(`Sleep debt is ${dur(V.debt.v)} over the last 7 nights; tonight's suggested bedtime already takes part of it back.`);
    if (!why.length) why.push("Last night was close to your normal on length, stages and timing.");
    const shortN = ok(sl.total) && ok(V.sleep.need) && sl.total < V.sleep.need - 30, lateN = ok(sl.onset) && ok(onAvg) && relM(sl.onset) - onAvg >= 30;
    const lead = !ok(sl.total) ? "Last night's sleep isn't in yet." : shortN && lateN ? "A short night, cut from the start by a late bedtime: the REM-rich end of the night is what you lost." : shortN ? "A short night: enough to function, not enough to fully recover from a hard day." : lateN ? "Enough sleep, but later than your usual, which nudges your body clock and tonight's sleepiness later too." : "A normal night for you on length and timing: the base your recovery is built on.";
    const later = [{ when: "Tonight", txt: shortN || (ok(V.debt.v) && V.debt.v >= 60) ? KNOW.short.tonight : KNOW.winddown.tonight }]; if (ok(V.debt.v) && V.debt.v >= 90) later.push({ when: "This week", txt: KNOW.debt.week });
    return { kind, title: "Your sleep", line: ok(V.debt.v) && V.debt.v >= 60 ? `Sleep debt ${dur(V.debt.v)}: bed by ${bed} tonight` : `Last night ${dur(sl.total)}: what stood out`, lead, rows, why, later, consider: [shortN || (ok(V.debt.v) && V.debt.v >= 90) ? KNOW.short.consider : KNOW.winddown.consider],
      move: { txt: bedPassed(C.nowMin, bed) ? "Get to bed as soon as you can, and keep tomorrow's wake time steady: regular timing helps as much as length." : `Be in bed by ${bed} tonight${C.plan ? " (your plan)" : ""}, and keep tomorrow's wake time steady: regular timing helps as much as length.`, go: "bedtime" },
      look: pick(C, (f) => SLEEP_OUT.includes(f.out) || f.beh === "latebed" || f.beh === "earlybed"), question: "How did last night feel compared with the numbers?" };
  }
  if (kind === "training") {
    const d = M.today, T = d.target, wk = M.days.slice(Math.max(0, n - 7)), base = M.days.slice(Math.max(0, n - 35), n - 7);
    const sum = (w, f) => w.flatMap((q) => q.acts || []).reduce((s, a) => s + (f(a) || 0), 0), weeks = base.length / 7 || 1;
    const tr = (a) => (a.cat !== "walk" ? a.dur : 0), z = (a) => a.z45, ses = (a) => (a.cat !== "walk" ? 1 : 0);
    const tw = sum(wk, tr), tb = sum(base, tr) / weeks, zw = sum(wk, z), zb = sum(base, z) / weeks, sw = sum(wk, ses), sb = sum(base, ses) / weeks;
    const hit = wk.slice(0, -1).filter((q) => q.target?.state === "in").length, ry = T?.ratioY;
    const rows = [
      T && ok(d.strain) ? { k: "strain", l: "Strain today", v: r1(d.strain), ref: T.paused ? "target paused" : `target ${r1(T.lo)}–${r1(T.hi)}`, tone: T.paused ? "" : d.strain > T.hi ? "poor" : d.strain >= T.lo ? "good" : "ok", go: "target" } : null,
      { k: "train", l: "Training, last 7 days", v: dur(tw), ref: `usual week ${dur(tb)}`, tone: "", go: "training" },
      { k: "z45", l: "Zones 4–5, last 7 days", v: dur(zw), ref: `usual week ${dur(zb)}`, tone: zw >= 10 ? "good" : "ok", go: "training" },
      { k: "ses", l: "Sessions, last 7 days", v: r0(sw), ref: `usual week ${r1(sb)}`, tone: "", go: "training" },
      { k: "hit", l: "Days in strain target", v: `${hit} of ${Math.max(0, wk.length - 1)}`, ref: "last 6 days", tone: hit >= 4 ? "good" : hit >= 2 ? "ok" : "poor", go: "target" },
      ok(ry) ? { k: "ratio", l: "Load ratio", v: r1(ry) + "×", ref: "steady 0.8–1.3", tone: ry > 1.3 ? "poor" : ry < 0.8 ? "ok" : "good", go: "load" } : null,
    ].filter(Boolean);
    const why = [];
    if (ok(ry) && ry > 1.3) why.push(`Your load is ramping: the last week is ${r1(ry)}× your usual. Fitness comes from that, but injury and illness risk rise when it stays above 1.3 for long.`);
    else if (ok(ry) && ry < 0.8) why.push(`A light stretch: the last week is ${r1(ry)}× your usual load. Fine as a recovery week; longer than that and fitness starts to slip.`);
    if (T && !T.paused) why.push(`Today's target is ${["Recover", "Maintain", "Build"][T.step]} (${r1(T.lo)}–${r1(T.hi)}) because readiness is ${V.ready.v ?? "–"}%. ${T.step === 0 ? "Recovery days are what let the hard ones pay off." : T.step === 2 ? "You've recovered enough to take a harder day." : "A middle day: train, but don't empty the tank."}`);
    if (zw < 10 && zb >= 10) why.push(`Only ${dur(zw)} in zones 4–5 this week against your usual ${dur(zb)}; that hard time is what moves VO₂ max.`);
    const did = didOn(M, n - 1, C.journal, C.custom);
    for (const f of [...(C.PAT?.negative || []), ...(C.PAT?.positive || [])]) if (did.has(f.beh) && !f.beh.startsWith("j:") && why.length < 4) why.push(`${daySentence(f, "Today", false)} On your data that goes with ${effectOf(f)}. ${researchFor(f.beh)}`);
    const move = !T || T.paused ? { txt: "Move as you feel; today's target is paused.", go: "target" } : ok(d.strain) && d.strain > T.hi ? { txt: `You're past today's window (${r1(T.hi)}): keep the rest of the day easy.`, go: "target" } : ok(d.strain) && d.strain >= T.lo ? { txt: "You're in today's window: anything more today is extra load, not extra benefit.", go: "target" } : { txt: `${r1(T.lo - (d.strain || 0))} strain to reach today's window (${r1(T.lo)}–${r1(T.hi)}).`, go: "target" };
    const later = [], tlead = ok(ry) && ry > 1.3 ? "Your load is climbing faster than you're used to: that builds fitness only if recovery keeps up." : ok(ry) && ry < 0.8 ? "A lighter stretch than usual: useful as a reset, costly if it runs on." : tw > tb * 1.15 ? "A bigger week than your usual, still within what you're used to." : "A normal week for you: steady load is what fitness is built on.";
    if (ok(ry) && ry > 1.3) later.push({ when: "This week", txt: KNOW.ramp.week }); else if (ok(ry) && ry < 0.8) later.push({ when: "This week", txt: KNOW.lightWk.week });
    if (T && !T.paused && ok(d.strain) && d.strain > T.hi) later.push({ when: "Tonight", txt: KNOW.strainHi.tonight }); else if (T && !T.paused && ok(d.strain) && d.strain >= T.lo) later.push({ when: "Tomorrow", txt: KNOW.inWin.tomorrow });
    return { kind, title: "Your training", line: move.txt.length > 60 ? (ok(d.strain) && T && !T.paused ? `Strain ${r1(d.strain)} of ${r1(T.lo)}–${r1(T.hi)} today` : "This week's training") : move.txt, lead: tlead, rows, why, later, consider: [zw < 10 ? KNOW.z45.week : KNOW.strainHi.consider], move,
      look: pick(C, (f) => !f.beh.startsWith("j:") && f.beh !== "latebed" && f.beh !== "earlybed"), question: "What's planned for the rest of the week?" };
  }
  if (kind === "longevity") {
    let H, L; try { H = healthspan(M); L = healthspan(M, weekEndIdx(M, 1)); } catch { return null; }
    const lv = levers(M, H).slice(0, 3), dWk = H.hsAge - L.hsAge, yr = (x) => `${Math.abs(x).toFixed(2)} yr`;
    const better = HS_FACTORS.filter((f) => direction(H, f.id).dir === "better").map((f) => f.name), worse = HS_FACTORS.filter((f) => direction(H, f.id).dir === "worse").map((f) => f.name);
    const rows = [{ k: "age", l: "Longevity age", v: r1(H.hsAge), ref: `your age ${r0(H.age)}`, tone: H.hsAge <= H.age ? "good" : "poor", go: "hs" },
      { k: "wk", l: "Change vs last week", v: `${dWk > 0 ? "+" : dWk < 0 ? "−" : "±"}${Math.abs(dWk).toFixed(2)} yr`, ref: "lower is better", tone: dWk < -0.05 ? "good" : dWk > 0.05 ? "poor" : "ok", go: "hs" },
      ...lv.map((l, k) => ({ k: "lv" + k, l: `${k ? "Next" : "Biggest"} lever: ${l.f.name}`, v: yr(l.gain), ref: `${l.f.fmt(l.from)} → ${l.f.fmt(l.to)}`, tone: "", go: "factor/" + l.f.id }))];
    const why = [];
    if (better.length) why.push(`Improving over the last 30 days: ${list(better.map(lc))}. The 6-month figure behind your longevity age follows these over the next months.`);
    if (worse.length) why.push(`Slipping over the last 30 days: ${list(worse.map(lc))}.`);
    if (!better.length && !worse.length) why.push("Every factor is holding steady against its 6-month level.");
    if (lv[0]) why.push(`${lv[0].f.name} is where the curve is steepest for you right now, so the same effort is worth more years there than anywhere else.`);
    return { kind, title: "Your longevity", line: lv[0] ? `Biggest lever: ${lv[0].f.name} (${yr(lv[0].gain)})` : "Your longevity this week", lead: `${H.hsAge <= H.age ? "Your habits are adding years, not costing them" : "Your habits are costing you some years right now"}; ${dWk < -0.05 ? "this week moved it the right way" : dWk > 0.05 ? "this week moved it the wrong way" : "this week held it steady"}. The levers below are where effort pays most.`, rows, why,
      later: [{ when: "Over months", txt: "Longevity age follows 6-month averages, so a habit changed now shows gradually over the next few months, not next week. Of the factors, fitness (VO₂ max) carries the most weight: in Mandsager 2018 (122,000 treadmill tests) low fitness carried a mortality risk comparable to or greater than smoking." }],
      consider: ["Two or three changes held for months beat a big push for a fortnight: these factors reward consistency, and the curve is steepest where you're furthest from good."],
      move: lv[0] ? { txt: `${lv[0].f.leverTxt}: worth about ${yr(lv[0].gain)} once it's your normal.`, go: "factor/" + lv[0].f.id } : { txt: "Keep the habits that hold every factor where it is.", go: "hs" }, look: [], question: "Which of these could you change this month?" };
  }
  return null;
}

// ---------- the home screen by time of day (v12.3, Steven 23:18) ----------
// recovery: from waking until wake + 2 h (last night and this morning's recovery) · day: from wake + 2 h (the day so far)
// · winddown: from the bedtime push (tonight's plan, else the suggested bedtime, minus the push lead) until 05:00.
// now / wake / bed in minutes from local midnight; bed may be "HH:MM" or minutes (times before noon count as after midnight).
export const PHASES = ["recovery", "day", "winddown"];
const toM = (x) => (typeof x === "string" && /^\d\d:\d\d$/.test(x) ? +x.slice(0, 2) * 60 + +x.slice(3) : x);
export function homePhase({ now, wake = null, bed = null, lead = 90 }) {
  const nowN = now < 300 ? now + 1440 : now, b = toM(bed);
  if (ok(b)) { let bn = ((b % 1440) + 1440) % 1440; if (bn < 720) bn += 1440; if (nowN >= bn - lead) return "winddown"; }
  else if (nowN >= 1440) return "winddown";
  if (!ok(wake)) return nowN < 720 ? "recovery" : "day";
  return now < wake + 120 ? "recovery" : "day";
}
// v13.3: what closing a strain gap takes, in his own terms. His logged walks give strain units per minute (median of the last
// 180 days, at least 3 walks); the gap to a strain value is worked back through the strain scale. Minutes rounded up to 5.
export function walkFor(M, i, toStrain) {
  const d = M.days[i]; if (!d || !ok(d.strainT) || !ok(toStrain) || d.strain >= toStrain) return null;
  const rates = M.days.slice(Math.max(0, i - 180), i).flatMap((q) => (q.acts || []).filter((a) => a.cat === "walk" && a.dur >= 10 && ok(a.sT) && a.sT > 0).map((a) => a.sT / a.dur)).sort((a, b) => a - b);
  if (rates.length < 3) return null;
  let lo = d.strainT, hi = d.strainT + 5000; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (strainScale(m) < toStrain) lo = m; else hi = m; }
  const min = Math.ceil((hi - d.strainT) / rates[rates.length >> 1] / 5) * 5;
  return { minutes: min, walks: rates.length };
}
// The day so far (from wake + 2 h): what the day's load means for tonight and tomorrow
export function dayBrief(C) {
  const { M, P, DEBT } = C, n = M.days.length, d = M.today, T = d.target, V = vsNormal(M, P, DEBT), t = tone(V), bed = C.plan || clk(P.bedtime);
  const acts = (d.acts || []).filter((a) => a.cat !== "walk"), goal = d.stepGoal || 8000;
  const rws = [
    T && ok(d.strain) ? { k: "strain", l: "Strain so far", v: r1(d.strain), ref: T.paused ? "target paused" : `target ${r1(T.lo)}–${r1(T.hi)}`, tone: T.paused ? "" : d.strain > T.hi ? "poor" : d.strain >= T.lo ? "good" : "ok", go: "target" } : null,
    ok(d.steps) ? { k: "steps", l: "Steps so far", v: steps(d.steps), ref: `goal ${steps(goal)}`, tone: d.steps >= goal ? "good" : "ok", go: "m/steps" } : null,
    { k: "ses", l: "Sessions today", v: String(acts.length), ref: acts.map((a) => a.name || a.cat).slice(0, 2).join(", "), tone: "", go: "day/" + d.date },
    ok(V.ready.v) ? { k: "ready", l: "This morning's readiness", v: V.ready.v + "%", ref: ok(V.ready.avg) ? `30-day avg ${r0(V.ready.avg)}%` : "", tone: "", go: "readiness" } : null,
  ].filter(Boolean);
  const sHi = T && !T.paused && ok(d.strain) && d.strain > T.hi, sIn = T && !T.paused && ok(d.strain) && d.strain >= T.lo && !sHi;
  const lead = !T || T.paused ? "Today's target is paused: move as you feel, and let sleep do the work." : sHi ? "You've gone past today's window: the work is done, and what's left is recovering from it." : sIn ? "You're inside today's window: anything more today is extra load, not extra benefit." : t === "good" ? "Plenty of room left on a well-recovered day: a good one to use." : t === "low" ? "A quiet day so far, which is what a low-recovery morning asked for." : "Room left in today's window, with time to use it.";
  const why = []; const did = didOn(M, n - 1, C.journal, C.custom);
  for (const f of [...(C.PAT?.negative || []), ...(C.PAT?.positive || [])]) if (did.has(f.beh) && why.length < 2) why.push(`${daySentence(f, "Today", false)} ${researchFor(f.beh)}`);
  if (!why.length) why.push(acts.length ? "Nothing in today's sessions stands out against your own patterns." : "No session yet today; steps and everyday movement make up the strain so far.");
  const move = !T || T.paused ? { txt: `Move as you feel and ${bedTo(C, bed)}.`, go: "bedtime" } : sHi ? { txt: `Keep the rest of today easy and ${bedTo(C, bed)}.`, go: "bedtime" } : sIn ? { txt: "Stay inside the window: keep the rest of the day easy.", go: "target" } : { txt: `${r1(T.lo - (d.strain || 0))} strain to reach today's window${t === "low" ? ", and fine to stay under it" : (() => { const w = walkFor(M, n - 1, T.lo); return w && w.minutes <= 60 ? `: about ${w.minutes} minutes of brisk walking at your usual pace` : ""; })()}.`, go: "target" };
  return { kind: "day", title: "Your day so far", lead, rows: rws, why, ...ahead(C, V, "day"), move, look: [], question: "What's still planned for today?" };
}
export function homeBrief(phase, C) {
  if (phase === "day") return dayBrief(C);
  if (phase === "winddown") return { ...brief("bedtime", C), title: "Wind down" };
  return { ...brief("morning", C), title: "Your recovery" };
}
// The home chip's label: changes with the phase and what's available (no analysis is generated until it's tapped)
export function chipFor(phase, C) {
  const { M, P, DEBT } = C, V = vsNormal(M, P, DEBT), t = tone(V), T = M.today.target, s = M.today.strain, bed = C.plan || clk(P.bedtime);
  if (phase === "winddown") return { label: "Wind down", sub: bedPassed(C.nowMin, bed) ? "bed as soon as you can" : `bed by ${bed}` };
  if (phase === "day") return { label: "Your day so far", sub: !T || T.paused || !ok(s) ? "how it's going" : s > T.hi ? "past today's window" : s >= T.lo ? "in today's window" : `${r1(T.lo - s)} strain to go` };
  return { label: "Your recovery", sub: V.ready.v == null ? "waiting on last night" : t === "low" ? "recovery first" : t === "good" ? "ready to push" : "a steady day" };
}
// Pages that prompt the analysis on their own (Steven 23:18: "don't force any analysis"). Everywhere else the ✦ button is
// small and nothing is worked out or sent to AI until it's tapped.
//   a workout (act/…, log/…) · Longevity the first time it's opened after its weekly refresh · the Health monitor when a
//   signal is off (amber/red: the "other big change" chosen). The weekly and monthly reports prompt through their own
//   coach's summary, as before.
export function autoPrompt(r, { hsRefresh = null, hsSeen = null, health = null } = {}) {
  if (r === "act" || r === "log") return true;
  if ((r === "hs" || r === "healthspan") && hsRefresh && hsRefresh !== hsSeen) return true;
  if (r === "health" && (health === "amber" || health === "red")) return true;
  return false;
}

// ---------- coach notes for pages (one line on the Ask button; the full note in the coach sheet) ----------
export function pageNote(page, C, arg) {
  const { M, P, DEBT, PAT } = C, V = vsNormal(M, P, DEBT), find = (pred) => rotate((PAT?.findings || []).filter(pred), C.seen || {}, M.today.date, 1)[0];
  const sleepF = (f) => ["score", "sleep", "deep", "rem", "awake", "hrv"].includes(f.out) || f.beh === "latebed" || f.beh === "earlybed" || f.beh.startsWith("j:");
  const trainF = (f) => !f.beh.startsWith("j:") && f.beh !== "latebed" && f.beh !== "earlybed";
  const withF = (line, body, f) => ({ line, body: f ? [...body, plainFinding(f.f), researchFor(f.f.beh)] : body, finding: f || null });
  if (page === "sleep" || page === "night" || page === "consistency") {
    const f = find(sleepF);
    if (ok(V.debt.v) && V.debt.v >= 60) return withF(`Sleep debt ${dur(V.debt.v)}: bed by ${C.plan || clk(P.bedtime)} tonight`, [`Your sleep debt is ${dur(V.debt.v)} over the last 7 nights. Tonight's suggested bedtime (${clk(P.bedtime)}) already takes part of it back; paying it off slowly beats one long lie-in, which shifts your body clock.`], f);
    if (f) return withF(f.f.label.replace(/ \(.*\)$/, "") + ": a pattern in your sleep", [], f);
    return null;
  }
  if (page === "bedtime") return { line: `Bed by ${C.plan || clk(P.bedtime)}: here's why`, body: [`Anchor ${clk(P.anchor)} from your usual wake time and your need, minus a ${r0(P.nudge)} min nudge${ok(P.shortfall) && P.shortfall > 0 ? ` for ${dur(P.shortfall)} of sleep debt` : ""}. A steady bedtime is worth as much as a long one: regular timing keeps your body clock and HRV steadier.`] };
  if (page === "training" || page === "target" || page === "load" || page === "act") {
    const f = find(trainF), T = M.today.target;
    const line = T && !T.paused && ok(M.today.strain) ? (M.today.strain > T.hi ? `Past today's window: keep the rest easy` : M.today.strain >= T.lo ? `In today's window (${r1(T.lo)}–${r1(T.hi)})` : `${r1(T.lo - M.today.strain)} strain to today's window`) : f ? f.f.label.replace(/ \(.*\)$/, "") + ": a pattern" : null;
    if (!line) return null;
    return withF(line, T && !T.paused ? [`Today is a ${["Recover", "Maintain", "Build"][T.step]} day (readiness ${V.ready.v ?? "–"}%), so the window is ${r1(T.lo)}–${r1(T.hi)}; you're at ${r1(M.today.strain)}.`] : [], f);
  }
  if (page === "readiness") { const O = outlook(C); return { line: O.head, body: [O.lead, ...O.why.slice(0, 2), O.move.txt] }; }
  if (page === "healthspan" || page === "hs") return C.lever ? { line: `Biggest lever: ${C.lever.name}`, body: [C.lever.txt] } : null;
  return null;
}

// ---------- weekly review additions (v12.0, Steven's 5 items) ----------
// a / b = the week and the week before (Sun–Sat), the same windows weeklyReview uses.
export function weekExtras(M, wkBack = 0) {
  const e = weekEndIdx(M, wkBack), wk = M.days.slice(Math.max(0, e - 6), e + 1), pv = M.days.slice(Math.max(0, e - 13), Math.max(0, e - 6));
  // bedtime = that night's sleep onset (stored on the next morning's row), in minutes relative to midnight
  const beds = (w) => w.map((d) => M.days[M.days.indexOf(d) + 1]).filter(Boolean).map((n) => n.onset).filter(ok);
  const stat = (w) => { const acts = w.flatMap((d) => d.acts || []), on = beds(w);
    return { train: acts.filter((a) => a.cat !== "walk").reduce((s, a) => s + (a.dur || 0), 0), z45: acts.reduce((s, a) => s + (a.z45 || 0), 0), hard: acts.reduce((s, a) => s + (a.lift?.hard || 0), 0), lifts: acts.filter((a) => a.lift).length,
      steps: mean(w.map((d) => d.steps)), bed: on.length >= 3 ? circMean(on) : null, bedSd: on.length >= 3 ? circSD(on) : null, nBeds: on.length }; };
  let ha = null, hb = null; try { ha = healthspan(M, e).hsAge; hb = healthspan(M, weekEndIdx(M, wkBack + 1)).hsAge; } catch {}
  return { a: stat(wk), b: stat(pv), hs: { a: ha, b: hb } };
}

// ---------- monthly deep dive (v12.0) ----------
// ym = "YYYY-MM". Built from the data only, the same layout every month. Not Longevity: that has its own weekly home.
export const monthOf = (date) => date.slice(0, 7);
export const prevMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };
export const nextMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
export const monthName = (ym) => new Date(ym + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const slope = (ys) => { const p = ys.map((y, i) => [i, y]).filter(([, y]) => ok(y)); if (p.length < 8) return null; const mx = mean(p.map((q) => q[0])), my = mean(p.map((q) => q[1])); let a = 0, b = 0; for (const [x, y] of p) { a += (x - mx) * (y - my); b += (x - mx) ** 2; } return b ? a / b : null; };
export function monthly(M, ym, { vo2Hist = [], PAT = null } = {}) {
  const inM = (k) => M.days.filter((d) => monthOf(d.date) === k), cur = inM(ym), prv = inM(prevMonth(ym));
  if (cur.length < 7) return null;
  const nxt = (d) => M.days[M.days.indexOf(d) + 1];
  const S = (w) => { const live = w.filter((d) => !d.away), acts = w.flatMap((d) => d.acts || []), on = w.map(nxt).filter(Boolean).map((n) => n.onset).filter(ok);
    const byCat = {}; for (const a of acts) { const c = (byCat[a.cat] ||= { n: 0, min: 0, strain: [] }); c.n++; c.min += a.dur || 0; if (ok(a.wStrain)) c.strain.push(a.wStrain); }
    return { n: w.length, rhr: mean(live.map((d) => d.rhr)), hrv: mean(live.map((d) => d.hrv)), hrvSlope: slope(live.map((d) => d.hrv)), sleep: mean(w.map((d) => d.total)), deep: mean(w.map((d) => d.deep)), rem: mean(w.map((d) => d.rem)),
      ready: mean(live.map((d) => d.ready?.score)), sri: mean(w.map((d) => d.sri)), load: acts.reduce((s, a) => s + (a.load || 0), 0), sessions: acts.filter((a) => a.cat !== "walk").length,
      train: acts.filter((a) => a.cat !== "walk").reduce((s, a) => s + (a.dur || 0), 0), z45: acts.reduce((s, a) => s + (a.z45 || 0), 0), hard: acts.reduce((s, a) => s + (a.lift?.hard || 0), 0), strain: mean(w.map((d) => d.strain)),
      inTarget: w.filter((d) => d.target?.state === "in").length, steps: mean(w.map((d) => d.steps)),
      bed: on.length >= 5 ? circMean(on) : null, bedSd: on.length >= 5 ? circSD(on) : null, late: on.filter((o) => o >= 0 && o < 600).length, nights: on.length, byCat, away: w.filter((d) => d.away).length }; };
  const a = S(cur), b = prv.length >= 7 ? S(prv) : null;
  const v = vo2Hist.filter((q) => monthOf(q.date) === ym), vb = vo2Hist.filter((q) => q.date < ym + "-01").pop();
  const vo2 = v.length ? { v: v[v.length - 1].v, from: vb?.v ?? v[0].v, date: v[v.length - 1].date } : vb ? { v: vb.v, from: vb.v, date: vb.date, stale: true } : null;
  // trends noticed: each metric that moved at least half its usual day-to-day spread against the month before
  const trends = [];
  if (b) for (const [k, name, unit, up, f] of [["hrv", "HRV", " ms", true, (x) => r0(x)], ["rhr", "Resting HR", " bpm", false, (x) => r1(x)], ["sleep", "Sleep", "", true, dur], ["deep", "Deep sleep", "", true, dur], ["rem", "REM sleep", "", true, dur], ["ready", "Readiness", "%", true, (x) => r0(x)], ["steps", "Steps", " a day", true, steps]]) {
    const all = [...cur, ...prv].map((d) => (k === "ready" ? d.ready?.score : d[k])).filter(ok), s = sd(all);
    if (!ok(a[k]) || !ok(b[k]) || !s) continue;
    const z = (a[k] - b[k]) / s; if (Math.abs(z) < 0.5) continue;
    trends.push({ k, good: (z > 0) === up, txt: `${name} ${a[k] > b[k] ? "up" : "down"}: ${f(a[k])}${unit} against ${f(b[k])}${unit} in ${monthName(prevMonth(ym)).split(" ")[0]}.` });
  }
  if (a.hrvSlope != null && Math.abs(a.hrvSlope * a.n) >= 4) trends.push({ k: "hrvTrend", good: a.hrvSlope > 0, txt: `HRV ${a.hrvSlope > 0 ? "rose" : "fell"} through the month, about ${r0(Math.abs(a.hrvSlope * a.n))} ms from start to end.` });
  return { ym, name: monthName(ym), days: cur.length, a, b, vo2, trends, patterns: PAT ? [...PAT.negative.slice(0, 3), ...PAT.positive.slice(0, 3)].sort((x, y) => y.score - x.score).slice(0, 4) : [] };
}

// ---------- facts: the numbers a text may use (the AI check reads these) ----------
export const numbersIn = (s) => (String(s).replace(/zones? 4[–-]5/gi, "").match(/\d+(?:,\d{3}(?!\d))*(?:[.:]\d+)?/g) || []).map((x) => x.replace(/,/g, ""));
