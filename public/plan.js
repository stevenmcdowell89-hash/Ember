// Weekly plans (v14.0, v4 round 1). Ember's own code, no AI. Shared by the phone (public/app.js) and, from round 2, the
// Worker (coach and push plan facts), so everything here is pure: (model, plans, journal) in, numbers out.
//
// Steven's rules (task "Version 4.0", 19–20 Nov):
// - a plan is a list of specific pieces, each picked from a catalogue in three sections (Metrics, Behaviours, Activities, as
//   WHOOP does) with a value; each piece is measured on its own from what Ember records (the journal is the only manual
//   input); the plan is met when every piece is met;
// - pieces are habits he controls ("plans are basically habit trackers"): no outcome pieces (readiness colour, HRV, resting
//   HR, VO₂ max). Goals like "raise my VO₂ max" become habit pieces (AI drafting, round 2);
// - one plan at a time; replacing it is an explicit confirm, and the old plan is kept, marked replaced;
// - stored as configuration (D1 input kind "plan", one row per plan), never as an AI memory or a prompt.
// Defaults (r62 spec): Sun–Sat weeks; a part week scales count and total targets to the days left; a mid-week replace closes
// the old week as "replaced", never "missed"; up to 6 pieces; the safety rules warn and never block; illness/travel days
// (d.away) leave the week, so the targets scale down with them.
//
// Days: Ember's day rows hold the night that ended that morning (d.total, d.onset, d.wake). A plan week Sun–Sat therefore
// counts the nights that end Sunday to Saturday morning, so every piece is final by the end of Saturday. Journal entries
// are keyed by their evening, so a behaviour piece counts the evenings Sunday to Saturday.

import { JOURNAL_CATALOG, journalItem, entryTracked } from "./patterns.js";

export const PLAN_V = "plans v1";
export const MAX_PIECES = 6;
export const SECTIONS = [
  { k: "metrics", name: "Metrics", txt: "Numbers Ember already measures that you drive directly: sleep, steps, training time." },
  { k: "behaviours", name: "Behaviours", txt: "Things from your evening journal: do more of one, or go without another." },
  { k: "activities", name: "Activities", txt: "Recorded sessions by type and count, e.g. 3 runs or 2 padel sessions." },
];
// Journal items that are usually something to go without (the picker offers "No …" first for these).
export const AVOID = new Set(["alcohol", "caffeine", "meal", "heavymeal", "sugar", "screens", "latework", "lateTV", "stress", "anxious", "longday", "conflict", "lowwater", "dehydrated", "painkiller", "melatonin", "antihist"]);
export const ACT_CATS = { any: ["session", "sessions", "Any session"], strength: ["strength session", "strength sessions", "Strength"], padel: ["padel session", "padel sessions", "Padel"], run: ["run", "runs", "Run"], ride: ["ride", "rides", "Ride"], walk: ["recorded walk", "recorded walks", "Walk"], other: ["other session", "other sessions", "Other"] };

