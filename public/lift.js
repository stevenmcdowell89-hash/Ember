// Ember: lifting logs (round 15, v8.2). Pure data and maths; the pages live in app.js.
// Stored in D1 `input` rows (no migration): kind "sets" (key = activity id), "routine" (key = routine id),
// "exercise" (key = custom exercise id), "tm" (key = exercise id → training max in kg). Routines are archived, never deleted.

// Exercise list (v15.3). main / sup: the muscles each exercise trains (RP's 14 keys). Source: StrengthLog's exercise
// pages (https://www.strengthlog.com/<src>/, "Primary muscles worked" → main, "Secondary muscles worked" → sup ½), read
// 20 Nov 2026. Their lower back and adductors aren't among RP's 14 (dropped); obliques → abs; forearm flexors →
// forearms; lateral deltoid → side delts; rotator cuff dropped. src null = no StrengthLog page (Ember's own, unverified).
// He can override any exercise's muscles in the app (an `exercise` input with the same key, edited: true).
// A main muscle gets 1 set per set done, a supporting muscle ½ (Pelland et al. 2024: indirect sets fit best at half).
// size: compound or isolation (strain). type: barbell / dumbbell / kb / bodyweight / machine. kb takes a bell count.
// ballistic: swings, cleans, snatches and clean & press, where heart rate already sees much of the cost (STRAIN-4 discount).
export const SRC_BASE = "https://www.strengthlog.com/";
const E = (name, main, sup, size, type, src, ballistic = false) => ({ name, main, sup, size, type, src, ballistic });
export const EXERCISES = {
  "back-squat": E("Back squat", ["quads", "glutes"], ["calves"], "compound", "barbell", "squat"),
  "front-squat": E("Front squat", ["quads", "glutes"], ["calves"], "compound", "barbell", "front-squat"),
  "deadlift": E("Deadlift", ["glutes"], ["quads", "hamstrings", "traps", "forearms"], "compound", "barbell", "deadlift"),
  "rdl": E("Romanian deadlift", ["glutes", "hamstrings"], ["traps", "forearms"], "compound", "barbell", "romanian-deadlift"),
  "bench": E("Bench press", ["chest", "front-delts"], ["triceps"], "compound", "barbell", "bench-press"),
  "ohp": E("Overhead press", ["front-delts"], ["triceps", "side-delts"], "compound", "barbell", "overhead-press"),
  "bb-row": E("Barbell row", ["back", "traps", "rear-delts"], ["biceps", "forearms"], "compound", "barbell", "barbell-row"),
  "db-bench": E("Dumbbell bench press", ["chest", "front-delts"], ["triceps"], "compound", "dumbbell", "dumbbell-chest-press"),
  "db-row": E("Dumbbell row", ["back", "traps", "rear-delts"], ["biceps", "forearms"], "compound", "dumbbell", "dumbbell-row"),
  "db-press": E("Dumbbell shoulder press", ["front-delts"], ["triceps", "side-delts"], "compound", "dumbbell", "dumbbell-shoulder-press"),
  "split-squat": E("Split squat", ["quads", "glutes"], ["hamstrings"], "compound", "dumbbell", null),
  "db-curl": E("Dumbbell curl", ["biceps"], ["forearms"], "isolation", "dumbbell", "dumbbell-curl"),
  "lat-raise": E("Lateral raise", ["side-delts"], ["front-delts"], "isolation", "dumbbell", "dumbbell-lateral-raise"),
  "tri-ext": E("Triceps extension", ["triceps"], [], "isolation", "dumbbell", "dumbbell-standing-triceps-extension"),
  "pull-up": E("Pull-up", ["back"], ["biceps", "rear-delts", "forearms"], "compound", "bodyweight", "pull-up"),
  "chin-up": E("Chin-up", ["back"], ["biceps", "rear-delts", "forearms"], "compound", "bodyweight", "chin-up"),
  "dip": E("Dip", ["chest", "front-delts", "triceps"], [], "compound", "bodyweight", "bar-dip"),
  "push-up": E("Push-up", ["chest", "front-delts"], ["triceps", "abs"], "compound", "bodyweight", "push-up"),
  "plank": E("Plank (reps = seconds)", ["abs"], [], "isolation", "bodyweight", "plank"),
  "lat-pulldown": E("Lat pulldown", ["back"], ["biceps", "rear-delts", "forearms"], "compound", "machine", "lat-pulldown-with-pronated-grip"),
  "leg-press": E("Leg press", ["quads", "glutes"], ["hamstrings"], "compound", "machine", "leg-press"),
  "kb-swing": E("KB swing", ["glutes"], ["hamstrings", "traps", "forearms"], "compound", "kb", "kettlebell-swing", true),
  "kb-clean-press": E("KB clean & press", ["glutes", "front-delts"], ["hamstrings", "traps", "forearms", "triceps", "side-delts", "abs"], "compound", "kb", "kettlebell-clean-and-press", true),
  "kb-clean": E("KB clean", ["glutes"], ["hamstrings", "traps", "forearms", "abs"], "compound", "kb", "kettlebell-clean", true),
  "kb-snatch": E("KB snatch", ["glutes"], ["hamstrings", "traps", "forearms"], "compound", "kb", "kettlebell-snatch", true),
  "kb-goblet": E("KB goblet squat", ["quads", "glutes"], ["calves"], "compound", "kb", "goblet-squat"),
  "kb-front-squat": E("KB front squat", ["quads", "glutes"], ["calves"], "compound", "kb", "kettlebell-front-squat"),
  "kb-press": E("KB press", ["front-delts"], ["triceps", "side-delts"], "compound", "kb", "kettlebell-press"),
  "kb-row": E("KB row", ["back", "traps", "rear-delts"], ["biceps", "forearms"], "compound", "kb", "kettlebell-row"),
  "kb-tgu": E("KB Turkish get-up", ["abs", "front-delts", "side-delts", "rear-delts", "glutes"], ["quads", "hamstrings", "traps", "back"], "compound", "kb", "turkish-get-up"),
  "kb-carry": E("KB farmer's carry (reps = metres)", ["forearms", "abs", "glutes", "traps"], ["quads", "calves", "side-delts"], "compound", "kb", "farmers-walk"),
};
// RP's 14 muscles: Renaissance Periodization's volume landmarks, direct working sets a week, as published on each muscle's
// "hypertrophy training tips" page at rpstrength.com (checked 20 Nov 2026; every landmark is a range there). Coaching
// guidelines for intermediate lifters, not tested muscle by muscle, so the app shows them as guideline ranges.
// mv maintenance · mev minimum effective · mav maximum adaptive (the productive middle; the shaded band) · mrv maximum
// recoverable. big: 72 h recovery window, else 48 h. view: where it sits on the body map.
const MU = (k, name, mv, mev, mav, mrv, big, view) => ({ k, name, mv, mev, mav, mrv, big, view });
export const MUSCLE_INFO = [
  MU("chest", "Chest", [2, 4], [4, 6], [6, 16], [16, 24], true, "front"),
  MU("back", "Back", [2, 6], [6, 8], [8, 20], [20, 26], true, "back"),
  MU("traps", "Traps", [0, 4], [0, 4], [4, 12], [12, 20], false, "back"),
  MU("front-delts", "Front delts", [0, 2], [0, 2], [4, 8], [8, 12], false, "front"),
  MU("side-delts", "Side delts", [2, 6], [6, 8], [8, 24], [24, 30], false, "front"),
  MU("rear-delts", "Rear delts", [0, 4], [0, 4], [4, 12], [12, 20], false, "back"),
  MU("biceps", "Biceps", [6, 8], [8, 10], [14, 20], [20, 26], false, "front"),
  MU("triceps", "Triceps", [0, 4], [4, 6], [6, 16], [16, 20], false, "back"),
  MU("forearms", "Forearms", [0, 4], [0, 8], [8, 24], [24, 30], false, "front"),
  MU("abs", "Abs", [0, 4], [0, 4], [4, 12], [12, 20], false, "front"),
  MU("glutes", "Glutes", [2, 6], [6, 8], [8, 24], [24, 30], true, "back"),
  MU("quads", "Quads", [2, 4], [4, 6], [6, 14], [14, 18], true, "front"),
  MU("hamstrings", "Hamstrings", [0, 2], [2, 4], [2, 8], [8, 14], true, "back"),
  MU("calves", "Calves", [2, 4], [4, 6], [6, 16], [16, 24], false, "back"),
];
// Where a week's sets sit on the guideline scale. under: below MEV · building: MEV reached, below MAV · in: inside MAV
// (good) · high: past MAV, inside MRV · over: past the top of MRV.
export function volZone(m, v) {
  const M = typeof m === "string" ? muscleOf(m) : m; if (!M) return null;
  return v < M.mev[0] ? "under" : v < M.mav[0] ? "building" : v <= M.mav[1] ? "in" : v <= M.mrv[1] ? "high" : "over";
}
export const MUSCLES = MUSCLE_INFO.map((m) => m.k);
export const muscleOf = (k) => MUSCLE_INFO.find((m) => m.k === k) || null;
// Exercises saved before v15.0 (yours, from the exercise list) used 9 groups and no supporting muscles.
const OLD9 = { chest: ["chest"], back: ["back"], shoulders: ["front-delts", "side-delts"], biceps: ["biceps"], triceps: ["triceps"], quads: ["quads"], hamstrings: ["hamstrings"], glutes: ["glutes"], core: ["abs"] };
export function exMuscles(ex) {
  if (!ex) return { main: [], sup: [] };
  if (ex.main) return { main: ex.main.filter((m) => MUSCLES.includes(m)), sup: (ex.sup || []).filter((m) => MUSCLES.includes(m)) };
  const main = [], sup = [];
  for (const g of ex.muscles || []) { const to = OLD9[g] || (MUSCLES.includes(g) ? [g] : []); if (to[0] && !main.includes(to[0])) main.push(to[0]); for (const x of to.slice(1)) if (!sup.includes(x)) sup.push(x); }
  return { main, sup: sup.filter((m) => !main.includes(m)) };
}
export const TYPES = ["barbell", "dumbbell", "kb", "bodyweight", "machine"];
// Muscle effort (v15.0, replaces "reps left in the tank"): "How hard did the working muscles get, ignoring breathing and
// heart rate?" Rated per exercise, or per block (how the muscles felt in its last 5 minutes).
export const EFFORT = [
  { v: 10, label: "10", txt: "couldn't do another rep" }, { v: 9, label: "9", txt: "1 rep left" }, { v: 8, label: "8", txt: "2 left, reps slowing" },
  { v: 7, label: "7", txt: "3 left, working hard late in the set" }, { v: 6, label: "5–6", txt: "working, could keep going" },
  { v: 4, label: "3–4", txt: "light" }, { v: 2, label: "1–2", txt: "barely any effort" }];
