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

## Then (all live by 23:43 UTC)
- **v18.1** (03d7c9b): Sunday pushes split: `sunday` = Training week 09:00 (`/#tweek`), new `sundayEve` = Lifestyle week
  18:00–22:00 (`/#lweek`, button Longevity); a missed window is missed (duePushes only emits inside it). Bedtime and
  `#m/weight|bf|muscle` Back → Lifestyle (`parentOf(r, arg)`). Monthly: Training half, Lifestyle half, A year ago.
- **v18.2** (0ed87d9): `#wshift` weekend shift (midpoint Fri/Sat nights minus weeknights; under-1-h band); Sleep card;
  Lifestyle week rows (weekend shift, exercise, high stress, recharge). Exercise headline = last full week.
- **v18.3 · build 2026-11-22 23:43** (84ef306, cache hd-v18.3): Garmin sitting time. Probe (orchestrator, 21 Nov):
  `/usersummary-service/usersummary/daily` has sedentarySeconds 52126, activeSeconds 6567, highlyActiveSeconds 2867,
  sleepingSeconds 24840 (sum 86400); intensity minutes 0. Sync reads it (today each run, yesterday once a day, one older day
  per run via meta `bf_sed`) into day JSON (`sedMin` etc.; no schema change). Movement › Sitting card. Probe path
  `/api/events?which=v2&date=&end=` checks the bulk list. Scale-bar "you" labels clamp inside the card near the ends.
- Screens page: https://claude.ai/artifact/NM6Q5rKdYCz9zpDWEqoG49. Task handed back to Needs me with C_Test.

## Weak points / notes
- Exercise minutes (zones) differ from the plan piece "Exercise minutes" (whole session length). Said in the ⓘ; flag to Steven.
- Weight chart x positions are by weigh-in, not by date.
- Health monitor dots wrap 3 + 2 on the Heart page card.
- Sitting history fills ~96 days/day from 22 Nov; Garmin's "sedentary" is awake-and-still, not only sitting.
- Garmin intensity minutes read 0 even on active days, so Ember's exercise minutes come from session zones.
- A-year-ago lines are blank for months without Garmin data (Dec 2025–Feb 2026 nights; sparse before Sep 2025).
