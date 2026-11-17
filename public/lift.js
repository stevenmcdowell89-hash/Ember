// Ember: lifting logs (round 15, v8.2). Pure data and maths; the pages live in app.js.
// Stored in D1 `input` rows (no migration): kind "sets" (key = activity id), "routine" (key = routine id),
// "exercise" (key = custom exercise id), "tm" (key = exercise id → training max in kg). Routines are archived, never deleted.

// Starter exercise list. muscles: primary groups only (what "hard sets per muscle group" counts).
// size: compound (big, multi-joint) or isolation. type: barbell / dumbbell / kb / bodyweight / machine.
// kb exercises take a bell count (1 or 2); volume and maxes use the total weight (kg × bells).
const E = (name, muscles, size, type) => ({ name, muscles, size, type });
export const EXERCISES = {
  "back-squat": E("Back squat", ["quads", "glutes"], "compound", "barbell"),
  "front-squat": E("Front squat", ["quads", "glutes"], "compound", "barbell"),
  "deadlift": E("Deadlift", ["hamstrings", "glutes", "back"], "compound", "barbell"),
  "rdl": E("Romanian deadlift", ["hamstrings", "glutes"], "compound", "barbell"),
  "bench": E("Bench press", ["chest", "triceps", "shoulders"], "compound", "barbell"),
  "ohp": E("Overhead press", ["shoulders", "triceps"], "compound", "barbell"),
  "bb-row": E("Barbell row", ["back", "biceps"], "compound", "barbell"),
  "db-bench": E("Dumbbell bench press", ["chest", "triceps", "shoulders"], "compound", "dumbbell"),
  "db-row": E("Dumbbell row", ["back", "biceps"], "compound", "dumbbell"),
  "db-press": E("Dumbbell shoulder press", ["shoulders", "triceps"], "compound", "dumbbell"),
  "split-squat": E("Split squat", ["quads", "glutes"], "compound", "dumbbell"),
  "db-curl": E("Dumbbell curl", ["biceps"], "isolation", "dumbbell"),
  "lat-raise": E("Lateral raise", ["shoulders"], "isolation", "dumbbell"),
  "tri-ext": E("Triceps extension", ["triceps"], "isolation", "dumbbell"),
  "pull-up": E("Pull-up", ["back", "biceps"], "compound", "bodyweight"),
  "chin-up": E("Chin-up", ["back", "biceps"], "compound", "bodyweight"),
  "dip": E("Dip", ["chest", "triceps"], "compound", "bodyweight"),
  "push-up": E("Push-up", ["chest", "triceps"], "compound", "bodyweight"),
  "plank": E("Plank (reps = seconds)", ["core"], "isolation", "bodyweight"),
  "lat-pulldown": E("Lat pulldown", ["back", "biceps"], "compound", "machine"),
  "leg-press": E("Leg press", ["quads", "glutes"], "compound", "machine"),
  "kb-swing": E("KB swing", ["glutes", "hamstrings"], "compound", "kb"),
  "kb-clean-press": E("KB clean & press", ["shoulders", "glutes", "triceps"], "compound", "kb"),
  "kb-clean": E("KB clean", ["glutes", "hamstrings", "back"], "compound", "kb"),
  "kb-snatch": E("KB snatch", ["glutes", "shoulders", "back"], "compound", "kb"),
  "kb-goblet": E("KB goblet squat", ["quads", "glutes"], "compound", "kb"),
  "kb-front-squat": E("KB front squat", ["quads", "glutes"], "compound", "kb"),
  "kb-press": E("KB press", ["shoulders", "triceps"], "compound", "kb"),
  "kb-row": E("KB row", ["back", "biceps"], "compound", "kb"),
  "kb-tgu": E("KB Turkish get-up", ["shoulders", "core"], "compound", "kb"),
  "kb-carry": E("KB farmer's carry (reps = metres)", ["back", "core"], "compound", "kb"),
};
export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "core"];
export const TYPES = ["barbell", "dumbbell", "kb", "bodyweight", "machine"];
// "Reps left in the tank" per exercise: label, share of a hard set, reps-in-reserve used for the max estimate.
export const RIR = [{ k: "0-1", label: "0–1", eff: 1.0, rir: 0.5 }, { k: "2-3", label: "2–3", eff: 0.75, rir: 2.5 }, { k: "4-5", label: "4–5", eff: 0.4, rir: 4.5 }, { k: "6+", label: "6+", eff: 0.15, rir: 6 }];
export const rirOf = (k) => RIR.find((r) => r.k === k) || null;
export const TM_SHARE = 0.9; // a training max ≈ 90% of the estimated 1-rep max (5/3/1 convention)

