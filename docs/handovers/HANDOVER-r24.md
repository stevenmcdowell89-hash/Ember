# Ember: rounds 23–24 handover (strain check vs WHOOP; research only, no build)

Worker session_01Rng7AFuCnxJcmTTR3PKFbd, 18 Nov 2026 12:15–13:27 UTC. Task `6j3HhvVmRV7wCcrg` ("strain 7.0 seems highish").

## r23 (12:16 comment)
7.0 at 11:02 was correct: ~100 min of all-day HR ≥ 79 bpm (20% HRR, rest 51, max 193). There were no activities and no
sets that day, so nothing was double-counted. The 11:02 sync brought in 07:00–11:02 at once. v8.5 and v8.6 give the same
strain. **Error:** I called 07:46–08:18 a dog walk; it was getting ready and setting off for the commute. Corrected in r24.

## r24 (13:26 comment, C_Decision)
Steven's morning: getting ready 7–8, commute 8:15–9, walk to the office + coffee 9–10. WHOOP 5.2 at 13:17 vs Ember 7.7.
The replica of the server strain (`/api/day` hr, Banister weight 2·x·0.64e^{1.92x}, scale k 5 / Tmax 2300) matches the
server to ±0.1. It was run over 35 days (scratchpad, not committed). Options (today by 13:17 · 15 Nov padel · 16 Nov
rest · average of no-workout days):
- A now (x ≥ 0.2): 7.7 · 12.3 · 8.8 · 7.6
- B (recommended) ramp weight × clamp((x − 0.2)/0.15, 0, 1), i.e. 79 → 101 bpm: 6.1 · 10.9 · 6.8 · 5.3
- C threshold x ≥ 0.3 (94 bpm): 5.3 · 10.3 · 5.8 · 4.0
The 17 Nov dog walk (the r13 6.5 anchor) gives 6.3 / 6.2 / 6.2, so the walk calibration holds under B and C.
There is only one WHOOP data point; I asked for 3–4 WHOOP day totals.
Build notes if B or C: the constants live in both `src/sync.js` (strainFrom, sessMetrics) and `public/model.js`.
Recompute history like v8.1 (`recomputeStrain`, bump `strain_v`). Also apply it to the session sT (F-STRAIN-2/3).
Target bands rescale themselves from 90 days.
