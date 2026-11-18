# Ember: round 29 handover (v8.8, strain v5 + pinned ranges + muscle units)

Worker session_01Rng7AFuCnxJcmTTR3PKFbd, 18 Nov 2026 21:55–22:10 UTC. Task `6j3HhvVmRV7wCcrg`; Steven 21:54 picked r28
option 1 and asked about lifting and Load. Page: https://claude.ai/artifact/JDzkbtxqpoCwfoGrsSAwY9

## Changed
- `src/sync.js`: `STRAIN_B = 3.2`; `sw(x) = c·0.64·e^(3.2c)·ramp(x)` (c = min(1, x)); `STRAIN_K 17`, `STRAIN_TMAX 1014`,
  `STRAIN_V 5`. TRIMP (`bw`) keeps 1.92. The cron at 22:00 recomputed 142 days and 232 sessions (derived fields only).
- `public/model.js`: the same constants; the zone-estimate fallback in `actMetrics` uses STRAIN_B for strain; `TARGET_BANDS`
  are fixed (R 4.5–7.5 / M 7.5–13 / B 12–15) and replace the 90-day percentile bands (rest/hard/top are still computed
  but unused for the bands). MODEL strain v6.
- `public/lift.js`: `HS_UNITS` 4 → 9 (20 hard sets alone: 8.9 → 12.5 vs median padel 12.7; was 9.7 vs 10.0 before).
- `public/app.js`: STRAIN-1/3/4 and TGT-1 text, the strain page "what", and the target page "Why these numbers" / "Your
  three bands (fixed)". No walk/run anchors left. BUILD "v8.8 · build 2026-11-18 21:57"; cache `hd-v8.8`. README round 29.

## Live results (v8.7 → v8.8; WHOOP)
Tonight's session 12.0 → 16.7 (16.7), day 13.0 → 17.8 (17.3). 6 Nov 12.0 → 15.7 (15.9). 3 Nov 10.6 → 12.5 (12.1).
15 Nov 10.9 → 13.3 (session 11.7 vs 14.9: Garmin HR under-read). 17 Nov lift session 8.2 → 10.4, day 9.4 → 12.9.
4 Nov 6.8 → 6.9 (6.7); 13 Nov 5.6 → 5.4 (5.3). Average no-workout day 5.2; biggest day 19.5.

## Open / weak points
- Load (TRIMP, 1.92) is unchanged, so it still under-weights hard minutes compared with strain. Acute:chronic was 1.73
  tonight, so tomorrow's target will drop two bands to Recover (load-based guard-rail, unchanged).
- The sample is 6 WHOOP sessions and 5 days; the muscle units are a heuristic; Garmin wrist HR under-reads some padel.
- Sample mode still uses the old sample T values on the new scale (cosmetic).
