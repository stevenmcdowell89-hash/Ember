# Measuring hypertrophy volume per muscle: alternatives to RP's landmarks

Research note, 21 Nov 2026. Question from Steven: "research if there are alternative ways to measure hypertrophy by muscle
group. The RP model is just the one I was familiar with; if there's a better one, suggest it." His use is guidance ("some
indication of what's being hit"), not precise measurement.

**What Ember does today** (v15, `public/lift.js`): it counts hard sets per muscle over the last 7 days, 1 for a main muscle and
0.5 for a supporting one, credited by muscle effort, with sets of 5 reps or fewer pooled (every 6 reps = 1 set). It grades
each of 14 muscles against per-muscle RP numbers (MV / MEV / MAV / MRV), e.g. chest MAV 6–16, hamstrings MAV 2–8, side delts
MAV 8–24, front delts MAV 4–8.

**Short answer:** no method *measures* hypertrophy from a training log. Every option estimates the stimulus. The strongest
evidence available is for exactly the unit Ember already counts: **weekly fractional hard sets per muscle**. The weak link is
the grading scale. RP's per-muscle numbers come from coaching experience, not tests, and they assume direct-set counting.
A single scale taken from the 2026 Pelland meta-regression fits Ember's counting method better.

---

## 1. RP volume landmarks (MV / MEV / MAV / MRV)