// ---------- small helpers ----------
const ok = (v) => v != null && Number.isFinite(v);
const addD = (s, k) => { const t = new Date(s + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const dowOf = (s) => new Date(s + "T12:00:00Z").getUTCDay();
export const weekStartOf = (date) => addD(date, -dowOf(date)); // the Sunday on or before
export const weekDates = (ws) => Array.from({ length: 7 }, (_, k) => addD(ws, k));
const pad = (n) => String(n).padStart(2, "0");
// clock minutes are relative to midnight of the morning (−60 = 23:00 the evening before), like d.onset
export const clockTxt = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(x / 60)) + ":" + pad(x % 60); };
const hmTxt = (min) => (ok(min) ? `${Math.floor(min / 60)}h ${pad(Math.round(min % 60))}m` : "–");
const n0 = (v) => (ok(v) ? Math.round(v).toLocaleString("en-GB") : "–");
const median = (a) => { const b = a.filter(ok).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const roundTo = (v, s) => Math.round(v / s) * s;
const nights = (n) => (n === 1 ? "night" : "nights"), days = (n) => (n === 1 ? "day" : "days"), eves = (n) => (n === 1 ? "evening" : "evenings");
const actsOf = (d) => (d?.acts || []);
const isRest = (d) => !actsOf(d).some((a) => a.cat !== "walk");

// ---------- the catalogue ----------
// kind: "count" = days (or evenings) meeting a condition, target n a week · "total" = a weekly sum, target x · "avg" = the
// week's daily average, target x · "end" = the value at the end of the week.
// day(d, v, ctx) returns true/false/null (count) or a number/null (total, avg). Fields drive the build screen's inputs.
const F = {
  n: (max = 7, lbl = "Days a week") => ({ k: "n", label: lbl, min: 1, max, step: 1, fmt: (v) => String(v) }),
  bed: { k: "t", label: "Asleep by", min: -180, max: 90, step: 15, fmt: clockTxt },
  up: { k: "t", label: "Up by", min: 240, max: 600, step: 15, fmt: clockTxt },
};
export const CATALOG = [
  // Metrics
  { type: "sleepAvg", title: () => "Hours of sleep", sec: "metrics", grp: "Sleep", pick: "Hours of sleep (a night, on average)", kind: "avg", unit: "min",
    fields: [{ k: "x", label: "Hours a night", min: 360, max: 540, step: 5, fmt: hmTxt }],
    day: (d) => (ok(d.total) ? d.total : null), fmt: hmTxt, label: (v) => `Sleep ${hmTxt(v.x)} a night`, short: (v) => `${hmTxt(v.x)} sleep`,
    from: "Garmin sleep: time asleep for each night, averaged over the nights in the week.", go: "m/sleep" },
  { type: "asleepBy", title: (v) => `Asleep by ${clockTxt(v.t)}`, sec: "metrics", grp: "Sleep", pick: "Asleep by a time, on N nights", kind: "count", unit: "nights",
    fields: [F.bed, F.n(7, "Nights a week")], day: (d, v) => (ok(d.onset) ? d.onset <= v.t : null), fmtDay: (d) => (ok(d.onset) ? clockTxt(d.onset) : "–"),
    label: (v) => `Asleep by ${clockTxt(v.t)} on ${v.n} ${nights(v.n)}`, short: (v) => `Asleep by ${clockTxt(v.t)} ×${v.n}`,
    from: "Garmin sleep start for each night (judged the next morning).", go: "consistency" },
  { type: "upBy", title: (v) => `Up by ${clockTxt(v.t)}`, sec: "metrics", grp: "Sleep", pick: "Up by a time, on N mornings", kind: "count", unit: "mornings",
    fields: [F.up, F.n(7, "Mornings a week")], day: (d, v) => (ok(d.wake) ? d.wake <= v.t : null), fmtDay: (d) => (ok(d.wake) ? clockTxt(d.wake) : "–"),
    label: (v) => `Up by ${clockTxt(v.t)} on ${v.n} ${v.n === 1 ? "morning" : "mornings"}`, short: (v) => `Up by ${clockTxt(v.t)} ×${v.n}`,
    from: "Garmin sleep end for each morning.", go: "consistency" },
  { type: "sri", title: () => "Sleep regularity", sec: "metrics", grp: "Sleep", pick: "Sleep regularity (SRI) at least", kind: "end", unit: "SRI",
    fields: [{ k: "x", label: "Regularity (SRI)", min: 60, max: 95, step: 1, fmt: (v) => String(v) }],
    day: (d) => (ok(d.sri) ? d.sri : null), fmt: (v) => (ok(v) ? String(Math.round(v)) : "–"), label: (v) => `Sleep regularity ${v.x}+`, short: (v) => `Regularity ${v.x}+`,
    from: "Ember's sleep regularity index over the last 7 nights, read at the end of the week (Saturday).", go: "consistency" },
  { type: "steps", title: () => "Daily steps", sec: "metrics", grp: "Movement", pick: "Steps a day (on average)", kind: "avg", unit: "steps",
    fields: [{ k: "x", label: "Steps a day", min: 3000, max: 20000, step: 500, fmt: n0 }],
    day: (d, v, c) => (ok(d.steps) && !(c?.today && d.date === c.today) ? d.steps : null), fmt: n0, label: (v) => `${n0(v.x)} steps a day`, short: (v) => `${n0(v.x)} steps`,
    from: "Garmin steps, averaged over the finished days of the week (today counts once it's over).", go: "m/steps" },
  { type: "stepDays", title: (v) => `${n0(v.x)}+ step days`, sec: "metrics", grp: "Movement", pick: "Days over a step count", kind: "count", unit: "days",
    fields: [{ k: "x", label: "Steps", min: 3000, max: 25000, step: 500, fmt: n0 }, F.n()], day: (d, v) => (ok(d.steps) ? d.steps >= v.x : null), fmtDay: (d) => n0(d.steps),
    label: (v) => `${n0(v.x)}+ steps on ${v.n} ${days(v.n)}`, short: (v) => `${n0(v.x)}+ steps ×${v.n}`, from: "Garmin steps for each day.", go: "m/steps" },
  { type: "exMin", title: () => "Session time", sec: "metrics", grp: "Training", pick: "Session time a week (whole sessions)", kind: "total", unit: "min",
    fields: [{ k: "x", label: "Minutes a week", min: 30, max: 900, step: 10, fmt: (v) => v + " min" }],
    day: (d) => actsOf(d).reduce((s, a) => s + (a.dur || 0), 0), fmt: (v) => (ok(v) ? Math.round(v) + " min" : "–"), label: (v) => `${v.x} min of session time a week`, short: (v) => `${v.x} min sessions`,
    from: "The whole length of every session recorded on your watch (not the same as Movement's exercise minutes, which count heart-rate zone minutes against the WHO guideline).", go: "training" },
  { type: "z45", title: () => "Zones 4–5 minutes", sec: "metrics", grp: "Training", pick: "Heart rate zones 4–5 (minutes a week)", kind: "total", unit: "min",
    fields: [{ k: "x", label: "Minutes a week", min: 5, max: 180, step: 5, fmt: (v) => v + " min" }],
    day: (d) => d.z45 || 0, fmt: (v) => (ok(v) ? Math.round(v) + " min" : "–"), label: (v) => `${v.x} min in zones 4–5 a week`, short: (v) => `${v.x} min zone 4–5`,
    from: "Minutes in heart-rate zones 4–5 during recorded sessions.", go: "training" },
  { type: "z13", title: () => "Zones 1–3 minutes", sec: "metrics", grp: "Training", pick: "Heart rate zones 1–3 (minutes a week)", kind: "total", unit: "min",
    fields: [{ k: "x", label: "Minutes a week", min: 30, max: 900, step: 10, fmt: (v) => v + " min" }],
    day: (d) => d.z13 || 0, fmt: (v) => (ok(v) ? Math.round(v) + " min" : "–"), label: (v) => `${v.x} min in zones 1–3 a week`, short: (v) => `${v.x} min zone 1–3`,
    from: "Minutes in heart-rate zones 1–3 during recorded sessions.", go: "training" },
  { type: "strengthMin", title: () => "Strength time", sec: "metrics", grp: "Training", pick: "Strength activity time (minutes a week)", kind: "total", unit: "min",
    fields: [{ k: "x", label: "Minutes a week", min: 15, max: 400, step: 5, fmt: (v) => v + " min" }],
    day: (d) => d.strengthMin || 0, fmt: (v) => (ok(v) ? Math.round(v) + " min" : "–"), label: (v) => `${v.x} min of strength a week`, short: (v) => `${v.x} min strength`,
    from: "The length of strength sessions recorded on your watch (Garmin's strength training type). Sets you log in Ember attach to those sessions, so a lift needs the watch session to count here.", go: "training" },
  { type: "strainDays", title: () => "Days in your strain window", sec: "metrics", grp: "Training", pick: "Days in your strain window", kind: "count", unit: "days",
    fields: [F.n()], day: (d) => (d.target?.state ? d.target.state === "in" : null), fmtDay: (d) => (ok(d.strain) ? d.strain.toFixed(1) : "–"),
    label: (v) => `In the strain window on ${v.n} ${days(v.n)}`, short: (v) => `Strain window ×${v.n}`,
    from: "Each day's strain against that day's target window (± 1). Today counts once you're in it; days in illness/travel mode don't count.", go: "target" },
  { type: "restDays", title: () => "Rest days", sec: "metrics", grp: "Training", pick: "Rest days (no training session)", kind: "count", unit: "days",
    fields: [F.n(7)], day: (d) => isRest(d), fmtDay: (d) => (isRest(d) ? "rest" : actsOf(d).filter((a) => a.cat !== "walk").length + " session"),
    label: (v) => `${v.n} rest ${days(v.n)}`, short: (v) => `${v.n} rest ${days(v.n)}`,
    from: "Days with no recorded session other than a walk.", go: "training", restLike: true },
  // Behaviours (the journal)
  { type: "jyes", title: (v, c) => journalItem(v.k, c?.custom).name, sec: "behaviours", grp: "Journal", pick: "Do a behaviour on N evenings", kind: "count", unit: "evenings", journal: true,
    fields: [{ k: "k", label: "Behaviour", journal: true }, F.n(7, "Evenings a week")],
    label: (v, c) => `${journalItem(v.k, c?.custom).name} on ${v.n} ${eves(v.n)}`, short: (v, c) => `${journalItem(v.k, c?.custom).name} ×${v.n}`,
    from: "Your evening journal: evenings you ticked it. Evenings you didn't log don't count either way.", go: "journal" },
  { type: "jno", title: (v, c) => noName(v.k, c), sec: "behaviours", grp: "Journal", pick: "Go without a behaviour on N evenings", kind: "count", unit: "evenings", journal: true,
    fields: [{ k: "k", label: "Behaviour", journal: true }, F.n(7, "Evenings a week")],
    label: (v, c) => `${noName(v.k, c)} on ${v.n} ${eves(v.n)}`, short: (v, c) => `${noName(v.k, c)} ×${v.n}`,
    from: "Your evening journal: evenings you logged without ticking it. Evenings you didn't log don't count either way.", go: "journal" },
  // Activities
  { type: "act", title: (v) => (v.cat === "any" ? "Training sessions" : ACT_CATS[v.cat] ? ACT_CATS[v.cat][2] + " sessions" : "Sessions").replace("Run sessions", "Runs").replace("Ride sessions", "Rides").replace("Walk sessions", "Recorded walks"), sec: "activities", grp: "Activities", pick: "Sessions of a type a week", kind: "total", unit: "sessions",
    fields: [{ k: "cat", label: "Type", cats: true }, { k: "n", label: "Sessions a week", min: 1, max: 14, step: 1, fmt: String }],
    day: (d, v) => actsOf(d).filter((a) => v.cat === "any" ? a.cat !== "walk" : a.cat === v.cat).length, fmt: (v) => (ok(v) ? Math.round(v) + (Math.round(v) === 1 ? " session" : " sessions") : "–"),
    label: (v) => `${v.n} ${(ACT_CATS[v.cat] || ACT_CATS.other)[v.n === 1 ? 0 : 1]} a week`, short: (v) => `${v.n} ${(ACT_CATS[v.cat] || ACT_CATS.other)[v.n === 1 ? 0 : 1]}`,
    from: "Sessions recorded on your watch, by Garmin's activity type (any session = everything except walks).", go: "training", target: (v) => v.n },
];
const noName = (k, c) => { const it = journalItem(k, c?.custom); return k === "caffeine" ? "No caffeine after 2 pm" : "No " + it.name.charAt(0).toLowerCase() + it.name.slice(1); };
export const pieceDef = (type) => CATALOG.find((x) => x.type === type) || null;
const tgtOf = (p) => { const D = pieceDef(p.type); return D.target ? D.target(p.v) : D.kind === "count" ? p.v.n : p.v.x; };

// Journal piece day values: an evening counts only if it was logged and the behaviour was tracked that evening.
function jDay(p, date, journal) {
  const e = journal?.[date]; if (!e || !Array.isArray(e.tags)) return null;
  const has = e.tags.includes(p.v.k); if (!has && !entryTracked(e).includes(p.v.k)) return null;
  return p.type === "jyes" ? has : !has;
}
function dayValue(p, d, date, ctx) {
  const D = pieceDef(p.type);
  if (D.journal) return jDay(p, date, ctx.journal);
  return d ? D.day(d, p.v, ctx) : null;
}

// ---------- validation (the AI drafts in round 2 go through the same check) ----------
export function cleanPiece(p, ctx = {}) {
  const D = p && pieceDef(p.type); if (!D) return null;
  const v = {};
  for (const f of D.fields) {
    const x = p.v?.[f.k];
    if (f.journal) { if (typeof x !== "string" || !x || x.length > 40) return null; if (!JOURNAL_CATALOG.some((j) => j.k === x) && !(ctx.custom || []).some((j) => j.k === x)) return null; v[f.k] = x; }
    else if (f.cats) { if (!ACT_CATS[x]) return null; v[f.k] = x; }
    else { const n = Number(x); if (!Number.isFinite(n)) return null; v[f.k] = clamp(roundTo(n, f.step), f.min, f.max); }
  }
  return { sec: D.sec, type: D.type, v };
}
export const pieceKey = (p) => p.type + (p.v.k ? ":" + p.v.k : "") + (p.v.cat ? ":" + p.v.cat : "");
export function cleanPlan(pieces, ctx) {
  const out = [], seen = new Set();
  for (const p of pieces || []) { const c = cleanPiece(p, ctx); if (!c) continue; const k = pieceKey(c); if (seen.has(k)) continue; seen.add(k); out.push(c); if (out.length >= MAX_PIECES) break; }
  return out;
}

// ---------- the store ----------
// input kind "plan": one row per plan, key = its id. Never deleted; a replaced plan gets end (exclusive) + endHow.
export const planList = (inp) => Object.values(inp || {}).filter((p) => p && Array.isArray(p.pieces) && /^\d{4}-\d\d-\d\d$/.test(p.start)).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : (a.at || "") < (b.at || "") ? -1 : 1));
export const currentPlan = (inp) => planList(inp).filter((p) => !p.end).pop() || null;
// What to write when he confirms: the new plan, and the old one closed as replaced (same day, so its week never counts as missed).
// meta (v14.3): { source: "picked" | "ai" | "quick", goal } — the goal is what an AI draft aims at, shown, never scored.
export function startPlan(inp, pieces, today, nowIso, meta = {}) {
  const cur = currentPlan(inp), id = "p" + today.replace(/-/g, "") + "-" + (planList(inp).length + 1);
  const writes = [], goal = typeof meta.goal === "string" && meta.goal.trim() ? meta.goal.trim().slice(0, 80) : null;
  if (cur) writes.push([cur.id, { ...cur, end: today, endHow: "replaced", endAt: nowIso }]);
  writes.push([id, { id, v: PLAN_V, pieces, start: today, end: null, at: nowIso, source: meta.source || "picked", ...(goal ? { goal } : {}) }]);
  return writes;
}