const empty = () => ({ sets: {}, routine: {}, exercise: {}, tm: {}, rmtest: {} });
export const liftInputs = (inp) => ({ ...empty(), ...Object.fromEntries(Object.entries(inp || {}).filter(([k]) => k in empty())) });
export const exList = (L) => ({ ...EXERCISES, ...Object.fromEntries(Object.entries(L.exercise || {}).filter(([, v]) => v && v.name)) });
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "x";
const load = (it, s) => (+s.kg || 0) * (it.bells || 1);

// Volume (kg moved) and hard sets per muscle group for one logged session. Bodyweight counts as 0 kg (added load only).
export function sessionLift(log, EX) {
  if (!log || !log.items) return null;
  let vol = 0, sets = 0, hard = 0; const byM = {};
  for (const it of log.items) {
    const ex = EX[it.ex]; const eff = rirOf(it.rir)?.eff ?? 0.75;
    for (const s of it.sets || []) { if (!(+s.reps > 0)) continue; vol += load(it, s) * +s.reps; sets++; hard += eff; for (const m of ex?.muscles || []) byM[m] = (byM[m] || 0) + eff; }
  }
  return { vol: Math.round(vol), sets, hard: Math.round(hard * 10) / 10, byM, defaultRir: log.items.some((it) => !it.rir) };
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
      const v = e1rm(load(it, s), +s.reps, rirOf(it.rir)?.rir ?? 2.5); if (!v) continue;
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
  return { routine: routineId, from: prev ? prev.d : null, items: r.items.map((ri) => { const p = prevBy[ri.ex]; return p ? { ex: ri.ex, bells: p.bells || ri.bells || 1, rir: null, sets: p.sets.map((s) => ({ ...s })) } : { ex: ri.ex, bells: ri.bells || 1, rir: null, sets: Array.from({ length: ri.sets || 3 }, () => ({ kg: ri.kg ?? 0, reps: ri.reps || 8 })) }; }) };
}
// Sample-mode examples so the logging pages can be seen without touching real data.
export function sampleLift(strengthActIds) {
  const L = empty();
  L.routine["full-body-a"] = { name: "Full body A + KB finisher", archived: false, items: [{ ex: "kb-goblet", sets: 3, reps: 10, kg: 24, bells: 1 }, { ex: "db-bench", sets: 3, reps: 8, kg: 26 }, { ex: "db-row", sets: 3, reps: 10, kg: 26 }, { ex: "rdl", sets: 3, reps: 8, kg: 60 }, { ex: "kb-clean-press", sets: 5, reps: 5, kg: 24, bells: 2 }] };
  L.routine["kb-density"] = { name: "KB density 30", archived: false, items: [{ ex: "kb-clean-press", sets: 10, reps: 10, kg: 24, bells: 2 }, { ex: "kb-swing", sets: 5, reps: 15, kg: 32, bells: 1 }] };
  const ids = strengthActIds.slice(-3, -1);
  ids.forEach((id, k) => { const p = prefill(L, () => "2000-01-01", "2100-01-01", "full-body-a"); p.items.forEach((it) => { it.rir = k ? "2-3" : "4-5"; it.sets.forEach((s) => (s.kg = s.kg + (k ? 2 : 0))); }); L.sets[id] = { ...p, from: null }; });
  L.tm = { rdl: 90, "db-bench": 30 };
  return L;
}
