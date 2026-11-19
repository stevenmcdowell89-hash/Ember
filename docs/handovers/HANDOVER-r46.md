# Ember: round 46 handover (v11.0, v3 round 2: planner B, journal, illness/travel, pattern engine)

Worker session_01Rng7AGsMCUtdCXJ9Ht43T8 (the same session as r44 and v10.1), 19 Nov 2026 ~20:38–21:05 UTC. Task
`6j39R64mpgQfcfQg`. Deployed version 53c17a87. Footer: **v11.0 · build 2026-11-19 20:43**. Still no AI calls anywhere.

## Built
- **Planner B** (`public/model.js`: `PLAN_B`, `plannerB`, `sriSeries`, `planner(M)` wraps it; `SLP-4` text and the Bedtime
  page's "How tonight was worked out" table). Replayed from 84 days back on every call, so it holds no state; the Worker's
  `recommendedBed()` uses the same function. The shown bedtime is rounded to 5 min everywhere, matching the push.
  Checked on sample data: ≤ 15 min/night, anchor ≤ 15 min, nudge ≤ 30.
- **Journal** `#journal[/date]`: 7 default tags + his own; "Save: nothing today" records a clean evening.
- **Illness / travel** `#mode`: start (today or an earlier date), end today, or "started by mistake" (marked cancelled,
  never deleted). `buildModel` marks `d.away` and filters it out of the 60-day priors; target paused.
- **Pattern engine** `public/patterns.js`: see the README round 46. On sample data with a planted alcohol → −12 ms HRV
  effect, it finds exactly that on the right lag; a random no-effect tag does not pass the guard.
- Server: `/api/input` accepts `journal` and `mode`; `/api/patterns` GET/POST; table `pattern` (0004, added to the live D1
  with CREATE IF NOT EXISTS); `readAll` returns `inputs.journal` / `inputs.mode`; the bedtime push gets a Journal button and
  uses planner B with his illness/travel periods (cached in `meta.bed_rec`, only 17:00–03:00).

## Choices worth knowing
- **Patterns run on the phone**, not the cron: ~250–550 checks over 180 days of model-derived values (readiness etc. only
  exist after `buildModel`), and the Worker's free-plan CPU is 10 ms. Findings are posted to D1 once per data day so the AI
  round can read them server-side, with first/last-seen dates for "new or changed". If he doesn't open the app, no new run.
- **Where patterns show**: only `#patterns` (from the journal page and Settings). Not on Today: until the AI round explains
  them, raw findings would be the "restating figures" he doesn't want, but he and we need a way to check the engine.
- **Pauses**: targets pause in illness/travel mode. The live strain nudge doesn't exist yet; round 4 must check `d.away` /
  the mode periods before sending it. Morning, workout, bedtime and Sunday pushes keep going.

## Checks
Tests: `patterns.mjs` 13/13, `push.mjs` 31/31, insights and longevity tests pass. Local wrangler dev: journal/mode inputs
and `/api/patterns` round-trip; the app with a local token (seeded local D1, not his data) loads every new page with no
errors and posts its pattern run. Live: `/` 200, `/app.js` v11.0, `sw.js` hd-v11.0, `/patterns.js` 200,
`/api/patterns` 401 without the key. Sample-mode shots of Today, Journal, Illness/travel, Patterns, Bedtime and
Notifications at 412/800/1280: no page errors, no sideways scroll; looked at. Nothing written to his live D1 except the
empty `pattern` table.

## Weak points
- Journal findings need weeks: each tag needs 6+ evenings with and 6+ without.
- Patterns are associations; the page says so. Activity-type and evening-session behaviours overlap (padel is usually in
  the evening), so they can show as twins.
- On a paused day the strain bar still draws the (paused) band; the number and key are hidden.
- Mode periods are whole days; a midday start counts the whole day.
- The bedtime push's planner runs once an hour in the evening; a big afternoon session can move tonight's suggestion by up
  to 10 min after the reminder has gone.

## Next (v3 rounds 3–4, unchanged)
Round 3: AI coach sheet + insights (it explains the stored findings, with research; fails soft), weekly-review changes,
monthly report + its push. Round 4: chat + live strain nudge (respecting illness/travel mode).