// ---------- measuring ----------
// One piece over one Sun–Sat week. inPlan(date) says which days the plan covers (start ≤ date < end); illness/travel days
// leave the week. The target scales with the days left for counts and totals; averages and the end value don't scale.
export function evalPiece(p, ws, ctx, inPlan = () => true) {
  const D = pieceDef(p.type), dates = weekDates(ws), today = ctx.today, base = tgtOf(p);
  const rows = dates.map((date) => {
    const d = ctx.byDate[date], away = !!d?.away, covered = inPlan(date), future = date > today;
    const active = covered && !away;
    return { date, d, away, covered, active, future, isToday: date === today, val: active && !future ? dayValue(p, d, date, ctx) : null };
  });
  const act = rows.filter((r) => r.active), nAct = act.length, frac = nAct / 7;
  const res = { type: p.type, kind: D.kind, nAct, part: nAct < 7 && nAct > 0, rows, closed: dates[6] < today };
  if (!nAct) return { ...res, state: rows.some((r) => r.covered && r.away) ? "paused" : "off", target: base, has: null };
  if (D.kind === "count") {
    const target = Math.min(nAct, Math.max(1, Math.ceil(base * frac - 1e-9)));
    const has = act.filter((r) => r.val === true).length;
    const left = act.filter((r) => r.future || (r.isToday && r.val !== true)).length;
    const done = act.filter((r) => r.date < today).length, exp = target * (done / nAct);
    let state = has >= target ? "met" : res.closed ? "missed" : has + left < target ? "out" : has >= Math.floor(exp + 1e-9) ? "on" : "behind";
    // v17.0 (Steven 20 Nov 23:16, "consistency on what 'on track' means"): one meaning everywhere, pace-based: at or ahead of
    // where you'd need to be by now. A piece not started yet with nothing due yet is on track (v14.4's "to do" is gone).
    return { ...res, target, has, left, state, need: Math.max(0, target - has) };
  }
  if (D.kind === "total") {
    const target = Math.max(D.type === "act" ? 1 : 1, Math.round(base * frac));
    const has = act.reduce((s, r) => s + (ok(r.val) ? r.val : 0), 0);
    const done = act.filter((r) => r.date < today).length, exp = target * (done / nAct);
    let state = has >= target ? "met" : res.closed ? "missed" : has >= exp * 0.9 - 1e-9 ? "on" : "behind";
    return { ...res, target, has, state, need: Math.max(0, target - has), left: act.filter((r) => r.date >= today).length };
  }
  if (D.kind === "avg") {
    const vals = act.map((r) => r.val).filter(ok), has = vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
    // v14.2: today's value so far (steps leave today out of the average until it's over), so a plan started today isn't "no data"
    const tr = act.find((r) => r.isToday), sofar = tr?.d && !ok(tr.val) && D.day ? D.day(tr.d, p.v, {}) : null;
    const state = has == null ? (res.closed ? "missed" : "on") : has >= base - 1e-9 ? (res.closed ? "met" : "on") : res.closed ? "missed" : "behind";
    return { ...res, target: base, has, n: vals.length, state, sofar: ok(sofar) ? sofar : null };
  }
  // "end": the last active day's value with data
  const last = act.filter((r) => ok(r.val)).pop(), has = last ? last.val : null;
  const state = has == null ? (res.closed ? "missed" : "on") : has >= base ? (res.closed ? "met" : "on") : res.closed ? "missed" : "behind";
  return { ...res, target: base, has, state };
}
const GOOD = new Set(["met", "on", "todo"]);
// The whole plan over one week. Status: met / missed / replaced / paused (closed weeks); on / behind (the current week).
export function evalWeek(plan, ws, ctx) {
  const end = plan.end || "9999-12-31", inPlan = (date) => date >= plan.start && date < end;
  const P = plan.pieces.map((p) => ({ p, r: evalPiece(p, ws, ctx, inPlan) }));
  const live = P.filter((x) => x.r.state !== "off" && x.r.state !== "paused"), we = addD(ws, 6), closed = we < ctx.today;
  const replaced = plan.end && plan.end <= we; // a replaced or ended plan's last week never counts as missed
  const onTrack = live.filter((x) => GOOD.has(x.r.state)).length, met = live.filter((x) => x.r.state === "met").length;
  let status;
  if (!live.length) status = P.some((x) => x.r.state === "paused") ? "paused" : "off";
  else if (replaced) status = plan.endHow === "ended" ? "ended" : "replaced";
  else if (closed) status = met === live.length ? "met" : "missed";
  else status = met === live.length ? "met" : onTrack === live.length ? "on" : "behind";
  return { ws, we, plan, pieces: P, n: live.length, onTrack, met, status, closed, part: P.some((x) => x.r.part) };
}
// Context from the model: byDate, today, journal, custom journal items.
export const planCtx = (M, journal = {}, custom = []) => ({ byDate: M.byDate || Object.fromEntries(M.days.map((d) => [d.date, d])), today: M.today.date, journal, custom, days: M.days });