export const effLabel = (v) => EFFORT.find((e) => e.v === v)?.label ?? String(v);
// Old logs: reps left → effort (0–1 → 9, 2–3 → 8, 4–5 → 6, 6+ → 4). No tap at all: full credit on the muscle map
// (v16.6); strain and the recovery window still read it as 7.
export const RIR_EFF = { "0-1": 9, "2-3": 8, "4-5": 6, "6+": 4 };
export const DEFAULT_EFF = 7;
export const effOf = (it) => (+it?.eff > 0 ? +it.eff : RIR_EFF[it?.rir] ?? null);
// Muscle-map credit per set (Robinson 2024: closer to failure helps, gently): 8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, ≤ 4 = 0.5.
export const effCredit = (e) => (e >= 8 ? 1 : e >= 7 ? 0.9 : e >= 5 ? 0.7 : 0.5);
// Strain keeps its own, steeper share (unchanged from the reps-left version): 9–10 = 1.0, 7–8 = 0.75, 5–6 = 0.4, ≤ 4 = 0.15.
export const effStrain = (e) => (e >= 9 ? 1 : e >= 7 ? 0.75 : e >= 5 ? 0.4 : 0.15);
// Kept for old code paths and the max estimate: effort → reps in reserve.
export const effRir = (e) => Math.max(0, 10 - e);
// At most this many counted sets per muscle per session (a heuristic for diminishing returns within a session).
export const SESSION_CAP = 10;
export const TM_SHARE = 0.9; // a training max ≈ 90% of the estimated 1-rep max (5/3/1 convention)

