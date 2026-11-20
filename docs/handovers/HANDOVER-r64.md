# Ember: round 64 handover (v14.2 plan visuals + steps fix; then v4 round 2)

Worker session_01Rng7AJ2UQTjwWwGwH6BskT (Opus 5.5), 20 Nov 2026 from ~18:10 UTC. Task 6j39RrMm8qXvhQ5g.

## Steven's words this round builds on (20 Nov 18:04, on v14.1, verbatim)
"Looks ok, our navigation starting to become very messy. We can keep just plugging things into text on the home page, but
navigation as a whole needs tidied up so it might just be a separate task. Visuals aren't great either - all a brown/grey list,
needs a bit more visual separation to make it more readable, and clearer titles. It says no data yet for steps. Otherwise I
think it's good to move on to next phase". Navigation as a whole is a separate parked task (orchestrator); not touched here.

## A) v14.2 (deployed 18:15, version 67c80125): footer `v14.2 · build 2026-11-20 18:15`, sw `hd-v14.2`
Screens (sample data, before/after): https://claude.ai/artifact/CciM2Ur6skKvmB48CzU4JX
- **Visual separation** (plan screens only): a colour + icon per section, from Ember's palette (Metrics `COL.blue`, Behaviours
  `COL.violet`, Activities `COL.soft`; the plan hero stays teal). Section cards are tinted (`.psec`, `--sc`), with a header
  icon, name and "N of M on track". Every piece is its own tile (`pTile`/`.ptile`): **plain name** (`pieceTitle`, e.g.
  "Hours of sleep", "Zones 4–5 minutes", "No alcohol", "Strength sessions") + state pill, then "Aim: …" (`aimTxt`), the bar,
  this week's line (`paceLine`) and "Your usual: …". The builder's pieces are tiles with a section tag; "Add a piece" uses
  the same three coloured sections with a "+" per option. Confirm/End lists and the Sunday review Plan section show each
  piece with its section, name and aim. Piece pages: title = plain name, section tag + aim under it, hero tinted by section.
  Today: the plan card's pieces are chips. Today's navigation not changed.
- **Steps "no data yet" (bug):** his real plan (`p20261120-1`, started 17:58 Fri 20 Nov: zones 4–5 10 min, 2 sessions,
  10,000 steps a day) makes this week Fri–Sat. The steps average leaves today out until it's over, so it had no finished
  day: `paceLine` said "No data yet this week." Field, date keys and the morning/day mapping were all right (d.steps is
  present every day). Now `evalPiece` (avg) carries `sofar` = today's value and the line reads "3,395 so far today. The
  average starts once today is over (finished days only)."; the piece page hero shows "3,395 today so far".
- **Every Metric piece checked on his real data, read-only** (`scripts/d1ro.mjs`, a SELECT-only env.DB over the D1 API, run with
  `NODE_USE_ENV_PROXY=1`): each piece both "started today" and "whole week". All read correctly. Two wording fixes:
  "0 of 1 days" → singular; sessions read "1 of 2 sessions so far · 1 more" (was "1 session of 2 sessions").
- Checks: plan.mjs 33 (6 new), all suites pass. shots140 at 412/800/1280: no page errors, no sideways scroll, no writes.
  Live: stamp and sw curl-checked. Nothing written to his D1.
- Git note: this checkout is a detached HEAD; local `main` holds an unrelated history. Push with `git push origin HEAD:main`.

