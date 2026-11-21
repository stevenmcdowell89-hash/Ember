# Ember: round 67 handover (v16.6: no-tap credit, short sets pooled, consensus exercise muscles)

Worker session_01Rng7AGiqyeTpEhdWCYkPKX (Opus 5.5), 21 Nov 2026 ~07:06–. Task 6j39RrMm8qXvhQ5g.
Steven 20 Nov 23:59 (comment 6j3wP3v6c7qG9c48) on the 23:40 options: 1 fine, 2 A, 3 A + "research a few sources and come up
with a relatively well rounded estimate for each exercise; we don't need to quote sources in the app".

## What changed (public/lift.js, public/app.js)
1. **No effort tap = full credit** on the muscle map (`credit = 1` when no part of an exercise/complex was tapped). Strain
   (`itemHard`) and the recovery window (`effUsed`) still read no tap as 7. Session page: under each exercise "counts N sets",
   "no effort tap, so full credit"; the summary lists untapped exercises (`S.noTap`). Log sets says "No tap: full credit".
2. **Short sets pooled by reps** (`SHORT_REPS` 5, `POOL_REPS` 6, `setEq`): 6+ reps = 1 set; ≤ 5 reps = reps ÷ 6. Complex: a
   muscle's reps per round = reps of the parts at its best role. Labelled a heuristic in the map ⓘ, liftInfo and MUSCLE-1
   (now v16.6, "Heuristic"). Session "sets counted" (hard) for a complex = Σ rounds setEq(all parts' reps).
3. **Consensus exercise muscles** (`EXERCISES`, no `src` any more; tag "Ember's estimate"; no source links in the app).
   Research subagent (Opus, ~8 min, Tavily + PubMed abstracts). Per-exercise sources: `docs/research/exercise-muscles.md`.
   Changes: swing/clean/snatch/C&P hamstrings → main; clean (+ C&P) + back ½ + biceps ½; snatch + back ½ + abs ½; TGU =
   abs, glutes, front delts · quads, hamstrings, triceps, side delts, traps; carry = forearms, traps · abs, glutes; split
   squat and leg press lose hamstrings; push-up loses abs. **Biceps ½ on the clean is Steven's option A; the research found it
   the weakest row** (said on the task). His saved edits (`exercise` input, same key) still win; his D1 has none.
- Sample mode: one item per third session has no tap (to show the note). Build `v16.6`, sw `hd-v16.6`.

## His numbers (read-only SELECT of input kind sets/exercise; 2 sessions, no edits)
Last 7 days before → after: chest 3.6→4, front delts 20→15.2, glutes 17→15.8, quads 7→3.5, hamstrings 8.5→12.3,
back 0→6.2, biceps 0→6.2, triceps 10.3→7.6, traps/forearms/abs 8.5→6.2, side delts 8.5→5.6, calves 3.5→1.8, rear delts 0.
17 Nov: 10.6 → 11 counted. 20 Nov C&P 17×4 (68 reps → 11.3, capped 10): glutes, hamstrings, front delts 10; back, biceps,
traps, forearms, triceps, side delts, abs 5. Strain unchanged.

## Checks
Tests: muscle.mjs 28 checks; all suites pass. `scripts/test/shots166.cjs` at 412/800/1280 sample mode: no page errors, no
sideways scroll, no writes. Nothing written to his D1; no AI calls.

## Weak points
- "6 reps = 1 set" is a rule of thumb. Hamstrings now land above RP's MAV (2–8) from swings/cleans counted as main.
- A complex's per-muscle pooling credits the whole round's reps of the parts at the best role; supporting roles stack ½.
- The clean's biceps ½ is the least-supported row; chin-up biceps could arguably be main.
- Strain still reads no tap as 7 (unchanged by design; the brief was the muscle map).
Screens + before/after page: https://claude.ai/artifact/ByL7RcCANgrBFUfR2nKrzx
Deployed 07:18 UTC (orchestrator OK 07:17), version 4916cf25. Footer `v16.6 · build 2026-11-21 07:18`, sw `hd-v16.6`; stamp curl-checked. Live check without the key = sample mode: `U=<live> node scripts/test/shots166.cjs` clean at 412/800/1280 (live.cjs stops at its real-data map step without K). The orchestrator runs the real-data check.
Orchestrator real-data check 07:25: live.cjs clean at 412/800/1280; Hypertrophy matches the numbers above. Extra weak point
(not fixed, per the orchestrator): rear delts at 0 sets show "BUILDING" because RP's MEV for them is 0.
Hand-back posted 07:23 (comment 6j42j2W643HCJr78); task moved to Needs me with C_Test. Cost: session counter $6.84 (Opus
5.5, ~20 min, plus one Opus research subagent ~8 min); no AI calls in the app.
