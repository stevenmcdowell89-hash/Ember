# Ember: round 19 handover (v8.5, readiness shown consistently)

Worker session_01Rng7AKEUjraeSkzkNQnWH7, 18 Nov 2026 ~09:28–09:40 UTC. Task `6j3G8J4x7f9R2P2g`. Steven 09:24: "One issue
is that this isn't consistently displayed across the app." Formula unchanged (F-RDY-5, option A); A/B/C from r18 still open.

Live: v8.5 · build 2026-11-18 09:32 (cache `hd-v8.5b`). Before/after: https://claude.ai/artifact/ (see task comment)

## Places (live, 412 px, 18 Nov) and root cause
- One value everywhere: `d.ready.score` (model.js). Today hero 13%, Readiness page 13%, target "13% → Recover", week
  list, past day `#d/` (71% on 17 Nov) all agree. Sleep and session pages don't show readiness.
- What differed was the presentation:
  1. Today and Readiness heroes paired the last-night score ("Poorly recovered") with `trendSentence` (7-day z: "This
     week: HRV and resting HR at your normal"), so the line under the number contradicted it.
  2. Mixed names: "Readiness" label vs "well/moderately/poorly recovered", "What moves your recovery", About colours
     "Recovery, good / Middle / Low", How-to "7-day colour" (no longer exists).
  3. Today's 7-day chart drew readiness as a plain green line; the Readiness page colours dots by band.
- 17% → 13% this morning: Garmin revised today's resting HR 50 → 51 at a later sync (recomputed: 50 gives 17%, 51
  gives 13%). Every page showed the new number; the old one only lived in what he saw earlier. Now said in the RDY-5 ⓘ.

## Changes (public/app.js only)
- Name: **Readiness** everywhere for the number; words **Good / Moderate / Poor** (same as the "Where you are" scale).
  "Recover / Maintain / Build" stay as strain-target band names.
- `lastNightLine(R)` replaces `trendSentence` under the number on Today and Readiness: describes the same three inputs
  (z ≤ −0.5 worse, ≥ 0.5 better). The 7-day trend keeps its own section on the Readiness page.
- Band labels "good 67+ / poor < 34"; "What moves your readiness"; "usually lowers your readiness"; About colours;
  How-to step 1. Today 7-day chart: readiness dots coloured by band, legend/caption updated. RDY-5 text notes revisions.
- Checks: local shoot (fixtures) clean; live.cjs 412/800/1280 clean; places re-shot after deploy.
