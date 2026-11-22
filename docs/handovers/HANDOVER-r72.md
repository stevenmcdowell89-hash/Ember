# Ember: round 72 handover (research only: v6.0 "Lifestyle & Fitness" split proposal)

Worker session_01Rng7AHL2oGimDQFDCmPPMt (Opus 5.5), 22 Nov 2026. Task 6j4FJJpVV4fpvRw8. Steven 11:09: "Do not start this or
any of its subtasks until I give the ok." **No app code, deploy, Cloudflare or D1 change.** D1 was only read (SELECT counts
via `scripts/d1ro.mjs`). Proposal page (phone): https://claude.ai/artifact/1e79EALSUN57H9ZQaqN6DU

## 1. The split (proposed)
- **Today**: date row + coach chip, readiness, strain target/so far, last night + health monitor, today so far + today's
  sessions, tonight + tonight's journal, plan (today's pieces), HRV/RHR/steps/Body Battery tiles. Off Today: Last 7 days
  (→ Training), VO₂ max tile (→ Training › Fitness), Sleep regularity tile (→ Lifestyle › Sleep).
- **Training**: last 7 days, load ratio, weekly load by sport, Training week (new half of the weekly review), sessions, sport
  overviews, zones, strength hub (muscle map, log, routines, exercises, maxes), records, VO₂ max trend (`vo2` parent → training),
  strain/load metric pages.
- **Lifestyle**: Longevity hero (ring, ledger, factors, trend), focus + plan, Sleep section (today's Sleep tab: night,
  consistency, bedtime, debt, resp, sHR, sStress), Movement (steps, new exercise-minutes card, stairs), Heart & health (RHR/HRV
  long view, health monitor), Stress & recharge (stress, Body Battery), Body (weight, bf, muscle, Garmin fitness age
  cross-check), Habits (journal, my journal, patterns, mode), Lifestyle week.
- Rule for overlaps: one function per number; Today = today's value, tabs = its trend, same target (steps 8,000 everywhere;
  exercise minutes = Ember zone minutes, not Garmin intensity minutes).
- Principles: wording only (tab names in CLAUDE.md / About / README); PARENT map changes (night, consistency, bedtime, factor,
  hs, plan, journal, patterns → lifestyle; vo2 → training).
- Pushes: bedtime Back → Lifestyle; Sunday review splits; monthly becomes Training half + Lifestyle half.

## 2. Lifestyle ideas, ranked (data Ember already has)
1. Exercise minutes vs WHO 150–300 (zone minutes; sessions only). Strong. S. Build.
2. Weekend shift / social jet lag (sleep midpoints). Moderate. S. Build.
3. Stress & recharge (stress minutes, BB charge/events). Weak–moderate. S–M. Build, labelled Garmin's estimate.
4. Heart long view (RHR strong, HRV moderate; 12 months, a year ago). S. Build.
5. Body composition trend (only 30 weigh-ins, last 3 Jun 2026). S. If he weighs in.
6. Sitting time: not stored; needs one read-only Garmin probe of the daily summary. M.
7. Stairs (floors). Moderate. S. Later.
8. Garmin fitness-age components (stored since 16 Nov 2026). Proprietary. A line on the cross-check only.
9. A year ago lines (data from 1 Jan 2025). Fold into monthly.
Not recommended: HR recovery (needs clean stops; Training, runs later), naps, Life's Essential 8, SpO₂/skin temp (none from Garmin).

## Data limits found (D1, 22 Nov)
691 day rows from 2025-01-01; sleep/HRV 514 nights (gap Dec 2025–Feb 2026); intraday HR 145 days from 2026-07-01; sleep
alignment from 2026-02-15; SpO₂ 0; weigh-ins 30 (last 2026-06-03); journal 1 entry; acts 233 (running 124, strength 64,
soccer 16, padel 15, cycling 9). Garmin intensity minutes were 0 on 10 of the last 13 days.

## Options put to Steven (recommendation first)
1. Tab names: **A Today · Training · Lifestyle** / B Fitness / C Health.
2. Sleep: **A section of Lifestyle under Longevity** / B own tab (4 tabs) / C Lifestyle opens on Sleep.
3. Weekly: A one push two buttons / **B Training Sunday morning, Lifestyle Sunday evening** / C Lifestyle Monday.
4. First additions: **A ideas 1–4 + sitting probe** / B 1–2 / C all S ideas.
Build ≈ 3 rounds (tabs; updates; lifestyle additions), ~$30–60 Opus worker time. Running cost $0 (a second weekly AI summary
is a few pence a week inside the $20 cap).
