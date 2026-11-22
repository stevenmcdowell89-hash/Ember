// v13.0 (r56, Steven 20 Nov "Go C"): the morning's story, worked out by Ember's own code from his history.
// Pure functions shared by the Worker (the morning coach runs them as the AI's tools), the phone (the AI-off brief) and
// the tests. They return FACTS (numbers, counts, names), plus one plain code-written line per story for the AI-off path.
// The AI is never handed those lines (railroading guard, Steven 09:28): it gets the facts and may ignore any story.
import { mean, strainScale } from "./model.js";
import { welch, bh } from "./patterns.js";
import { didOn, walkFor } from "./coach.js";

const ok = (x) => x != null && Number.isFinite(x);
const r0 = (x) => (ok(x) ? Math.round(x) : null);
const r1 = (x) => (ok(x) ? Math.round(x * 10) / 10 : null);
const pad = (n) => String(n).padStart(2, "0");
export const hm = (m) => (ok(m) ? `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad(Math.round((((m % 1440) + 1440) % 1440) % 60))}` : null);
const dur = (m) => (ok(m) ? (m >= 60 ? `${Math.floor(m / 60)}h ${pad(Math.round(m % 60))}m` : `${Math.round(m)} min`) : null);
const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (date) => WD[new Date(date + "T12:00:00Z").getUTCDay()];
const rel = (m) => (ok(m) ? (m < 720 ? m + 1440 : m) : null); // sleep onset on one axis (00:30 → 24:30)

// The main session of a day: the one with the most strain
export const mainAct = (d) => (d?.acts || []).sort((a, b) => (b.wStrain || 0) - (a.wStrain || 0))[0] || null;
const actName = (a) => (a ? a.name || a.cat : null);
const ready = (d) => d?.ready?.score ?? null;

// v17.0 (Steven 22 Nov 08:34: "Green is peak, yellow is average, red is low … yellow should be considered almost normal"):
// Ember's three readiness bands, with what each means, so the coach never reads a yellow morning as low
export const READY_BANDS = "Readiness bands: green 67+ = peak (well recovered); yellow 34–66 = about normal (an ordinary morning, not low); red under 34 = low.";
export const readyBand = (r) => (r == null ? null : r >= 67 ? "green: peak" : r >= 34 ? "yellow: about normal" : "red: low");
// One compact line per day (the AI's "recent days" tool, and the brief's evidence)
export function dayFacts(d) {
  if (!d) return null;
  const a = mainAct(d);
  return { date: d.date, weekday: weekday(d.date), readiness: ready(d), readinessBand: readyBand(ready(d)), hrv: r0(d.hrv), restingHR: r0(d.rhr),
    sleep: dur(d.total), asleep: hm(d.onset), awakeMin: r0(d.awake), remMin: r0(d.rem), deepMin: r0(d.deep), garminSleepScore: d.garminScore ?? null,
    garminSleepFeedback: d.sFeedback || null, strain: r1(d.strain), target: d.target && !d.target.paused ? `${r1(d.target.lo)}–${r1(d.target.hi)} (${d.target.name})` : d.target?.paused ? "paused" : null,
    steps: d.steps ?? null, session: a ? { name: actName(a), start: hm(a.start), minutes: r0(a.dur), zone45Min: r0(a.z45), strain: r1(a.wStrain) } : null,
    mode: d.away || null };
}
export const recentDays = (M, n = 10, upto = M.days.length - 1) => M.days.slice(Math.max(0, upto - n + 1), upto + 1).map(dayFacts);

export const NIGHT_TITLE = { calmest: "Your calmest night in a while", "most broken": "A broken night", best: "Your best night in a while", worst: "A rough night", "most REM": "More REM than you've had in a while" };

