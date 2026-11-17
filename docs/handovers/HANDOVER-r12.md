# Ember: round 12 handover (strength on the strain scale: research + proposal)

Worker session_01Rng7AGuWAULwMhCRpvsTty, 17 Nov 2026, measured 17:34–17:39 UTC (≈5 min wall clock). Todoist task `6j37jV87pfxqgMr8`; Steven's
ask is comment `6j37w9HM5qWH3PM8` (17:32): strain matters more than load, B likely; needs strength workouts to measure real
strain (exercises, weight, % of max, volume vs 6-month average; kettlebells unclear), so a solid lift can hit the strain
target. RPE won't work for KB-heavy sessions. **Research + proposal only. No app code, no deploy, no data writes.**

Proposal page: https://claude.ai/artifact/HTq7oHG7bR5tADxZNGqZR1 (round 11 page: https://claude.ai/artifact/7aaczGKYWFTLbsgCaD2bd3)

## Proposed model (heuristic, all constants tunable)
- Session units = cardio T (Banister on the session HR stream, as option B) + muscle M; day T += session units; strain =
  existing log scale `21·ln(1+T/220)/ln(1+930/220)`.
- M = 9 × hard-set equivalents × novelty. Per set: effort by reps in reserve (0–1: 1.0, 2–3: 0.75, 4–5: 0.4, 6+: 0.15)
  × movement size (compound 1.0, isolation 0.5); KB/conditioning moves 0.25 per set flat (HR already captures them, avoids
  double count). RIR from e1RM (Epley, best of last 6 months per exercise) once history exists, else one tap per exercise.
  Novelty = volume per muscle group vs 6-month median, capped at 1.2×.
- K = 9 units per hard set chosen so a hard lift ≈ his median padel session (padel day 10.5 ≈ T 283, rest-of-day ≈ T 124).
- Example days (rest-of-day T 124; **example sets, not his data**): today with 12 example sets + 10 KB rounds → day 9.6
  (now 6.5 on the same baseline); heavy lift 20 sets RIR 1–2 → 11.4; KB-heavy 30 min (HR T ≈ 60) → 9.7; padel → 10.5.
  Target bands today: Recover 4.5–7.5, Maintain 7.5–11.5, Build 10.5–13.5.

## Data
- `fromAct()` in `src/sync.js` keeps only summary fields; it drops any `summarizedExerciseSets` / `totalSets` /
  `totalReps` the activity list may carry. Nothing in D1 has sets. Probing Garmin needs GARMIN_KEY (Worker secret only), so
  checking needs a deploy: keep those fields in `fromAct` (no extra calls) and/or a read-only
  `/activity-service/activity/{id}/exerciseSets` fetch for strength activities. Not done (brief: no deploy).
- Garmin watch counts reps and guesses the exercise; weight only if entered by the user (Garmin manual).

## Options given (C_Decision)
- A: Garmin sets only, no Ember logging (~2 rounds; depends on the probe; weak without weights).
- **B (recommended)**: Ember routines pre-filled from last time/Garmin, per-exercise effort tap until history, full model.
  ~3 rounds: (1) per-workout HR strain + Garmin sets probe, (2) logging/routines/exercise list, (3) muscle part in strain
  + calibration page.
- C: rate only the lifting minutes, no sets (~1 round; still a single feeling-based number).

## Next worker
Wait for Steven. If B (or anything): round 1 = round-11 option B + keep Garmin's set fields in `fromAct` and probe
exerciseSets on his recent strength activities, report what comes back. Bump BUILD/sw.js, deploy, live.cjs.