**What it is.** Mike Israetel and James Hoffmann (Renaissance Periodization) define four points per muscle: maintenance
volume (MV, ~6 sets/week in RP's generic guidance), minimum effective volume (MEV, where growth starts), maximum adaptive
volume (MAV, the productive range) and maximum recoverable volume (MRV, the ceiling). Programs start a block near MEV, add
sets each week toward MRV using soreness and performance scores, then deload. RP publishes starting values per muscle, e.g.
chest MV 2–4, MEV 4–6, MAV 6–16, MRV 16–24.

**Evidence.** The idea (more volume helps, up to what you can recover from) agrees with the dose-response research. The
**per-muscle numbers were never tested**. RP itself calls them starting points to adjust from your own feedback. Its own
article says MEV is "likely around the volume at which you get some pump, some soreness, and some perception of decent
effort", which is a coaching heuristic, not a measured threshold. No study has shown different landmarks for, say,
hamstrings vs. side delts. Most trials measure quads, biceps, triceps or chest.

**Criticism.** MRV has no agreed operational test. The landmarks are meant to be individual and change through a block, so
a fixed table read as a pass/fail grade overstates what they are. RP also assumes **direct** set counting: low front-delt
and triceps numbers exist because pressing is assumed to cover them. Ember counts pressing at 0.5 for front delts and
triceps, so applying RP's direct-set table to fractional totals can double-count. A kettlebell/complex-heavy lifter is
especially likely to show "High" or "Over MRV" on front delts, traps and forearms as an artefact of this.

**For Ember:** familiar vocabulary and per-muscle nuance, but the nuance is not evidence-based, and it mismatches the
counting method.

## 2. Evidence-based weekly hard-set ranges (meta-analyses)

### Schoenfeld, Ogborn & Krieger 2017 (J Sports Sci 35:1073–82)
Meta-regression, 15 studies, 34 treatment groups. Each extra weekly set was associated with +0.37% muscle size gain
(ES +0.023, p = 0.002). By category: <5 sets/week = 5.4% gain, 5–9 = 6.6%, 10+ = 9.8% (trend, p = 0.074). This is the
source of "at least 10 sets per muscle per week". **Caveat:** after removing one study (Radaelli 2014), 5–9 sets (7.2%) and
10+ sets (8.6%) were nearly identical. The ≥10 threshold is softer than it is often quoted.

### Baz-Valle et al. 2022 (J Hum Kinet 81:199–210)
Systematic review/meta-analysis in **young, resistance-trained men**. Compared low (<12), moderate (12–20) and high (>20)
weekly sets. Moderate vs. high showed no significant difference for quads (p = 0.19) or biceps (p = 0.59); high beat
moderate for triceps (p = 0.01). Proposed **12–20 sets/week per muscle** as a reasonable standard for trained men. Its
narrow population and muscle-by-muscle inconsistency make this a reference range, not an optimum.

### Pelland, Remmert, Robinson, Hinson & Zourdos (preprint 2024; Sports Medicine 2026, 56(2):481–505)
Bayesian multilevel meta-regressions, **67 studies, 2,058 participants**, site-specific direct hypertrophy measures,
adjusted for duration and training status. Findings:
- Volume vs. hypertrophy: 100% posterior probability of a positive slope. **Diminishing returns, with no clear plateau** in
  the range studied.
- "Efficiency tiers": the number of **fractional** weekly sets at which the estimate passes each step of the smallest
  detectable effect:

  | Tier | Fractional sets/week | Extra sets needed for the next detectable step |
  |---|---|---|
  | Minimum effective dose | 4 | (first detectable hypertrophy) |
  | Higher efficiency | 5–10 | ~6 |
  | Intermediate efficiency | 11–18 | ~8.5 |
  | Lower efficiency | 19–29 | ~10.75 |
  | Lowest efficiency | 30–42 | ~12.5 |
  | Unclear | 43+ | not enough data; possibly less growth |

- Most studied volumes average about 8 sets/muscle/week, so the upper tiers are extrapolated from sparse data.
- Strength flattens much sooner than size.
- Participants were mostly young, and most were men.

This is the best current evidence and the only one whose numbers are **in the same unit Ember counts**.

### Remmert et al. 2025 (SportRxiv preprint, same group, same 67 studies)
Per-session volume: hypertrophy gains diminish past **~11 fractional sets per muscle per session** (the "point of
undetectable outcome superiority"). Beyond that, gains continue but are smaller and more uncertain. Strength flattens at
~2 direct sets per session. It is a preprint and less relevant to a 7-day view, but it could support a "lots of sets in one
session" note.

### Common practice
"10–20 hard sets per muscle per week" is the consensus phrase used by Hevy, Dr Muscle and most evidence-based writers. The
Frontiers 2022 umbrella review says "at least 10 weekly sets per muscle group". It is a population starting point drawn from
the papers above, with a big individual spread.

## 3. Fractional set counting (direct 1 / indirect 0.5)

Pelland et al. compared three ways to count indirect (synergist) sets: "total" (1), "fractional" (0.5) and "direct" (0).
Example: 5 sets of curls plus 5 of rows gives biceps 10 / 7.5 / 5. For hypertrophy, fractional beat total (2·lnBF = 9.48,
"strong") and beat direct (10.29, "very strong"). Remmert 2025 found the same for per-session volume. **Ember already does
this**, so its counting is on the best-supported method. The 0.5 weight is a convention the data favoured over 0 or 1, not a
measured value. The true synergist contribution surely varies by exercise.

## 4. Effective / stimulating reps (Beardsley)

**What it is.** Only the last ~5 reps before failure (full motor-unit recruitment, slow bar speed) count as "stimulating".
Under this idea a set to 3 RIR has 2 effective reps, and very heavy sets (≥85% 1RM) count every rep.

**Evidence.** It is a mechanistic hypothesis with no direct trial validating the count. Greg Nuckols (Stronger by Science)
reviewed set-matched proximity-to-failure studies. Trained lifters on multi-joint lifts grew about the same further from
failure (9.5% vs. 8.3%), which the model doesn't predict. Robinson et al. 2024 (meta-regressions, ~55 studies) found
hypertrophy improves modestly as sets end closer to failure, but the relationship is graded and uncertain (RIR was
estimated from descriptions). Refalo 2023 found only a trivial edge for failure (ES ~0.19).

**For Ember:** Ember's effort-credited sets and the ≤5-rep pooling already capture the useful part (a set must be hard to
count). A full effective-reps count would add false precision, especially for complexes and timed kettlebell blocks where
reps-to-failure are guessed.

## 5. Stimulus-to-fatigue ratio (RP)

**What it is.** Stimulus (tension felt, pump, local soreness/"disruption") divided by fatigue (joint strain, systemic
tiredness, effect on later lifts). It is used to choose exercises.

**Measurable?** Not in any validated way. Israetel himself says it is individual and there is "no gold standard: you just
have to try it". The proxies (pump, soreness) are weak hypertrophy markers. It's a useful coaching lens for picking
exercises, but **not a metric an app can compute from a log**. At most Ember could ask a subjective pump/soreness question,
which RP's app does.

## 6. Frequency

- Schoenfeld, Ogborn & Krieger 2016 (Sports Med 46:1689–97): training a muscle 2× vs. 1× per week favoured 2× (ES 0.49 vs.
  0.30), mostly in untrained people and often not volume-matched.
- Schoenfeld, Grgic & Krieger 2019 (J Sports Sci 37:1286–95): 25 studies. **When weekly volume is equated, frequency
  made no significant difference** (volume-equated ES diff 0.07, CI −0.02 to 0.17).
- Pelland 2026: frequency's effect on hypertrophy was "compatible with negligible effects" (91% probability of a positive
  slope, β 0.32%, CrI −0.14% to 0.82%). For strength it was clearly positive.