// ---------- the story checks ----------
// i = the morning being described (default: today). Each story: { kind, weight 0–1, facts, line (code words, AI-off brief),
// push: { title, body } (no figures, Steven 18 Nov) }. Ranked by weight; "quiet" when nothing stands out.
export function stories(M, PAT, { i = M.days.length - 1, journal = {}, custom = [] } = {}) {
  const D = M.days, d = D[i], y = D[i - 1], out = [];
  if (!d || !y) return [{ kind: "quiet", weight: 0.1, facts: {}, line: "Not enough history yet to say what's different about this morning.", push: { title: "Your recovery is ready", body: "Last night's sleep is in. Tap to open Today with the coach." } }];
  const add = (s) => out.push(s);
  const sY = mainAct(y), sYY = mainAct(D[i - 2]);
  const prior = D.slice(Math.max(0, i - 120), i - 1).filter((q) => !q.away);

  // 1. Swing: readiness moved a lot since yesterday morning, with how his past mornings like this went
  const rT = ready(d), rY = ready(y);
  if (ok(rT) && ok(rY) && Math.abs(rT - rY) >= 20) {
    const up = rT > rY, lowNow = rT < 35;
    const lows = []; for (let k = Math.max(1, i - 120); k < i - 1; k++) { const q = D[k], nx = D[k + 1]; if (ok(ready(q)) && ready(q) < 35 && ok(ready(nx)) && !(q.acts || []).length) lows.push(ready(nx)); }
    const back = lows.filter((v) => v >= 50).length;
    const cause = up ? sYY : sY;
    add({ kind: up ? "rebound" : "dip", weight: Math.min(1, 0.45 + Math.abs(rT - rY) / 100),
      facts: { readinessYesterday: rY, readinessToday: rT, hrvYesterday: r0(y.hrv), hrvToday: r0(d.hrv), restingHRYesterday: r0(y.rhr), restingHRToday: r0(d.rhr),
        likelyCause: cause ? `${actName(cause)} on ${weekday(up ? D[i - 2].date : y.date)} (strain ${r1(cause.wStrain)}, ${r0(cause.z45)} min in zones 4–5, started ${hm(cause.start)})` : (up ? "a quiet day after a low morning" : "no session; look at sleep and the journal"),
        pastLowMorningsWithARestDay: lows.length >= 4 ? { n: lows.length, backAbove50NextMorning: back } : "too few to say" },
      line: up && rY >= 35 ? `A big jump: readiness ${rY} → ${rT}, HRV ${r0(y.hrv)} → ${r0(d.hrv)} since yesterday morning.` : up ? `Back on your normal: readiness ${rY} → ${rT}, HRV ${r0(y.hrv)} → ${r0(d.hrv)} since yesterday morning.${lows.length >= 4 ? ` After ${back} of your last ${lows.length} low mornings, a quiet day had you back above 50 like this.` : ""}`
        : `Readiness fell from ${rY} to ${rT} since yesterday morning${sY ? `, after ${actName(sY)} (strain ${r1(sY.wStrain)})` : ""}.${lowNow && lows.length >= 4 ? ` After ${back} of your last ${lows.length} low mornings, a quiet day had you back above 50 the next morning.` : ""}`,
      push: up && rY >= 35 ? { title: "A big bounce overnight", body: "Well above yesterday. Tap for why and what today can take." } : up ? { title: cause ? `Back to normal after ${actName(cause).toLowerCase()}` : "Back to normal", body: `One quiet day undid ${cause ? `${weekday(D[i - 2].date)}'s session` : "the dip"}. Tap for what today can take.` }
        : { title: sY ? `${actName(sY)} is still in your system` : lowNow ? "A low morning" : "Down on yesterday", body: lowNow ? "Keep today easy: on your data a quiet day usually brings you back. Tap for why." : rT >= 34 ? "Lower than yesterday, but still about normal for you. Tap for the likely why." : "Lower than yesterday. Tap for the likely why." } });
  }

  // 1b. Low without a big swing: how many low mornings in a row, and how his past runs of low mornings ended
  if (ok(rT) && rT < 35 && !out.some((s) => s.kind === "dip")) {
    let run = 0; for (let k = i; k >= 0 && ok(ready(D[k])) && ready(D[k]) < 35; k--) run++;
    const lows = []; for (let k = Math.max(1, i - 120); k < i - 1; k++) { const q = D[k], nx = D[k + 1]; if (ok(ready(q)) && ready(q) < 35 && ok(ready(nx)) && !(q.acts || []).length) lows.push(ready(nx)); }
    const back = lows.filter((v) => v >= 50).length, avg = (f) => mean(prior.slice(-30).map(f));
    add({ kind: "low", weight: 0.6 + Math.min(0.2, run * 0.05),
      facts: { readiness: rT, lowMorningsInARow: run, hrv: r0(d.hrv), hrv30DayAverage: r0(avg((q) => q.hrv)), restingHR: r0(d.rhr), restingHR30DayAverage: r0(avg((q) => q.rhr)), yesterdaysSession: sY ? actName(sY) : "none", pastLowMorningsWithARestDay: lows.length >= 4 ? { n: lows.length, backAbove50NextMorning: back } : "too few to say" },
      line: `${run >= 2 ? `${run} low mornings in a row` : "Still low this morning"}: HRV ${r0(d.hrv)} against your usual ${r0(avg((q) => q.hrv))}, resting HR ${r0(d.rhr)} against ${r0(avg((q) => q.rhr))}.${lows.length >= 4 ? ` After ${back} of your last ${lows.length} low mornings, a quiet day had you back above 50 the next morning.` : ""}`,
      push: { title: run >= 2 ? "Still recovering" : "A low morning", body: "Your body hasn't caught up yet. On your data a quiet day usually turns it round. Tap for why." } });
  }

  // 2. Yesterday's session against others of its kind
  if (sY) {
    const same = D.slice(Math.max(0, i - 180), i - 1).flatMap((q) => (q.acts || []).filter((a) => a.cat === sY.cat));
    if (same.length >= 4) {
      const mx = (k) => Math.max(...same.map((a) => a[k] || 0)), md = (k) => { const v = same.map((a) => a[k]).filter(ok).sort((a, b) => a - b); return v[v.length >> 1]; };
      const flags = [];
      if ((sY.wStrain || 0) > mx("wStrain")) flags.push("highest strain");
      if ((sY.z45 || 0) > mx("z45") && sY.z45 >= 5) flags.push("most time in zones 4–5");
      if (ok(sY.start) && ok(md("start")) && Math.abs(sY.start - md("start")) >= 180) flags.push(sY.start < md("start") ? "much earlier than usual" : "much later than usual");
      if ((sY.dur || 0) > 1.3 * md("dur")) flags.push("much longer than usual");
      if (flags.length) add({ kind: "session", weight: 0.4 + 0.1 * flags.length,
        facts: { session: actName(sY), day: weekday(y.date), start: hm(sY.start), minutes: r0(sY.dur), zone45Min: r0(sY.z45), strain: r1(sY.wStrain), comparedWith: `${same.length} earlier ${actName(sY).toLowerCase()} sessions`, theirMaxZone45Min: r0(mx("z45")), theirMaxStrain: r1(mx("wStrain")), theirUsualStart: hm(md("start")), stood_out: flags },
        line: `${weekday(y.date)}'s ${actName(sY).toLowerCase()} stood out against your last ${same.length}: ${flags.join(", ")} (${r0(sY.z45)} min in zones 4–5, strain ${r1(sY.wStrain)}).`,
        push: { title: flags.includes("highest strain") || flags.includes("most time in zones 4–5") ? `Your hardest ${actName(sY).toLowerCase()} yet` : `An unusual ${actName(sY).toLowerCase()}`, body: "Tap for what it means for today." } });
    }
  }

  // 3. Patterns that applied yesterday: did they hold this morning? Held = this morning is closer to the pattern's
  // "with" average than its "without" average. A broken strong pattern is news; a broken weak one is not.
  const did = didOn(M, i - 1, journal, custom);
  for (const f of (PAT?.findings || []).filter((f) => f.out === "ready" && did.has(f.beh))) {
    if (!ok(rT) || !ok(f.yes) || !ok(f.no)) continue;
    const held = Math.abs(rT - f.yes) < Math.abs(rT - f.no), strong = Math.abs(f.diff) >= 15 && Math.abs(f.d || 0) >= 0.8, nm = f.label.replace(/ \(.*\)$/, "");
    const facts = { pattern: f.text, basedOn: f.n, thisMorningReadiness: rT, held };
    if (!held && sY && (f.beh.startsWith("cat:") || f.beh === "strain")) {
      const same = D.slice(Math.max(0, i - 180), i - 1).flatMap((q) => (q.acts || []).filter((a) => a.cat === sY.cat));
      const st = same.map((a) => a.start).filter(ok).sort((a, b) => a - b);
      facts.whatWasDifferent = { session: actName(sY), start: hm(sY.start), usualStartRange: st.length ? `${hm(st[0])}–${hm(st[st.length - 1])}` : null, zone45Min: r0(sY.z45), usualZone45Min: r0(mean(same.map((a) => a.z45))), strain: r1(sY.wStrain) };
    }
    add({ kind: held ? "pattern-held" : "pattern-broke", weight: held ? 0.25 : strong ? 0.65 : 0.28, facts,
      line: held ? `${nm} usually go with readiness about ${r0(f.yes)} the next morning (${r0(f.no)} otherwise); this morning fits at ${rT}.`
        : `${nm} usually go with readiness about ${r0(f.yes)} the next morning (${r0(f.no)} otherwise); this morning you're at ${rT}, so not this time.`,
      push: held ? { title: "Your usual pattern showed up", body: "Tap for what it means for today." } : { title: `${nm}: not this time`, body: "Your usual pattern didn't show up this morning. Tap for what was different." } });
  }

  // 4. Last night against the last two weeks
  const nights = D.slice(Math.max(0, i - 14), i).filter((q) => ok(q.total));
  if (ok(d.total) && nights.length >= 7) {
    const aw = nights.map((q) => q.awake).filter(ok), rem = nights.map((q) => q.rem).filter(ok), sc = nights.map((q) => q.garminScore).filter(ok);
    const marks = [];
    if (ok(d.awake) && aw.length >= 7 && d.awake < Math.min(...aw)) marks.push(["calmest", `least time awake in ${aw.length + 1} nights`]);
    if (ok(d.awake) && aw.length >= 7 && d.awake > Math.max(...aw)) marks.push(["most broken", `most time awake in ${aw.length + 1} nights`]);
    if (ok(d.garminScore) && sc.length >= 7 && d.garminScore > Math.max(...sc)) marks.push(["best", `best Garmin sleep score in ${sc.length + 1} nights`]);
    if (ok(d.garminScore) && sc.length >= 7 && d.garminScore < Math.min(...sc)) marks.push(["worst", `worst Garmin sleep score in ${sc.length + 1} nights`]);
    if (ok(d.rem) && rem.length >= 7 && d.rem > Math.max(...rem)) marks.push(["most REM", `most REM in ${rem.length + 1} nights`]);
    if (marks.length) { const good = !marks.some(([k]) => k === "most broken" || k === "worst");
      add({ kind: "night", weight: 0.35 + 0.05 * marks.length,
        facts: { asleep: hm(d.onset), sleep: dur(d.total), awakeMin: r0(d.awake), remMin: r0(d.rem), garminSleepScore: d.garminScore, garminSleepFeedback: d.sFeedback || null, previousNightsAwakeMin: nights.slice(-3).map((q) => r0(q.awake)), stood_out: marks.map((m) => m[1]) },
        // v13.2: "A most broken night" / "Last night was your least time awake…" read badly; each mark has its own title
        line: `Last night had your ${marks[0][1]}: ${r0(d.awake)} min awake${ok(d.garminScore) ? `, Garmin score ${d.garminScore}` : ""}.`,
        push: { title: NIGHT_TITLE[marks[0][0]], body: good ? "Tap for what it sets up for today." : "Tap for what it means for today and tonight." } }); }
  }

  // 5. Today's window against his own high-strain pattern
  const hs = (PAT?.findings || []).find((f) => f.beh === "strain" && !f.good && f.out === "ready"), T = d.target;
  if (hs && T && !T.paused) { const th = +((hs.label.match(/(\d+(\.\d+)?)\+/) || [])[1]);
    if (ok(th) && T.hi >= th) add({ kind: "watch", weight: 0.3, facts: { todaysWindow: `${r1(T.lo)}–${r1(T.hi)} (${T.name})`, highStrainPattern: hs.text },
      line: `Today's ${T.name} window (${r1(T.lo)}–${r1(T.hi)}) reaches your high-strain zone (${th}+), which goes with readiness about ${Math.abs(r0(hs.diff))} lower the next morning.`,
      push: { title: "Room to train today", body: "Your window reaches the strain that costs you tomorrow. Tap for how to use it." } }); }

  out.sort((a, b) => b.weight - a.weight);
  if (!out.length || out[0].weight < 0.3) out.unshift({ kind: "quiet", weight: 0.1, facts: { readiness: rT },
    line: "A normal morning: nothing in last night or yesterday stands out against your usual.", push: { title: "A normal morning", body: "Nothing stands out against your usual. Tap for today's one move." } });
  return out;
}

// ---------- "run a check": an ad-hoc comparison, with the same fluke guard as Patterns ----------
// spec.when: { activity: "padel"|"run"|..., rest: true, startAfter/startBefore: "HH:MM", minZone45: n, minStrain/maxStrain: n,
//   minSteps: n, asleepAfter: "HH:MM", weekday: "Monday" }. spec.outcome: readiness | hrv | restingHR | sleep | awake | rem | deep | garminScore.
// spec.when applies to the day; the outcome is read the next morning (lag 1) or that night (lag 0 for sleep outcomes).
const toMin = (s) => (typeof s === "string" && /^\d\d:\d\d$/.test(s) ? +s.slice(0, 2) * 60 + +s.slice(3) : null);
const OUT = { readiness: (q) => ready(q), hrv: (q) => q.hrv, restingHR: (q) => q.rhr, sleep: (q) => q.total, awake: (q) => q.awake, rem: (q) => q.rem, deep: (q) => q.deep, garminScore: (q) => q.garminScore };
export const CHECK_DAYS = 180, CHECK_MIN = 6, CHECK_Q = 0.1;
const hasAct = (d, x) => (d.acts || []).some((a) => a.cat === x || (a.name || "").toLowerCase() === String(x).toLowerCase());
// v13.5: the library's grown checks as behaviours for runPatterns (input rows kind 'libcheck', from src/library.js).
// A day with the 'without' activity counts on neither side (null), the same as run_check.
export function libBehaviours(rows = {}) {
  return Object.entries(rows || {}).filter(([, v]) => v && v.when && (v.status === "promoted" || v.status === "trial"))
    .map(([id, v]) => ({ k: "x:" + id, label: v.label, f: (d) => (v.when.without && hasAct(d, v.when.without) ? null : matches(d, v.when)) }));
}
export function matches(d, w = {}) {
  const acts = (d.acts || []), sel = w.activity ? acts.filter((a) => a.cat === w.activity || (a.name || "").toLowerCase() === String(w.activity).toLowerCase()) : acts;
  if (w.rest === true && acts.length) return false;
  if (w.rest === false && !acts.length) return false;
  if (w.activity && !sel.length) return false;
  const a = sel.sort((x, z) => (z.wStrain || 0) - (x.wStrain || 0))[0];
  if (w.startAfter != null && !(a && a.start >= toMin(w.startAfter))) return false;
  if (w.startBefore != null && !(a && a.start < toMin(w.startBefore))) return false;
  if (w.minZone45 != null && !(a && (a.z45 || 0) >= w.minZone45)) return false;
  if (w.minStrain != null && !((d.strain ?? -1) >= w.minStrain)) return false;
  if (w.maxStrain != null && !(ok(d.strain) && d.strain <= w.maxStrain)) return false;
  if (w.minSteps != null && !((d.steps ?? -1) >= w.minSteps)) return false;
  if (w.asleepAfter != null && !(ok(d.onset) && rel(d.onset) >= rel(toMin(w.asleepAfter)))) return false;
  if (w.weekday && weekday(d.date) !== w.weekday) return false;
  return true;
}
export function runCheck(M, spec = {}, { upto = M.days.length - 1 } = {}) {
  const f = OUT[spec.outcome] || OUT.readiness, lag = spec.lag ?? (["sleep", "awake", "rem", "deep", "garminScore"].includes(spec.outcome) ? 0 : 1);
  const D = M.days, from = Math.max(0, upto - Math.min(365, spec.days || CHECK_DAYS)), yes = [], no = [];
  for (let k = from; k + lag <= upto; k++) { const q = D[k], t = lag === 0 ? D[k] : D[k + lag]; if (!q || !t || q.away || t.away) continue;
    if (spec.when?.without && hasAct(q, spec.when.without)) continue; // v13.4: "without padel" leaves padel days out of both sides, like the library's strain-or-activity rule
    const v = lag === 0 && ["sleep", "awake", "rem", "deep", "garminScore"].includes(spec.outcome) ? f(D[k + 1] || {}) : f(t); if (!ok(v)) continue;
    (matches(q, spec.when) ? yes : no).push(v); }
  const res = { when: spec.when || {}, outcome: spec.outcome || "readiness", timing: lag === 1 ? "next morning" : "that night", daysWith: yes.length, daysWithout: no.length,
    averageWith: r1(mean(yes)), averageWithout: r1(mean(no)) };
  if (yes.length < CHECK_MIN || no.length < CHECK_MIN) return { ...res, verdict: "too few days to test", p: null };
  const w = welch(yes, no); return { ...res, difference: r1(w?.diff), p: w ? Math.round(w.p * 1000) / 1000 : null, verdict: "pending" };
}
// The guard: Benjamini–Hochberg over every check run this morning (plus the library's own tests), like the Patterns page
export function guard(checks, libraryTests = 0) {
  const tested = checks.filter((c) => c.p != null), extra = Array(Math.max(0, libraryTests)).fill(1), q = bh([...tested.map((c) => c.p), ...extra]);
  tested.forEach((c, k) => { c.q = Math.round(q[k] * 1000) / 1000; c.verdict = c.q < CHECK_Q ? "finding: you may say 'on your data'" : "not clear: leave this point out of the message"; });
  return checks;
}

// ---------- the day so far (v13.2): today against his usual by this time of day ----------
// Each day keeps an hourly running strain total (strainCurve, raw units), so any past day can be read "as it stood at 14:00".
const median = (v) => { const a = v.filter(ok).sort((x, y) => x - y); return a.length ? (a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; };
export const curveAt = (curve, min) => { if (!curve || !ok(min)) return null; const h = min / 60 - 1, a = Math.floor(h), f = h - a, v = (k) => (k < 0 ? 0 : curve[Math.min(23, k)]); return v(a) + (v(a + 1) - v(a)) * f; };
// A replay's view of day i as it stood at nowMin: strain from the curve, only the sessions finished by then, steps unknown.
export function asOf(M, i, nowMin) {
  const d = M.days[i]; if (!d || !d.strainCurve || !ok(nowMin)) return M;
  const T = curveAt(d.strainCurve, nowMin), p = { ...d, strainT: T, strain: r1(strainScale(T)), acts: (d.acts || []).filter((a) => a.start + a.dur <= nowMin), steps: null, partialAt: nowMin };
  M.days[i] = p; if (M.today === d) M.today = p; if (M.byDate) M.byDate[d.date] = p; return M;
}
const win = (q) => (q.target && !q.target.paused && ok(q.strain) ? (q.strain > q.target.hi ? "over" : q.strain >= q.target.lo ? "inside" : "under") : null);
export function soFar(M, i, nowMin) {
  const D = M.days, d = D[i], T = d.target, past = D.slice(Math.max(0, i - 28), i).filter((q) => q.strainCurve && !q.away && ok(q.strainT));
  const byNow = past.map((q) => strainScale(curveAt(q.strainCurve, nowMin))), rest = past.map((q) => Math.max(0, q.strainT - curveAt(q.strainCurve, nowMin)));
  const sNow = d.strain, tNow = d.strainT ?? null, proj = ok(tNow) && past.length >= 7 ? r1(strainScale(tNow + median(rest))) : null;
  return { timeNow: hm(nowMin), strainSoFar: r1(sNow), usualStrainByThisTime: past.length >= 7 ? r1(median(byNow)) : null, usualFullDayStrain: past.length >= 7 ? r1(median(past.map((q) => q.strain))) : null,
    finishIfTheRestOfTodayIsLikeAUsualDay: proj, basedOnDays: past.length,
    target: T && !T.paused ? { window: `${r1(T.lo)}–${r1(T.hi)}`, kind: T.step === 0 ? "an easy day" : T.step === 2 ? "a harder day" : "a normal day", status: ok(sNow) ? (sNow > T.hi ? "past the top of the window" : sNow >= T.lo ? "inside the window" : `${r1(T.lo - sNow)} short of the window`) : null } : T?.paused ? "paused (illness/travel mode)" : null,
    steps: d.steps ?? "not known for this time", stepGoal: d.stepGoal ?? null,
    sessionsSoFar: (d.acts || []).map((a) => ({ name: actName(a), start: hm(a.start), minutes: r0(a.dur), zone45Min: r0(a.z45), strain: r1(a.wStrain) })) };
}
// Past days that stood where today stands at this time: how they finished, the night after and the next morning.
// Counts only; this is a description of his own days, not a tested effect.
export function daysLike(M, i, nowMin, { session = null, days = 120 } = {}) {
  const D = M.days, d = D[i], sNow = d.strain; if (!ok(sNow) || !ok(nowMin)) return "today's strain so far isn't known yet";
  const tol = Math.max(1.5, 0.2 * sNow), like = [], all = [];
  for (let k = Math.max(0, i - days); k < i; k++) { const q = D[k], nx = D[k + 1]; if (!q.strainCurve || q.away || !ok(q.strain)) continue;
    const at = strainScale(curveAt(q.strainCurve, nowMin)), had = (q.acts || []).some((a) => a.start + a.dur <= nowMin);
    const row = { fin: q.strain, win: win(q), nextReady: k + 1 < i ? ready(nx) : null, night: k + 1 <= i ? nx?.total ?? null : null }; all.push(row);
    if (Math.abs(at - sNow) <= tol && (session == null || had === session)) like.push(row); }
  const n = like.length, cnt = (w) => like.filter((r) => r.win === w).length;
  if (n < 6) return { daysLikeToday: n, note: "too few days like this to say how they usually end" };
  return { strainSoFar: r1(sNow), matchedOn: `strain within ${r1(tol)} of today's at ${hm(nowMin)}${session == null ? "" : session ? ", with a session done by then" : ", with no session by then"}`, daysLikeToday: n, outOfDays: all.length,
    theirUsualFinalStrain: r1(median(like.map((r) => r.fin))), endedInsideTheirWindow: cnt("inside"), endedOverIt: cnt("over"), endedUnderIt: cnt("under"),
    nextMorningReadiness: { afterDaysLikeToday: r0(mean(like.map((r) => r.nextReady).filter(ok))), afterAllDays: r0(mean(all.map((r) => r.nextReady).filter(ok))) },
    sleepThatNight: { afterDaysLikeToday: dur(mean(like.map((r) => r.night).filter(ok))), afterAllDays: dur(mean(all.map((r) => r.night).filter(ok))) },
    note: "A description of his own days (counts and averages), not a tested effect: say 'on N of your M days like this', never 'causes'." };
}

// ---------- the live strain nudge (v13.3) ----------
// Few, well-timed, never nagging (Steven: no figures in a push; code decides and words it). At most ONE a day, and only when
// he can still act on it and wouldn't get there anyway:
//   short: mid-afternoon to early evening, short of today's window by a real margin, a usual rest-of-day wouldn't close it,
//          he doesn't usually train later on this weekday, and it isn't a recovery day (staying under is fine then);
//   over:  past the top of the window on a recovery day.
// Neither within two hours of an after-workout push (that brief already says what the rest of the day needs).
// Never in illness/travel mode (the target is paused), never on stale data. Quiet hours are applied by duePushes.
// v13.4 tuning (orchestrator's replay on his data, 30 days: 16–19 "short" sends at 16:30/18:00 with one fixed line). His
// windows usually sit well above his ordinary full day, so being short is his normal state; a nudge is only worth it when
// the gap is closable with a walk or a short session (maxGap), and never more than weekMax in any 7 days (either kind).
export const NUDGE = { from: 15 * 60 + 30, to: 19 * 60, overFrom: 12 * 60, overTo: 20 * 60, minGap: 1, maxGap: 3, weekMax: 2, stale: 75 };
export function nudge(M, i, nowMin, { recentWorkoutPush = false, sentThisWeek = 0 } = {}) {
  const d = M.days[i], T = d?.target, skip = (why) => ({ skip: why });
  if (!d || !T) return skip("no target yet");
  if (T.paused || d.away) return skip("illness/travel mode: targets and nudges are paused");
  if (!ok(d.strain)) return skip("no strain yet today");
  if (d.partialAt == null && !(ok(d.hrEnd) && nowMin - d.hrEnd <= NUDGE.stale)) return skip("today's heart-rate data is over an hour old");
  // v13.4: an after-workout push in the last two hours already said what the rest of the day needs (either kind)
  if (recentWorkoutPush) return skip("the after-workout push already covered it");
  if (sentThisWeek >= NUDGE.weekMax) return skip(`already ${sentThisWeek} nudges in the last 7 days`);
  const F = soFar(M, i, nowMin), url = "/#?coach=day", actions = [{ action: "a1", title: "Day so far", url }, { action: "a2", title: "Target", url: "/#target" }];
  if (d.strain > T.hi) {
    if (T.step !== 0) return skip("past the window, but not a recovery day");
    if (nowMin < NUDGE.overFrom || nowMin >= NUDGE.overTo) return skip("outside the nudge hours");
    return { kind: "over", until: NUDGE.overTo, facts: F, msg: { title: "Enough for a recovery day", body: "You've gone past today's window on a low-recovery day. Keep the rest of it easy. Tap for what tonight needs.", url, actions } };
  }
  if (d.strain >= T.lo) return skip("inside today's window");
  if (nowMin < NUDGE.from || nowMin >= NUDGE.to) return skip("outside the nudge hours");
  if (T.step === 0) return skip("a recovery day: fine to stay under the window");
  if (T.lo - d.strain < NUDGE.minGap) return skip("close enough to the window");
  if (T.lo - d.strain > NUDGE.maxGap) return skip("too far from the window to close this evening (his usual state: not worth a nudge)");
  if (ok(F.finishIfTheRestOfTodayIsLikeAUsualDay) && F.finishIfTheRestOfTodayIsLikeAUsualDay >= T.lo) return skip("on course: a usual rest of the day reaches the window");
  const wd = weekday(d.date), same = M.days.slice(Math.max(0, i - 70), i).filter((q) => weekday(q.date) === wd && !q.away).slice(-8), later = same.filter((q) => (q.acts || []).some((a) => a.cat !== "walk" && a.start >= nowMin)).length;
  if (same.length >= 4 && later * 2 >= same.length) return skip(`he usually trains later on ${wd}s (${later} of the last ${same.length})`);
  const w = walkFor(M, i, T.lo), walk = w && w.minutes <= 60;
  return { kind: "short", until: NUDGE.to + 30, facts: { ...F, walkMinutesToReachTheWindow: w?.minutes ?? null, laterSessionsOnThisWeekday: `${later} of ${same.length}` },
    msg: T.step === 2
      ? { title: "Room left for today's harder day", body: walk ? "This morning asked for a harder day and you're close to its window. A brisk walk this evening would get you there. Tap for how long." : "This morning asked for a harder day and you're close to its window. A short session this evening would get you there. Tap for the day so far.", url, actions }
      : { title: "Close to today's window", body: walk ? "A brisk walk this evening would take you into today's strain window. Tap for how long at your usual pace." : "A short walk or easy session this evening would take you into today's strain window. Tap for the day so far.", url, actions } };
}