// Plan history: every closed week of every plan (newest first), and "weeks met" over the scored ones (met or missed).
export function planHistory(inp, ctx, maxWeeks = 26) {
  const out = [], thisWs = weekStartOf(ctx.today);
  for (const plan of planList(inp).reverse()) {
    let ws = weekStartOf(plan.start), k = 0;
    const last = plan.end ? weekStartOf(addD(plan.end, -1)) : thisWs;
    for (let w = last; w >= ws && k < maxWeeks; w = addD(w, -7), k++) { if (w === thisWs && !plan.end) continue; out.push(evalWeek(plan, w, ctx)); }
  }
  out.sort((a, b) => (a.ws < b.ws ? 1 : a.ws > b.ws ? -1 : 0));
  const scored = out.filter((w) => w.closed && (w.status === "met" || w.status === "missed"));
  return { weeks: out, scored, met: scored.filter((w) => w.status === "met").length };
}

// A piece's own weekly value, ignoring any plan (for "your usual" and the piece page's chart). null = no data that week.
export function weekValue(p, ws, ctx) {
  const r = evalPiece(p, ws, ctx); if (r.state === "off" || r.state === "paused") return null;
  if (r.kind === "count") { const known = r.rows.filter((x) => x.active && !x.future && x.val != null).length; return known ? r.has : null; }
  return r.has;
}
// Your usual: the median of the last 8 complete weeks (illness/travel weeks left out).
export function usual(p, ctx, weeks = 8) { return usualInfo(p, ctx, weeks).med; }
// The same, plus how many of those weeks had any (so "usual 0" can say "some in 3 of 8 weeks").
export function usualInfo(p, ctx, weeks = 8) {
  const ws0 = weekStartOf(ctx.today), vals = [];
  for (let k = 1; k <= weeks; k++) { const w = addD(ws0, -7 * k); if (ctx.days?.length && w < ctx.days[0].date) break; vals.push(weekValue(p, w, ctx)); }
  const known = vals.filter(ok);
  return { med: median(vals), weeks: known.length, withAny: known.filter((v) => v > 0).length };
}

