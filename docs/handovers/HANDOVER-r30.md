# Ember: round 30 handover (strain review: low days, smooth target, guard-rail, simplify; research only)

Worker session_01Rng7AJN5NJGPEY1ff7mdNK, 18 Nov 2026 ~22:35–23:00 UTC. Task `6j3HhvVmRV7wCcrg`. Steven 22:32 (not completed):
target should move with the readiness number; numbers drive, bands are labels; is the load-ratio cut double counting; strain
feels over-engineered; some days now read < 3 (7 Nov ~9k steps 3.0, 12 Nov ~7k steps 2.5; today 2.7 by 09:00, 5 by 10:00).
No build, no deploy, nothing written to D1 (SELECTs only via the D1 query API). Hand-back comment, C_Decision, Needs me.

## 1. Low days (stored 2-min HR, read-only)
| day | v8.6 (no ramp) | v8.7 | v8.8 | WHOOP | HR facts |
|---|---|---|---|---|---|
| 7 Nov, 9,170 steps | 5.7 | 3.5 | 3.0 | – | RHR 51, peak 110, 16 min ≥ 90 bpm, 6 min ≥ 101 |
| 12 Nov, 7,373 steps | 5.7 | 3.0 | 2.5 | – | RHR 50, peak 103, 14 min ≥ 90, 2 min ≥ 101 |
| today 09:00 / 10:00 | 5.0 / 6.5 | 3.1 / 5.2 | 2.6 / 5.1 | – | |
| today 13:17 | – | 6.1 | 6.1 | 5.2 | |
| 13 Nov | 7.2 | 5.6 | 5.4 | 5.3 | RHR 47, 44 min ≥ 90, 12 ≥ 101 |
| 4 Nov | – | 6.8 | 6.9 | 6.7 | 73 min ≥ 90 |
- v8.8 pulled the very bottom down by ~0.4–0.6 (scale k 5 → 17 is flatter below T ≈ 30); it left 5–7 days unchanged.
  Days < 3: 3 → 9 of 142. Most of the drop on 7/12 Nov came from the v8.7 ramp (−2.2), which he accepted.
- Every WHOOP ordinary day already reads at or above WHOOP. Refitting the scale to lift the bottom (k 12 / 8 / 5,
  Tmax refitted) lifts 7 Nov to 3.4 / 4.0 / 4.6 but pushes 13 Nov to 5.9 / 6.5 / 7.0 (WHOOP 5.3) and today 13:17 to
  6.7 / 7.2 / 7.7 (WHOOP 5.2); RMS vs WHOOP 0.47 → 0.62 / 0.89 / 1.21. A 60-day baseline RHR instead of the day's RHR:
  7 Nov 3.6, 12 Nov 2.9, but 4 Nov 7.9 (WHOOP 6.7). Neither is justified without WHOOP numbers for the low days.
- Residual strain: WHOOP's cycle is sleep onset → sleep onset; strain only builds and never carries over. WHOOP counts a
  small amount overnight (Ember counts nothing below ~79 bpm). 11 Nov padel ended ~20:30, so no residual on 12 Nov in
  either app; being unwell raises RHR, which shrinks the reserve and lowers strain.
- Ask: WHOOP day strain for 7 Nov and 12 Nov. That is the only real test.

## 2. Smooth target (proposed, not built)
Target point from the readiness score, piecewise linear inside the pinned ranges; window ±1; label from the score as now.
R: s 1–33 → 4.5–7.5; M: 34–66 → 7.5–13; B: 67–99 → 13–15. Table: 5 → 4.9 · 15 → 5.8 · 25 → 6.8 · 33 → 7.5 · 37 (today)
→ 8.0 · 45 → 9.4 · 50 → 10.3 · 55 → 11.1 · 60 → 12.0 · 66 → 13.0 · 70 → 13.2 · 80 → 13.8 · 90 → 14.4 · 99 → 15.0.
Alternative straight line 4.5 + 0.106·s (label by where the number falls) breaks the Good 67+ = Build match.

## 3. Load-ratio cap
Approximate replay (session TRIMP from act_sx, EWMA 7/28 as F-LOAD-4, RPE loads ignored): the cap lowered the target on
~29 of the last 90 days (13 one step, 16 two steps), clustered after gaps (Sept return: ratio 2–2.6). Readiness already holds
HRV/RHR/sleep; ACWR evidence is contested (Impellizzeri 2020, Lolli 2019); HRV-guided training works on its own
(Kiviniemi 2007, Vesterinen 2016, Javaloyes 2019). Recommend dropping it from the target, keep the ratio on Load/Today chip.

## 4. Layers audit (keep/drop)
Keep: Garmin 2-min HR (source limit), HRR from day RHR + max 193, 5-min gap cap, 20% threshold + ramp to 35%, exponent 3.2,
log 0–21 scale (k 17, Tmax 1014), late-HR session top-up (F-STRAIN-2, plumbing), session sT / "added to day" (display),
"normal day by now" line (display), pinned ranges as labels, illness hold (rare, safety).
Drop: load-ratio cap; the unused 90-day rest/hard/top percentiles in F-TGT-1 (still shown in TGT-1 inputs on the target
page). Judgement call: muscle part (STRAIN-4, HS_UNITS 9; 17 Nov lift 10.4 with, 6.6 HR only; day 12.9 with, 10.9 without).
Load/TRIMP stays on 1.92 (separate scale, noted in r29).

## Options given
A (recommended): strain unchanged, smooth target, drop cap + dead percentiles; ask for WHOOP 7/12 Nov.
B: A + lift the low end (k 12): 7 Nov 3.4, 12 Nov 2.9, 13 Nov 5.9 (5.3), today 13:17 6.7 (5.2), padel 16.5 (16.7).
C: A + also drop the illness hold and the muscle part (HR only, readiness only).

## Build notes if A
`public/model.js` F-TGT-1: `d.target.point`, `lo = point−1`, `hi = point+1` (clip 0–21), drop `cap`/`ratioY` use and the
rest/hard/top block. `public/app.js`: capTxt, target page rows 310–313 (inputs, guard-rail row), targetBar to draw the
window, TGT-1 ⓘ text, README. insights.js "hit your band" uses state in/below/over: keep, now against the window.
Scratch: r30.mjs, hist.mjs, fit.mjs in the session scratchpad (not committed).
