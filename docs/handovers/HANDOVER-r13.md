# Ember: round 13 handover (strain calibration vs WHOOP, dog walk, honest view)

Worker session_01Rng7AGuWAULwMhCRpvsTty, 17 Nov 2026, from 19:23 UTC (measured end in the task comment). Task `6j37jV87pfxqgMr8`; Steven's
comment 19:02 UTC: B is fine but needs an exercise list, saved routines and adding weights/sets afterwards in Ember (he
records sessions in Garmin, doesn't log exercises); questions on padel at 10.5, lift+padel ≈ 13?, dog walk ≈ workout,
calibrate to WHOOP (4 is nothing on WHOOP), is this a sensible measure, how will max be worked out.
**Research only. No app code, no deploy, no data writes.**

Page: https://claude.ai/artifact/Pe1KwdTqEUQxvnt4mLvLZT (r11 7aaczGKYWFTLbsgCaD2bd3, r12 HTq7oHG7bR5tADxZNGqZR1)

## Findings (read-only: /api/data, /api/day for 14 Oct–17 Nov)
- Rest-of-day dominates: HR below 30% HRR outside sessions = 85–177 Banister units/day (80–95% of a rest day's T);
  padel sessions 57–131. With `21·ln(1+T/220)/ln(1+930/220)` this compresses sessions on top of a big base.
- WHOOP anchors (official help/member pages): 1 h walk ≈ 6.5, 1 h run ≈ 12, functional fitness ≈ 10/h, member day ≈ 11,
  bands Light 0–9 / Moderate 10–13 / High 14–17 / All out 18–21. Lifting 5–9 (community, weak; pre Feb-2026 passive MSK).
- Ember now: 1 h walk (his) 1.5, 1 h run ≈ 6, today's lift 1.2.
- Dog walk 17:56–18:52 (58 min, avg 100 bpm): T 27.6 vs workout 22.0. Real cardio; not an artefact (it's above any
  sensible threshold). Muscle part is what's missing.

## Proposed recalibration (candidate, not built)
- Count samples with x = (HR−RHR)/(max−RHR) ≥ 0.2 (~76 bpm for him), same Banister weight; scale k = 5, Tmax = 2300
  (fitted so his 1 h walk T 28.3 → 6.5 and 1 h run T 161 → 12).
- 35-day result: rest days 5.7 → 7.4 (4.8–10.4); padel days 10.1 → 12.4; padel session alone ≈ 10.2; today 6.6 → 10.1.
  Bands (35-day calc, app uses 90): Recover 5.4–8.4, Maintain 8.4–13.4, Build 12.4–15.4.
- Muscle part re-scaled to K ≈ 4 units per hard set on the new scale: today with example sets ≈ 9.2 session; heavy lift
  ≈ 10.6; lift+padel day ≈ 12.7 (heavy 13.3).
- Build note: `strainFrom` in src/sync.js and `strainScale` in model.js both hold the constants; history needs a
  recompute from the `intraday` table (derived fields only). `F-STRAIN-2` estimate path uses session TRIMP: apply the same
  threshold.
- e1RM plan: Epley (reps ≤ 12 weighted most), RIR-adjusted (reps+RIR), best of last 6 months per exercise; cold start
  uses the RIR tap; bodyweight moves use scale weight; KB ballistics = conditioning, no max.

## Decision offered
A (recommended) recalibrate + B round 1 (per-workout HR strain + Garmin auto-detected exercises/reps probe); B round 1 on
current scale; C recalibrate but keep strength separate (hard sets/week per muscle group target). B plan: R1 recal + HR
strain + probe; R2 exercise list (muscle group, size), routines, add weights/sets afterwards pre-filled; R3 muscle part
in strain + hard sets/week vs 6-month normal.