// A starting value for a new piece: your usual, rounded to the field's step, at least the minimum. For journal and activity
// pieces, at least 1.
export function suggestPiece(type, ctx, extra = {}) {
  const D = pieceDef(type), v = { ...extra };
  for (const f of D.fields) if (v[f.k] == null && !f.journal && !f.cats) v[f.k] = f.k === "t" ? (type === "asleepBy" ? -60 : 420) : f.k === "n" ? 3 : f.min;
  if (D.journal && !v.k) v.k = type === "jno" ? "alcohol" : "stretch";
  if (D.type === "act" && !v.cat) v.cat = "any";
  if ((type === "asleepBy" || type === "upBy") && extra.t == null) { const vals = ctx.days.slice(-56).map((d) => (type === "asleepBy" ? d.onset : d.wake)).filter(ok); const m = median(vals); if (m != null) v.t = clamp(roundTo(m, 15), D.fields[0].min, D.fields[0].max); }
  if (type === "stepDays") v.x = 10000;
  const u = usual({ type, v }, ctx), f = D.fields.find((q) => q.k === (D.kind === "count" || type === "act" ? "n" : "x"));
  if (u != null && f && extra[f.k] == null) v[f.k] = clamp(roundTo(Math.max(u, f.min), f.step), f.min, f.max);
  if ((D.journal || type === "act") && !(v.n >= 1)) v.n = 1;
  return { sec: D.sec, type, v };
}
// One step up (the Sunday review's "Step up"): counts +1 (to 7), minutes ~+10%, sleep +10 min, steps +500, SRI +2.
export function stepUp(p) {
  const D = pieceDef(p.type), v = { ...p.v }, f = (k) => D.fields.find((q) => q.k === k);
  if ("n" in v) v.n = Math.min(f("n").max, v.n + 1);
  else if (p.type === "sleepAvg") v.x = Math.min(f("x").max, v.x + 10);
  else if (p.type === "steps") v.x = Math.min(f("x").max, v.x + 500);
  else if (p.type === "sri") v.x = Math.min(f("x").max, v.x + 2);
  else if ("x" in v) v.x = Math.min(f("x").max, roundTo(v.x * 1.1, f("x").step) > v.x ? roundTo(v.x * 1.1, f("x").step) : v.x + f("x").step);
  return { ...p, v };
}

