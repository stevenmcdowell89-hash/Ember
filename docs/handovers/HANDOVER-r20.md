# Ember: round 20 handover (readiness: one normal, calibration, Garmin Training Readiness)

Worker session_01Rng7AKEUjraeSkzkNQnWH7, 18 Nov 2026 ~09:37–09:55 UTC. Task `6j3G8J4x7f9R2P2g`. Steven's 09:24 comment
(edited 09:28) and 09:28:51 were missed in v8.5. Discussion only: formula unchanged. Page:
https://claude.ai/artifact/5fT5grpABZhFHkfyXMwi3q

## Deployed (Worker only, no app change)
`/api/events?which=tr|trRange&date=&end=` read-only probe (`EVENT_PATHS` in sync.js). Build stamp bumped to
v8.5 · build 2026-11-18 09:37 (cache `hd-v8.5c`) for the deploy. **Garmin Training Readiness: 404** for
`/metrics-service/metrics/trainingreadiness/2026-11-18` and `/…/2026-10-01/2026-11-18`. Not available via the Personal API.

## Normals today
| Place | Definition | RHR | HRV |
|---|---|---|---|
| Health monitor | 60-night mean ± max(2 SD, floor 3 bpm / 0.12 ln) | 44.0–52.7 | 41–77 |
| Tiles / metric tabs (`rhrBand`, `hrvBand`) | mean ± 0.5 SD (weekly rollup at 6M/1Y) | 47.3–49.4 | 52–61 |
| Readiness F-RDY-5 | z vs 60-day mean, SD (RHR SD 2.16) | 51 → −1.22 | 47 → −1.10 |
| Garmin HRV status | Garmin baseline | – | 52–72 |
| Proposed | mean ± 1 SD, floors 3 bpm / 12% | 45–51 | 48–66 |

## Calibration (last 90 mornings; scratchpad scripts t6–t11, not committed)
| Option | Today | Red | Yellow | Green | Mean daily move |
|---|---|---|---|---|---|
| A now | 13 | 41% | 34% | 24% | 30 |
| B RHR SD floor 3 + spread ×1.25 | 18 | 36% | 43% | 21% | 26 |
| C B + 3-night blend + awake credit | 23 | 44% | 38% | 18% | 23 |
| **D** z with floors (RHR 3, HRV 0.12), dead zone ±0.5 SD per input, fixed piecewise map c → score through (−2,1) (−0.65,34) (0,55) (0.15,67) (1,99) | **39** | **16%** | 72% | 12% | 15 |
D vs Body Battery at wake: r 0.85 (A 0.80). Green is rare because sleep is scored vs Garmin's need, which he usually
misses; an option is to score sleep vs his own normal too (tested: doesn't change today, since 5h56 is below his normal).
Recommend D + the shared ±1 SD normal on tiles/tabs (health monitor keeps ±2 SD as its alert line).
