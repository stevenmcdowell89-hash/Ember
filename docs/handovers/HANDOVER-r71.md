# Ember: round 71 handover (v17.2: two fixes from the v5.0 hand-back's weak points)

Worker session_01Rng7AGzwqa8uMAjiXZ1z99 (Opus 5.5), 22 Nov 2026 from ~11:21 UTC. Task 6j39VhM5Hw99px88 ("Version 5.0 - Tidy Up").
Steven, 11:01, on the r70 hand-back's weak points: 1 "yes, fix that, there's no point waiting 12 months"; 2 "What does that
mean" (the orchestrator answered it, no change); 3 "fine"; 4 "they should, I assume you'd pick a date and time?". Only 1 and 4 were built.

## 1. Activity overview rates count from the first session
- `sportRate(L, days, per)` in app.js (next to `sportCats`). The window is the last `days` days (84 for a week, 365 for a month).
  It starts at the first session of that activity when that's more than one `per` (7 or 30.44 days) inside the window;
  otherwise the whole window is kept, so a year of data doesn't read "since 25 Nov". The span is at least one `per`.
- Used by: the Sport page's "a week" and "a month" figures (sub-label "since 22 Sep" or "last 12 weeks/months"), the
  dashed monthly avg line, and the Training "Your activities" tiles ("x a week").
- The "How often" chart starts at the first session's month (always at least the last 3 months). The caption says so.
- Not changed: the cost table's "Days without" (still the last year), the typical session and the trend (both use the last 12 months).

## 4. Manual lifts on the day view and in Records
- New helpers by `actDateOf`: `manualActs()`, `actHref(a)` (log/ for manual, act/ otherwise), `manRow(a)` (date · start time ·
  min · sets · "no strain"), `sesRow`, `daySessions(d)` (watch sessions plus manual ones for that date, sorted by start).
- The DayView "Sessions" list and Home's "Today's sessions" / "Sessions that day" use `daySessions`. The Strength list's row
  is now the shared `manRow`, which adds the start time.
- `recordBook()`: strength adds manual lifts with `lift = sessionLift(...)`, so they count for "Most hard sets" and
  "Longest". Load and strain stay empty for them, so those measures skip them. Record links use `actHref`. The memo key now
  includes a signature of the manual logs, because saving one doesn't rebuild M. The Records ⓘ text says manual lifts count.
- Strain: unchanged. model.js still only joins sets to watch acts.

## Checks
- `scripts/test/shots171.cjs <out> [phone,tablet,desk] [routes]`: logs a manual lift on a past day at 18:30 (sample mode,
  memory only), then shoots the day view, Records, Strength, Training and the Sport pages. `LATE=1` (shots only) trims the
  sample padel to start on 22 Sep, so the "since" rates show.
- All scripts/test/*.mjs pass (run `npm install` first; the coach tests need the SDK).
- A probe with a bigger manual session (19 sets) made it the "Most hard sets" record (New); tapping it opens log/m-…, and Back returns to Records.

## Weak points
- Records "Longest" for strength now includes the minutes typed for a manual lift. Those minutes are as accurate as what's typed in.
- A manual lift shows in the day's sessions list but isn't shaded on that day's heart-rate chart (no watch data for it).

Deployed 11:28 UTC, version 49670940-722b-4fcf-9223-6c180a03907c; footer "v17.2 · build 2026-11-22 11:28".
Screens page (sample mode): https://claude.ai/artifact/Y7dUHtroWfTBW3BKUz5fPc
