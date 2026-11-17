# Ember: round 16 handover (v8.3, sets entry tidy-up + rep-max tests)

Worker session_01Rng7AGuWAULwMhCRpvsTty, 17 Nov 2026, measured 22:19–22:26 UTC. Task `6j37jV87pfxqgMr8`. Steven 22:17:
logged real sets on the 13:23 session; "calculation in rd 3?" (yes); training maxes only for some lifts; for KBs he'll do
a 24 kg press max-reps test; "tidy the whole sets piece up … very rough, messy, not capitalised, no clear way to save a
routine … needs proper attention".

Live: v8.3 · build 2026-11-17 22:22 (cache `hd-v8.3`). Before/after: https://claude.ai/artifact/X9GG5pKFJ5Gkkpj5C5fsKQ

## His real data (read-only, intact)
`input` sets / 25108537421 (saved 22:12:34Z, unchanged after deploy): Bench press 4 × 10 @ 42.5 kg; KB clean double
24 kg 7 × 2 (2–3 left); KB press double 24 kg 7 × 1 (0–1 left); KB front squat double 24 kg 7 × 3 (2–3 left).
Totals: 3,716 kg moved, 25 sets, 20.5 hard sets. No routines, exercises, TMs or tests yet. Data shape unchanged.

## Changes
- `#log/<id>` rewritten (`LogSets` in app.js): card per exercise (name, type · muscles in sentence case, Remove),
  Single/Double bells, set table (Set · kg · Reps, −/+ with 44 px targets, × per set, + Add set), "Reps left in the tank
  on the last set" seg; −/+ and reps-left update in place (totals panel `#lg-sum` only, no redraw); add/remove redraw
  and restore scroll. "Start from" options capitalised (What you saved / Same as last time (date) / Routine: … / Blank),
  empty state, "Add exercise" with capitalised groups. Routine panel: **Update "name"** when one is loaded, **Save as
  routine** with a name field (saves immediately, confirmation line). Full-width **Save sets** is the last thing.
- Maxes (`#maxes`, renamed from Training maxes): list only lifts that have a max, with source ("from your 90 kg training
  max" / "from your 2 × 24 kg × N test" / "from your logged sets (date)"); empty state without nagging; form: exercise,
  Training max | Rep-max test, Single/Double for KB, kg, max reps, live "≈ X kg" preview. New input kind `rmtest`
  (key = exercise id → {kg, reps, bells, date}), Worker allowlist updated. `testE1rm` = Epley with reps capped at 15.
  `maxes()` uses the highest of TM/0.9, test, logged sets.
- Capitalisation: type labels (Barbell/Dumbbell/Kettlebell/Bodyweight/Machine), muscles, sizes, routine editor labels,
  routines list ("5 exercises · last done 2 Nov"), sets panel ("2–3 in the tank").
- CSS: `.lg-*` classes, `.seg.big`, generic text-input styling, no stray divider under the last `label.f`.

## Checks
- Local static server with his real data intercepted (all `/api/input` writes blocked; 1 blocked during the routine
  test), and sample mode: no page errors, no sideways scroll at 412. Live: live.cjs 412/800/1280 clean; live act/log/
  routines/maxes viewed (no writes).

## Weak points / next
- Seven identical rows for a 7-round complex is long; a "× sets" shorthand could come later.
- Steppers don't auto-repeat on hold.
- Round 3 (muscle part in strain) still to build; plan in HANDOVER-r14 (KB load-based, 30% HR discount).