const empty = () => ({ sets: {}, routine: {}, exercise: {}, tm: {}, rmtest: {}, sore: {} });
export const liftInputs = (inp) => ({ ...empty(), ...Object.fromEntries(Object.entries(inp || {}).filter(([k]) => k in empty())) });
export const exList = (L) => ({ ...EXERCISES, ...Object.fromEntries(Object.entries(L.exercise || {}).filter(([, v]) => v && v.name)) });
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "x";
const load = (it, s) => (+s.kg || 0) * (it.bells || 1);

// Complexes (v15.2): exercises done back to back as one round (e.g. the armor building complex: clean + press + front
// squat) count ONCE per muscle per round, at the highest role any part gives it (main 1, else supporting ½), not summed.
// An item's cx: true = done as a complex with the exercise above it, false = not. Unset (older logs): consecutive
// kettlebell exercises with the same number of sets (2+), bells and weight are read as one complex.
const sameW = (a, b) => (a.bells || 1) === (b.bells || 1) && +(a.sets?.[0]?.kg) === +(b.sets?.[0]?.kg);
const nSets = (it) => (it.sets || []).filter((s) => +s.reps > 0).length;
export function autoComplex(prev, it, EX) { const n = nSets(it); return EX[prev.ex]?.type === "kb" && EX[it.ex]?.type === "kb" && n >= 2 && nSets(prev) === n && sameW(prev, it); }
export function complexGroups(items, EX) {
  const g = []; items.forEach((it, i) => { const join = i > 0 && (it.cx === true || (it.cx == null && autoComplex(items[i - 1], it, EX))); if (join) g[g.length - 1].push(i); else g.push([i]); });
  return g;
}
// One logged session (v16.6). Per exercise (or per complex), each set or round counts as set-equivalents:
//  · a set of SHORT_REPS + 1 (6) reps or more = 1 set, as before;
//  · a set of 5 reps or fewer is pooled by reps: every 6 reps = 1 set (a single = 1/6, a set of 4 = 2/3). Heuristic:
//    set counting is validated for ~6–20+ reps (Baz-Valle 2021) and heavy low-rep sets need more sets for the same
//    growth (Schoenfeld 2014); "6 reps = 1 set" is Ember's rule of thumb, labelled an estimate.
// Then × the effort credit (no effort tap = full credit, v16.6), at most SESSION_CAP. Each main muscle gets the counted
// sets, each supporting muscle half. A complex gives each muscle its best role once per round, and the round's reps for
// that muscle are the reps of the parts where it has that role (ABC: glutes = 2 cleans + 3 squats = 5 reps = 5/6 set).
// Then each muscle is capped at SESSION_CAP for the session. Kettlebell timed blocks count the same way. byM = counted
// sets per muscle. rounds (v16.2) = sets as you'd count them: a complex round is one set.
// hard = the session's counted sets (one per exercise or complex; a complex round's reps are all its parts' reps).
export const SHORT_REPS = 5, POOL_REPS = 6;
export const setEq = (reps) => (+reps > SHORT_REPS ? 1 : Math.max(0, +reps) / POOL_REPS);
export function sessionLift(log, EX) {
  if (!log || !log.items) return null;
  let vol = 0, sets = 0, rounds = 0, hard = 0; const raw = {}, items = [], groups = complexGroups(log.items, EX);
  for (const [gi, grp] of groups.entries()) {
    const parts = grp.map((i) => { const it = log.items[i], ex = EX[it.ex], ok = (it.sets || []).filter((s) => +s.reps > 0), e = effOf(it);
      vol += ok.reduce((t, s) => t + load(it, s) * +s.reps, 0); sets += ok.length; return { it, ok, n: ok.length, e, mm: exMuscles(ex) }; });
    const cx = grp.length > 1, n = Math.min(...parts.map((p) => p.n)); rounds += cx ? n : parts[0].n;
    const taps = parts.map((p) => p.e).filter((e) => e != null), eTap = taps.length ? Math.max(...taps) : null;
    const credit = eTap == null ? 1 : effCredit(eTap), eu = eTap ?? DEFAULT_EFF; // eu: used for recovery windows only
    const role = {}; for (const p of parts) { for (const m of p.mm.sup) role[m] ||= 0.5; for (const m of p.mm.main) role[m] = 1; }
    // set-equivalents per muscle: single exercise = Σ setEq(reps); complex = Σ rounds setEq(reps of the parts at its best role)
    const at = (p, m) => (role[m] === 1 ? p.mm.main.includes(m) : p.mm.sup.includes(m));
    const eqOf = (m) => (!cx ? parts[0].ok.reduce((t, s) => t + setEq(s.reps), 0)
      : Array.from({ length: n }, (_, r) => setEq(parts.reduce((a, p) => a + (at(p, m) ? +p.ok[r].reps : 0), 0))).reduce((a, b) => a + b, 0));
    const eqAll = cx ? Array.from({ length: n }, (_, r) => setEq(parts.reduce((a, p) => a + +p.ok[r].reps, 0))).reduce((a, b) => a + b, 0) : eqOf(null);
    const counted = Math.min(SESSION_CAP, eqAll * credit), short = parts.some((p) => p.ok.some((s) => +s.reps <= SHORT_REPS));
    const per = {}; for (const [m, r] of Object.entries(role)) { per[m] = Math.min(SESSION_CAP, eqOf(m) * credit) * r; raw[m] = (raw[m] || 0) + per[m]; }
    hard += counted;
    const main = Object.keys(role).filter((m) => role[m] === 1), sup = Object.keys(role).filter((m) => role[m] === 0.5);
    for (const p of parts) items.push({ ex: p.it.ex, n: p.n, eff: p.e, noTap: p.e == null, effUsed: eu, credit, eq: eqAll, counted, per, short, block: p.it.block || null, main: cx ? main : p.mm.main, sup: cx ? sup : p.mm.sup, cx: cx ? gi : null, cxN: grp.length });
  }
  const byM = {}, capped = [];
  for (const [m, v] of Object.entries(raw)) { byM[m] = Math.min(SESSION_CAP, v); if (v > SESSION_CAP + 1e-9) capped.push(m); }
  return { vol: Math.round(vol), sets, rounds, hard: Math.round(hard * 10) / 10, byM, capped, items, groups, noTap: log.items.filter((it) => effOf(it) == null).map((it) => it.ex), shortSets: items.some((i) => i.short) };
}
// Muscle part of strain (F-STRAIN-4, Heuristic; v15.0 KB fix). Per exercise: sets done × the strain effort share
// (9–10 = 1.0, 7–8 = 0.75, 5–6 = 0.4, ≤ 4 = 0.15; no tap = 7), at most SESSION_CAP. Kettlebells now count like
// every other lift (the sets you did), instead of kg moved against a reference set.
//  · Strain only: × movement size (compound 1, isolation 0.5), × 0.7 for ballistic KB moves (heart rate already counts
//    ~30% of their cost), × novelty (sets per muscle vs your 6-month median per session, 1–1.2×), × 9 units per
//    hard set, the same Banister units as heart rate.
export const HS_UNITS = 9, KB_HR_SHARE = 0.3, NOVELTY_CAP = 1.2;
const SIZE = { compound: 1, isolation: 0.5 };
export function itemHard(it) {
  const e = effOf(it) ?? DEFAULT_EFF, eff = effStrain(e), ok = (it.sets || []).filter((s) => +s.reps > 0), n = ok.length;
  const vol = ok.reduce((t, s) => t + load(it, s) * +s.reps, 0);
  return { n, vol, eff, e, raw: n, hs: Math.min(SESSION_CAP, n * eff), method: "sets" };
}
// hist: earlier sessionLift() results (last 180 days, before this session). Needs 3 sessions that trained a muscle.
export function liftStrain(log, EX, MX = {}, hist = []) {
  if (!log || !log.items) return null;
  const S = sessionLift(log, EX), nov = {};
  for (const m of Object.keys(S.byM)) {
    const prev = hist.map((h) => h.byM[m] || 0).filter((v) => v > 0).sort((a, b) => a - b);
    nov[m] = prev.length >= 3 ? Math.max(1, Math.min(NOVELTY_CAP, S.byM[m] / prev[prev.length >> 1])) : 1;
  }
  const items = log.items.map((it) => {
    const ex = EX[it.ex], h = itemHard(it), size = SIZE[ex?.size] ?? 1, disc = ex?.type === "kb" && ex.ballistic ? 1 - KB_HR_SHARE : 1;
    const ms = exMuscles(ex).main, nv = ms.length ? ms.reduce((t, m) => t + (nov[m] || 1), 0) / ms.length : 1;
    const shs = h.hs * size * disc;
    return { ex: it.ex, ...h, size, disc, nov: nv, shs, units: HS_UNITS * shs * nv };
  });
  const units = items.reduce((t, i) => t + i.units, 0);
  return { ...S, items, nov, units, shs: items.reduce((t, i) => t + i.shs, 0) };
}
// Weekly hard sets per muscle (round 17). weeks: [{ from, to }] ISO dates, inclusive.
export function weeklyHard(L, EX, MX, actDate, weeks) {
  const per = Object.entries(L.sets || {}).map(([id, log]) => ({ d: actDate(id), S: sessionLift(log, EX) })).filter((x) => x.d && x.S);
  return weeks.map((w) => { const byM = {}; let n = 0; for (const x of per) if (x.d >= w.from && x.d <= w.to) { n++; for (const [m, v] of Object.entries(x.S.byM)) byM[m] = (byM[m] || 0) + v; } return { ...w, byM, n }; });
}
// Estimated 1-rep max (Epley, with reps left added). Sets over 12 reps say little about a max, so they're skipped.
export const e1rm = (kg, reps, rir = 2.5) => (kg > 0 && reps > 0 && reps <= 12 ? kg * (1 + (reps + rir) / 30) : null);
// Rep-max test ("24 kg × N reps, as many as possible"): Epley with reps capped at 15, because beyond that a rep test
// measures endurance more than strength and Epley runs high. Total weight (× bells) for kettlebells.
export const TEST_CAP = 15;
export const testE1rm = (t) => (t && +t.kg > 0 && +t.reps > 0 ? +t.kg * (t.bells || 1) * (1 + Math.min(+t.reps, TEST_CAP) / 30) : null);
// Per exercise: entered training max (optional), rep-max test, best estimate from logged sets in the last 180 days,
// and which one is used (the highest).
export function maxes(L, actDate, todayIso) {
  const out = {}, cutoff = new Date(Date.parse(todayIso) - 180 * 864e5).toISOString().slice(0, 10);
  for (const [ex, tm] of Object.entries(L.tm || {})) if (+tm > 0) out[ex] = { tm: +tm, fromTm: +tm / TM_SHARE };
  for (const [ex, t] of Object.entries(L.rmtest || {})) { const v = testE1rm(t); if (v) Object.assign((out[ex] ||= {}), { test: t, fromTest: v }); }
  for (const [id, log] of Object.entries(L.sets || {})) {
    const d = actDate(id); if (!d || d < cutoff || !log?.items) continue;
    for (const it of log.items) for (const s of it.sets || []) {
      const v = e1rm(load(it, s), +s.reps, effOf(it) != null ? effRir(effOf(it)) : 2.5); if (!v) continue;
      const o = (out[it.ex] ||= {}); if (!o.fromLogs || v > o.fromLogs) { o.fromLogs = v; o.logDate = d; }
    }
  }
  for (const o of Object.values(out)) { const c = [["training max", o.fromTm || 0], ["test", o.fromTest || 0], ["logged sets", o.fromLogs || 0]].sort((x, y) => y[1] - x[1])[0]; o.used = c[1] || null; o.source = o.used ? c[0] : null; }
  return out;
}
// The newest logged session (optionally for one routine) strictly before `beforeDate`, for pre-filling.
export function lastLog(L, actDate, beforeDate, routineId = null) {
  let best = null;
  for (const [id, log] of Object.entries(L.sets || {})) { const d = actDate(id); if (!d || d >= beforeDate || !log?.items?.length) continue; if (routineId && log.routine !== routineId) continue; if (!best || d > best.d) best = { id, d, log }; }
  return best;
}
// A fresh log from a routine: last time's sets for that routine if there is one, otherwise the routine's defaults.
export function prefill(L, actDate, beforeDate, routineId) {
  const r = L.routine[routineId]; if (!r) return null;
  const prev = lastLog(L, actDate, beforeDate, routineId);
  const prevBy = Object.fromEntries((prev?.log.items || []).map((it) => [it.ex, it]));
  return { routine: routineId, from: prev ? prev.d : null, items: r.items.map((ri) => { const p = prevBy[ri.ex]; return p ? { ex: ri.ex, bells: p.bells || ri.bells || 1, eff: null, sets: p.sets.map((s) => ({ ...s })) } : { ex: ri.ex, bells: ri.bells || 1, eff: null, sets: Array.from({ length: ri.sets || 3 }, () => ({ kg: ri.kg ?? 0, reps: ri.reps || 8 })) }; }) };
}
// Sample-mode examples so the logging pages can be seen without touching real data.
export function sampleLift(strengthActIds) {
  const L = empty();
  L.routine["full-body-a"] = { name: "Full body A + KB finisher", archived: false, items: [{ ex: "kb-goblet", sets: 3, reps: 10, kg: 24, bells: 1 }, { ex: "db-bench", sets: 3, reps: 8, kg: 26 }, { ex: "db-row", sets: 3, reps: 10, kg: 26 }, { ex: "rdl", sets: 3, reps: 8, kg: 60 }, { ex: "kb-clean-press", sets: 5, reps: 5, kg: 24, bells: 2 }] };
  L.routine["kb-density"] = { name: "KB density 30", archived: false, items: [{ ex: "kb-clean-press", sets: 10, reps: 10, kg: 24, bells: 2 }, { ex: "kb-swing", sets: 5, reps: 15, kg: 32, bells: 1 }] };
  const ids = strengthActIds.slice(-30); // v15.0: includes the latest, so the sample muscle map shows a recovery state
  ids.forEach((id, k) => { const r = k % 3 === 2 ? "kb-density" : "full-body-a", p = prefill(L, () => "2000-01-01", "2100-01-01", r); p.items.forEach((it, j) => { it.eff = k % 3 === 0 && j === 0 ? null : [8, 6, 9][k % 3]; it.sets.forEach((s) => (s.kg = s.kg + (k % 4 === 3 ? 2 : 0))); }); L.sets[id] = { ...p, from: null }; });
  L.tm = { rdl: 90, "db-bench": 30 };
  return L;
}
// Recovery view (v15.0): three states per muscle, fixed windows, no percentages (there's no validated fatigue half-life).
// A session loads a muscle when it got at least MIN_LOAD counted sets. Window: 72 h for big muscles (chest, back, quads,
// hamstrings, glutes), 48 h for the rest, +24 h when the effort on it reached 9–10 or it got more than 8 counted sets.
// still loaded = the first half of the window · recovering = the second half · fresh = after it. When several sessions
// overlap, the latest window wins. Your "sore today" tap for a muscle overrides it to still loaded for that day.
// sessions: [{ id, end }] with end in ms (local clock written as UTC, like the rest of Ember). sore: { [date]: [muscles] }.
export const MIN_LOAD = 2, WIN_SMALL = 48, WIN_BIG = 72, WIN_EXTRA = 24;
export function recovery(L, EX, sessions, now, sore = {}, today = null) {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, { state: "fresh", until: null, half: null, last: null, sore: false }]));
  for (const { id, end } of sessions) {
    const S = sessionLift(L.sets?.[id], EX); if (!S || end == null || end > now) continue;
    for (const [m, v] of Object.entries(S.byM)) {
      if (v < MIN_LOAD || !out[m]) continue;
      const M = muscleOf(m), effMax = Math.max(0, ...S.items.filter((i) => i.main.includes(m) || i.sup.includes(m)).map((i) => i.effUsed));
      const hrs = (M.big ? WIN_BIG : WIN_SMALL) + (effMax >= 9 || v > 8 ? WIN_EXTRA : 0), until = end + hrs * 36e5, half = end + (hrs / 2) * 36e5;
      const o = out[m]; if (o.until == null || until > o.until) Object.assign(o, { until, half, hrs, last: { id, end, sets: v, eff: effMax, extra: hrs > (M.big ? WIN_BIG : WIN_SMALL) } });
    }
  }
  const soreToday = new Set((today && sore[today]?.m) || []);
  for (const [m, o] of Object.entries(out)) {
    o.state = o.until == null || now >= o.until ? "fresh" : now < o.half ? "loaded" : "recovering";
    if (soreToday.has(m)) { o.sore = true; o.state = "loaded"; }
  }
  return out;
}
