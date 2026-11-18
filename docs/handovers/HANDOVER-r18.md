# Ember: round 18 handover (readiness review, 18 Nov; no code change)

Worker session_01Rng7AKEUjraeSkzkNQnWH7, 18 Nov 2026 ~07:40–07:55 UTC. Task `6j3G8J4x7f9R2P2g` ("recovery 17% feels too
low; Garmin training readiness 60, Body Battery 71; WHOOP 43%"; "review our calculations, not overtuned?"). Review only,
read-only on his data. Page: https://claude.ai/artifact/1siAXqA4KcEub2MudaNDDW

## Today traced (`F-RDY-5`, model.js ~249–268)
- Inputs: last night's HRV vs 60-day log mean/SD, last night's RHR vs 60-day mean/SD, sleep `(total − Garmin need)/75`
  clamped −2..1. Weights HRV .45 / RHR .30 / sleep .25 (`RW`). Score = Φ((comb − mean90/2) / sd90) × 100.
- 18 Nov: HRV 47 vs 56 → z −1.10 (−17 pts); RHR 51 vs 48.4 (SD 2.16) → −1.22 (−12); sleep 356 min vs need 430
  (82 min awake, 4 awakenings) → −0.99 (−8). comb −1.11, centre −0.2, sd 0.81 → **13%** after the latest sync (17% earlier).
- **Strain/load do not enter readiness** (no bug from the v8.1/v8.4 recalibration). Load only feeds the target guard-rail.

## 60 days vs Garmin
- Garmin training readiness is not synced (not in our data; training status 404 in round 8); Body Battery at wake
  (nearest `bbPts` to wake) used as the proxy. Ember vs BB@wake correlation 0.80. Ember 30-day mean 48 (SD 29), BB 78.
  Mean day-to-day move 38 points. Of 22 days < 34 in 60 days, RHR was the most negative input on 11, HRV 7, sleep 4.

## Options (simulated, scripts in session scratchpad, not committed)
| | Today | 30d mean | days < 34 | mean daily move | corr BB |
|---|---|---|---|---|---|
| A as is | 13 | 48 | 9 | 38 | 0.80 |
| **B** RHR SD floor 3 bpm + spread × 1.25 | 18 | 48 | 8 | 34 | 0.84 |
| C B + 40% 3-night blend for HRV/RHR + half of awake > 30 min credited | 23 | 47 | 10 | 30 | 0.82 |
Recommended B (fixes integer-RHR twitchiness; keeps last-night read). Not built; awaiting his decision.
B implementation: in the v3 block `rp2` SD → `Math.max(sd(rp2), 3)`; in the spread block divide by `(s || 0.6) * 1.25`;
update F-RDY-5 text, bump BUILD/cache.
