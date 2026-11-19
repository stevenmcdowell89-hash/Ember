# Ember: round 51 handover (v12.1, AI fixes after Steven added his key)

Worker session_01Rng7AEwdrXYcZ7wx87VkZ9, 19 Nov 2026 ~22:39–22:50 UTC, briefed by orchestrator
session_01Rng7AEfuYqTA4T5mGJaXs5 after its real-data check of v12.0. Steven had already added `ANTHROPIC_API_KEY`
(/api/ai: key true, active, 3 calls, $0.01). Deployed version e6f70caf. Footer: **v12.1 · build 2026-11-19 22:42**.

## Fixed (exactly the three items)
1. **Opus weekly/monthly paragraphs timed out** (8 s inline). They now go through a queue: `/api/ai/enrich` with
   `report` stores the job in D1 `ai_queue` and answers `pending`; `ctx.waitUntil` runs it straight away with a 25 s
   timeout, and every cron run retries waiting jobs with a 120 s timeout (max 2 per run). Done jobs are marked done,
   a job that fails 3 times is marked failed (never deleted). The result is cached in `ai_cache`, so the next open shows
   it. Until then the slot says "The coach is writing this summary now…". Opus now runs at effort low, 2,500 max tokens.
   Still fail-soft: no key / off / budget / timeout → no paragraph, the report is complete without it.
2. **"numbers not in his data: NaN, NaN"**: the extractor's `\d[\d,]*` swallowed a trailing comma ("HRV 47, …" → "47,"
   → NaN). New pattern `\d+(?:,\d{3}(?!\d))*(?:[.:]\d+)?` (thousands groups only, then one decimal or clock part), in
   `src/ai.js` and `public/coach.js`. Tests: trailing commas, ranges (7.5–13.0 vs 13), thousands, times pass; invented
   "8 hours" and "22:45" are rejected by name; the extractor never yields NaN.
3. **Wording**: `daySentence()` in `public/coach.js`: "Yesterday was a high-strain day (12.3+).", "Today is a rest day.",
   journal labels singularised ("Yesterday was an alcohol evening."), after a workout "Today is now a padel day."

## Checks
Tests: ai.mjs (mocked: queue → background write → cached; a hanging report stays queued, then failed after 3 tries;
number-check cases), coach.mjs (wording), push.mjs, patterns.mjs all pass. Live: `/app.js` v12.1, `sw.js` hd-v12.1;
sample-mode shots (`U=<live> node scripts/test/shots12.cjs`) at 412/800/1280: no page errors, no sideways scroll;
looked at. **No real AI calls from this session**: I don't hold his view token, so the live AI check (a handful of
real calls) is the orchestrator's. Spend at hand-back as reported by the orchestrator: $0.01 (3 calls).

## Weak points
- If the waitUntil run and a cron run pick the same job at the same moment, one paragraph can be paid for twice (cents).
- A report paragraph appears on the second open after a change, not the first.

## Added: each page's own coach (Steven 22:43, "Every page gives the same information")
Deployed version 4d97dab9; footer **v12.1 · build 2026-11-19 22:47**. `pageBrief(kind)` in `public/coach.js` gives the
coach opened from a page its own brief: **sleep** (night/consistency/m/sleep…: asleep vs need, deep/REM/awake vs 30-day
avg, asleep-at vs usual, SRI, debt; why from those and the day before's behaviours with sleep patterns; move: bedtime),
**training** (target/load/day/muscles: strain vs target, last 7 days' training/zones 4–5/sessions vs a usual week from
the 4 weeks before, days in target, load ratio; move from the target), **longevity** (healthspan/hs/factor: age, change
vs last week, top 3 levers in years, improving/slipping factors; move = the top lever), **readiness** (= the morning
brief), **bedtime** (= tonight's brief), **workout** (act/log: the session brief). Each shows its own patterns (filtered,
rotated). The Daily outlook is Today's only; page sheets end with a one-line "Today's outlook ›". Pages with nothing of
their own (journal, patterns, week, month, settings…) say so and show the outlook. The Ask button's line is the page
brief's line. AI wording uses kind `page-<kind>`, same fail-soft and number check. Tests: coach.mjs checks every page
brief is complete and different from the others and from the outlook. Live sample shots incl. the coach from Sleep,
Training, Longevity and Readiness at 412/800/1280: no page errors, no sideways scroll; looked at.

v12.2 (cache bump only, no code change): v12.1's per-page coach had been redeployed under the same cache; footer **v12.2 · build 2026-11-19 22:52**, sw hd-v12.2.