**For Ember:** frequency is a delivery choice, not a hypertrophy grade. At most it's a secondary note ("hit 1× this week").
Remmert's per-session ceiling is the main reason to spread sets.

## 7. Volume-load (sets × reps × load) / tonnage

Total kg moved per muscle. Trials show similar hypertrophy across a wide load range (~30–85% 1RM) when sets are matched and
taken near failure. A 30-rep light set and an 8-rep heavy set give similar growth but very different tonnage. Baz-Valle,
Fontes-Villalba & Santos-Concejero 2021 (J Strength Cond Res 35:870–8) concluded that **set count is the more reliable
hypertrophy volume measure**, for sets of ~6–20 reps taken to ~≤3 RIR. Tonnage is fine for tracking progress *within* one
exercise over time. It is a poor stimulus measure across exercises, and kettlebell work makes it worse: fixed bell sizes,
swings and complexes make kg×reps mostly a function of rep count and bell choice.

## 8. How other apps show it

| App | Per-muscle display | Target used |
|---|---|---|
| **Fitbod** | Body heat map with a 0–100% "recovery" per muscle, estimated from logged sets, reps and weight. Muscles count as fully recovered after ~6–7 days. The workout generator favours fresh muscles. | No weekly set target. Recovery % is a proprietary fatigue model (not validated), used to pick the next workout. |
| **Hevy** | "Sets per muscle group" weekly/monthly chart, a last-7-days body graph, muscle distribution chart. Exercises have primary + secondary muscles; its guide suggests counting secondary as 0.5. | Its content cites "10–20 weekly sets per muscle". The app itself shows counts without grading them. |
| **Alpha Progression** | "Sets per muscle" chart (Pro), periodised volume in its plans, per-set targets. | Volume set by plan/periodisation. Focus is the next-set performance target. |
| **RP Hypertrophy app** | Mesocycles that start near MEV and add or remove sets per muscle each week from post-session feedback (soreness, pump, workload tolerated, performance). | RP landmarks, individualised by feedback. The landmarks drive *programming*, not a static grade. |
| **Strong** | Logging, muscle heat map, volume totals, PRs, charts. | No per-muscle set targets. |
| **JuggernautAI** | Powerlifting-first. Daily readiness and RPE autoregulation, "volume profiling" from recovery feedback. | Individualised, proprietary. Not a per-muscle weekly grade. |
| **Dr Muscle** | Auto-programmed progressive overload. Its content: 4–10 sets/week "effective for most beginners", 10–20 "optimal for most people". | Evidence-style single range. |

**Pattern:** apps that **show** per-muscle volume (Hevy, Alpha, Strong) mostly show raw counts, or grade them against one
generic 10–20 range. Only RP's own app uses per-muscle landmarks, and it uses them as moving, feedback-adjusted targets, not
a fixed grade. Fitbod's recovery % is a different question (is it fresh?), not "is it enough?".

---

## Options for Ember

All three keep the counting Ember already does (fractional, effort-credited, last 7 days). They change only the scale a
muscle's total is graded against.

