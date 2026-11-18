# Ember: round 31 handover (v8.9, target number moves with readiness)

Worker session_01Rng7AJN5NJGPEY1ff7mdNK, 18 Nov 2026 ~22:55–23:25 UTC. Task `6j3HhvVmRV7wCcrg`. Steven 22:51 picked r30
option A; his WHOOP figures for the low days: **7 Nov 4.5, 12 Nov 5.2** (Ember 3.0 / 2.5). He's fine with Ember's low end
sitting below WHOOP's ("I wake up about 3"), so the low end is unchanged. Page: https://claude.ai/artifact/UBm74BYt35uBkBCGPkUSEk

## Changed (deployed, version 1d9aa0bd)
- `public/model.js` F-TGT-1 (MODEL target v2): `tgtPoint(score)` straight line inside each label's range (1–33 → 4.5–7.5,
  34–66 → 7.5–13, 67–99 → 13–15); `d.target.point`, `lo/hi` = point ± `TGT_WIN` (1); `range` = the label's pinned range.
  Illness → step 0, point ≤ `TGT_ILL` (6). No score → the label's middle score (17/50/83). Load-ratio cap and the 90-day
  rest/hard/top percentiles removed. `ratioY` kept as information (Today chip).
- `public/app.js`: TGT-1 ⓘ (plain/tex/src), Today panel and target page show the number + "aim lo–hi", "How today's target
  was set" (readiness → label + number, illness flag), ranges table with each label's target span, "Why a number" / "Why no
  load-ratio cut" text, load-ratio card is information only, how-to steps reworded. `insights.js` focus line. BUILD
  "v8.9 · build 2026-11-18 23:15", cache `hd-v8.9`. README round 30/31.
- His data (built locally from D1 SELECTs via readAll + buildModel): today readiness 37 → Maintain 8.0 (7.0–9.0).

## Checks
Live stamp curl OK (app.js and sw.js). The private key lives on the Status task, outside this worker's scope, so
`live.cjs` (needs real data) couldn't run; ran a live sample-mode shoot at 412/800/1280 instead: stamp v8.9 everywhere,
no page errors; phone Today has a 39 px sideways overflow that is also there on v8.8 (sample-data Health monitor tile text,
"1 signal outside normal"), not from this change. Shots looked at. The orchestrator should run live.cjs with the key.

## Illness hold (answered on the task)
`d.illness` = health monitor red: 3+ overnight signals beyond 2 SD of his last 60 nights (HRV low, resting HR, sleeping
HR, breathing rate, sleep stress high, SpO₂ low), or resting HR above +2 SD two mornings running. Effect: target held at
Recover (≤ 6). Fired 7 of the last 90 days, 13 since 1 Mar (latest 29 Oct, 31 Oct, 11 Nov).

## "Running hot" (research only, not built)
No-workout days with stored HR, after a hard day (previous strain ≥ 13, n 21) vs after an easy day (< 9, n 53):
RHR vs his 60-day normal +2.5 vs −0.7 bpm; daytime (08–22) mean HR 71.1 vs 70.5; steps 9.6k vs 10.5k; strain 5.99 vs 6.88;
strain per 1k steps 0.62 vs 0.72. So measuring against that day's RHR currently makes easy days after hard days read
LOWER, the opposite of what he feels. With his 60-day baseline RHR instead: 6.66 vs 6.64, per 1k steps 0.70 vs 0.69
(the penalty disappears, but Garmin's daytime HR is only ~0.6 bpm higher, so it doesn't create the "higher after hard"
effect). Named days (now → baseline RHR; WHOOP): 7 Nov 3.0 → 3.6 (4.5), 12 Nov 2.5 → 2.9 (5.2), 13 Nov 5.4 → 5.1 (5.3),
4 Nov 6.9 → 7.9 (6.7), 16 Nov 6.9 → 7.4. Offered as a follow-up option (one-line change in `strainFrom`/`sessMetrics` rest
input + STRAIN_V 6 recompute); not built.

## Weak points
- Sample mode still uses old sample T values (cosmetic). The ±1 window and straight-line mapping are judgement calls.
- Build label range is 12–15 but the Build target runs 13–15 (the point is continuous at 66/67).
- Scratch: m2.mjs (model from D1, read-only shim), lv.cjs, ls.cjs in the session scratchpad.
