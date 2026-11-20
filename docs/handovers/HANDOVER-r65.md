# Ember: round 65 handover (v4 rounds 3–4: v15.0 muscle map, v15.1 Longevity plan + HRV check)

Worker session_01Rng7AGAmvA86MgrfEtnFjb (Opus 5.5), 20 Nov 2026 ~20:05–20:35 UTC. Task 6j39RrMm8qXvhQ5g.
Steven: 19:43 "Ok next roudb" (go). Decisions 16:57: 1B (switch), 2A (RP's 14), 3A, 4A.
Screens (sample data): https://claude.ai/artifact/QGcBoiwaCSYwSgbWYz2wsQ

## v15.0 (deployed 20:18, version 63c942bd): footer `v15.0 · build 2026-11-20 20:18`, sw `hd-v15.0`
- **RP figures checked** (subagent fetched all 14 rpstrength.com "hypertrophy training tips" pages, 20 Nov). RP now gives
  every landmark as a range; most are lower than the old single figures (hamstrings MAV 2–8, quads 6–14, chest 6–16;
  glutes 8–24, side delts 8–24, forearms 8–24 are higher). Glutes: the table says MV 2–6/MEV 6–8 though the text says
  "can be zero"; the table is used. Figures are for intermediates, direct sets.
- Counting, recovery, effort, KB block and strain: see README round 65 and `MUSCLE-1`/`MUSCLE-2`/`STRAIN-4`.
- **His data (read-only SELECT):** 17 Nov session 7.2 → 24.6 counted sets, strain muscle units 61 → 170. 20 Nov
  17:55 KB clean & press 17×4 @ 2×20 (no tap) 6.4 → 10 counted (capped), units 40 → 63. Both sessions' strain go up.
- Map: hypertrophy = last 7 days (rolling); muscle page chart = Sun–Sat weeks with the MAV band.
- Starter exercise → muscle mapping is Ember's (in `EXERCISES`); shown on the exercise list for Steven to correct.

## v15.1 (deployed 20:27): footer `v15.1 · build 2026-11-20 20:27`, sw `hd-v15.1` (redeployed 20:27, version 19d66163, with the orchestrator's nit: "Recovering by … · fresh by …")
- **Longevity "Make this my plan"** under the biggest lever: lever → habit pieces (`leverPieces`: sleep, SRI, steps, zones,
  strength; VO₂ max / RHR / lean mass levers map to training habits, never outcome pieces), opened in `#planedit` with
  "Aiming at: Longevity: <lever>", source `longevity`. With a plan running, the pieces merge into it (same piece = new
  value) and the button reads "Add this to my plan" / "Update my plan with this"; Review and replace → confirm as usual.
  The lever card shows "In your plan: <piece> <state>" when the plan has it.
- **HRV check** (`hrvCheck` in plan.js, called first in `planFact` on the morning surface): only when the plan has an
  unmet hard piece (zones 4–5, strength time, non-walk sessions) and `hrv7 < hrvBand[0]`. If the days after today can
  carry what's left (≤ 30 min z4–5, 90 min strength or 1 session a day), the fact is kind `hrv`: "HRV is below your
  normal this week, so an easy day suits it; Thu or Fri still gets zones 4–5 minutes done." (lifting: "a lighter lift
  today suits it"). If not, nothing about it and no hard-piece decision that day. It is the day's plan mention (same
  once-a-day gate). The coach prompt knows the kind; the code morning brief shows it under "Your plan" (AI off too).
- Not done: "2+ low mornings → suggest easing the week" (spec extra); lifting plan pieces (sets per muscle) are not in
  the catalogue yet.

## Checks
- Tests: new `muscle.mjs` (20), `hrvcheck.mjs` (8); all suites pass. `shots150.cjs` and `shots151.cjs` at 412/800/1280,
  sample mode: no page errors, no sideways scroll, no POSTs. Live: stamps curl-checked. live.cjs needs the key (the
  orchestrator runs it); a sample-mode browser run against the live URL was blocked by the permission classifier.
- Nothing written to his D1. No AI calls ($0). One read-only SELECT of his sets/routines.

## Weak points
- Recovery windows and the cap of 10 are heuristics; MIN_LOAD 2 means light supporting work (<2 sets) is ignored.
- The soreness tap is per muscle and per day only; the general check-in soreness doesn't feed the map.
- Manual lift logs without a watch session still aren't possible (sets attach to Garmin activities).
- The body map is schematic (simple shapes), not anatomical.
- The HRV check uses the 7-day HRV average, so it can stay on for several mornings in a row (once a day at most).
- Strain rises for KB-heavy days (by design); the strain target bands weren't retuned.

## Git
This checkout is a detached HEAD; push with `git push origin HEAD:main`.
