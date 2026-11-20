# Ember: round 56 handover (v13.0: the morning coach, option C)

Worker session_01Rng7AFCrPxSVcwSh8BZC7Y, 20 Nov 2026 ~11:05–12:00 UTC. Brief from orchestrator
session_01Rng7AEUp4m75pTzLrEy62p, on Steven's 10:46 "Go C" (research in HANDOVER-r55).
Deployed version 0edadf07. Footer: **v13.0 · build 2026-11-20 11:55**, sw `hd-v13.0`.
Page: https://claude.ai/artifact/T8LR7LecB5V7TDngwDvFSc

## Built (README round 56 has the detail)
1. `public/story.js`: story checks, ranked. Each story is facts, one code line and a figure-free push:
   - rebound or dip, with how his past low mornings went;
   - still low two mornings running;
   - yesterday's session against others of its kind;
   - a pattern that held or broke;
   - last night against the last two weeks;
   - today's window against his high-strain pattern;
   - a quiet morning.
   `runCheck` is an ad-hoc comparison. `guard` is BH over the morning's checks plus the library's tests, with q < 0.1 counting as a finding.
2. `src/coach.js`:
   - `modelFor` runs the same model code on the server (~130 ms).
   - `morningCoach` is a Sonnet 5.5 tool loop (ember_stories, recent_days, session_history, run_check, publish), max 7
     turns or 55 s. Numbers about him must appear in a tool result. No figures in the push. No medical wording.
   - `morningTake` runs once per morning, stores meta `coach_am` and keeps a 7-morning memory in meta `coach_mem`.
   - `dryRun` replays a past morning.
3. `src/push.js`: the morning push uses `morningTake` (AI take → else the code's top story → else the old line).
4. `src/worker.js`: `GET /api/ai/coach` returns today's take. `POST /api/ai/coach/dry {date}` is a replay that stores only
   ai_log. Both need the view token.
5. `public/app.js`: the morning brief leads with the stored coach take (AI) or the story lines. KNOW lines are dropped for
   the morning.
6. Bug found in my own first draft: `fromRec` means "strain from the HR recording", not "skip". Filtering on it hid every
   recorded session on the server. Fixed before deploy; the replay on his rows now matches.

## Cloudflare plan
Workers Paid ($5/mo) was already active on the account (subscription state Paid, period from 9 Nov), checked read-only.
No change made, and no new cost. My r55 claim that the free plan was why Patterns runs on the phone was wrong; I
corrected it on the task (comment 6j3pMFMp6gQPwFV8).

## Checks
- Tests pass: coach, ai, push, patterns and insights.
- New `coachai.mjs` passes 28 checks:
  - stories and the guard;
  - the mocked loop (publish, invented number rejected, push figures → code push, 7-turn stop, deadline, budget, medical);
  - the fake-D1 cron path (no key → code take; AI on → stored with memory; a dead run is not retried);
  - a replay of his last 14 real mornings.
- The cron path also ran on his exported rows through the fake D1 (125 ms).
- Live:
  - stamp curl-checked (app.js v13.0 · build 11:55, sw hd-v13.0); `/story.js` returns 200 and `/api/ai/coach` returns 401 without the token;
  - `shots123.cjs` at 412/800/1280: no page errors, no sideways scroll;
  - morning brief shot at all three sizes, and I looked at it.
- `live.cjs` needs his key (it waits for a real-data element), so that check is for the orchestrator.
- **No AI calls by me, no test push, nothing written to his data.**

## For the orchestrator
- Real AI check, a few cents each: `POST /api/ai/coach/dry {"date":"2026-11-19"}` (and 16 Nov, 20 Nov) with his token. It
  returns the code take, the stories and the AI take with its checks and cost. Look for takes that just restate the top
  story (the railroading risk).
- Tomorrow's morning push is the first real one. Read `/api/ai/coach` after it.

## Weak points
- The AI path has only been tested against a mocked API. Its real quality, latency (expected 15–40 s inside the cron) and
  cost are unmeasured until the first real run or dry run.
- The server builds the model with DEFAULT_CONFIG; the phone uses his settings. Readiness doesn't depend on them, but
  anything age-based (longevity) would differ. The coach doesn't use those.
- If he opens the brief before the cron has run the coach, he gets the old single-call take (fed story lines, no KNOW).
- Story wording on the AI-off path is formulaic. The "rebound" lead fires often after his padel crashes, which the
  7-morning memory only helps on the AI path.
- The 15-min cron cadence still applies: the push lands up to ~15 min after the sync, plus the coach's run time.

## Cost
No AI spend by me. Expected: ~3–5 Sonnet calls per morning at ~$0.01–0.015 each, so ~$0.05 a morning and ~$1.5/month
for the morning coach. With the existing coach and briefs, ~$5–9/month total, under the $20 cap. Cloudflare: no change
(already on Workers Paid).