// ---------- the safety rules: they warn, never block ----------
const TRAINING = new Set(["exMin", "z45", "z13", "strengthMin", "act", "strainDays"]);
export function planWarnings(pieces, ctx, M) {
  const W = [], step = [];
  for (const p of pieces) {
    const D = pieceDef(p.type), u = usual(p, ctx), t = tgtOf(p);
    const rest = D.restLike, above = u == null ? null : rest ? t - u : t - u;
    const isNew = u == null ? !D.journal : above > (D.kind === "count" || p.type === "act" ? 0.5 : Math.max(u * 0.1, (D.fields.find((f) => f.k === "x")?.step || 1)));
    if (isNew) step.push(D.label(p.v, ctx));
    if (TRAINING.has(p.type) && u != null && u > 0 && t > u * 1.15 && !(D.kind === "count" && t - u <= 1)) W.push(`${D.label(p.v, ctx)} is more than 15% above your usual (${D.kind === "total" && p.type !== "act" ? Math.round(u) + " min" : Math.round(u * 10) / 10}). Step-ups of 10–15% a week are easier to recover from.`);
  }
  if (step.length > 1) W.unshift(`${step.length} pieces ask for more than you usually do. Plans tend to stick better with one new habit at a time; you can still start it.`);
  const trainUp = pieces.some((p) => TRAINING.has(p.type) && !pieceDef(p.type).restLike && (usual(p, ctx) ?? 0) < tgtOf(p));
  const d = M?.today, ratio = M?.days?.[M.days.length - 2]?.ratio;
  if (trainUp && ratio != null && ratio > 1.3) W.push(`Your load ratio is ${ratio.toFixed(2)}× (ramping). Stepping training up now adds to it; consider holding this week.`);
  if (trainUp && d?.health?.level === "red") W.push("The health monitor shows possible illness this morning. Consider illness mode (it pauses the plan) before stepping training up.");
  return W;
}
// v14.2: the piece's name (title) and its aim as a short phrase, for the plan screens' two-line rows.
export const pieceTitle = (p, c) => { const D = pieceDef(p.type); return D.title ? D.title(p.v, c) : D.label(p.v, c); };
export function aimTxt(p) {
  const D = pieceDef(p.type), v = p.v, t = tgtOf(p);
  if (p.type === "act") return `${t} a week`;
  if (D.kind === "count") return `${t} ${t === 1 ? D.unit.replace(/s$/, "") : D.unit} a week`;
  if (D.kind === "total") return `${D.fmt(t)} a week`;
  if (D.kind === "avg") return `${D.fmt(t)} ${p.type === "sleepAvg" ? "a night" : "a day"}, on average`;
  return `${D.fmt(t)}+ at the end of the week`;
}
export const PIECE_STATE = { met: "done", on: "on track", todo: "to do", behind: "behind", out: "out of reach", missed: "missed", paused: "paused", off: "not in plan" };
// One line of pace for a piece in the current week.
const p0 = (x) => x.p.type === "act";
export function paceLine(x, ctx) {
  const D = pieceDef(x.p.type), r = x.r, v = x.p.v;
  if (r.state === "paused") return "Paused: illness/travel mode.";
  if (r.state === "off") return "Not part of the plan this week.";
  if (D.kind === "count") {
    const u = r.target === 1 ? D.unit.replace(/s$/, "") : D.unit;
    if (r.state === "met") return `${r.has} of ${r.target} ${u}: done for the week.`;
    if (r.state === "out") return `${r.has} of ${r.target} ${u}; ${r.left} ${r.left === 1 ? "day" : "days"} left, so this one can't be met this week.`;
    if (r.state === "missed") return `${r.has} of ${r.target} ${u}.`;
    return `${r.has} of ${r.target} ${u} so far · ${r.need} more in ${r.left} ${r.left === 1 ? "day" : "days"}.`;
  }
  if (D.kind === "total" && p0(x)) {
    const u = r.target === 1 ? "session" : "sessions", n = (v) => Math.round(v);
    if (r.state === "met") return `${n(r.has)} of ${r.target} ${u}: done for the week.`;
    if (r.state === "missed") return `${n(r.has)} of ${r.target} ${u}.`;
    return `${n(r.has)} of ${r.target} ${u} so far · ${n(r.need)} more${r.left ? ` in ${r.left} ${r.left === 1 ? "day" : "days"}` : ""}.`;
  }
  if (D.kind === "total") {
    const f = D.fmt;
    if (r.state === "met") return `${f(r.has)} of ${f(r.target)}: done for the week.`;
    if (r.state === "missed") return `${f(r.has)} of ${f(r.target)}.`;
    return `${f(r.has)} of ${f(r.target)} so far · ${f(r.need)} to go${r.left ? ` in ${r.left} ${r.left === 1 ? "day" : "days"}` : ""}.`;
  }
  const f = D.fmt;
  if (r.has == null && ok(r.sofar)) return `${f(r.sofar)} so far today. The average starts once today is over (finished days only).`;
  if (r.has == null) return r.state === "missed" ? "No data this week." : "No data yet this week.";
  return D.kind === "avg" ? `${f(r.has)} on average over ${r.n} ${r.n === 1 ? "day" : "days"} (aim ${f(r.target)}).` : `${f(r.has)} now (aim ${f(r.target)}+).`;
}

