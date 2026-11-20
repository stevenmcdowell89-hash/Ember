# Ember: round 60 handover (v13.4: v13.3 nudge reviewed and finished; v13.2 follow-ups)

Worker session_01Rng7AJq64tPEyvA9ZTxRa8 (Opus 5.5), 20 Nov 2026 ~14:36–15:00 UTC. Brief from the orchestrator
(session_01Rng7AEUp4m75pTzLrEy62p, now succeeded by **session_01Rng7AJH4jnSdbURgQ6bU5Y**). Deployed version **074a7deb**.
Footer: **v13.4 · build 2026-11-20 14:42** (real UTC), sw `hd-v13.4`. Screens: https://claude.ai/artifact/9jLBiXWYoX1LkmbrjZ5NJ4

## v13.3 review (the Fable-built nudge)
Kept as built; it matches the requirements (during the day; illness/travel mode; quiet hours; delivery log as "Strain
nudge"; per-type switch, off by default; guidance only: no figures, nothing set on the phone). Two changes:
- `nudge()` (`public/story.js`): the "after-workout push in the last two hours" rule now applies to the **short** kind
  too, not just "over". Otherwise a session at 15:00 could be followed by a workout push and a nudge within the hour.
- `runPush` (`src/push.js`): reads today's row first and builds the model only when today's heart rate is fresh (≤75 min,
  the same test as `nudge()`). Measured: a model build on 365 sample days is ~90–110 ms CPU; at most 32 a day (cron every
  15 min, 12:00–20:00) only while the switch is on and no nudge has gone. Negligible on Workers Paid; no extra cost.
- Switch off → nothing built, nothing queued: `runPush` checks `cfg.on.nudge` and `duePushes` checks it again (`want`).
- Not changed (judgement): "over" can go up to 20:00, so on a very early bedtime plan it could sit ~30 min before the
  bedtime push. Rare; revisit only if replays show it.

## v13.2 follow-ups
1. **One move vs the AI take.** Every coach surface's `publish` now requires `move` (≤90 chars, number-checked with the
   brief, medical-checked). `coachTake()` in `public/app.js` replaces the `.cmove` text with it when the take shows
   (sheet and brief pages); a take stored before v13.4 (no move) hides the code line. Checked in a browser with mocked
   endpoints (sample data, no AI): the code line "Keep the rest of today easy…" became the take's move.
2. **High strain without padel.** The library (`public/patterns.js` ~l.187–206, 90-day window) decides per date: either
   the strain line gets "Holds on high-strain days without padel too…" and padel is dropped, or padel gets "Specific to
   padel: high-strain days without it showed no clear effect" and strain is dropped. So 11 Nov and 20 Nov can genuinely
   differ (different 90-day windows). But the chat could not have tested "without padel": `run_check` had no such filter
   (a minStrain check includes padel days), and the chat got patterns cut at 3,000 chars. Now: `run_check` takes
   `when.without` (that activity's days leave both sides, like the library); coach and chat prompts say the library note
   is the answer and to give it as written; chat gets patterns up to 8,000 chars. Dry runs return `library` (the
   strain/padel lines as of each date) so the orchestrator can see which way his data falls.
3. **Morning own checks.** The morning job now says what to test (what about yesterday explains this morning) with an
   example `run_check`, mirroring the evening's concrete line. No forcing. Dry-run summary now lists `checked` per run.
4. **Research filler.** The AI is given no research set (the app's "small research set" is the explainer sources in
   `public/app.js` (each formula's `src:`), never in a prompt). "Exercise physiology research suggests…" is the model's own general
   knowledge, prompted by SYSTEM_INSIGHT's "drawing on sports-science and sleep research". Prompt-only tidy: the chat now
   carries the coach's "no research padding" line.

## Checks
- Tests pass: coach, ai, push, patterns, coachai, coachday (+4 v13.4 checks), nudge (+1), insights, longevity.
- Live: stamp and sw curl-checked; `/api/push/nudge/dry` 401 without token.
- `shots123.cjs` (sample) at 412/800/1280: no page errors, no sideways scroll; I looked at the shots. Extra browser check
  (scratch script, mocked AI): move replaced at all three widths; nudge switch shows off.
- No AI calls, no pushes, nothing written to his D1 by me. $0 on his AI key.

## For the orchestrator (his key; nothing is sent or stored)
- Nudge: `POST /api/push/nudge/dry {"dates":[2026-10-21 … 2026-11-19],"at":"16:30"}` and the same with `"at":"14:00"`
  and `"at":"18:00"`. Free (no AI). Expect a handful of `send:true` a month at 16:30; "over" rare. Send me `would_send`,
  each sending day's `kind`/`why` and the skip reasons' counts.
- Coach: `POST /api/ai/coach/dry {"dates":[7–20 Nov]}` (morning): look at `summary[].checks`, `checked`, `move`, and
  `library`. ~$0.15–0.40. Then `{"surface":"day","dates":[5 recent],"at":"14:00"}` for `move` vs the take.
- Chat: `POST /api/ai/chat {"messages":[{"role":"user","content":"Do high-strain days cost me the next morning even without padel?"}],"facts":""}`
  (~$0.02): it should quote the library note or run a check with `when.without`.

## Weak points
- Nudge rules are untested on his data until the replay. The weekday habit only sees logged sessions.
- The move is the AI's own; a take that ignores the "agree with the brief" rule isn't caught by code.
- Strain-vs-padel can still flip between dates; that's the library working, but surfaces quoting different dates differ.

## Next
B: pattern library growing (r61): build or C_Decision.
