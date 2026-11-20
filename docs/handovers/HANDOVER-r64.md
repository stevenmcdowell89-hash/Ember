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
