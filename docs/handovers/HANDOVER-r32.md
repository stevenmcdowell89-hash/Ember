# Ember: round 32 handover (v8.10, strain from his normal resting HR)

Worker session_01Rng7AJN5NJGPEY1ff7mdNK, 18 Nov 2026 ~23:02–23:20 UTC. Task `6j3HhvVmRV7wCcrg`. Steven 22:55: "we should be
judging effort against my average HR? If I'm sick and my rhr is higher, and that lowers my strain the following day that's
completely wrong". r31's data agreed. Deployed version 8407f445.

## Changed
- `src/sync.js`: `rhrBaseFor(rhrByDate, date)` = mean of the previous 60 calendar days' resting HR (≥ 14 values, else that
  day's), and `rhrMap(env, from)`. Day strain (`syncIntraday`, `recomputeStrain`) and session strain (`actSx`,
  `recomputeStrain` → `sessMetrics(s, base, max, dayRhr)`) use the baseline; TRIMP/load keeps that day's RHR (`restLoad`).
  Intraday rows keep `rest` (day RHR) and gain `restBase`. `STRAIN_V` 6, so the cron recomputes all stored days and
  sessions once (derived fields only). Ramp, exponent 3.2 and scale k 17 / Tmax 1014 unchanged.
- `public/model.js` MODEL strain v7 (the zone-estimate fallback already used `rhrBase`). Readiness untouched.
- `public/app.js`: STRAIN-1 ⓘ plain + tex, strain page "what". BUILD "v8.10 · build 2026-11-18 23:04" (real UTC; v8.9's
  23:15 stamp was ahead of the clock), cache `hd-v8.10`. README round 32.

## Before → after (simulated from stored HR with the shipped functions; WHOOP)
Days: tonight 17.8 → 18.0 (17.3) · 6 Nov 15.7 → 15.4 (15.9) · 3 Nov 12.5 → 12.3 (12.1) · 4 Nov 6.9 → 7.9 (6.7) ·
13 Nov 5.4 → 5.1 (5.3) · 7 Nov 3.0 → 3.6 (4.5) · 12 Nov 2.5 → 2.9 (5.2) · 16 Nov 6.9 → 7.4 · today 13:17 6.1 → 6.8 (5.2).
Sessions: 28 Oct 12.3 → 12.1 (13.0) · 3 Nov 10.3 → 10.3 (10.8) · 6 Nov 15.0 → 14.8 (15.6) · 11 Nov 13.1 → 13.3 (13.2) ·
15 Nov 11.7 → 11.7 (14.9) · tonight 16.7 → 16.8 (16.7). All within 0.2, so no refit (brief threshold 0.5).
Easy days (model-based, r31): after a hard day 6.0 → 6.7, after an easy day 6.9 → 6.6.

## Checks
Live curl: app.js and sw.js show v8.10 / hd-v8.10. Live sample-mode shoot 412/800/1280: stamp everywhere, no page errors.
Known sample-mode-only issue: phone Today 39 px sideways overflow (sample Health monitor tile); real data is 0 (orchestrator
live.cjs at 23:02 on v8.9). The orchestrator runs live.cjs on v8.10 with the key.
