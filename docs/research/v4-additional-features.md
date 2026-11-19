# Ember v4.0 "Additional features": research (no build)

> **Requirement added 19 Nov 2026 (Steven, 21:08):** when plans exist, each plan adds the journal behaviours it relies on
> to his active (tracked) journal by default if they aren't there already (`input` kind `jconf`, see v11.1 / HANDOVER-r47).

> **Update (19 Nov, r35):** the WHOOP-style coach, plans tied into the AI and the "self-contained APK" question are in
> [`v3-v4-ai-plans.md`](v3-v4-ai-plans.md). Where they differ, that file wins.

Todoist task `6j39RrMm8qXvhQ5g`, worker session_01Rng7AKEUjraeSkzkNQnWH7, 17 Nov 2026. Steven (22:39, 23:12): a weekly
**plan** (pick targets, or pick a goal like "improve sleep" / "improve fitness" and get a suggested plan), weekly and
flagged on the weekly check-in; Longevity should suggest plans from its targets; plus other feature ideas from fitness
apps and our own. **Research only; nothing is built until he says.** Figures are his real data (read-only, 17 Nov).

## 1. Weekly plans

### What WHOOP does (public information)
- **Weekly Plan** (launched Dec 2023, extended since): pick a preset (Sleep Deeper, Boost Fitness, Feel Better) or a
  custom plan; goals cover sleep, strain, behaviours (journal items), and later steps and strength activity time.
- Targets are set from your own baseline, tracked through the week, and summed up at the end of the week in a
  performance summary; you set or change the plan at the start of each week. WHOOP Coach (AI) can build a custom plan.
- Sources: whoop.com/thelocker "set and reach your goals with weekly plan", "new weekly performance assessment",
  "everything WHOOP launched in 2025".

### Ember design
- **A plan = up to 4 weekly targets**, Sunday–Saturday (same week as the weekly review and Longevity).
- **Target types** (all measured from data Ember already has):

| Target | Measured from | Unit |
|---|---|---|
| Exercise minutes | Garmin sessions (all types) | min / week |
| Sessions | Garmin sessions, optionally by type (lift, padel, run) | count / week |
| Zone 4–5 time | session HR zones | min / week |
| Lifting hard sets | v2 logged sets (per muscle group or total) | hard sets / week |
| Strain target days | days finishing in or above the target band | days / week |
| Sleep duration | average nightly sleep | h / night |
| Bedtime | nights in bed within ±20 min of the planner's suggestion | nights / week |
| Sleep regularity | SRI (week) | 0–100 |
| Steps | Garmin daily steps | average / day |
| Rest | Recover-band days kept under the band | days / week |

- **Two ways in:**
  1. **Pick your own:** choose up to 4 targets; Ember pre-fills each with a suggested number (below) that you can edit.
  2. **Pick a goal:** Improve sleep · Improve fitness · Get stronger · Longevity · Recover (a deload week). Ember
     proposes the 3–4 targets that matter most for that goal, with numbers.
- **How suggestions are set** (Heuristic, explained behind ⓘ with formula id `PLAN-1`):
  - baseline = median of your last 8 complete weeks;
  - goal = baseline + one step (≈ 10–15%, or one unit for counts), capped at the evidence target (e.g. 7 h sleep,
    10 min zone 4–5, 10 hard sets per muscle);
  - **guard-rails:** no step up if last week's load ratio was over 1.3 or the health monitor was red; a target hit two
    weeks running steps up, one missed twice steps down;
  - one new habit at a time: at most one target above baseline by more than a step.
- **Where it shows (one nav rule, ⓘ):**
  - **Today:** a "This week's plan" card under the strain target: e.g. "2 of 4 on track · Sessions 2/3 · Zone 4–5
    4/10 min · Sleep 6h 40m/6h 55m · Strain days 2/4". Tap opens `#plan`.
  - **`#plan`:** each target's progress against the week's expected pace (a pace marker like the strain target's
    "normal day by now"), what counts, and a tap on each target opens its metric page. ⓘ explains how the number was set.
  - **Sunday weekly review:** a Plan section: hit / missed per target, then **next week's suggested plan**
    (Keep · Step up · Edit) so setting the plan is one tap. Longevity's weekly score sits next to it.
  - Push (if v3 is built): Sunday "Your week: 3 of 4 targets hit; next week's plan is ready".

### Example plans from his numbers (12 complete weeks to 14 Nov)
His weekly medians: **133 min** recorded exercise, **2 sessions** (excluding walks), **0.5 lifts**, **1 padel**,
**6.2 min zone 4–5**, **6.5 h sleep**, **10,400 steps/day**, **3 days** in the strain band.
- **Improve fitness:** sessions **3** (from 2) · zone 4–5 **10 min** (from 6) · strain-band days **4** (from 3).
- **Improve sleep:** sleep **6 h 55 m** a night (from 6 h 30 m, i.e. about 25 min earlier to bed) · bedtime within
  ±20 min of the planner on **5 nights** · SRI **≥ 87** (hold; yours is 87–90, already good).
- **Get stronger:** lifts **2** a week (from 0.5) · **10 hard sets** a week for chest, back and legs (from the v2
  weekly page; starting point builds as you log) · rest: no more than 1 Build day back to back with a lift.
- **Recover week:** sessions **2**, no zone 4–5 target, Recover/Maintain days **5**, sleep **7 h**.

## 2. Longevity-led plans
Ember's Longevity already ranks levers (`HS-4`): the step per factor, what it's worth in years on its curve once it is
the 6-month average. His current levers (30-day basis):

