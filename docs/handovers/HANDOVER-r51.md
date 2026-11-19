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
