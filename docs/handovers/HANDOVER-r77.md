# Ember: round 77 handover (v18.6, Lifestyle hub plan row)

Worker session_01Rng7AJ1jkYEyha8z3mdWoo (Opus 5.5), 23 Nov 2026. Task 6j4FJJpVV4fpvRw8. Orchestrator session_01Rng7AFtSe9wPHrHQEpPTj9.
Steven 13:27 (comment 6j4VcG95rGf4j6c8): "This is confusing - if this is where I start a plan it shouldn't be muddled up with
'this weeks focus' which isn't a plan. If a plan is running it should show me what the plan is. If it's not it should just be
a button to create a plan. 'this weeks focus' isn't a thing".

## v18.6 · build 2026-11-23 13:55 (cache hd-v18.6)
- **Lifestyle hub, plan row** (`planHubRow()` in public/app.js): title "Weekly plan". Plan running: "N of M on track this
  week" (or "Paused · illness/travel mode" / "All N done · this week") with the piece names (`pieceDef(type).short`, as on
  Today's plan card); tap → `#plan` as before. No plan: the title and one **Create a plan** button (`#lh-newplan`, clears
  `planDraft`) → `#planedit`. The healthspan lever ("+20 min sleep a night", "worth N yrs") is no longer on the hub; `levers`
  is no longer computed in `LifeHub()`. It still lives on the Longevity page (Biggest lever) and in coach.js, which were not touched.
- **#plan with no plan:** button "Build your plan" → "Create a plan". The builder page's own title ("Build your plan") is unchanged.
- "This week's focus" appeared only in the hub row: not in ⓘ text, coach, push or README.
- **Left alone, flagged:** the Lifestyle week report's panel "One focus for this week" (`W.focus` from insights.js, INS-3,
  the Sunday review's one tip). It isn't the lever or the plan. The orchestrator said to leave it and ask Steven in the hand-back.
- Checks: all `scripts/test/*.mjs` pass. `shots180.cjs` life,plan at 412/800/1280 in sample mode with the seeded plan, and
  again with `seedSample` disabled in a scratch copy (no plan): no page errors, no sideways scroll, no writes. Nav: row →
  #plan; Create a plan → #planedit; Back → #life.
- Screenshots: https://claude.ai/artifact/FWFxpAFX2RTrpNy76KdS7u

## Weak points
- The piece list can run to two lines with 5–6 pieces on a phone; it wraps and isn't cut off.
- Without the lever, nothing on the hub points at the biggest longevity lever any more. You have to open Longevity to see it.
  That's deliberate: nothing replaced it.
