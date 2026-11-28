# Ember: round 79 handover (v18.8, strain target card → how the day built up)

Worker session_01Rng7AFUdg5bWPTsnNkMJox (Opus 5.5), 28 Nov 2026. Task 6j5gQJ9RRpFxG6Qg. Orchestrator session_01Rng7AFzRJvAieDQam51AMZ.
Steven 11:27: "On the today screen - there's a widget for today's strain target, then one for so far. The info in 'today so
far', along with it's main graph, should be what I see when clicking on the strain target widget". 11:28: "To me, that big
strain target widget is to show how I've gotten to that level of strain, not just how the target came to be".

## v18.8 · build 2026-11-28 11:32 (cache hd-v18.8)
- **Strain target page (`Target(date)`, public/app.js)** now reads top to bottom:
  1. Hero: **strain so far** big on the left (day strain on a past day), the target and "aim lo–hi" on the right, the bar
     with its key, the "to go / room left / over" line, and the strain facts (session estimate, logged sets, illness hold).
  2. **Today so far** (Through the day on a past day): the same chart as Today's panel (typical day dashed, target band,
     ring at the last full hour), 180 px tall. The panel taps through to `day/<date>`.
  3. **Today's sessions** (`daySessions` + `sesRow`, as on Today).
  4. How today's target was set (readiness → target, illness flag, the three fixed ranges): unchanged, now below.
  5. Target vs what you did (history), load ratio: unchanged.
  The what / what to do / why / formula stay behind the ⓘ by the page title (it now also says the page shows how the day
  built up).
- **`dayCurve(d, T, live, h)`**: the through-the-day chart moved out of Home into one helper; Home calls it with the
  same arguments, so Today's "Today so far" panel is byte-for-byte the same chart.
- **Past days:** the card on `d/<date>` used to open the day page; it now opens `target/<date>` (route `target: () =>
  Target(arg)`), the same page for that day: that day's curve, sessions, "How that day's target was set", the history ring on
  that day, and a **Day ›** button in the header. Back returns to `d/<date>`.
- "Typical by now" on the page now uses `typAt(typ, dataMin(d))`, the same as the Today card (it used the current clock
  hour), so the page and card agree. Target maths untouched.
- `pastLine` moved from inside Home to top level (the page uses it too).
- Card ⓘ: now says tapping the card shows how the day's strain built up, with how the target was set further down; its
  link reads "How today built up ›". No principle changed (tap → own page, Back returns; chart rules unchanged).

## Checks
- `scripts/test/*.mjs`: all pass.
- Local sample mode (scratch script: Today → tap card → page → Back; d/<past> → tap card → target/<date> → Back) at 412,
  800 and 1280: no page errors, no sideways scroll, no POSTs.
- Live after deploy (version e81fddf9-4ac0-40d1-a0b0-31feaa025334): curl showed the stamp, `hd-v18.8` and `dayCurve` in
  /app.js. `live.cjs` without the key: phone stamp OK, no overflow, then it stopped at the muscle-map step (needs real data,
  as in r78). The r79 script run against live at 412/800/1280 passed clean (tap → page → Back, today and a past day).
- Screenshots: https://claude.ai/artifact/8aBfp3coGKozg8zWT2aMmG

## Open question for Steven
- Today's "Today so far" panel now repeats what the target page leads with. Kept as asked; he may want it removed or
  shrunk on Today.

## Weak points
- The ring label on the curve ("5.4 by 11:00") is the strain at the last full hour Garmin has sent, so it can trail the big
  "strain so far" number (which includes the session estimate and logged sets). Same as on Today before this round.
- No date arrows on the target page for past days; the date is in the title and Day › opens the day page.

## v18.9 · build 2026-11-28 11:37 (cache hd-v18.9): ring fix
- The orchestrator's real-data check found the curve's ring ("17.6 by 11:00") drawn on the dashed typical-day line (y≈4)
  instead of the orange strain line. Cause: `chart()` puts the "you" ring on the first series with a value at that index,
  and the typical line is series 0 (drawn first so the orange line sits on top). In sample data the two lines nearly
  touch, so the local shots didn't show it.
- Fix: `chart()` takes an opt-in `youOn` (series index; public/ui.js); `dayCurve` passes `youOn: 1`. Every other chart is
  unchanged. Today's "Today so far" panel and the target page both get it.
- Ring label vs the big number: both include the session estimate and logged sets (model.js adds them to `strainCurve`
  from the hour they end). The label is the curve at the last full hour ("by 11:00"); the big number is the whole day to
  the newest data. So a small gap (17.6 vs 17.7) is strain after 11:00 plus rounding, not a missing add-on.
- Deployed v18.9 (version 7323f8c3-5df8-414c-89da-6ee67451fef9); curl showed the stamp, `hd-v18.9` and `youOn`. The live run
  at 412/800/1280 passed clean. The orchestrator's real-data check passed at 11:42: the ring and "17.6 by 11:00" sit on the
  orange line; the page reads 17.7 of 21, Build 13.8, aim 12.8–14.8.
