# Ember: round 57 handover (v13.1: the coach must look before it publishes)

Worker session_01Rng7AFCrPxSVcwSh8BZC7Y, 20 Nov 2026 ~11:22–11:35 UTC. Brief from orchestrator
session_01Rng7AEUp4m75pTzLrEy62p, after its real-data dry runs of v13.0. Deployed version 6055914a.
Footer: **v13.1 · build 2026-11-20 11:22** (real UTC), sw `hd-v13.1`.

## What the orchestrator's replays showed (20, 19 and 16 Nov; ~5–6 s and $0.011–0.017 each)
1. The AI never investigated: 2 calls (ember_stories → publish) and 0 checks each time, and its angle was the top story
   reworded. This is the railroading Steven asked about at 09:28.
2. 19 Nov was thrown away: "numbers not in tool results: 23:00". It stated a bedtime it hadn't been given.
3. Filler ("most adults need 7–9 hours") and internal labels ("Build target").
4. My r56 stamp said 11:55, but the deploy was at ~11:18.

## Changes (src/coach.js only, plus tests, stamp and route)
- **Look first:** publish is refused (as an error tool_result) until the coach has called recent_days, session_history
  or run_check at least once. The prompt says its angle must be checked against his data, and tested with run_check where
  that's possible; "not clear" is a fine answer, and no finding is forced (Steven 09:20).
- **One retry:** a failed number or medical check now goes back to the model with the reason (which number), once. After
  that the code take goes out. Both rejections are logged.
- **Clock times:** HIS DATA now carries `tonightsSuggestedBedtime` (planner, same code as the app), so a bedtime can be
  checked. The prompt says to state only times given in data or tool results.
- **Prompt tidy (prompt only, no post-check):** no general filler unless it changes today's action; no Ember labels like
  Build/Maintain/Recover.
- **Batch replay:** `POST /api/ai/coach/dry {"dates":[…up to 14]}` reads D1 once and replays each morning with only the data
  up to that morning and the memory before it. It returns `summary` (date, angle, push, calls, checks, why, usd, ms), `runs`
  and the total `usd`. It stores only ai_log. `{"date":"…"}` still works as before.

## Checks
- Tests pass: coach, ai, push, patterns, insights, and coachai, which now has 33 checks. New ones:
  - publish-first is refused, then accepted after looking;
  - a bad number gets one retry naming the number, then the code take;
  - a failed check followed by a clean retry uses the retry;
  - the bedtime is in HIS DATA;
  - the prompt rules are present.
- The batch dry-run ran on his exported rows through a fake D1 (no key → code takes, 351 ms for 3 dates).
- Live:
  - stamp and sw curl-checked;
  - `shots123` at 412/800/1280: no page errors, no sideways scroll;
  - I looked at the Today phone shot (unchanged).
- No AI calls, test pushes or data writes from me.

## Next: real replays (orchestrator, with his key)
Run the batch on the last 14 mornings and send me the `summary`. What to look for:
- calls ≥ 3 and checks ≥ 1 on most mornings;
- angles that aren't the top story reworded;
- no "unchecked number" fallbacks after the retry.

Expected cost per morning is now ~$0.02–0.04 (3–5 calls), so ~$0.30–0.55 for 14. If takes still mirror the top story,
the next lever is to stop offering ember_stories up front (the coach would only see it on request), or to drop it.

## Weak points
- Unmeasured until that replay: whether "look first" produces real investigation or just a token recent_days call.
- A retry can add one call per morning (~$0.01).
- The rest is as in HANDOVER-r56.

## Cost
No AI spend by me. Running cost for the morning coach is ~$1–1.50/month; AI in total ~$5–9/month, under the $20 cap.
