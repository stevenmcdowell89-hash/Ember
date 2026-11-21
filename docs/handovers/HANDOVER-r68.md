# Ember: round 68 handover (v16.7: hypertrophy colours, one named scale, MEV/MAV/MRV explained)

Worker session_01Rng7AFCYYrZwNzpUE3WkGX (Opus 5.5), 21 Nov 2026 ~08:27–. Task 6j39RrMm8qXvhQ5g.
Steven 21 Nov 08:12 (comment 6j432C8QmGjfx7pg): numbers better; hypertrophy colours all look similar; "building" unclear;
better MEV/MAV explanation; research alternatives to the RP model.

## What changed (public/app.js, public/lift.js, public/styles.css)
1. **Colours** (`VOL_UI`): grey `#5f5953` · light blue `#9ad0ff` · green `#23b26d` · yellow `#f5d742` · orange-red `#f0602c`
   (`tc` = lighter text colour for pills). The old five all had L* ≈ 72, so they blurred; the new ones step in lightness
   too. Colour-blind check (Machado protan/deutan/tritan simulation, ΔE76 in Lab): closest pair ≈ 21, was 4 (tritan).
   Script used: scratch only (not committed); method is in this note. The app is dark-only (no light theme exists).
2. **One scale**: zones renamed in order Below minimum · Minimum met (was "Building") · Productive (was "In MAV") · High ·
   Over max (keys unchanged: under/building/in/high/over). `volScale(mi)` = a 5-segment labelled strip: under the map
   (landmark names) and on each muscle page (that muscle's numbers). `volBar` tints its track by zone. Tiles say
   "productive a–b (MAV)". The weekly chart band uses the Productive green, caption names floor/target/ceiling.
3. **0 sets = Below minimum** always (`volZone`: `v <= 0`), fixing rear delts/traps/abs/front delts/forearms (MEV 0).
4. **Explanations**: map ⓘ lists MEV (floor), MAV (target, start low and add a set or two a week), MRV (ceiling) and the
   five zones in order; muscle ⓘ gives that muscle's numbers the same way; `VOL_AIM` line on the map page and in both ⓘ.
   MUSCLE-1 formula text has the new zone names. Recovery view unchanged.
- Build `v16.7 · build 2026-11-21 08:31`, sw `hd-v16.7`. Deployed 08:31 (orchestrator OK 08:29), version 9cc116d0.

## Research (no model change)
`docs/research/hypertrophy-volume-models.md` (Opus subagent, Tavily). Options put to Steven: A keep RP per-muscle table;
**B (recommended)** one Pelland-2026-based scale for every muscle in fractional sets/7 days: <4 · 4–10 · 10–20 productive ·
20–30 diminishing · >30; C hybrid (B + RP numbers in each ⓘ). B would mean replacing the per-muscle ranges in `lift.js`
`MUSCLE_INFO` with one shared set for grading (keep the 5 keys / colours / `volScale`), and rewriting ⓘ text and captions.

## Checks
muscle.mjs 28 checks (zone test now covers 0 sets). `scripts/test/shots167.cjs` (map hyper + ⓘ, chest page + ⓘ, rear
delts page) at 412/800/1280: clean locally and against the live URL (sample mode, keyless): no page errors, no sideways
scroll, no writes. Stamp curl-checked. Nothing written to his D1; no AI calls.
Page (before/after + research): https://claude.ai/artifact/Xdbdi58LhjgdbrT3WW8ijd

## Weak points
- Hamstrings still show High at 10 sets (RP's 2–8 MAV is low); research option B would fix that class of false flags.
- Front delts / triceps get ½-set credit from presses but are graded on RP's direct-set table, so they can over-flag.
- Grey "Below minimum" on the map is close to the body outline fill by design (reads as "not lit"); text labels carry it.
- No light theme in the app, so "works in light mode" was checked only on the artifact page.
Hand-back posted 08:33 (comment 6j435mCCW8qCFGvg) after the orchestrator's real-data check (08:35 report: clean, colours distinct, rear delts 0 = Below minimum); task moved to Needs me with C_Test + C_Decision. Cost: session counter $4.66 (Opus 5.5) plus one Opus research subagent ~3 min.
