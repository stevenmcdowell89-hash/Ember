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

## v15.2 (deployed 20:47, version b2604da0): footer `v15.2 · build 2026-11-20 20:47`, sw `hd-v15.2`
Steven 20:29 (comment 6j3vH8jhWMCFPqXg): "the graphic looks terrible" and "7 sets of kettlebell ABC's as the only thing
that hit quads … you have 15 counted?".
- **Why 15:** 17 Nov ABC logged as three exercises: front squat 7 (main) + clean 3.5 (quads supporting ½) = 10.5, capped
  10; plus 20 Nov clean & press 10 counted × ½ (quads supporting) = 5. Total 15.
- **Fix:** complexes (`complexGroups` in lift.js). Exercises done back to back as one round count once per muscle per
  round at their best role (main 1, else ½), never summed; rounds = fewest sets among the parts; effort = the highest
  part. Item `cx: true/false` (Log sets checkbox "Done as one complex with …"); unset = auto: consecutive KB exercises
  with the same set count (2+), bells and weight. Quads removed from clean & press and clean (supporting).
- **His numbers now:** 17 Nov counted 10.6 (bench 3.6 + ABC 7): quads 7, glutes 7, hamstrings 7, front delts 8.8,
  triceps 8.8, chest 3.6, traps/back/forearms/abs/side delts 3.5. 20 Nov C&P: front delts, triceps, glutes 10;
  hamstrings, traps, side delts, abs 5; no quads. 7-day totals: quads 7, glutes 17, triceps 18.8, front delts 18.8,
  hamstrings 12, traps 8.5, side delts 8.5, abs 8.5, chest 3.6, back 3.5, forearms 3.5.
- **Strain doesn't move** (170 and 63 units): strain counts the work in each lift, not the muscle map; a complex round is
  three lifts of work.
- **Body map redrawn:** anatomical front/back figure, Ember's own hand-drawn SVG paths (body outline + 14 muscles, drawn
  on the left half and mirrored). No third-party art.
- Tests: muscle.mjs 23. Shots at 412/800/1280: clean, no writes.

## 20:47 question: "Where are we getting our muscles worked per exercise?" (answered 20:55, comment 6j3vQP8hmp9Rgvcg)
- Honest answer given: the mapping is Ember's own starter list (`EXERCISES` in lift.js), from no source.
- Proposed source ExRx.net (target / synergists / stabilisers). **exrx.net blocks automated fetches (Cloudflare 403)** and a
  Wayback fetch was refused by the permission classifier, so nothing was verified. The reply lists ExRx's roles from
  memory, marked unverified. ExRx has no KB clean / clean & press / get-up page; McGill & Marshall 2012 (KB EMG) fits the
  current mapping.
- **No mapping change, no v15.3, no deploy.** Options put to him: A (rec) keep as Ember's starter, label it, and let him
  edit main/supporting on any exercise including built-ins (an `exercise` input override with the same key); B switch to
  ExRx roles once someone verifies the pages in a browser; C A plus the rows he names. Wait for the orchestrator's OK
  before deploying anything (the nav worker is building v16.0).

## 21:09 "Try the search again with tavily plugin" (answered 21:18, comment 6j3vX9fJvwh5gQH8)
- Tavily: the connector is connected on his claude.ai org but not enabled in Claude Code sessions (ListConnectors
  enabledInChat=false); no Tavily plugin/skill. Told him to enable it for sessions.
- Fallback: **StrengthLog** per-exercise pages (https://www.strengthlog.com/<exercise>/, "Primary/Secondary muscles
  worked") fetched and read for 30 of 31 exercises (split squat: no page). KB clean/swing/snatch/C&P list no quads;
  Lyons et al. 2017 (JSCR 31(9):2363–70, PMID 28394829) found vastus lateralis lower in the KB clean than the swing.
  McGill & Marshall 2012 (PMID 21997449): swing glutes ~80% MVC, low back ~50%.
- Translation: primary → main, secondary → ½; StrengthLog's lower back and adductors are not in RP's 14 (dropped);
  obliques → abs; forearm flexors → forearms; lateral deltoid → side delts. Full change table is in the task comment.
- Options put to him: A switch to StrengthLog; B (rec) A + he can edit any exercise's muscles (override via `exercise`
  input with the built-in key); C keep. **Nothing changed or deployed.** Deploy only after the orchestrator's OK.

## v16.3 (deployed 21:50, version 20fb9c86): footer `v16.3 · build 2026-11-20 21:50`, sw `hd-v16.3`
Steven picked **B** (21:32, comment 6j3vfghWmVCCf9Q8). Named v16.3, not v15.3, because v16.2 (r66 nav work) was live and
the stamp must not go backwards. Built on top of r66's main.
- `EXERCISES` now follow StrengthLog (primary → main, secondary → ½; lower back, adductors, rotator cuff dropped;
  obliques → abs). Each has `src` (StrengthLog slug); split squat `src: null` = Ember's own, unverified.
- `#exercises`: each row taps to `#exercise/<key>` (new page `ExerciseEdit`): StrengthLog's list with a link to the page,
  main / supporting chips, Save (an `exercise` input under the same key, `edited: true`), "Back to StrengthLog's" (saves
  null, so `exList` falls back to the built-in). Tags: StrengthLog / edited by you / yours / Ember's, not verified.
