# Ember: round 63 handover (v14.0: weekly plans, v4 round 1)

Worker session_01Rng7AHfHgVVoZnoCeevvak (Opus 5.5), 20 Nov 2026 ~17:03–17:25 UTC. Deployed version **bb2c13a1**.
Footer: **v14.0 · build 2026-11-20 17:16** (real UTC), sw `hd-v14.0`. Screens (sample data):
https://claude.ai/artifact/4EVj5V3PU2AHucLYZnsWEE. Spec: r62 (`HANDOVER-r62.md`, https://claude.ai/artifact/64fJWABtL15ka3673GTJG7).

## Steven's decisions this round builds on (20 Nov, verbatim)
- 16:57 (edited 16:59): "1. B please. I think your navigation rules can handle some nuance. 2. A 3. A - plans are basically
  habit trackers, you pick the habits you want to try to enforce. I'd ask the ai for a plan to increase my vo2max and it would
  suggest the habits 4. A, but add these to the v5.0 task as subtasks with more explanation. Otherwise ready to go with
  whatever order you want"
- 17:01: "Whoop has 3 sections in plan, I can pick pieces in each. This is metrics, which should be what we have. Basically all
  are controllable or targetable. They also have behaviours, which are basically the journal tasks, and activities which are
  recorded activities, eg '3 runs' or '2 Padel sessions'" (with a WHOOP Metrics screenshot: strength activity time, HR zones
  4–5, HR zones 1–3, hours of sleep, sleep performance, daily steps, day strain, weight, sleep consistency, each with your
  current value).
- So: **no outcome pieces at all** (no readiness/recovery colour, HRV, RHR, VO₂ max). The orchestrator's brief first allowed
  "N days of green recovery"; his 16:59 edit dropped it, and it is not in the catalogue.

## What was built (`public/plan.js`, pure, shared with the Worker from round 2)
- **Catalogue in three sections** (`CATALOG`, `SECTIONS`):
  - *Metrics*: hours of sleep (average), asleep by HH:MM on N nights, up by HH:MM on N mornings, sleep regularity (SRI) at
    least X at week end, steps a day (average), days over X steps, exercise minutes, zones 4–5 minutes, zones 1–3 minutes,
    strength minutes, days in the strain window, rest days;
  - *Behaviours*: do a journal behaviour on N evenings (`jyes`), go without one on N evenings (`jno`);
  - *Activities*: N sessions a week of a type (any / strength / padel / run / ride / walk / other; only types in his last 180
    days are offered).
  Each piece = `{sec, type, v}`; `cleanPiece`/`cleanPlan` validate (known type, known journal key, clamped to the field's
  range and step, no duplicates, max 6). Round 2's AI drafts must go through `cleanPlan` too.
- **Store**: D1 `input` kind `plan` (Worker allowlist + `readAll` updated; no migration), one row per plan, key = plan id.
  Never deleted: replacing closes the old row with `end` (exclusive, = today) + `endHow: "replaced"`; "End plan" sets
  `endHow: "ended"`. `currentPlan()` = the one without `end`.
- **Measuring**: `evalPiece`/`evalWeek` per Sun–Sat week. Kinds: count (days/evenings meeting it), total (weekly sum),
  avg (daily average), end (value at week end). Part weeks scale count and total targets by days-in-plan/7 (count:
  ceil); averages don't. Illness/travel days (`d.away`) leave the week (so targets scale), a fully-away week is "paused".
  A week where the plan ended (replaced/ended) is never "missed". Piece states: met / on (even pace) / behind / out (can't
  be reached) / missed. Day rows hold the night that ended that morning, so the week's sleep pieces are the nights ending
  Sun–Sat morning, and everything is final at the end of Saturday. Journal pieces count only logged evenings where the
  behaviour was tracked. Steps averages leave today out until it's over.
- `planHistory` (closed weeks, "weeks met" over met/missed only), `usual` (median of the last 8 full weeks), `suggestPiece`
  (starts at your usual), `stepUp` (counts +1, minutes ~+10%, sleep +10 min, steps +500, SRI +2), `planWarnings` (more
  than one piece above your usual; a training piece >15% above usual; load ratio >1.3 or health monitor red while stepping
  training up). Warnings never block.

## Where it shows (`public/app.js`)
- **Today**: "This week's plan" card under Last night / Health monitor (N of M on track, a dot per piece) → `#plan`. With no
  plan, a "Weekly plan" link above the journal link.
- **`#plan`**: this week, pieces grouped by section with a bar and pace line, weeks met, past weeks, Edit or replace, End.
- **`#piece/<i>`**: the piece this week, the last 12 weeks as bars with the target as the green band (principle 3: band =
  the one reference; grey bars = before the plan), and the week day by day (days → `#day/<date>`, evenings →
  `#journal/<date>`).
