# Ember: round 83 handover (v18.16, glance-first Today = option A)

Worker session_01Rng7AJn7UJximpADKPprJy (Opus 5.5), 18 Dec 2026, same worker as r82. Task 6jCM39v4XQJjmPF8.
Steven 15:12: "Do A" (his only new comment). Built A as proposed; nothing from B.

## v18.16 · build 2026-12-18 15:26 (cache hd-v18.16)
- **Today (Home, live and past days):** one hero card `.rings3` with three rings (`gRing`): Sleep % of need → night page;
  Readiness % (larger, centre, `scoreCol` = the day's colour) → Readiness (past day: night page); Strain so far on 0–21
  with the target window marked on the ring (TGT_COL at .55) → Strain target. Under them `daySentence()`: readiness word,
  the night (short < 85 % / full ≥ 100 %), health signals only if amber/red, then the strain aim / room left / over (past
  day: `pastLine` + the window). No AI.
- Then today's sessions (only if there are any) and one `.rows3` list of `lrow`s: Health monitor, HRV and resting HR
  (value, "your normal a–b", ▲/▼ `bandMark` only when outside), last night + sleep debt, sessions (if none), steps,
  Body Battery, tonight's bedtime, journal (live). Each opens the same page as before. Two columns from 760 px.
- Left Today: the strain card, the HRV/RHR sparkline tiles, the steps/BB/sessions tiles, the sleep/health/tonight/journal
  tile pairs. **Strain target page:** live, its hero now shows the stat row (`tgtStats`: to reach window / normal by now /
  load), in place of the line that said the same thing; past days keep the line.
- **Header chip** (`chip()`, all pages): "synced HH:MM · n min/h ago" from `dataAge()` = the later of `sync.hrUpto` and
  today's last session end (`actsTo`). Amber (`.src.live.stale`) after `STALE_MIN` = 120 min. When stale on Today the
  strain ring's label says "as of HH:MM" in amber and the sentence adds "Garmin's newest data is from HH:MM, so today's
  strain and steps are behind until your watch syncs". The gap is the watch → Garmin upload; Ember's cron is 15 min.
- `scripts/test/live.cjs` prints the three ring values in place of the old `.target .t-num`.
- Principles unchanged (rings and rows open their own pages; bands stay on the page as "your normal"; no new charts).
  README notes added (rounds 82 and 83).

## Checks
- Preview before deploy: live site with local app.js/styles.css routed in (Playwright), his data, read only:
  412/800/1280 no page errors, overflow 0; a past day (‹); the strain ring → #target; a stale case by moving the
  browser clock +4 h (amber chip, "as of 15:10", sentence).
- `node scripts/test/{coach,coachday,nudge,ai,plan}.mjs` pass (after `npm install`).
- Deployed version eae40445-abd4-4ed6-a3f9-58917d9849b0. curl: BUILD v18.16 · build 2026-12-18 15:26, sw hd-v18.16.
- live.cjs on his data: 412/800/1280 rings 71% | 64% | 2.9, overflow 0, no page errors, map canvas present.
- Nothing written to his D1 (no check-ins, RPE, journal or chat).

## Pages
- Before/after: https://claude.ai/artifact/TuvsgZqyfbgo6fQEg2NZui
- r82 comparison: https://claude.ai/artifact/V3TUTPeygFc7mJU5L3xXHX

## Weak points
- "synced" is the time of the newest heart-rate sample Garmin has (or a later session end), not the moment Ember last
  ran; if he takes the watch off, it ages and turns amber even though nothing is missing.
- The phone's own clock is used for "n h ago" (as `dataMin` already did); away from UK time it would be off.
- The target-window mark on the strain ring is subtle on dark (amber/green at .55 over the orange track).
- Old tile helpers (`kpi`, `tile`, `rtile`, `stile`, `dayBars`, `drv`) are still defined inside Home but unused.

## Cost
Measured for this session (r82 + r83): $4.50 (get_session usage), plus the r82 research subagent (not in that figure,
~216k tokens, roughly $1–2). No Cloudflare or AI spend.