- His numbers (read-only): 17 Nov counted 10.6; quads 7, glutes 7, front delts 10 (capped: bench main 3.6 + ABC 7),
  triceps 5.3, hamstrings/traps/forearms/abs/side delts/calves 3.5, chest 3.6. 20 Nov C&P: glutes, front delts 10;
  hamstrings, traps, forearms, triceps, side delts, abs 5. 7 days: front delts 20, glutes 17, triceps 10.3, hamstrings
  8.5, traps 8.5, forearms 8.5, abs 8.5, side delts 8.5, quads 7, chest 3.6, calves 3.5; back, rear delts, biceps 0.
- Strain unchanged (170 / 63 units): strain doesn't use the muscle mapping (novelty needs 3 earlier sessions).
- Tests: muscle.mjs 25; all suites pass. shots163.cjs at 412/800/1280: clean, no writes.

## v16.4 (deployed 22:08, version 6a6166ff): footer `v16.4 · build 2026-11-20 22:08`, sw `hd-v16.4`. Task "Ai bug" 6j3vjHr8cJX9Cvp8
Steven 21:47: evening take said "…it came after a rough night"; asked in chat "What do you mean rough night"; the chat
replied "I didn't say it was a rough night".
- **Cause 1 (the take):** non-morning facts (`hisData`) had `yesterday: dayFacts(y)`, which carries the night that ended
  on yesterday's morning (19 Nov: readiness 14, HRV 41, awake 43 min, Garmin "NEGATIVE_DISCONTINUOUS"). The model read it
  as last night. Last night was 7h 08m, awake 10 min, score 92, readiness 68. The 21:35 day take had the same slip
  ("last night's broken sleep").
- **Fix 1:** `yDay()` strips sleep fields from `yesterday` on day/evening/workout (note: "yesterday's daytime only");
  morning keeps them as `yesterday.nightBeforeLast` with "NOT last night". New `nightWord()` gives last night a code
  verdict (rough / good / ordinary) with its numbers (sleep vs his 30-day usual −45 min, awake ≥ max(30, 1.8× usual),
  Garmin score < 60 / ≥ 85) as `thisMorning.lastNight` / `today.lastNight`. COMMON prompt: describe a night only as that
  verdict says, with its number; never use "yesterday" numbers for last night.
- **Cause 2 (the chat):** `chatCoach` never saw the takes, so it denied them. **Fix 2:** `takesToday(env, date)` (latest
  take per surface today: morning from meta coach_am, day/evening/workout from ai_cache: brief, push, move) goes into the
  chat system prompt as TOLD TODAY, with the rule: never deny it; quote it; if it was wrong, say so and correct it.
- Tests: new `aibug.mjs` (5); all suites pass. No AI calls by me (no key); nothing written to his D1.

## 23:29 questions (answered 23:40, comment 6j3wH2H7jhM9h5J8; v4 → Needs me, C_Decision). No code change.
1. **Chest 3.6:** bench 4×10 (17 Nov) has no effort tap (old log, rir null) → DEFAULT_EFF 7 → credit 0.9 → 3.6. Proposed fix
   in every option: no tap = full credit (effCredit(10)), and the session page says "no effort tap".
2. **KB counting** (front delts 20 = 17 Nov bench 4 + 7 ABC presses as 7 sets → 10 cap; 20 Nov 17×4 C&P 15.3 → 10 cap).
   Research (subagent, PubMed abstracts read): Baz-Valle 2021 PMID 30063555 (set counting valid for 6–20+ reps); Robinson
   2024 PMID 38970765 (proximity to failure); Schoenfeld 2014 PMID 24714538 (3RM sets need more sets); Lasevicius 2018
   PMID 29564973 and Carvalho 2022 PMID 35015560 (tonnage not better); Schoenfeld 2019 PMID 30558493 and Pelland 2026
   PMID 41343037 (frequency negligible when volume-equated). Options: **A (rec) rep pooling** (sets ≥ 6 reps count as now;
   sets ≤ 5 reps pool reps per muscle per session, 6 reps = 1 set, × effort credit; heuristic, labelled estimate); B tiers
   (5+ = 1, 3–4 = ½, 1–2 = ¼); C keep. Under A this week ≈ front delts 15, quads 3.5, glutes 16. Complex under A: a
   muscle's reps per round = reps of the parts where it has its best role (glutes ABC = 2 + 3 = 5 a round).
3. **KB source:** StrengthLog stays the base. Jefit lists KB clean = back + biceps + shoulders (fetched); Lyons 2017 PMID
   28394829 measured biceps/delts in the clean (no difference vs swing/snatch). KB press EMG (PMIDs 36560129, 38432822,
   41944385) and swing EMG (McGill 21997449, Zebis 22736206) agree with StrengthLog. Options: **A (rec)** StrengthLog +
   labelled KB adjustment: clean (and the clean in C&P) adds back ½ and biceps ½; B as is (he edits); C Jefit for KB.
   Cost: one short round (v16.5), $0 running. Deploy only with the orchestrator's OK.