### A. Keep the RP per-muscle landmarks (status quo)
- **Display:** unchanged. 14 different scales, five zones (Under MEV / Building / In MAV / High / Over MRV).
- **For:** familiar terms, and it reflects RP's view that muscles differ (e.g. side delts tolerate more than hamstrings).
- **Against:** the numbers are coaching estimates, and they are scaled for direct sets while Ember counts fractional. That
  inflates "High/Over MRV" for front delts, triceps, traps and forearms in a press- and kettlebell-heavy week. Hamstrings
  MAV 2–8 also sits well under what the meta-analyses find productive. The precise-looking per-muscle bands overstate the
  evidence.

### B. One evidence-based scale for every muscle (from Pelland 2026, matching its fractional unit)
- **Bands (fractional hard sets in 7 days):**
  - **under 4: little or none** (below the minimum effective dose; roughly maintenance)
  - **4–10: growing** (the most growth per set)
  - **10–20: productive** (the shaded "good" band; agrees with Schoenfeld ≥10, Baz-Valle 12–20 and the 10–20 consensus)
  - **20–30: diminishing returns** (more growth is still possible but costs much more per extra step; watch recovery)
  - **over 30: very high** (sparse data; possibly no extra benefit)
- **Display:** the same bar/tile layout and one shaded band (10–20) on every muscle, so tiles compare directly. Zone names
  change from MEV/MAV/MRV to plain words. The ⓘ explains the source. The caption changes from "RP's productive range (MAV)"
  to "10–20 sets: the range most studies find productive".
- **For:** the numbers come from the largest, newest analysis, in the same counting unit. It is simpler and honest about
  what's known. No "Over MRV" alarm based on untested numbers.
- **Against:** it loses per-muscle nuance. Small muscles that get lots of indirect work (front delts, forearms, traps)
  will often read "productive" or higher, which is probably true for a complex-heavy lifter. The bands still come from
  young, mostly male trial groups and mainly from quads, biceps, triceps and chest.

### C. Hybrid: the evidence scale as the grade, plus RP's per-muscle numbers as a secondary note
- **Display:** as in B (one 10–20 band, plain-word zones) on tiles and charts. On each muscle's own page, a line in the ⓘ
  notes RP's coaching range for that muscle (e.g. "RP suggests 8–24 for side delts"), with no second band on the chart
  (keeping "one reference per chart").
- **For:** honest grading, and RP's knowledge is still visible for anyone who wants it.
- **Against:** two systems to explain. A muscle where they disagree (e.g. hamstrings at 9 sets reads "growing" while RP calls
  it above MAV) could confuse more than it helps.

### Recommendation: **B**
For "some indication of what's being hit", one scale that is evidence-based and in the same unit Ember counts is more
honest and easier to read than 14 coaching-estimate scales built for a different counting method. It also removes the main
false signal Ember shows today (fractional pressing and kettlebell work flagged "High"/"Over MRV" on small muscles). C adds
complexity for little gain. RP's numbers could still go in the ⓘ text as one sentence of background without making it a
second system. The change is small: swap the per-muscle `mev/mav/mrv` table for one shared set of bands, rename the five
zones, and rewrite the captions and ⓘ text. The counting, history and charts stay the same, so past weeks re-grade
automatically.

**Evidence quality, plainly:** set-count dose-response is the best-supported way to estimate hypertrophy stimulus from a
log. The exact band edges are still population averages with wide individual spread, mostly from young trained men and a
few muscles. Effective reps and stimulus-to-fatigue ratio are coaching heuristics, not validated metrics. Tonnage is not
suited to cross-exercise hypertrophy comparison.

---

## Sources

- Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC. The resistance training dose response: meta-regressions
  exploring the effects of weekly volume and frequency on muscle hypertrophy and strength gain. Sports Med 2026;56(2):481–505.
  PubMed: https://pubmed.ncbi.nlm.nih.gov/41343037 · Preprint (SportRxiv, 2024): https://sportrxiv.org/index.php/server/preprint/view/460 ·
  Full text (efficiency tiers table): https://www.fisiologiadelejercicio.com/wp-content/uploads/2025/12/The-Resistance-Training-Dose-Response.pdf
