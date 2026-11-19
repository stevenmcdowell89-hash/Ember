# Ember: round 47 handover (v11.1, journal and patterns rebuilt)

Worker session_01Rng7AGsMCUtdCXJ9Ht43T8, 19 Nov 2026 ~21:32–21:55 UTC (orchestrator relayed Steven's 21:08 comment and
"Go now"). Task `6j39R64mpgQfcfQg`. Deployed version 6773146c. Footer: **v11.1 · build 2026-11-19 21:13**. No AI.

## What he asked (21:08) → what changed
- "Journal needs fully fleshed out as a proper selector … sections … add them to my actual journal as behaviours I'm
  tracking" → 52-behaviour catalogue in 8 sections; `#myjournal` to track/untrack and add his own; nightly `#journal`
  shows only tracked ones (Yes/No rows, amount for alcohol, time for caffeine), one Save, ‹ › for past evenings (14 days).
- "When we get to the plans step they should be adding those things into my active journal" → recorded in README,
  `docs/research/v4-additional-features.md` and the task's v3.0 requirements.
- "Patterns … I don't want that … top 5 positive and negative behaviours … or new and emerging ones … how it impacted a
  metric" → `public/patterns.js` rewritten (patterns v2): last 90 days, one headline per behaviour, top 5 each way +
  new/emerging (only when the previous 90 days were testable and it didn't show, or the effect grew ≥ 0.3 SD).
- "Does the night after mean the sleep that evening?" → lag 0 only; wording "that night's …" / "next morning's …".
- "rubbish metric: when you go to bed late you get less sleep" → bedtime timing never tested against sleep length.
- "readiness the night after … nonsense" → readiness is always "next morning's readiness".
- "the same finding over and over" → one finding per behaviour; strain dropped as a behaviour (it's an outcome);
  overlapping behaviours (padel / evening training) merged.

## On his data (read-only copy of his D1 in the session scratchpad, run locally; nothing written)
Before (v11.0): 23 findings, e.g. 5 lines for "strain 12.3+", 5 for "asleep after midnight", 5 for padel.
After (v11.1), 90 days, 22 behaviours of which 8 testable (the journal has 1 entry so far):
    POSITIVE
     - Rest days (no workout) → next morning's readiness 22 points higher (64 vs 43) | Also: HRV +6.9 ms, resting HR −2.2 bpm, sleep +30 min, REM +17 min | 59 with vs 31 without | d 1.11 q 0.0002 new
    NEGATIVE
     - Padel days → next morning's readiness 31 points lower (31 vs 62) | Also: sleep score −12, HRV −10.7 ms, resting HR +3.5 bpm, REM −25 min. Mostly the same days as: evening training | 15 with vs 75 without | d -1.65 q 0.0002 
     - Late nights (asleep after midnight) → next morning's readiness 11 points lower (51 vs 62) |  | 41 with vs 49 without | d -0.51 q 0.0799 
    EMERGING
     - Rest days (no workout) → next morning's readiness 22 points higher (64 vs 43) | Also: HRV +6.9 ms, resting HR −2.2 bpm, sleep +30 min, REM +17 min | 59 with vs 31 without | d 1.11 q 0.0002 new

## Checks
`scripts/test/patterns.mjs` 20/20 (planted alcohol effect found with exact wording; a no-effect logged behaviour and a
never-tapped one stay out; one finding per behaviour; no strain behaviour; no bedtime-vs-sleep-length; illness days
excluded). push.mjs passes. Live: `/` 200, `/app.js` v11.1, `sw.js` hd-v11.1, `/patterns.js` "patterns v2". Sample-mode
checks of journal, my journal, patterns and Today at 412/800/1280: no page errors, no sideways scroll; looked at.

## Weak points
- With 1 journal entry, journal behaviours can't be tested yet (6+ with and 6+ without in 90 days).
- Only 8 of 22 behaviours had enough nights in the last 90 days, so his page shows 1 better and 2 worse for now.
- "Rest days" is partly the mirror of training days; it's kept because it's a real choice he makes.
- Readiness includes sleep vs need, so "late nights → next morning's readiness" is partly through shorter sleep.
- The sample-mode Patterns page is empty (sample data has no real effects), so the screenshots show the "fewer than 5" text.
