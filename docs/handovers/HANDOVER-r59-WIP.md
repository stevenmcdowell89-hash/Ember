# Ember: round 59 handover, STOPPED (v13.3 strain nudge deployed but unreleased to Steven; v13.4 not started)

Worker session_01Rng7AGXZp6v4gpxRzdZaMm (Fable), 20 Nov 2026 ~14:16–14:36 UTC. Stopped on Steven's 14:19 comment
(6j3qMXp7vp2Xhf28: "Going forward - Opus only. Nothing in this for Fable"), relayed by the orchestrator. An Opus 5.5 worker
continues from here. **v13.2 stands (r58, checked by the orchestrator on his data).**

## Read this first: v13.3 is LIVE
The stop message reached me after I had already deployed v13.3 (version **4517b488**, 14:31 UTC). So:
- Live footer reads **v13.3 · build 2026-11-20 14:31**, sw `hd-v13.3`. This commit is exactly what is deployed.
- It has NOT been reported on the task, NOT checked on his data, and no handover page/screenshots artifact was made.
- I did not roll back, because the instruction was to deploy nothing further. To return to v13.2: redeploy commit `2c66f83`
  or roll the Worker back to version `7c11dff7`. The orchestrator / next worker decides.
- What differs live from v13.2 (the nudge itself is OFF by default, so no push changes unless he switches it on):
  - Settings → Notifications: "Live strain nudge" switch is unlocked (unchecked), with its description;
  - a new page `#brief/day` ("Your day so far" as a page; the nudge opens it);
  - the day-so-far move line can add "about N minutes of brisk walking at your usual pace";
  - with the switch on, the cron builds the model between 12:00 and 20:00 London until a nudge has gone that day;
  - new endpoint `POST /api/push/nudge/dry {dates, at}` (view token; sends and stores nothing).

## v13.3 as built (README round 59 has the rules)
- Research (from what I know of WHOOP's strain coach, Garmin move alerts and just-in-time-nudge studies; no web search
  done): useful nudges are rare, arrive when the person can still act, name one concrete action, and stay silent when
  the person would get there anyway. Hence: at most one a day; "short" only 15:30–19:00 with a real gap that a usual
  evening won't close and no habit of training later that weekday; "over" only on a recovery day and not straight
  after a workout push; never in illness/travel mode, on stale data or in quiet hours. Code decides and words it; no AI line.
- Code: `nudge()`, `NUDGE` in `public/story.js`; `walkFor()` in `public/coach.js`; `TYPES.nudge`, `duePushes({nudge})`,
  the model build in `runPush`, `nudgeDry()` in `src/push.js`; route in `src/worker.js`; `PUSH_TXT.nudge`, `#brief/day`
  in `public/app.js`.
- Checks done: `scripts/test/nudge.mjs` (24 checks) and all other suites pass; live stamp curl-checked; `shots123.cjs`
  and a Notifications / `#brief/day` shot run against the live Worker at 412/800/1280 (sample mode): no page errors, no
  sideways scroll, switch shows unchecked. I had not yet looked at those last shots myself.
- Not done: replay on his data (`POST /api/push/nudge/dry {"dates":[last 14–31 days],"at":"16:30"}` and `"at":"14:00"`
  for the "over" kind: look at `would_send` and the `why` of each day; I expect a handful of sends a month, tune
  `NUDGE.minGap` / hours if it's more); screenshots artifact; task comment (footer, link, how to turn it on:
  Settings → Notifications → Live strain nudge); `docs/handovers/HANDOVER-r59.md` proper.
- Weak points: Garmin sync lag means "strain so far" can be 15–60 min old (over 75 min → no nudge); the weekday-habit
  rule only sees logged sessions; `walkFor` needs 3 logged walks; the "over" kind will be rare.

## v13.4 (pattern library growing): not started. My reading
- "Useful checks promoted into the library as configuration": the coach's `run_check` specs are already data
  (`{when, outcome}`), so a promoted check is a row in a config list that `runPatterns` also evaluates. What's missing is
  a record of which checks were run and how they came out: today only the morning's stored take keeps `checks`
  (meta `coach_am`); day/evening/workout store a count, chat returns them but stores nothing.
- On the orchestrator's replays the coach ran its own check on 1 of 14 mornings and on every evening, almost all "not
  clear". So there is little worth promoting yet. I would have put this to Steven as a C_Decision:
  A (recommended) log every check now (spec, n, difference, q, surface, date) in a small table, promote nothing
  automatically, and have Opus review the log monthly and propose up to 3 new library checks for him to accept (≈ $0.05–
  0.10 a month); B build promotion now on a rule (same spec a "finding" on 3 separate days); C defer to v4.0.

## Follow-ups from the orchestrator's v13.2 real-data check (none started)
1. **One move contradicting the AI take.** On the coach sheet the code line "9.1 strain to reach today's window" sat under
   an AI take saying to skip a hard push. When a take is shown (`coachTake` in `public/app.js`), either let the take
   supply the move (add a `move` field to `publish` and render it in `.cmove`) or hide/soften the code line.
2. **High strain without padel: chat vs morning.** Chat said the effect "holds on high-strain days without padel too";
   an 11 Nov morning take said "no clear effect". Check what `runPatterns` actually reports (the v11.2 strain-vs-activity
   rule and each finding's `note`) and make sure both surfaces get it: chat gets `patternsOf(PAT)` cut to 3,000
   characters, the coach gets it whole, and a morning `run_check` with `minStrain` + no padel isn't expressible (`when`
   has no "without activity" filter), which may be where the difference came from.
3. **Morning own-checks still 1 in 14** (evening: every time). The evening prompt names what to test and with which
   tool ("Test that with run_check (sleep outcomes are read that night) or days_like_today"); the morning's says "when
   your angle is testable". Carry the concrete phrasing over, and consider offering `days_like_today`-style counts for
   mornings (e.g. past mornings like this one and how the day went). Don't force findings.
4. **Filler** ("Exercise physiology research suggests…" in chat). The chat prompt lacks the coach's "no research
   padding" line (`COMMON` in `src/coach.js`); add it, and confirm such lines aren't invented.

## Rules reminders for the next worker
No test pushes; nothing written to his D1; no AI calls on his data except through the dry-run endpoints (the orchestrator
runs them with his key); the nudge stays OFF by default.

## Cost
$0 on his AI key by me. This session: Fable, plus one small subagent that read the task comments. `get_session` returns
no `usage.cost_usd` and reports context used as 0, so I can't give a measured figure for either.
