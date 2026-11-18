# Ember: round 28 handover (better strain calculation; research only)

Worker session_01Rng7AFuCnxJcmTTR3PKFbd, 18 Nov 2026 ~21:36–21:40 UTC. Task `6j3HhvVmRV7wCcrg`. Steven 21:34: never change the
ranges; fix the number; the "1 h run ≈ 12" anchor is meaningless (his Z2 run < 155 bpm, so 90 min of padel averaging 155
must score clearly above). Hand-back comment 21:38, C_Decision, Needs me.

## Data used (read-only)
Session streams `/api/act?id=` for the 6 WHOOP padel sessions (28 Oct, 3, 6, 11, 15, 18 Nov) and 2-min day HR
`/api/day` (35 days + 24 Jul, his biggest day). Max HR 193, per-day RHR, Garmin zone floors 118/143/149/166/176.

## Methods (all keep the v8.7 ramp below 35% HRR; each refits the log scale 21·ln(1+T/k)/ln(1+Tm/k), capped so the
## biggest day ≤ 19.5, low days weighted ×3 so ordinary days stay near WHOOP)
- now (b = 1.92): session RMS 1.39 vs WHOOP even after refitting the scale.
- **Banister b = 3.2 (recommended): k 17, Tm 1014.** Sessions 12.3/10.3/15.0/13.1/11.7*/16.7 vs WHOOP
  13.0/10.8/15.6/13.2/14.9/16.7 (RMS 0.47 excluding 15 Nov). Days: tonight 17.8 (17.3), 6 Nov 15.7 (15.9), 3 Nov 12.5
  (12.1), 4 Nov 6.9 (6.7), 13 Nov 5.4 (5.3), today by 13:17 6.1 (5.2). Modelled 60 min at 146 bpm (Z2) 13.6; rest
  day 16 Nov 6.9; average no-workout day 5.2; walk 6.4; biggest day 19.5.
- Banister b = 3.6: k 19.5, Tm 1261. RMS 0.37; tonight 17.3 / day 18.2; Z2 hour 14.0; average no-workout day 5.1.
- Zone-weighted (Garmin zones ×1/2/4/7/11, anchored to the Banister weight at 118 bpm): k 11.5, Tm 488; RMS 1.19; cliffs
  at zone edges.
- *15 Nov: the Garmin wrist HR averaged 115 vs WHOOP zones ~138–166, a sensor limit.

## Ranges
Steven: never change them. Percentile bands would rise with new numbers, so I offered to pin them at today's values:
R 4.5–7.5 / M 7.5–13 / B 12–15. With option 1: 3 Nov 12.5 and 15 Nov 13.3 in Build; 28 Oct 16.0 and 6 Nov 15.7 just
over Build; tonight 17.8 over Maintain; 11 Nov 14.5 over Recover.

## Build notes if picked
- `src/sync.js` bw/sw exponent 1.92 → 3.2 for STRAIN only (keep 1.92 in TRIMP/load), STRAIN_K 17, STRAIN_TMAX 1014,
  STRAIN_V 5 (the cron recomputes days and session sT). `public/model.js`: same constants, and the actMetrics zone
  fallback uses the strain weight with the new exponent.
- F-TGT-1: replace the percentile bands with constants R 4.5–7.5 / M 7.5–13 / B 12–15 (pinned), keeping the readiness
  step, ratio cap and illness rule. Update the TGT-1 and STRAIN-1/3 text (drop the walk/run anchors; say "fitted to your
  WHOOP sessions"). Re-check the STRAIN-4 muscle units (K) on the new scale.
- Scripts in the scratchpad: m28.mjs, place.mjs (not committed).
