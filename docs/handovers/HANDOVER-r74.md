# Ember: round 74 handover (v6.0 build, round 1 live as v18.0)

Worker session_01Rng7AH4UAgeWVFnPMRsM7n (Opus 5.5), 22 Nov 2026. Task 6j4FJJpVV4fpvRw8. Orchestrator now
session_01Rng7AFqNrVnR4L9QxGDsew. Steven 22:59 "Go for it" (Sleep a hub row; Your week gone; fitness age stays on Longevity).
Steven 23:21: the mock-up was text only, so "exactly as the mock-up" means **what goes where and where taps lead**, not the
look. Every new page needs real charts (principle 3). Orchestrator rule: ask before every deploy.

## Live: v18.0 · build 2026-11-22 23:29 (commit d40bdf8, cache hd-v18.0)
- Tabs Today · Training · Lifestyle (`TABS`, `TAB_OF` in app.js). `#sleep` and `#healthspan`/`#hs` are pages with Back →
  Lifestyle; `#week` redirects to `#lweek`. PARENT map: sleep/healthspan/hs/move/heart/stressp/body/habits/lweek/plan → life;
  tweek, vo2 → training; health → heart; journal/myjournal/patterns/mode → habits.
- Today: Your week, Last 7 days, VO₂ tile, Sleep regularity tile gone. Steps tile in the stiles row (Steps · Body Battery ·
  Sessions) against `STEP_TARGET` 8,000. Plan card = `todayPieces()` (pieces today can still count towards).
- Training: `last7Card()` (top), `trainWeekCard()`, then strength/records, load ratio, weekly load, `vo2Card()`, zones…
- New pages (all in the "v18.0" block before the router): `LifeHub`, `Movement`, `Heart`, `StressPage`, `BodyPage`, `Habits`,
  `TrainWeek`, `LifeWeek`. Charts: hub sparklines; steps 30 d (8k band); exercise minutes 12 weeks (WHO 150–300 band;
  `exMinDay` = zone 1–3 min + 2 × zone 4–5 min in sessions); RHR/HRV 12 months weekly means vs normal at the time; high stress
  and Body Battery charge 30 d vs `normalBand` (middle half of last 90 days; `bbCharge` falls back to high − previous low when
  Garmin's `bbCharged` is missing); weight trend; journal 28-evening strip; week strain vs target (`strainWeekChart`); week
  sleep and steps bars.
- Principle 1 wording updated in CLAUDE.md, About page and README.
- Checks: `node scripts/test/shots180.cjs <out> [phone,tablet,desk] [routes]` (sample mode, local or `U=` live). All
  `scripts/test/*.mjs` pass (needs `npm install` first).

## Still to do
- **Round 2 (v18.1):** `src/push.js`: `sunday` → Training week Sunday 09:00 (url `/#tweek`); new type for Lifestyle week Sunday
  evening (url `/#lweek`, button 2 Longevity `/#healthspan`), default on; Settings push names in app.js (`PUSH_NAME`,
  `PUSH_DEFAULT`, the descriptions near line 1572); `scripts/test/push.mjs`. Bedtime and weigh-in Back → Lifestyle (PARENT
  bedtime → life; `m/weight` from a push → life). Monthly report (`Month()`): Training half then Lifestyle half + a-year-ago
  lines (steps, resting HR, sleep, VO₂ max; blank where Dec 2025–Feb 2026 nights are missing).
- **Round 3 (v18.2):** weekend shift card + page on Sleep and in Lifestyle week (sleep midpoint Fri–Sat nights vs weeknights,
  12 weeks, your-normal band); one read-only Garmin probe for sedentary/sitting minutes in the daily summary (no writes; report
  what comes back); then final shots artifact, task write-back (C_Test, Needs me), "v6.0 done" to the orchestrator.

## Weak points / notes
- Exercise minutes (zones) differ from the plan piece "Exercise minutes" (whole session length). Said in the ⓘ; flag to Steven.
- Weight chart x positions are by weigh-in, not by date.
- Health monitor dots wrap 3 + 2 on the Heart page card.