// ---------- sample mode: a demo plan and a little journal, memory only ----------
export function samplePlan(days) {
  if (!days?.length) return { plan: {}, journal: {} };
  const today = days[days.length - 1].date, start = addD(weekStartOf(today), -21);
  const plan = { id: "p-sample", v: PLAN_V, start, end: null, at: start + "T08:00:00Z", source: "sample", pieces: [
    { sec: "metrics", type: "sleepAvg", v: { x: 425 } }, { sec: "metrics", type: "z45", v: { x: 30 } },
    { sec: "behaviours", type: "jno", v: { k: "alcohol", n: 5 } }, { sec: "activities", type: "act", v: { cat: "strength", n: 2 } }] };
  const journal = {}; let s = 7;
  for (const d of days.slice(-35)) { if (d.date >= today) continue; s = (s * 9301 + 49297) % 233280; const r = s / 233280; if (r < 0.15) continue;
    journal[d.date] = { tags: r < 0.38 ? ["alcohol"] : r < 0.5 ? ["caffeine"] : [], amt: r < 0.38 ? { alcohol: 2 } : {}, time: r >= 0.38 && r < 0.5 ? { caffeine: "15:00" } : {}, tracked: ["alcohol", "caffeine", "meal", "stress", "screens", "travel", "ill"], at: d.date + "T21:30:00Z" }; }
  return { plan: { [plan.id]: plan }, journal };
}

// ---------- v14.3 (v4 round 2): the AI's view of the catalogue, and plan facts for the coach ----------
// The catalogue as the drafting model sees it: every piece type, its fields with ranges, and his usual. The model may only
// return these types; everything it returns goes through cleanPlan (Steven 19 Nov: "built through the same configuration").
export function catalogueForAI(ctx, cats = Object.keys(ACT_CATS)) {
  return CATALOG.map((D) => {
    const s = suggestPiece(D.type, ctx), u = D.journal ? null : usualInfo(s, ctx);
    const fields = D.fields.map((f) => f.journal ? { k: f.k, what: "journal behaviour key (see journalItems)" } : f.cats ? { k: f.k, what: "activity type", options: cats } : { k: f.k, what: f.label, min: f.min, max: f.max, step: f.step, ...(f.k === "t" ? { note: "minutes from midnight of the morning: -60 = 23:00 the evening before, 420 = 07:00" } : {}) });
    return { type: D.type, section: D.sec, what: D.pick, measured: D.from, fields, ...(u && u.med != null ? { hisUsualPerWeek: Math.round(u.med * 10) / 10, unit: D.kind === "count" ? D.unit : D.type === "act" ? "sessions" : D.unit } : {}) };
  });
}

