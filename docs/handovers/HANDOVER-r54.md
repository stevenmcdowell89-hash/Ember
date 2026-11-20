# Ember: round 54 handover (v12.5: the missed morning push; style rules in the prompt only)

Worker session_01Rng7AFm3PxZit8bhRC2jmD, 20 Nov 2026 ~08:22–08:40 UTC, briefed by orchestrator
session_01Rng7AG1kC9i1Mg5DqTR9rh on Steven's 08:21 comment (6j3mVqm6PX8V7hG8). Deployed version 965ec58a.
Footer: **v12.5 · build 2026-11-20 08:23**, sw `hd-v12.5`.

## 1. Morning push never fired (found by the orchestrator, confirmed and fixed)
- Cause: `duePushes` (src/push.js) checked `String(today.sEnd).slice(0, 10) === L.date`. D1 stores `sEnd` as Garmin's
  `sleepEndTimestampLocal`: epoch ms of the local wall clock (his 20 Nov row: 1795159804000 = 07:30). The slice gave
  "1795159804", never a date, so no morning push ever queued since v10.0. push.mjs used string `sEnd`, so it passed.
- Fix: `wakeDate()` (number → ISO date of the local-wall epoch; strings still work). Tests with his real-shaped row:
  queues at 08:20, not after 13:00, not for yesterday's night; Garmin's space-separated `startTimeLocal` parses too.
- Other triggers checked, none had the mismatch: workout (`startLocal` string; "T" and space forms parse), bedtime
  (plan / recommended "HH:MM"; `recommendedBed` already treats sStart/sEnd as numbers), Sunday and monthly (clock only).
- **Result:** after the 08:23 deploy, the 08:30 cron sent today's morning push (push_log: morning 2026-11-20, sent
  08:30:18 UTC). Read-only D1 query; no test push sent; nothing written by me.

## 2. Style rules in the prompt only
`tropesIn()` and the retry/reject path removed from src/ai.js: one call per take. The banned list stays in
`SYSTEM_INSIGHT`. coach.mjs keeps a test-only copy of the list for Ember's own text. Number check unchanged.

## 3. Not changed (his call): the "0 min sleep before the night ends" display.

## Checks
coach.mjs, ai.mjs (one call even when a trope slips through; prompt has the list; bounded wait), push.mjs (new
real-shape tests), patterns.mjs pass. Live sample-mode shots123.cjs at 412/800/1280: no page errors, no sideways
scroll, four tiles above the fold; looked at. Stamp + sw curl-checked.

## Weak points
- Without the post-check, an occasional trope can slip through (accepted by Steven).
- The morning push is still tied to the 15-min cron and the sync: up to ~15 min after the sleep lands.

## Cost
No AI calls by me ($0). The prompt-only style rules save up to one extra call per take compared with v12.4.
