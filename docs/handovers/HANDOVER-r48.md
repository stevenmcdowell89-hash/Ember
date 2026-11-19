# Ember: round 48 handover (v11.2, patterns v3: strain as a cause, weightlifting, lasting effects)

Worker session_01Rng7AGsMCUtdCXJ9Ht43T8, 19 Nov 2026 ~21:25–21:45 UTC, briefed by orchestrator
session_01Rng7AEfuYqTA4T5mGJaXs5 on Steven's 21:31 comment. Task `6j39R64mpgQfcfQg`. Deployed version b5a97548.
Footer: **v11.2 · build 2026-11-19 21:38**. No AI. Only `public/patterns.js` (engine), the Patterns page in
`public/app.js` and its tests changed; journal, top-5 lists, emerging, twins and the bedtime tautology rule are as v11.1.

## His real data (read-only copy, run locally; nothing written)
Strain vs padel came out as **strain**: readiness the next morning averages 65 after ordinary days without padel, 52 after
high-strain days without padel (14 days), and 31 after padel days (15). The non-padel high-strain effect passes on its own
(−13), so the line is strain, with padel named as the hardest case.
    window 90d, behaviours 23, tested 9, tests 68, findings 4
    strength {"state":"none","n":8}
    POSITIVE
     - Rest days (no workout) → next morning's readiness 22 points higher (64 vs 43) |  |  | Also: sleep score +6, HRV +6.9 ms, resting HR −2.2 bpm, sleep +30 min, REM +17 min. Mostly the same days as: low-movement days | 59 with vs 31 without | d 1.11 q 0.0002 new
    NEGATIVE
     - High-strain days (12.3+) → next morning's readiness 24 points lower (41 vs 65) |  | Holds on high-strain days without padel too (14 days, readiness −13), so it's the strain, not the padel; padel days are the hardest of them (readiness 31). | Also: sleep score −7, HRV −7.8 ms, resting HR +2.2 bpm, sleep −30 min, REM −17 min, awake +15 min. Mostly the same days as: evening training | 29 with vs 61 without | d -1.24 q 0.0002 
     - Late nights (asleep after midnight) → next morning's readiness 11 points lower (51 vs 62) |  |  |  | 41 with vs 49 without | d -0.51 q 0.0634 
     - Very active days (12,000+ steps) → next morning's readiness 11 points lower (50 vs 61) |  |  |  | 33 with vs 57 without | d -0.52 q 0.0911 new
Weightlifting: 8 lifting days in 90, tested, no clear effect. Lasting effects: none pass the guard in the same direction
yet (rest days and 12k-step days showed opposite-direction "rebounds" the day after; those are deliberately not shown).

## Checks
`scripts/test/patterns.mjs` 25/25: new cases for a general strain effect → one strain line (activity dropped), a
padel-only effect → padel line (no strain), a two-day effect → "Lasts" line, a one-day effect → no "Lasts" anywhere, never
"the night after", weightlifting status. push.mjs passes. Live: `/` 200, `/app.js` v11.2, `sw.js` hd-v11.2,
`/patterns.js` "patterns v3". Sample-mode checks on journal, my journal, patterns and Today at 412/800/1280: no page
errors, no sideways scroll; looked at.

## Weak points
- The strain-vs-activity test is a single extra comparison (p < 0.05), not part of the BH correction.
- High strain is his top quarter, so the cut-off moves as his training changes (it's stated in the line).
- Strain and "Also" overlap: high-strain days share most days with evening training, which is folded in as a twin.
- Lag 1 only runs for behaviours already found at lag 0, so a purely delayed effect wouldn't show.
