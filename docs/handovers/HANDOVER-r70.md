# Ember: round 70 handover (v17.1: the v5.0 "Tidy up" phase, all 13 items)

Worker session_01Rng7AJdx6Qsr58KKZw4Pp3 (Opus 5.5), 22 Nov 2026 from ~08:55 UTC. Task 6j39VhM5Hw99px88 ("Version 5.0 - Tidy Up").
Steven 08:39 "I think this is good to start"; 08:34 (AI wording: no "is worth testing"; yellow readiness = average).
Built as v17.0 (items 1–9) then v17.1 (10, 12, 13); the orchestrator didn't answer the v17.0 deploy request in time, so it
ships as one deploy, v17.1. Script: `scripts/test/shots170.cjs <out> [phone,tablet,desk] [routes]` (sample mode, local server,
fails on page errors, sideways scroll, POSTs; notes text wider than its panel).

## Items 1–6: re-checked first (sample mode, before shots), all six still needed work
1. Today's sessions: "Today's sessions" panel (that day's acts only) under the Today-so-far chart; "Recent sessions" gone.
2. Longevity tile off Home; Tonight now pairs with Tonight's journal (journal tile is `.half`).
3. Strain card: `t-num` = strain so far (strain colour), right side "target 6.7 / aim 5.7–7.7".
4. Today-so-far ring: `youText` "4.6 by 08:00" (strain at the last full hour of data). Was "data to 4.6".
5. `Health(date)`: `#health/<date>` from a past day; 14-night grid and 90-day count end on that night.
6. Text fit: chart tooltip measured after filling and clamped inside the screen, wraps (`ui.js`, `.tip`); `.hm-w` wraps;
   coach chip takes its own width from 600 px (was "Your recov…").
## 7–9
7. Longevity (judgement, restrained): ring = the hero; "N yrs younger" and the lever title `hv sm` (22 px, was 32 px
   `huge`); plan/weekly-review tiles moved below the trend. Before/after on the screens page.
8. `plan.js`: the "todo" state is no longer produced (count, total, avg and end pieces): nothing due yet = "on". Header,
   section counts and pills now agree. plandraft.mjs test changed to the new rule (+1 check).
9. Coach: story.js run_check verdict "not clear: leave this point out of the message"; T_CHECK, COMMON, morning job reworded;
   `HEDGE`/`dropHedges` in src/coach.js (refuse once, then cut the sentence; test in coach.mjs). `READY_BANDS` + `readinessBand`
   in `dayFacts` (so recent_days and thisMorning carry it) and in COMMON and the chat prompt. Tone line. public/coach.js
   MEANING ok/low softened; story.js dip push for a yellow morning: "Down on yesterday … still about normal for you".
   Patterns page shows `f.soft` (sentence); `f.text` unchanged (coach.js parses it), `lasts` "It lasts: …", `n` "Based on …".
## 10–13
10. `#log/new` → `#log/m-<base36>`; `manual: {date, start, dur}` saved in the sets value; `manualOf/manualAct/isManual` in
    app.js; muscleData, actDateOf, Strength list and muscle page links handle it. No strain (model.js joins sets to acts by
    id). Coach pill off on a manual log page.
11. Sleep window chart: no change (C_Test passed 08:38).
12. `Sport(c)`, `sportCats()` (8+ sessions, order padel, strength, walk, run, ride, other), `sportCost(c)`; tiles on Training,
    "All padel ›" on a session page, "Overview ›" on Strength. Evening = start ≥ 19:00 (same as Patterns).
13. `weighin` push: `cfg.weigh {days, at}` (`WEIGH_DAYS`), key `<last date>#<step>`, window at → +4 h, quiet hours apply;
    runPush reads every weigh-in key ever sent. Settings → Notifications: switch, days, time, last weigh-in. 12 tests in push.mjs.

## Weak points
- Coach wording is checked only by prompt + guard + unit tests; a dry run on his data (orchestrator, needs the key) is the
  real check. A hedge phrased another way ("might be worth a look") isn't caught by `HEDGE`.
- Activity overviews: "cost" is plain averages (not a tested effect, said on the page). Strength sessions' strain under-reads
  lifting (heart rate).
- The weigh-in reminder is on by default; if his last reading is months old it fires at the next 08:00–12:00 London window.
- Manual lifts don't show on the day view or in records (only Strength list, muscle map, recovery, maxes).
Screens page (before/after, sample mode): https://claude.ai/artifact/5ZhhAsQYHFa9fhjMyuXanN
