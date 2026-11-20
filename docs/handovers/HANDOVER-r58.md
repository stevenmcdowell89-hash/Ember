# Ember: round 58 handover (v13.2: the coach engine on the rest of the day + chat checks)

Worker session_01Rng7AGXZp6v4gpxRzdZaMm, 20 Nov 2026 from ~14:16 UTC. Brief from orchestrator
session_01Rng7AEUp4m75pTzLrEy62p on Steven's 11:37 / 13:55 comments. First of three releases (v13.3 nudge, v13.4 library).
Deployed version 7c11dff7. Footer: **v13.2 · build 2026-11-20 14:25** (real UTC), sw `hd-v13.2`.

## Built (README round 58 has the detail)
- `src/coach.js`: `coachLoop()` runs four surfaces from `SURFACES` (morning, day, evening, workout). Same rules for all:
  publish refused until it has used a look tool, number guard with one retry, medical wording rejected, $20 cap, fail soft.
- Levers on the v13.1 weakness (1 own check in 14, padel 10 of 14, filler), prompt-level and unforced:
  - `ember_stories` returns "Not yet" until the coach has looked at his data itself;
  - a claim about what usually happens to him needs backing (library pattern, tool counts or a `run_check`), else drop it;
  - no "research suggests" padding; a subject that led two of the last three shouldn't lead again.
- `public/story.js`: `soFar()`, `daysLike()` (tool `days_like_today`), `asOf()` (replays), `NIGHT_TITLE` (wording fix).
- `surfaceTake()`: stored takes in `ai_cache` (`coach|day|<date>|<3-hour block>|<sessions>`, `coach|evening|<date>`,
  `coach|workout|<id>`), a 7-take memory per surface (`coachmem|<surface>`) and `coachlog|<date>` (what he was told today).
- `src/push.js`: bedtime and workout pushes take their body from the coach's take (code title kept; strength keeps
  "log your sets"); Sunday still uses the old `pushLine`.
- `chatCoach()`: chat with recent_days, session_history, run_check, days_like_today (max four tool calls, 28 s).
- API: `POST /api/ai/coach/take {surface, id?}`, `POST /api/ai/coach/dry {surface, date|dates, at?, id?}`.
- Phone: `coachTake()` in `public/app.js` fills the bedtime/workout briefs and Today's coach chip.

## When each runs, and cost (measured morning: ~$0.012 a run)
- Morning: with its push, once. Evening: with the bedtime push, once. Workout: with its push, once per session.
- Day so far: on open; at most one take per 3-hour block (a new session also makes a new one).
- Expected: ~$0.04–0.07 a day, ~$1.5–2 a month for all four; chat ~$0.01–0.03 a question with checks. Unmeasured on
  real data for the new surfaces until the orchestrator's replays.

## Checks
- Tests pass: coach, ai, push, patterns, coachai (33) and the new `coachday.mjs` (37 checks: wording, soFar/daysLike/asOf,
  each surface's mocked loop, stories gate, stored takes on a fake D1, chat with a check, replays of day/evening/session).
- Browser: AI path with mocked endpoints (dots → take → mark; a failed take → Ember's text), no page errors.
- Live: stamp and sw curl-checked; `/api/ai/coach/take` and `/dry` return 401 without the token; `shots123.cjs` against
  the live Worker at 412/800/1280: no page errors, no sideways scroll; I looked at the shots.
- No AI calls, no test push, nothing written to his data by me.

## For the orchestrator (with his key)
- `POST /api/ai/coach/dry {"dates":[7–20 Nov]}` (morning, as before): compare calls/checks/padel/filler with v13.1.
- `{"surface":"day","dates":[…],"at":"14:00"}`, `{"surface":"evening","dates":[…]}`, `{"surface":"workout","dates":[days with a session]}`.
- `POST /api/ai/chat {"messages":[{"role":"user","content":"Does padel after 6pm cost me sleep?"}],"facts":""}`: returns `checks` and `calls`.
- Tonight's bedtime push is the first real evening run; `ai_log` kinds are coach-day / coach-evening / coach-workout.

## Weak points
- The new surfaces' AI quality, latency and cost are untested on real data until those replays.
- A replayed day has no steps-by-time (not stored), so replays under-inform the step goal; live runs have it.
- `days_like_today` matches on strain so far only (±20%, min 1.5); it is descriptive, not a tested effect, and says so.
- The cron now waits for a coach run before the bedtime/workout push (~5–10 s; 40 s ceiling).
- If the evening take is opened before the bedtime push is due, the open writes it and the push reuses it.
- The server model uses DEFAULT_CONFIG and no RPE/check-ins (as in r56).

## Next
v13.3: live strain nudge + its push (r59). v13.4: pattern library growing (r60), or a C_Decision if not buildable yet.
