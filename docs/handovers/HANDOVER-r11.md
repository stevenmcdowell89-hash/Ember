# Ember: round 11 handover (workout strain: explain + options)

Written 2026-11-17 ~17:17 UTC (session measured 17:12–17:17) by worker session_01Rng7AGuWAULwMhCRpvsTty. Todoist task `6j37jV87pfxqgMr8`
("Version 2.0 will be focused on workouts…"); Steven's ask is comment `6j37jrGcV5j5mvHg` (17:00): understand how strain
is calculated for a workout, what "load" covers, whether they relate, on his short strength session with a kettlebell
finisher. **Explain + options only. No app code changed, no deploy, no build bump.**

Explainer page (claude.ai artifact, private to Steven): https://claude.ai/artifact/7aaczGKYWFTLbsgCaD2bd3

## How it works today (source: `public/model.js`, `src/sync.js`)
- **Load (per session, `LOAD-2`/`LOAD-3`)**: `actMetrics()` = zone-binned Banister TRIMP from Garmin seconds-in-zone,
  each zone at its midpoint HR; time below zone 1 counted at `min(avgHR, floor1 − 1)`. HR reserve uses `rhrBase` (60-day
  mean RHR) and zones.max. Strength (`hrWeak`): `load = max(TRIMP, RPE × min × 0.25)` when rated. Feeds daily load, EWMA
  acute/chronic ratio (guard-rail on the strain target), weekly load, records.
- **Day strain (`STRAIN-1`)**: `strainFrom()` in sync.js, every 2-min all-day HR sample above that day's RHR, same Banister
  weighting, summed (T), then `21·ln(1+T/220)/ln(1+930/220)`. No per-workout strain exists. RPE never reaches strain.
  `F-STRAIN-2` fills the part of a session after `hrEnd` from the session's TRIMP until all-day HR lands.

## Worked example: activity `25108537421`, 17 Nov 13:23, 29.1 min (read-only via /api/data, /api/day, /api/act)
- Garmin: avg 105, max 172, zones s `[309, 79, 241, 19, 0]`, Garmin load 38.8, aerobic TE 2.4, anaerobic 0.7.
- Steven rated it **RPE 6** (his own input, already in D1). TRIMP 26.5; sRPE×0.25 = 43.7 → **load 44** (from rating).
- Session stream: sets 0–18.3 min avg 83 bpm, peak 115, 0.1 min in zones; kettlebell 18.3–29 min avg 143, peak 169,
  10.7 min in zones (0.4 in Z4).
- Day strain (rest 47, max 193): T 97.9 → **4.7**; without session 3.8; without kettlebell 4.0. Session T 22.0
  (sets 4.7, kettlebell 17.3 → ~80% of the session's contribution). Session alone on the scale ≈ 1.2.
- 2-min all-day HR peaked 160 vs 169 in the stream, but session T matched (22.0 vs stream 21.8).
- Quirk found: below-zone-1 time (18.3 min) is credited at session avgHR 105 (pulled up by the finisher) rather than ~83:
  ≈ +5 TRIMP on the sets. Not a bug in the sense of a crash; worth fixing if option B is chosen.
- Context: last 7 strength sessions median TRIMP 13.6, Garmin load 10.

## Options given (C_Decision)
- A: keep maths, show "strain added" + ⓘ on session page (~30 min).
- **B (recommended)**: per-workout strain from the session's own HR stream (0–21 alone + added to day), chart shows which
  part did the work, load from the stream instead of zone midpoints (fixes the quirk), plain labels. ~1 round, free.
- C: B + a muscular component in strain (WHOOP-style; from RPE×min or Garmin logged sets if the API has them). 2+ rounds,
  heuristic conversion. Pre-req: probe Garmin `/activity-service/activity/{id}/exerciseSets` (needs GARMIN_KEY on the
  Worker; not probed this round).

## Next worker
Wait for Steven's answer on the task. If B: implement in `model.js` (`actMetrics` taking the stream when present;
streams are fetched for recent activities, 3 per run) and the activity page in `app.js`; keep principle 3 (one reference
per chart). Bump BUILD + sw.js cache, deploy, live.cjs at 412/800/1280.