| Lever | Now | Step | Worth |
|---|---|---|---|
| Zone 4–5 time | 6.1 min/wk | +10 min/wk | **−1.4 yr** |
| Strength time | 7.1 min/wk (30 d) | +20 min/wk | **−0.9 yr** |
| VO₂ max | 40.8 | +2 | **−0.8 yr** |
| Zone 1–3 time | 93 min/wk | +30 min/wk | −0.3 yr |
| Sleep duration | 6.7 h | +20 min/night | −0.2 yr |

Longevity age now: **38.1** (age 37); sleep regularity and steps already count in his favour.
- **"Longevity" goal plan:** zone 4–5 **16 min/wk** (one interval session, e.g. 4 × 4 min hard, or a hard padel
  match) · lifts **2/wk** (≈ 40+ min strength) · sleep **6 h 55 m**. In Ember's model that's about **−2 years** once
  it's your 6-month average (the levers are separate factors, so they roughly add).
- The Longevity page gets a "Make this my plan" button under the biggest lever, which fills the plan with that lever's
  target. The plan's progress feeds back to the lever ("2 of 4 weeks at +10 min").
- The VO₂ max lever is served by the same zone 4–5 target (Garmin updates VO₂ max from outdoor runs/rides with HR;
  padel and indoor sessions don't update it). Worth saying in the ⓘ.

## 3. Other features (ranked for him: strength + kettlebells + padel, longevity goals)
| # | Feature | Seen in | Why it suits him | Garmin data? | Effort |
|---|---|---|---|---|---|
| 1 | **Progressive overload hints** on the log screen ("4×10 @ 42.5, 2–3 left last time → try 45 kg") and lift PRs | Strong, Hevy, Fitbod, Bevel | Turns v2 logging into progress; strength is his 2nd longevity lever | Ember's own logs | Small |
| 2 | **Muscle readiness map** (per-muscle "fresh / loaded" from hard sets and days since) | Fitbod, Bevel | Pick the right lift on the day; pairs with KB density work | Ember's logs | Medium |
| 3 | **Week planner by readiness** (which days to go hard, from HRV trend + load) | Athlytic, Bevel, HRV4Training | Turns the plan into days; avoids stacking padel + heavy lift on a low day | Yes (HRV, RHR, sessions) | Medium |
| 4 | **Interval / VO₂ session builder** (4×4, 30/30s, KB EMOM) with zone targets and a completion check | Garmin Coach, Apple Fitness+, Polar | Directly hits his biggest lever (zone 4–5) | Yes (session zones) | Medium |
| 5 | **Fitness / fatigue / form chart** (CTL/ATL/TSB) and training blocks | TrainingPeaks, intervals.icu | We already compute acute/chronic load; "form" says when a hard week is safe | Yes | Small |
| 6 | **Protein and calories** against targets | MacroFactor, Cronometer, Garmin | Strength + body composition (lean mass is a Longevity factor) | Partly: Garmin returns nutrition goals (2,250 kcal, 219 g protein) but nothing logged; logging would be in Garmin/MyFitnessPal or Ember | Medium–large |
| 7 | **Behaviour tags / journal** (alcohol, late meal, caffeine, travel, ill) and their effect on recovery | WHOOP Journal, Oura tags, Welltory | Feeds the "what moves your recovery" cards, the strongest insight type | Ember input | Small–medium (also in v3 ideas) |
| 8 | **Padel insights**: match intensity trend, best/worst sessions, load by week, recovery after padel | Strava segments idea, Garmin | His most frequent sport; today it's just a session list | HR + duration only (no shot data) | Small |
| 9 | **Monthly / yearly report** (VO₂ max, RHR, Longevity, volume, PRs) | Strava Year in Sport, WHOOP | Long-term motivation; easy share | Yes | Small |
| 10 | **Consistency streaks / calendar** (plan weeks hit, lift weeks) | Apple Fitness rings, Strava | Light motivation; only if it stays out of the way | Yes | Small |
| 11 | **Body composition check-ins** (weigh-in reminder, trend, lean mass) | Withings, MacroFactor | Last scale reading is June; lean mass is a Longevity factor | Yes (Index scale) | Small |
| 12 | **Daytime stress / breathing** sessions | Welltory, Oura, Garmin | Lower value for him; Garmin's API has no stress timeline | Weak | Medium |

Not recommended: social/leaderboards (single user), calorie-burn goals (weak evidence, Garmin estimates), cycle
tracking (not relevant).

## 4. Suggested v4.0 plan
1. **Round 1: plan engine + pick your own targets.** `#plan` page, Today card, Sunday review section with next week's
   suggestion, stored in D1 `input` (kind `plan`, key = week start; no migration).
2. **Round 2: goal presets + Longevity plans.** Improve sleep / fitness / Get stronger / Longevity / Recover; "Make
   this my plan" on Longevity; step-up/step-down rules.
3. **Round 3: lifting progress.** Overload hints and PRs, muscle readiness map.
4. **Round 4: week planner + interval builder** (readiness-based hard days; VO₂ sessions with zone checks).
5. Later / optional: nutrition (needs a logging source), padel insights, monthly report, form chart.

**Decision (when you're ready):**
- **A (recommended):** rounds 1 → 4 in order: plans first, since they tie everything else together.
- **B:** lifting progress (round 3) first, while v2 logging is fresh, then plans.
- **C:** plans only (rounds 1–2), the rest later. If v3 AI is built first, the AI can write the weekly plan summary.
