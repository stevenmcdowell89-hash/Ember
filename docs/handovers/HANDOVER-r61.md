# Ember: round 61 handover (v13.5: the pattern library grows over time)

Worker session_01Rng7AJq64tPEyvA9ZTxRa8 (Opus 5.5), 20 Nov 2026 ~14:50–15:05 UTC. Deployed version **4f20fdee**.
Footer: **v13.5 · build 2026-11-20 14:54** (real UTC), sw `hd-v13.5`. Screens: https://claude.ai/artifact/9jLBiXWYoX1LkmbrjZ5NJ4
(same page as r60, with a v13.5 section). Builds on r60 (v13.4).

## Decision: built, not put to Steven
The Fable worker leaned towards a C_Decision ("little worth promoting yet"). My view: the part that needs a decision
(what counts as "useful") can be settled by the rule the app already lives by, the fluke guard. Nothing added can show
unless it passes, and it costs nothing while it doesn't. Building it now also starts the log, which every later option
needs. So I built it without forcing anything: an empty library is the expected state for weeks. Steven 13:55: "start
moving on what isn't completely blocked".

## What it does (`src/library.js`; README round 61)
1. **Log.** Every `run_check` from the live coach (morning via `morningTake`, day/evening/workout via `surfaceTake`) and
   from the chat (`chatCoach`) is written to D1 `check_log`. Dry runs call `coachLoop` directly, so they are not logged.
2. **Promotion (code, no AI).** Runs daily after 04:00 London (`libraryCron`, meta `lib_day`). A spec whose verdict was
   "finding" on ≥2 distinct dates in the last 60 days becomes an `input` row kind `libcheck`:
   `{when, label (code-written), status: "promoted", source: "coach", added, why}`. Rows are never deleted. Built-ins
   (one activity alone, rest alone) and duplicates are skipped. `/api/input` does not accept kind `libcheck`, so only
   the Worker writes it.
3. **Monthly proposal (Opus).** The 1st, from 09:30 London (meta `lib_month`). It builds the model, retires trials
   older than 90 days that aren't passing, then makes one Opus call (`library-propose` in `ai_log`; ≈ $0.02–0.05) that
   sees the library's labels, what passes now and last month's logged checks, and returns up to 3 specs. Code validates
   them (`cleanWhen`, no built-ins, no duplicates) and adds them as `status: "trial"`. With AI off or over budget,
   nothing is proposed. At most 10 are active (promoted + trial).
4. **In the library.** `libBehaviours(inputs.libcheck)` (public/story.js) gives runPatterns extra behaviours. They're
   tested against every outcome in the same BH guard as the built-ins. Phone (`runPatternsCached`) and Worker
   (`modelFor`, so the coach sees them in HIS DATA patterns) agree. `when.without` days count on neither side.
5. **Patterns page:** a "Checks the library has added" panel: label, status (showing above / not passing / on trial /
   retired), source and why. Empty state explains how checks get there.
6. `GET /api/ai/library` (view token): the configuration plus the last 60 days of the check log, grouped.

## Checks
- `scripts/test/library.mjs` (25 checks; node:sqlite stands in for D1; Opus mocked) plus all the other suites pass.
- Live: stamp and sw curl-checked (one stale read seconds after deploy, then right); `/api/ai/library` 401 without a token.
- `shots123.cjs` (sample) at 412/800/1280: no page errors, no sideways scroll. A Patterns shot at all three widths shows
  the panel's empty state; I looked at them.
- No AI calls, no pushes, nothing written to his D1 by me. The first real writes are tonight's evening coach's checks
  (check_log), and from 04:00 tomorrow the daily promotion (no AI).

## For the orchestrator (his key)
- After tonight's bedtime push: `GET /api/ai/library`: `checks` should list the evening coach's run_checks; `library`
  stays empty unless one is a finding on two days.
- Nothing else to replay: promotion is pure code (tested), and the Opus proposal first runs on 1 Dec.

## Weak points
- Promotion keys on the exact spec. "Padel after 19:00" and "after 19:30" are different checks, so near-duplicates
  don't add up. That's deliberate, to avoid fuzzy merging, but it makes promotion slower.
- `asleepAfter` in run_check/libBehaviours reads the day's own `onset` (the night that ended that morning), whereas the
  built-in late/early-night behaviours read the next night. That's existing run_check behaviour; a promoted asleepAfter
  check inherits it.
- Each active extra adds ~8 tests to the guard, so 10 extras slightly raise the bar for every pattern.
- Steven has no in-app way to drop an added check. They retire themselves (trials) or only show when they pass. If he
  wants a remove button, that's a small follow-up.

## Cost
Running: ≈ $0.02–0.05 a month (one Opus call on the 1st). Promotion and the log are free (a few D1 rows a day).

## v13.6 (15:00): the nudge tuned on his replay
Deployed version 3324635a, footer **v13.6 · build 2026-11-20 14:59**, sw `hd-v13.6`. NUDGE.maxGap 3 (short only when 1–3
points below the window), weekMax 2 (either kind, in any 7 days), action wording plus a build-day variant. Orchestrator
re-run (21 Oct–19 Nov): 14:00 2/30, 16:30 2/30, 18:00 5/30 (2 short, gap 2.5). Live it would fire at the first
qualifying check, so expect ~4–6 a month. Left as is; don't loosen maxGap without a new replay. Handed back to Steven as
C_Test (task in Needs me). The nudge stays OFF until he switches it on.