- Remmert JF, Pelland JC, Robinson ZP, Hinson SR, Zourdos MC. Is there too much of a good thing? Meta-regressions of the effect
  of per-session volume on hypertrophy and strength. SportRxiv 2025: https://sportrxiv.org/index.php/server/preprint/view/537
- Schoenfeld BJ, Ogborn D, Krieger JW. Dose-response relationship between weekly resistance training volume and increases in
  muscle mass. J Sports Sci 2017;35(11):1073–82. https://pubmed.ncbi.nlm.nih.gov/27433992 · Full text:
  https://www.ageingmuscle.be/sites/bams/files/publications/Dose%20response%20relationship%20between%20weekly%20resistance%20training%20volume%20and%20increases.pdf
- Baz-Valle E, Balsalobre-Fernández C, Alix-Fages C, Santos-Concejero J. A systematic review of the effects of different
  resistance training volumes on muscle hypertrophy. J Hum Kinet 2022;81:199–210. doi:10.2478/hukin-2022-0017 (summary:
  https://nutrient-metrics.com/en/hypertrophy/training-volume-for-hypertrophy)
- Baz-Valle E, Fontes-Villalba M, Santos-Concejero J. Total number of sets as a training volume quantification method for
  muscle hypertrophy: a systematic review. J Strength Cond Res 2021;35(3):870–8. (summary:
  https://www.spcperformancelab.com.au/strength-training-advice/methods-of-quantifying-training-volume-for-muscle-hypertrophy)
- Schoenfeld BJ, Ogborn D, Krieger JW. Effects of resistance training frequency on measures of muscle hypertrophy. Sports Med
  2016;46(11):1689–97; Schoenfeld BJ, Grgic J, Krieger J. How many times per week should a muscle be trained to maximize
  muscle hypertrophy? J Sports Sci 2019;37(11):1286–95. Summary: https://kaizer.app/en/blogs/training-frequency-and-hypertrophy ·
  https://www.medrxiv.org/content/10.64898/2026.10.07.26365015v3.full-text
- Robinson ZP et al. Exploring the dose-response relationship between estimated resistance training proximity to failure,
  strength gain, and muscle hypertrophy. Sports Med 2024. https://sportrxiv.org/index.php/server/preprint/view/295
- Nuckols G. The evidence is lacking for "effective reps". Stronger by Science: https://www.strongerbyscience.com/effective-reps
- Frontiers umbrella review (2022), resistance training variables for hypertrophy:
  https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2022.949021/full
- RP Strength: Training volume landmarks for muscle growth: https://rpstrength.com/blogs/articles/training-volume-landmarks-muscle-growth ·
  Chest guide (landmark table): https://rpstrength.com/blogs/articles/chest-hypertrophy-training-tips ·
  Progressing for hypertrophy (MEV heuristic): https://rpstrength.com/blogs/articles/progressing-for-hypertrophy ·
  RP Hypertrophy app: https://rpstrength.com/pages/hypertrophy-app
- Stimulus-to-fatigue ratio (Israetel, "no gold standard"): https://www.youtube.com/watch?v=i69D6PW785s ·
  https://mirafit.co.uk/blog/what-is-the-stimulus-to-fatigue-ratio
- Fitbod muscle recovery: https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery
- Hevy sets per muscle: https://www.hevyapp.com/features/sets-per-muscle-group-per-week · https://www.hevyapp.com/how-many-sets
- Alpha Progression guide: https://alphaprogression.com/en/blog/alpha-progression-guide · vs RP:
  https://alphaprogression.com/en/blog/alpha-progression-vs-rp-hypertrophy · vs JuggernautAI:
  https://alphaprogression.com/en/blog/alpha-progression-vs-juggernautai
- Strong: https://www.strong.app · JuggernautAI: https://www.juggernautai.app
- Dr Muscle: https://dr-muscle.com/optimal-sets-for-hypertrophy-the-minimum-weekly-requirement
- Practitioner summary of Pelland 2026: https://www.rootstrengthseattle.com/blog/training-volume-dose-response