// Plan facts for the coach and pushes. Ember's code decides whether the plan is worth a mention (Steven 19 Nov: "don't over
// serve it"): credit for progress, or a decision he can still make today. Never a miss, nothing at bedtime but credit,
// nothing in illness/travel mode, nothing once the week can't be helped. The Worker adds "at most once a day".
// surface: morning | day | evening | workout; nowMin: minutes since midnight. Returns null or { kind, line, piece, facts }.
const TODAYISH = new Set(["steps", "stepDays", "exMin", "z45", "z13", "strengthMin", "act", "strainDays", "restDays"]);
// ---------- v15.1 HRV check ----------
// A "hard" piece: zones 4–5 minutes, strength time, or sessions of a non-walk type. Low HRV = the 7-day average below the
// normal band (the same band as readiness). "Still fits": the days after today can carry what's left, at most one session
// (or 30 min of zones 4–5, 90 min of strength) a day. Days are named, e.g. "Thu or Fri".
const HARD = new Set(["z45", "strengthMin", "act"]);
export const isHard = (p) => HARD.has(p.type) && !(p.type === "act" && p.v.cat === "walk");
const PER_DAY = { z45: 30, strengthMin: 90, act: 1 };
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const hrvLow = (d) => !!(d && d.hrvBand && d.hrv7 != null && d.hrv7 < d.hrvBand[0]);
export function hrvCheck(W, ctx, d) {
  if (!hrvLow(d)) return null;
  const hard = W.pieces.filter((x) => isHard(x.p) && x.r.state !== "met" && (x.r.need || 0) > 0);
  if (!hard.length) return null;
  const x = hard[0], rest = x.r.rows.filter((r) => r.active && r.future), cap = PER_DAY[x.p.type] * rest.length;
  if (!rest.length || x.r.need > cap) return { x, line: null };
  const nm = pieceTitle(x.p, ctx), days = rest.map((r) => WD[new Date(r.date + "T00:00:00Z").getUTCDay()]);
  const when = days.length === 1 ? days[0] : days.length === 2 ? `${days[0]} or ${days[1]}` : days.length === 3 ? `${days[0]}, ${days[1]} or ${days[2]}` : `any day from ${days[0]} to ${days[days.length - 1]}`;
  const lift = x.p.type === "strengthMin" || (x.p.type === "act" && x.p.v.cat === "strength");
  const line = lift ? `HRV is below your normal this week, so a lighter lift today suits it; ${nm.toLowerCase()} still fits ${when}.` : `HRV is below your normal this week, so an easy day suits it; ${when} still gets ${nm.toLowerCase()} done.`;
  return { x, line, days };
}
export function planFact(inp, ctx, surface, nowMin = 720) {
  const plan = currentPlan(inp), d = ctx.byDate[ctx.today]; if (!plan || !d || d.away) return null;
  const ws = weekStartOf(ctx.today), W = evalWeek(plan, ws, ctx); if (W.status === "paused" || W.status === "off") return null;
  const y = addD(ctx.today, -1), Wy = y >= ws ? evalWeek(plan, ws, { ...ctx, today: y }) : null;
  const name = (x) => pieceTitle(x.p, ctx);
  const facts = (x) => ({ piece: name(x), aim: aimTxt(x.p), thisWeek: paceLine(x, ctx), state: PIECE_STATE[x.r.state] });
  // 0. v15.1 HRV check (morning only, only when the plan has a hard piece still to do): HRV's 7-day average is below his
  // normal band. If the rest of the week can still carry it, one line: an easy day now, the days that still get it done.
  // If it can't, say nothing about it (never a miss); other facts can still follow, but not a hard-piece "decision".
  const hrv = surface === "morning" ? hrvCheck(W, ctx, d) : null;
  if (hrv?.line) return { kind: "hrv", piece: name(hrv.x), line: hrv.line, facts: [facts(hrv.x)], plan: `${W.onTrack} of ${W.n} on track` };
  const skipHard = !!hrv; // low HRV and the week can't carry it: no nudge towards the hard piece today
  // 1. credit: a piece met today (it wasn't met as of yesterday), or the whole plan met
  const metToday = W.pieces.filter((x, k) => x.r.state === "met" && (!Wy || Wy.pieces[k].r.state !== "met"));
  if (metToday.length) {
    const all = W.status === "met";
    return { kind: "credit", piece: name(metToday[0]), line: all ? `Every piece of this week's plan is now met (${W.n} of ${W.n}).` : `${metToday.map(name).join(" and ")}: met for the week today.`, facts: metToday.map(facts), plan: all ? "all met" : `${W.met} of ${W.n} met` };
  }
  // 2. progress credit: today added a tick to a count piece (morning: last night's sleep pieces)
  const tick = W.pieces.find((x) => x.r.state !== "met" && x.r.rows.some((r) => r.isToday && r.val === true) && pieceDef(x.p.type).kind === "count" && (surface === "morning" ? /^(asleepBy|upBy)$/.test(x.p.type) : !/^(asleepBy|upBy)$/.test(x.p.type)));
  // 3. a decision he can still make today: morning or day, before 18:00, a training/steps piece he can move today
  if (surface !== "evening" && nowMin < 18 * 60) {
    const dec = W.pieces.find((x) => TODAYISH.has(x.p.type) && !pieceDef(x.p.type).restLike && !(skipHard && isHard(x.p)) && (x.r.state === "behind" || ((x.r.state === "on" || x.r.state === "todo") && x.r.need > 0 && x.r.left <= 2)) && x.r.left >= 1);
    if (dec) return { kind: "decision", piece: name(dec), line: `${name(dec)}: ${paceLine(dec, ctx)} Today can still count.`, facts: [facts(dec)], plan: `${W.onTrack} of ${W.n} on track` };
  }
  if (tick) return { kind: "progress", piece: name(tick), line: `${name(tick)}: today counts. ${paceLine(tick, ctx)}`, facts: [facts(tick)], plan: `${W.onTrack} of ${W.n} on track` };
  return null;
}
// The plan in a few facts, for the chat (he asked; no relevance gate there).
export function planSummary(inp, ctx) {
  const plan = currentPlan(inp); if (!plan) return null;
  const W = evalWeek(plan, weekStartOf(ctx.today), ctx);
  return { since: plan.start, goal: plan.goal || null, week: W.status, pieces: W.pieces.map((x) => ({ piece: pieceTitle(x.p, ctx), section: x.p.sec, aim: aimTxt(x.p), thisWeek: paceLine(x, ctx), state: PIECE_STATE[x.r.state] })) };
}
