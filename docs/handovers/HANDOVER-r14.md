# Ember: round 14 handover (v8.1, B round 1: strain v3 + workout strain + Garmin sets probe)

Worker session_01Rng7AGuWAULwMhCRpvsTty, 17 Nov 2026, measured 20:30–20:38 UTC. Task `6j37jV87pfxqgMr8`; Steven 20:17:
"A works. I can give you estimated max to start? They are estimated and a training Max rather than absolute. ... a heavy
kettle bell session will move a lot of weight. I could easily do 100 clean and presses with 2x24kg in a 30min
autoregulated session. There would be heavy cardio load but the muscle strain is real too."

Live: v8.1 · build 2026-11-17 20:35 (cache `hd-v8.1b`). Screens: https://claude.ai/artifact/HFb5uwkd7NUDdaLfFwoNyr

## What changed (code)
- `src/sync.js`: strain v3: `STRAIN_TH = 0.2` (x = (HR−RHR)/(max−RHR)), `STRAIN_K = 5`, `STRAIN_TMAX = 2300`,
  `strainV: 3`. `recomputeStrain()` runs once at the start of `runSync` when meta `strain_v` ≠ 3: rewrote 141 intraday
  days (+ day patches) and session metrics for 231 stored recordings (meta `act_sx`). Only derived numbers changed.
  `sessMetrics(stream, rest, max)` → `{ sT, trimp, top: {from,to,share} }`; `actStream` computes it for new recordings
  (`actSx`). `readAll` attaches `a.sx`. `fromAct` now keeps Garmin's `summarizedExerciseSets/totalSets/activeSets/totalReps`.
  `exerciseSets(env, id)` + Worker route `GET /api/sets?id=` (token, read-only, nothing stored).
- `public/model.js`: same constants; `actMetrics` uses `a.sx` (recording) for TRIMP (load) and sT (workout strain),
  zone estimate otherwise (below-Z1 quirk only remains in the fallback); `wStrain`, `added` (day strain − day without the
  session's sT), `top`. F-STRAIN-2 late-HR estimate now uses sT. MODEL strain v3, load v3. Sample data T rescaled.
- `public/app.js`: STRAIN-1 text, new STRAIN-3, LOAD-2 text; activity page figs strain / added to day / load, "Strain and
  load" ⓘ + one-line labels, HR chart caption "the work: a–b min gave n%"; activity rows show strain; strain page scale =
  WHOOP bands (light <10, moderate 10–13, high 14–17, all out 18+), chart band label "high 14+", what-to-do copy.
  `insights.js`: "strain 11+" → 13+. `styles.css`: `[hidden]{display:none!important}` (empty Map panel on non-GPS sessions).
- Not changed: principles (nav rule, ⓘ explainers, one reference per chart) hold; no new charts.

## Results on his data
- Today: day 10.4 (was 6.6 on v2); 13:23 session strain 5.7, +0.8 to the day; recording TRIMP 21.8 (zone method gave
  26.5); load 44 (his RPE 6 × 29 × 0.25 still wins); hardest 10 min 19–29 min = 77%.
- Target bands (90 days): Recover 6.5–9.5, Maintain 9.5–13.5, Build 12.5–15.5. Today Build, 10.4 so far.
- Garmin sets: `/activity-service/activity/{id}/exerciseSets` → 404 for 25108537421. Activity list
  `summarizedExerciseSets`: one auto-detected set per session, e.g. today `UNKNOWN, 5 reps, 29 min, maxWeight 0`; other
  strength sessions (only 7 of 61 refreshed so far) show SHOULDER_PRESS 9 reps / PUSH_UP 10 / BENCH_PRESS 4 /
  TRICEPS_EXTENSION 19 / UNKNOWN 34 / UNKNOWN 0, all `maxWeight 0`. Useless for scoring → round 2 logs in Ember.
- Checks: live.cjs 412/800/1280 no page errors, no sideways scroll; extra shots of act/25108537421, m/strain, target,
  act/25086846541 (no errors). `scripts/test/insights.mjs` and `longevity.mjs` fail with ERR_MODULE_NOT_FOUND before
  and after this change (pre-existing; paths point outside the repo) — not fixed.

## Round 2 plan (logging) and round 3 (muscle part)
- R2: exercise list (name, muscle group(s), movement size compound/isolation, type strength/KB-ballistic/bodyweight),
  saved routines, "Log sets" on a strength session page after the fact, pre-filled from the routine's last session,
  per-exercise "reps left" tap (0–1 / 2–3 / 4–5 / 6+). Store in D1 `input` (kind `sets`, key activity id) or a new table
  (needs a migration). Test writes only in sample mode / local wrangler dev, never his D1.
- **Training maxes** (his offer): Settings → per-exercise training max. Treat TM ≈ 90% of e1RM, i.e. seed
  e1RM = TM / 0.9 (the usual 5/3/1 convention). Logged sets replace the seed once a set ≤ 12 reps gives a higher e1RM;
  after that, e1RM = best (Epley, reps + RIR) in the last 6 months. Show which source each max came from.
- **Kettlebells (revised from the flat 0.25)**: KB lifts get a load-based muscle part like any lift:
  volume = reps × bell kg × bells; one "hard set" reference per exercise = 6–8 reps at his KB training max (or his
  typical working bell); hard-set equivalents = volume / reference × effort (RIR tap or autoregulation default 0.75).
  Discount only what HR already covers: ballistic/conditioning moves (swing, snatch, clean, C&P in density work) × (1 − 0.3),
  slow strength moves × 1.0. Worked example: 100 C&P with 2×24 kg in 30 min = 4,800 kg; reference 6 × 48 kg = 288 kg →
  16.7 sets × 0.75 × 0.7 ≈ 8.8 hard sets × 4 units = 35 units, + HR part ≈ 60 → session T ≈ 95 → strain ≈ 10.3 (same
  as a heavy barbell day). The 0.3 discount and 4 units/hard set are heuristics; R3 adds a calibration view.
- R3: muscle part in strain (`STRAIN-4`), hard sets per muscle group per week vs 6-month normal.

## Known weak points
- The 76 bpm threshold scales with his resting HR; a stressed seated day with HR 80+ now counts.
- Sessions without a stored recording (Garmin streams fetched 3 per sync) fall back to the zone estimate.
- "Added to day" uses the recording's units against the 2-min day total; they agree within ~5% on today's session.
- WHOOP anchors are their help-page averages, not a published formula.
