# Ember: round 62 handover (v4.0 consolidated spec, planning only)

Worker session_01Rng7AJhyByf36K47zkEmSa (Opus 5.5), 20 Nov 2026 ~16:13–16:30 UTC. **Nothing built, deployed or written
to D1.** Spec page: https://claude.ai/artifact/64fJWABtL15ka3673GTJG7 (source `docs/handovers/v4-plan.html`).
Task 6j39RrMm8qXvhQ5g ("Version 4.0 - Additional features") → Needs me, C_Decision.

Steven 20 Nov 16:08: "Ok, v4.0 - everything planned and ready? Anything else we need? Give me a rundown of the plan and
what we're building. Any gaps etc". He completed the muscle-map subtask 6j3cQCmh7jgqWxWg with no comment at 16:08 (on
C_Review), so the revised proposal of 19 Nov 20:06 is accepted.

## His rules so far (binding)
- **Plans (19 Nov 13:08, 13:53):**
  - a plan = specific pieces from a grouped dropdown, each with a value, each measured separately; met when all are met;
  - the AI drafts plans through the same config, stored as structure, never as a memory or prompt;
  - one plan at a time, and a replacement is an explicit confirm;
  - guidance only (no alarms);
  - everything is measured from Ember data, with the journal the only manual entry;
  - the coach and pushes acknowledge a plan only when relevant: credit progress, never a miss at bedtime, "don't over
    serve it";
  - his examples are shapes, not the list; the "Garmin limits" are not design constraints.
- **Plans add the journal behaviours they rely on** to My journal by default (19 Nov 21:08). Weekly, flagged in the
  Sunday review (17 Nov).
- **Longevity suggests plans** from its targets (17 Nov).
- **Muscle map (accepted 20 Nov 16:08):**
  - weekly sets per muscle, main 1 / supporting ½, credited by muscle effort (8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, ≤4 = 0.5),
    against MEV/MAV/MRV guideline ranges;
  - kettlebell density blocks count the sets done, with one effort per block (last 5 min), capped at ~10 counted sets per
    muscle per session;
  - recovery in 3 states (fresh / recovering / still loaded) over fixed windows (~48 h small, 72 h large, longer near
    failure), soreness can override it, no percentages;
  - only Ember-logged sets count, and the exercise→muscle mapping is part of each exercise;
  - the muscle-effort 1–10 scale replaces the reps-left picker;
  - no feed into strain; the live KB undercount is fixed with the same set rule in v4.0.
- **HRV-guided check** moved to v4.0: a daily keep-or-swap on the plan's hard days.
- **Ruled out 18 Nov:** progressive-overload hints and the heavy-lift readiness gate ("running a routine").
- **v3 rule (19 Nov 20:04):** nothing depends on AI; AI only enriches and fails soft.

## Checked against the code (v13.6)
- **No weekly "plan hooks" were built in v3.** The only plan the coach sees is tonight's `bedplan`
  (`src/coach.js:182`, `src/push.js`). Plan awareness in the coach and pushes is new v4 work (round 2).
- **Exists:**
  - `coachLoop` with 4 surfaces plus `chatCoach`, `run_check` (`public/story.js`) and the library (`src/library.js`);
  - the weekly review Sun–Sat (`weekEndIdx`), `levers()` (HS-4), `d.hrvBand`, planner B, journal and `jconf`, illness
    mode (`target.paused`), the $20 cap, and Opus wired for reports.
- **Lifting today (`public/lift.js`):**
  - 9 muscle groups, primary only, 30 starter exercises;
  - `RIR` picker (0.15 for 6+), KB counted by load ÷ ref × RIR share (`itemHard`);
  - sets keyed by Garmin activity id (so no log without a watch session);
  - a single soreness check-in.
- `modelFor()` on the Worker builds with `{ rpe: {}, checkin: {} }`. Round 2 must make sure the server sees logged sets /
  RPE when it measures lifting pieces for pushes.

## The spec (full detail on the page)
- **Plans:** a piece catalogue in groups (Sleep, Sleep shift, Training, Lifting, Movement, Journal, Event) with value
  ranges. Stored as an `input` row (no migration); old plans are kept and marked replaced. The measuring code is shared by
  the phone and the Worker. The plan page, piece pages (target = the one band), the Today card, the Sunday review section
  and the build screen with replace-confirm. `draft_plan` in the chat returns catalogue pieces only, validated by code,
  opened in the same screen. Quick starts (sleep / fitness / stronger / longevity / recover) are code-built, so it works
  with AI off.
- **Longevity:** "Make this my plan" under the biggest lever; the lever line shows plan progress; outcomes (VO₂ max, RHR,
  Longevity age) are aims, not pieces.
- **HRV check:** only when the plan has a hard piece; below the band and the week still fits → one line in the morning
  brief ("easy today, Thu/Fri still gets it done"); for lifting only "as planned" / "lighter today"; 2+ low mornings →
  suggest easing (through confirm). It counts as the day's plan mention.