- **`#planedit`**: the builder. Your pieces with pickers, then "Add from Metrics / Behaviours / Activities", each with
  "usual X" (WHOOP's current-value idea). Quick starts (Better sleep, Fitness, Stronger, Recover week) are code-built from
  his last 8 weeks. `#planedit/confirm` shows both plans before a replace; `#planedit/end` confirms ending.
- **Weekly review**: a Plan section after the focus: met/missed per piece, then Keep (remembered per week in
  `hd.planKept`), Step up (met pieces only → the same confirm) or Edit. Only for the plan that's running, on the latest week.
- Saving a plan adds any journal behaviour it uses to My journal (stays tracked after the plan ends).
- **How to use it** has a Weekly plan step. Principles unchanged this round.
- **Sample mode** (no key) seeds a demo plan and a little journal in memory (`samplePlan`), so the screens have content.

## Checks
- `scripts/test/plan.mjs`: 27 checks (validation, part weeks, replaced never missed, paused/away scaling, journal counting,
  sessions by type, store writes, history, step up, sample plan valid). All other suites pass.
- `scripts/test/shots140.cjs <out> [phone,tablet,desk]`: sample mode on a local server through the whole flow (Today card,
  plan, three piece pages, edit, change, confirm, replace, weekly review, end, empty state, quick start). 412/800/1280: no
  page errors, no sideways scroll, **and no POST to /api/input** (asserted). I looked at the shots.
- Live: stamp and sw curl-checked; `/plan.js` 200; `/api/input` 401 without a token.
- **Not run: `live.cjs` with his key.** My brief limited me to this task, and the key lives on the promotion task. A sample-mode
  browser run against the live URL was refused by the session's safety check (it disabled certificate checks), so I didn't
  retry it. **The orchestrator should run `K=… node scripts/test/live.cjs <out>`.**
- Nothing written to his D1: no plans, journal entries, check-ins or RPE.

## Weak points
- Sleep pieces use the morning's day row: "asleep by 23:00 on 5 nights" for the Sun–Sat week counts the nights ending Sunday
  to Saturday morning (Saturday night counts for the next week). Said in the ⓘ; worth a line if he finds it odd.
- "Days in the strain window" depends on that day's readiness-based target, so it's the most outcome-like metric left. He
  drives strain, so it stays (it's in WHOOP's list too); drop it if he objects.
- Journal pieces count logged evenings only; an evening he forgets to log is neither a hit nor a miss, so "no alcohol on 5
  evenings" needs 5 logged evenings.
- On-track pace is an even pace (count: at least floor(target × days gone / days in plan); totals: 90% of even). A weekend
  padel player looks "behind" midweek on sessions.
- The builder re-renders on each picker change (simple, but the page can jump a little on slow phones).
- No "bedtime within ±20 min of Ember's suggestion" piece: there's no stored history of past suggestions to judge against.
  "Asleep by HH:MM" covers it for now.
- Lifting pieces (weekly sets per muscle) wait for round 3–4 (the 14-muscle counting).

## Rounds 2–4 (carried forward; order = Steven's "whatever order you want", rec A)
- **R2 v14.1 (medium):** AI drafting in the chat (`draft_plan` returns catalogue pieces only → `cleanPlan` → opens
  `#planedit` with the draft; "raise my VO₂ max" → habit pieces, and the goal shows as "what it's aiming at" on the plan
  page, never pass/fail); plan facts in the coach and pushes (relevance flag: credit progress, a decision now, or a fixable
  risk before 18:00; never a miss at bedtime; at most once a day; none in illness mode; no new push type). The Worker must
  import `public/plan.js` and pass journal + plan inputs into `modelFor`. Longevity "Make this my plan" under the biggest
  lever (add/replace through the confirm). The HRV check (only with a hard piece; one line in the morning brief).
- **R3 v14.2 (medium):** RP's 14 muscles (check every MV/MEV/MAV/MRV figure against RP's current guides), main/supporting
  muscles per exercise (starter mapping to Steven as C_Review), the 1–10 muscle-effort picker replacing reps-left (old logs
  convert), KB timed blocks, the KB undercount fix (his 17 Nov KB-day strain goes up).
- **R4 v14.3 (medium):** the muscle map **with a Recovery | Hypertrophy toggle (decision 1B)**, recovery states, soreness
  tap, muscle pages, lifting plan pieces. **The toggle changes principle 1: update it in all three places** (CLAUDE.md, the
  About page in `public/app.js`, the README notes), e.g. "…The in-place controls are the date (‹ ›) and a view toggle on a
  page that shows one thing two ways (the muscle map: Recovery | Hypertrophy)…". Keep it narrow: toggles only where one
  picture has two readings.
- Extras (form chart, padel insights, weigh-in reminder) are v5.0 subtasks (the orchestrator added them). Not in v4.

## Cost
- Running: $0 (no AI in round 1; plans are a few `input` rows).
- This round: one Opus 5.5 session of ~25 min, no subagents, no API calls. `get_session` shows no dollar usage figure for this
  session, so none is quoted.

## v14.1 (17:22): fixes from the orchestrator's check on his data
- **Quick starts at 412 px:** the name column was squeezed to one letter per line. The name is now stacked over the
  description (`.btn.pick.qs`). Re-shot at 412/800/1280: clean, no writes.
- **"Strength activity time · usual 0 min" is right.** Read-only D1 count since 1 Sep: `strength_training` 4 in Sep, 3 in Oct,
  1 in Nov (the mapping `strength_training → strength` is correct; his Ember-logged sets attach to those Garmin sessions).
  Over the last 8 weeks most weeks have none, so the median is 0. The builder now says "none most weeks (some in N of the
  last 8)" instead of "usual 0 min" (`usualInfo()` in plan.js), and the piece's source text says a lift needs its watch session.
- **"Days in your strain window" kept**, on purpose: he chooses how hard each day is, and the piece rewards matching the
  day's window (easy on Recover days, harder on Build days). That's a behaviour, and it's on WHOOP's list ("day strain").
  It isn't a result like HRV. Flagged to him; drop it if he says.
- Deployed v14.1, sw `hd-v14.1`.