- Screenshots (v18.9 live shots): https://claude.ai/artifact/8aBfp3coGKozg8zWT2aMmG

## Hand-back
- 11:41 comment on the task (footer v18.9 · build 2026-11-28 11:37, links, the question about Today's panel, weak points,
  cost). Moved to Needs me with C_Test. It had no C_Failed label to remove.
- His due date of 28 Nov on the task was his own; it was left alone.

## v18.10 · build 2026-11-28 17:50 (cache hd-v18.10): the day page's content on the target page
Steven 17:40: "So, I don't need the 'how the target was set', that's covered in my recovery score. The info that is on the
day so far screen all needs brought onto that screen when I click on strain, not a level below it".
- **`daySecs(d, I)`** (public/app.js): the day page's sections (heart rate with its 24h/12h/6h/4h/1h window and pan, Day
  strain, Body Battery, stress through the day, sessions) and their charts and controls moved into one helper. `DayView`
  composes them in the same order, so the day page is unchanged.
- **Strain target page** (`Target` is now async: it loads the day's intraday data like the day page):
  1. strain so far header with target and window (unchanged);
  2. Today so far curve (no longer a tap to the day page; its header reads "typical full day X · trend ›", the two things
     the day page's Day strain panel adds, so that panel isn't repeated);
  3. Sessions (with "Sleep that ended this morning ›"), Heart rate, Body Battery, Stress through the day: the day page's own sections;
  4. Target vs what you did and Load ratio, kept below (they're target-specific, not on the day page, so no duplication).
- **Removed:** the "How today's target was set" section (readiness → target, the three ranges). The ⓘ by the title still
  explains the target (what / what to do / why / formula with the morning's readiness as an input).
- Past days: `target/<date>` gets the same sections for that day.
- Router: `dayPan` (the heart-rate pan) survives re-renders on `target` as on `day`.
- Card ⓘ and page ⓘ text now list the sections. Target maths, Today and the day page unchanged.
- Checks: tests pass; local sample mode at 412/800/1280: no page errors, no sideways scroll, no POSTs; tap → page → Back
  for today and a past day; the heart-rate 12h button and pan work on the target page; the day page looks as before.
- Deployed v18.10 (version 2de9832b-8cf7-4a6b-96e7-2a5f9e52edcf). For under a minute one edge node still served the v18.9
  app.js (one curl and the first desktop run got it); every read after that showed v18.10. Live run at 412/800/1280 clean.
  The orchestrator's real-data check passed at 17:57 (strain so far 17.8, Build 13.8; ring "17.8 by 14:00" on the line;
  page order as above; no how-it-was-set section).
- Hand-back 17:56: comment (footer v18.10 · build 2026-11-28 17:50, pull-to-refresh note, page order, links, the open
  question about Today's panel, weak points: long page about 6 phone screens, waits for intraday data, ring trails by up
  to an hour; cost). Moved to Needs me with C_Test.

## v18.11 · build 2026-11-28 18:22 (cache hd-v18.11): "Today so far" off Today
Steven 18:18: "Can remove the 'today so far' graph from the main page, if lives here now. This all looks good".
- Today no longer has the "Today so far" panel (`a.panel.today-curve` and its `charts.tc`). The strain target card, the
  Strain target page (v18.10) and everything else are unchanged. `dayCurve` stays (the target page uses it).
- The `.dash > .today-curve` CSS rules are now unused on Today; left in place (harmless, the target page's panel isn't in
  `.dash`). No About page or principle text mentioned the panel.
- Orphan check: the panel was one way into the day page (`day/<date>`). Still reachable from Today: the Sessions tile, each
  session's Day › button; from a past day's target page: Day ›; and from charts that open a day (steps, strain history,
  etc.). Nothing is left unreachable.
- Checks: tests pass; local sample mode at 412/800/1280 (Today, a past day on Today, target page, past target page, day
  page): no page errors, no sideways scroll, no writes. The Today grid closes up cleanly at all three widths.
- Deployed v18.11 (version b4be658a-e6e7-4d53-abf8-7a83d3e8a795); three curls showed the stamp, plus `hd-v18.11` and no
  `panel today-curve tap` in /app.js. Live runs without the key at 412/800/1280 (Today full page, target page, past
  target page, HR window) were clean. `live.cjs` without the key stopped at the muscle-map step again (needs real data).
  The worker doesn't hold his key, so the real-data check was left to the orchestrator.
- The orchestrator (session_01Rng7AK6r6mxEx93XFDe4yC) ran the real-data check at 18:27 and it passed: live.cjs with his key
  at 412/800/1280, no page errors, overflow 0, muscle map present, Garmin data to 14:28; on Today the card goes straight on
  to Last night / Health monitor.
- Hand-back 18:27: comment (footer v18.11 · build 2026-11-28 18:22, what changed, nothing orphaned, links, weak points,
  cost ~30 min total). Moved to Needs me with C_Test.