- **Muscle map:** RP's 14 muscles with approximate MV/MEV/MAV/MRV (from memory; **the build round must check every
  figure against RP's current guides**). Then main and supporting muscles per exercise, the effort picker, the KB timed
  block, the new counting and the KB fix (his KB-day strain history goes up), the map, a page per muscle, a soreness tap.

## Choices put to him (C_Decision; complete with no comment = the recommendations)
1. Muscle map views: **A one combined page** (map coloured by recovery + weekly sets on guideline scales below) / B toggle
   (changes principle 1) / C two pages.
2. Muscles: **A RP's 14** / B 16 (+ lower back, adductors, no range) / C keep 9.
3. Outcome pieces: **A no, outcomes are aims** / B allow / C slow outcomes only as end goals.
4. Extras in v4: **A none beyond the agreed four + "weeks met"** / B + form chart / C + padel insights, weigh-in reminder.
5. Build order: **A plans (R1–2) then muscle map (R3–4)** / B muscle map first / C KB fix + effort picker first.

## Defaults (go ahead unless he says)
- **Weeks:** Sun–Sat. Daily pieces are judged per night, weekly pieces at the end of Saturday.
- **Part weeks:** a start mid-week scales targets to the days left. A replacement closes the old week as "replaced", never
  "missed".
- **Plan length:** weekly plans run until changed. Shift and event plans end on their date.
- **Pieces and safety:** up to 6 pieces, with a warning for more than one new habit. The safety rules warn and never block.
- **Plan mentions:** credit, a decision now, or at risk but fixable before 18:00. Never a miss at bedtime, at most one a
  day, none in illness mode, no new push type.
- **Illness/travel mode** pauses the plan and scales the week.
- **Journal:** a journal piece's behaviour stays tracked after the plan ends.
- **Old logs:** reps-left maps to effort (0–1→9–10, 2–3→7–8, 4–5→5–6, 6+→≤4).
- **KB timed block:** "sets done" pre-filled. Manual lift logs without a watch session count for the map, not for strain.
- **Recovery windows:** 48 h small / 72 h large muscles, +24 h after effort 9–10 or more than 8 counted sets. "Still
  loaded" is the first half of the window.
- **Starter exercises:** their main and supporting muscles go to him as a C_Review in round 3.

## Build order (if A)
- **R1 v14.0:** plan engine, no AI (large).
- **R2 v14.1:** AI drafting, coach and push plan facts, Longevity "Make this my plan", the HRV check (medium).
- **R3 v14.2:** muscle data, effort picker, KB blocks, KB fix (medium).
- **R4 v14.3:** the map and muscle pages (medium).

## Cost
- **Running:** ≈ $1–1.50 a month extra AI, within the $20 cap:
  - Opus drafts ≈ $0.20 each × 3–5 a month;
  - plan facts in Sonnet calls ≈ $0.25 a month;
  - the Sunday paragraph ≈ +$0.05.
  - No Cloudflare change (`input` rows; Workers Paid already on).
- **This round:** one Opus session of ~15 min, no subagents, no API calls. `get_session` doesn't expose a usage dollar
  figure for this session, so none is quoted.

## Follow-up (16:44 → ~16:50): choices explained
- **Steven 16:44 (comment 6j3r7g9JQ8JHCJ48, not completed):** "Every choice here needs explained better, there's not
  enough context". The orchestrator relayed it as fix work on the explanation.
- **Recommendations unchanged** (A on all five). Writing them out didn't change my mind.
- **Page rebuilt (same URL):** the five choices now come first, each with its own section:
  - what it is in plain words;
  - phone mock-ups of A / B / C;
  - a gives / costs table;
  - why A, and when to pick B or C.
- **Spec, defaults and costs** follow as sections 6–8.
- **The muscle examples use his only logged session** (17 Nov 13:23: bench 4×10 @ 42.5, double 24 kg KB clean 7×2,
  press 7×1, front squat 7×3). The `input` kind `sets` was read-only from D1; nothing was written.
  - **Today's rules** (`sessionLift`, no maxes): 25 sets → 7.2 hard sets (KB press 7 sets ≈ 0.9). This is the concrete
    undercount.
  - **Proposed 14-muscle counting:** front delts 9, triceps 9, glutes 10 (capped), hams 7, quads 7, traps 7, chest 4,
    back/side delts/forearms/abs 3.5, rear delts/biceps/calves 0. The mapping is my proposal; it's reviewed in round 3.
  - **Recovery mock** at 09:00 on 20 Nov (≈ 68 h after the session).
- **Reply comment 6j3r8W248wxGChmg:** each choice in 3–5 lines plus the link, "complete with no comment = A on all five".
  Task kept in Needs me with C_Decision.
