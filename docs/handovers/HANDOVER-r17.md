# Ember: round 17 handover (v8.4, B round 3: muscle part in strain + weekly hard sets + Move IQ check)

Worker session_01Rng7AKEUjraeSkzkNQnWH7, 17 Nov 2026, ~22:50–23:05 UTC. Task `6j37jV87pfxqgMr8`. Steven 22:31 "Round 3
please"; 22:41 side note on Garmin's auto-detected activities.

Live: v8.4 · build 2026-11-17 22:57 (cache `hd-v8.4`). Screens: https://claude.ai/artifact/JdGubKL1icAMDFKNVkcCJ2

## Model (F-STRAIN-4, Heuristic) — `public/lift.js`
- `itemHard(it, ex, mx)`: barbell/dumbbell/bodyweight/machine = sets × RIR share (0–1 1.0, 2–3 .75, 4–5 .4, 6+ .15,
  no tap .75). Kettlebells by load: Σ min(2, reps×kg×bells / ref) × RIR share, ref = 6 × e1RM for that lift (≈ 8 reps at
  75%, 2 left; e1RM = `maxes().used`, total-load units) or 8 × median working load if no e1RM.
- `liftStrain()`: strain hs = hs × size (compound 1, isolation .5) × (ballistic KB 0.7: swing, clean, snatch, C&P flagged
  `ballistic` in EXERCISES) × novelty; units = 4 × Σ. Novelty per muscle = clamp(session hs / median of earlier sessions
  in 180 d that trained it, 1, 1.2), needs 3 such sessions; per exercise = mean over its muscles.
- **K = 4 units per hard set, not 9**: 9 was the r12 constant on the v2 scale; r13 rescaled it to ≈4 for strain v3 (keeps
  "a hard 20-set lift ≈ median padel session", padel session T ≈ 93). Constants exported: HS_UNITS, KB_HR_SHARE,
  NOVELTY_CAP, KB_REF_E1RM, KB_REF_REPS, MAX_HS_PER_SET.
- `sessionLift(log, EX, MX)` now uses itemHard (KB by load), so session hard sets changed (his 20.5 → 7.9).
- `weeklyHard()` per muscle per Sun–Sat week. `sampleLift` now logs ~29 sample sessions so the band shows in sample mode.

## Wiring — `public/model.js` (MODEL strain v4)
- `a.hT` = HR units (old sT), `a.mT` muscle units, `a.sT = hT + mT`, `a.wStrainHr`, `a.wStrain`, `a.lift`.
- F-STRAIN-2 (late HR estimate) uses `a.hT`. Then day: `d.strainHr`, `d.strainHrT` kept; `d.strainT += Σ mT`,
  `d.strain` rescaled, `d.strainCurve` gets mT from the session's end hour; `d.strainM`. `added` uses total sT.
- Target band rules unchanged (bands come from prior days' strain, so only days with logged sets move).

## App — `public/app.js`, `styles.css`
- STRAIN-1/3 texts, new STRAIN-4 formula (heuristics named). Session page: "Strain = heart rate 5.7 + muscle part → 8.3".
  Sets panel: muscle units fig, "What counted in strain" per exercise (method, ref, factors, units) with ⓘ.
- Target card: "Includes +0.9 from your logged sets (heart rate alone: 10.4)"; F-STRAIN-2 line uses strainHr.
- New `#muscles` (bar = this week, shaded band = normal = p25–p75 of weekly hard sets over 26 weeks from first logged
  week, needs 4) and `#muscle/<m>` (weekly bars + band, or dashed avg since first log when no band). Links: Training
  header, Sets panel heading and rows.
- `/api/events?date=&which=daily|summary` (Worker, token, read-only probe, nothing stored) kept for Move IQ follow-up.

## His lunchtime session 25108537421 (read-only)
HR T 21.1 + muscle 29.6 = 50.7 → session 5.7 → **8.3**; added +0.8 → **+1.6**; day 10.4 → **11.3** (Build 12.5–15.5).
Bench 4×10 @ 42.5 (no tap) 3.0 hs = 12 u; KB clean 672 kg / 331 ref = 2.03 × .75 × .7 = 1.07 = 4 u; KB press 336/302 =
1.11 × 1.0 = 4 u; KB front squat 1008/341 = 2.96 × .75 = 2.22 = 9 u. Novelty 1.0 (no history). His data untouched
(routine "bench-abc" saved by him at 22:30).

## Move IQ
`/wellness-service/wellness/dailyEvents?calendarDate=` → 404 for 16 and 17 Nov. `usersummary-service/usersummary/daily`
has no auto-detected events; Body Battery events list only SLEEP/ACTIVITY(recorded)/STRESS/RECOVERY. The walk 17:56–18:52
is not in the API. Proposed (not built): detect from all-day HR (≥ 20% HRR for ≥ 10 min outside recorded sessions),
labelled "Detected from heart rate", ~1 round.

## Checks
Local shoot.cjs (fixtures, API stubbed) + sample mode: no errors/overflow. Live live.cjs 412/800/1280 clean; extra live
shots act/25108537421, m/strain, target, muscles, muscle/shoulders at 3 widths, `/api/input` blocked in the script.

## Weak points
- KB complexes of singles/doubles count little by load (7 × 1 press = 1.1 hard sets). Tune KB_REF_E1RM (6 → 4) if he
  feels it's low.
- KB maxes mix units: a single-bell test vs double-bell work compares totals; logged sets usually win anyway.
- Max from the same session's logs sets the KB reference, so KB counts ≈ reps/7 relative to that.
- Weekly normal needs 4 logged weeks; novelty needs 3 earlier sessions per muscle.
