# Ember: round 15 handover (v8.2, B round 2: lifting logs)

Worker session_01Rng7AGuWAULwMhCRpvsTty, 17 Nov 2026, measured 21:56–22:06 UTC. Task `6j37jV87pfxqgMr8`. Steven: v8.1
numbers "feel much better" (21:37); B needs an exercise list, saved routines and adding weights/sets afterwards in Ember
(19:02); training maxes offered, heavy KB work must count (20:17). Round 3 (muscle part in strain) not started.

Live: v8.2 · build 2026-11-17 22:02 (cache `hd-v8.2b`). Screens: https://claude.ai/artifact/Hhyjyh7MuCAoYKzK9gmSK1

## What was built
- `public/lift.js` (new, pure): 31 starter exercises (`EXERCISES`: name, primary muscles, compound/isolation, type
  barbell/dumbbell/kb/bodyweight/machine; KB moves incl. clean & press, swing, snatch, clean, goblet, front squat, press,
  row, TGU, carry), `RIR` buckets (0–1 = 1.0, 2–3 = 0.75, 4–5 = 0.4, 6+ = 0.15 hard set), `sessionLift` (kg moved =
  kg × reps × bells, bodyweight = added load only; hard sets per muscle), `e1rm` (Epley with reps + RIR, ≤12 reps),
  `maxes` (TM/0.9 vs best logged in 180 days, source), `lastLog`, `prefill`, `sampleLift` (sample-mode routines/sets/TMs).
- Storage: D1 `input` table, no migration. New kinds `sets` (key = activity id), `routine`, `exercise` (custom only:
  the starter list lives in code, his additions in D1), `tm`. Worker `/api/input` accepts them (value ≤ 20 KB);
  `readAll` returns them. Routines archive, never delete. Lift kinds are not cached in localStorage; in sample mode
  they stay in memory, so sample tests can't leak into real mode.
- `public/app.js`: session page "Sets" panel (logged sets, kg moved, hard sets, hard sets per muscle bars; "Log sets"
  for strength sessions); pages `#log/<id>` (start from same-as-last-time / routine / blank, steppers for sets·reps·kg,
  bells 1/2 for KB, "+ line with a different weight", reps-left seg per exercise, add exercise, optional save-as-routine),
  `#routines`, `#routine/<id>` (rename, reorder, defaults, archive/restore), `#exercises` (+ add your own), `#maxes`
  (TM inputs, source per exercise). Links from Training and Settings. All full pages with Back (nav rule); ⓘ explainers.
- `scripts/test/insights.mjs`, `longevity.mjs`: default to the repo model and sample data when run without args.

## Checks
- Local static server, sample mode, 412 px: all new pages, no page errors or sideways scroll; logged a 5-exercise
  routine session: 7 taps on the log page (5 reps-left, 1 weight change, Save). From the session list: + "Log sets" +
  opening the session = 9 taps; 8 with no weight change.
- Live (real mode, view only): live.cjs 412/800/1280 clean; act/25108537421, log/25108537421, routines, maxes: no errors.
  No sets, routines or maxes written to his D1.

## Weak points / next (round 3)
- Exercise IDs are slugs; renaming a custom exercise isn't supported (add a new one).
- Hard sets per muscle count every primary muscle fully; no weekly view yet (round 3: hard sets/week vs 6-month normal).
- Steppers re-render the page (scroll position kept by the browser in testing, but worth watching on the Xiaomi).
- Sessions with mixed reps per set need "+ line" per variation.
- Round 3: muscle part in strain using `sessionLift` + `maxes`, KB load-based weighting with 30% HR discount for
  ballistic/density work (see HANDOVER-r14), calibration view.
