# Ember: round 27 handover (strain scale refit + fixed target bands; research only)

Worker session_01Rng7AFuCnxJcmTTR3PKFbd, 18 Nov 2026 ~21:20–21:25 UTC. Task `6j3HhvVmRV7wCcrg`. Steven 21:18 asked what
Build is, said padel is under-measured (tonight WHOOP 16.7 session / 17.3 day vs Ember 12.0 / 13.0), and said the bands
shouldn't move with how much he does. r26's A/B/C are dropped. Hand-back comment 21:24, C_Decision, Needs me.

## Findings
- Tonight in D1 (read-only): padel 85 min, avg 155, sT 161.7 → 12.0; day T 220.3 → 13.0. Readiness 37 → Maintain.
- WHOOP points (session T → WHOOP): 81.2→13.0, 57.4→10.8, 129.4→15.6, 96.4→13.2, 70.9→14.9, 161.7→16.7. Days (T → WHOOP):
  104→12.1, 162.4→15.9, 220.3→17.3, 31.3→6.7, 20.8→5.3, 25→5.2.
- The log scale `21·ln(1+T/k)/ln(1+Tmax/k)` can't fit both ends: either padel stays low or 21 is reached at T ≈ 370
  (his biggest day was T 401.8, on 24 Jul). A saturating curve fits: **strain = 21·T^p/(T^p + c^p)**.
  - Option 1 (all points): c 55, p 1.16. Sessions within ~0.6 except 15 Nov (Garmin avg 115 vs WHOOP zones ~145: a sensor
    limit). Ordinary days ~5.1, walk 6.1, biggest day 19.1.
  - Option 2 (day totals only): c 64, p 1.10. Sessions about 1 lower; average no-workout day 4.7, biggest day 18.5.
- Fixed bands per readiness step (replacing the percentiles in F-TGT-1): opt 1 R 4–9 / M 9–14 / B 14–18 (in line with
  WHOOP's Light/Moderate/High); opt 2 R 4–8 / M 8–13 / B 12–17. Green padel days reaching Build: now 4/7, both options 7/7.
- WHOOP publishes the 0–21 scale, the categories and that the target is recovery-based; not the formulas.

## Build notes if 1 or 2 is picked
- The scale lives in both `src/sync.js` (strainScale, rounded) and `public/model.js` (strainScale, STRAIN_K/TMAX). Replace
  both with the Hill form; keep `sw()` (the v8.7 ramp). Bump STRAIN_V to 5 so the cron recomputes days and sessions
  (strain fields are derived from T; T itself is unchanged, so only the scale changes).
- F-TGT-1 in `model.js`: bands = fixed constants per step; keep the readiness step, ratio cap and illness rule. Update the TGT-1
  and STRAIN-1/3 ⓘ text, the strain page "what" text (the hour's-walk anchor wording) and the README.
- The muscle part (STRAIN-4, K units) was calibrated on the old scale: re-check a logged lift session after the change.
- Scratch scripts are in the scratchpad (fit3/fit4/opt27.mjs), not committed.