## B) v14.3 = v4 round 2 (deployed 18:23, version 763bdcee): footer `v14.3 · build 2026-11-20 18:23`, sw `hd-v14.3`
Screens: same page, v14.3 section on top (https://claude.ai/artifact/CciM2Ur6skKvmB48CzU4JX).
- **AI drafts plans in the chat** (`src/plans.js` `draftPlan`, tool `draft_plan` in `chatCoach`). The chat (Sonnet 5.5) calls
  `draft_plan(goal)` when he asks for a plan or a goal. One **Opus 5.5** call with a `propose_plan` tool whose piece `type` is
  an enum of the catalogue (no outcome types), given `catalogueForAI()` (fields, ranges, steps, his usual) and his journal
  items / activity types. Every piece goes through `cleanPlan` (unknown types and keys dropped, values clamped, no duplicates,
  max 6); the summary and each "why" go through `checkInsight` + `MEDICAL` (else a code summary / no why). The chat ends with
  the card (no second Sonnet turn). Nothing is saved: the phone shows a card with **Start** (or **Review and replace** → the
  confirm page when a plan runs), **Edit** (builder with the draft and "Aiming at") and **Not now**. Started plans are normal
  rows with `source: "ai"` and `goal` (shown as "Aiming at", never scored). The draft is never stored on the server.
- **Plan facts for the coach and pushes** (`planFact` in `public/plan.js`, the gate in `src/plans.js`): Ember's code picks one
  fact or none: (1) credit: a piece met today (or the whole plan); (2) a decision before 18:00 on morning/day/workout surfaces:
  a training/steps/session piece behind, or with ≤ 2 days left, that today can still move; (3) progress credit: today
  ticked a count piece (morning: last night's sleep pieces). The evening only ever gets credit. Nothing if today is
  illness/travel, the week is paused, or no plan. **At most once a day**: `ai_cache` key `planmention|<date>`, set when a take
  that was given the fact is published. The fact goes into HIS DATA as `PLAN` (`hisData`), and COMMON tells the coach: one
  short sentence if it fits, credit or the decision, never a miss, otherwise leave it out. No new push type: the push
  body/title the coach writes may carry it. `modelFor` now also returns `inputs`.
- **Chat knows the plan**: `planSummary` in the chat system prompt (he asked, so no gate).
- **Endpoints (token-gated)**: `POST /api/ai/plan/draft {goal}` (dry run: one Opus call, saves nothing, returns the
  validated draft and its cost); `POST /api/ai/plan/facts {at:"HH:MM"}` (code only, $0: the fact each surface would get now,
  plus whether today's mention is used).
- Phone: chat footnote and How-to mention plan drafting. Sample mode: asking for a plan shows a labelled code-built example
  card (sample has no AI).
- Checks: `scripts/test/plandraft.mjs` 22 (mocked API: catalogue-only, clamping, Opus for drafts, Sonnet for chat, number
  check, gate rules, once a day); coachday.mjs updated for the new tool; all suites pass. `shots143.cjs` and `shots140.cjs` at
  412/800/1280: no page errors, no sideways scroll, no POSTs. His real data, read-only: today's fact = credit "Training
  sessions: met for the week today"; tomorrow morning/day = decision on zones 4–5; tomorrow evening = none.
- **Cost**: no real AI calls made by this worker ($0; the key is a Worker secret). Per draft ≈ $0.04–0.07 (Opus ~3–4k tokens
  in, ≤ 1.5k out, plus the Sonnet turn that calls the tool); worst case of one Opus call at the 3,000-token cap ≈ $0.08.
  Plan facts add ~100 tokens to coach calls (negligible). All inside the $20 cap.

## Not done in round 2 (carried to the next round)
- Longevity "Make this my plan" under the biggest lever, and the HRV check (one line on a low-HRV morning when the plan has a
  hard piece). Both in the r62/r63 round-2 list; the orchestrator's brief for this round named drafting and plan awareness.
- With AI off, the code-written pushes don't mention the plan (the plan line rides on the coach's take).

## Weak points
- Opus may suggest pieces outside the catalogue; they're dropped and the card says how many.
- The once-a-day mark is set when the fact is handed to a take that publishes, whether or not the AI used it.
- "Decision" facts use an even pace; a weekend player can get a midweek nudge (once a day at most, before 18:00 only).
- The draft lives only in the open chat; closing the app loses an unstarted draft (by design: nothing stored).

## v14.4 (2026-11-20 18:28, from the orchestrator's checks of v14.2/v14.3 on his data)
- Piece pages: "Your usual" uses the builder's wording with the right unit ("10,073 a day", "7h 35m a night"), in the panel
  and the ⓘ.
- Piece chart: the bars count every day of each week (plan or not), so the ring is labelled "week so far, all days" and the
  caption says the plan's own count (days since it started) is at the top.
- New piece state **"to do"** (blue pill, counts as on track): nothing done yet and nothing due yet by the even pace (e.g.
  zones 4–5 "0 of 3 min" on the plan's first day), and an average with no finished day yet. "0 … ON TRACK" no longer shows.
  planFact still treats a "to do" piece with ≤ 2 days left as a decision.
- Drafts: both dry runs on his data (VO₂ max $0.032, sleep $0.036; 3 valid pieces each, none dropped) fell back to the
  code summary. The number check now also accepts his usuals rounded and as h/m, so a summary quoting "about 156 min" passes.
- Credit "met for the week today" fires only on the day a piece becomes met (checked against yesterday's evaluation;
  test added). plandraft.mjs 25 checks.
