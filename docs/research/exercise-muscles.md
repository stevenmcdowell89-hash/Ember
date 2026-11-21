# Exercise → muscle mapping: sources (v16.6, 21 Nov 2026)

Ember's built-in mapping (`EXERCISES` in `public/lift.js`) is a consensus estimate, not one source. Main = 1 set per set,
supporting (sup) = ½. Only RP's 14 muscles count: lower back (erectors), adductors, rotator cuff, serratus and QL are dropped;
obliques → abs. A muscle that only braces isometrically at low effort is left out. Steven's own edits (`exercise` input, same
key, `edited: true`) always win. Sources aren't quoted in the app (Steven, 20 Nov 23:59).

Research: r67 subagent (Opus 5.5), Tavily search/extract + PubMed/Europe PMC abstracts, ~8 min, 21 Nov 2026.

## Sources and what each is good for
- **StrengthLog** (strengthlog.com/<exercise>/): primary/secondary per exercise, read for 30 of 31 lifts on 20 Nov (r65). The
  v16.3–16.5 base. Its kettlebell article (best-kettlebell-exercises) mentions upper back and traps for the clean.
- **ExRx.net** (via Tavily extract): Target / Synergists / Stabilisers for barbell, dumbbell and bodyweight lifts (deadlift,
  row, bench, pull-up, military press read). Its KB pages (clean, swing, snatch, press, get-up) list joint actions only.
- **Jefit**: body-part groups only; its "Kettlebell Clean" page describes a double push press, so it's unreliable for KB.
- **EMG studies** (activation, not growth): McGill & Marshall 2012 (PMID 21997449, swing glutes ~80% MVC); Zebis 2013
  (PMID 22736206, swing ≈ RDL for hamstrings); Van Gelder 2015 (PMC4637916, swing biceps femoris 79% ≈ glute max 75%);
  Del Monte 2020 (swing hamstrings); Lyons 2017 (PMID 28394829, swing vs snatch vs clean: biceps femoris no different,
  external oblique higher in snatch and clean; biceps measured, no magnitude in the abstract); Dicus 2018 (PMID 29997723,
  KB vs DB press); St-Onge 2019 (PMID 30691756, get-up shoulder); Youdas 2010 (PMID 21068680, pull-up/chin-up);
  McGill 2009 (farmer's walk: grip, traps, abs and hip stabilisers).
- **Growth (MRI/ultrasound) trials**: Kubo 2019 (PMID 31230110, squats grow quads, glutes, adductors, not hamstrings);
  leg press MRI 2026 (PMID 41630124, glutes and vasti grew, hamstrings didn't); bench MRI 2024 (PMID 39593465, pecs,
  front delts and triceps grew, triceps less); Gentil 2015 (PMID 26446291, pulldowns grew elbow flexors).

## Per exercise (main · sup) and why
| exercise | v16.6 | change from v16.5 (StrengthLog) | note |
|---|---|---|---|
| Back / front squat, KB goblet, KB front squat | quads, glutes · calves | none | SL, ExRx, Kubo 2019 |
| Deadlift | glutes · quads, hamstrings, traps, forearms | none | SL, ExRx |
| Romanian deadlift | glutes, hamstrings · traps, forearms | none | SL, Zebis 2013 |
| Bench, DB bench | chest, front delts · triceps | none | SL, ExRx, bench MRI 2024 |
| Overhead press, DB press, KB press | front delts · triceps, side delts | none | SL, ExRx, Dicus 2018 |
| Barbell / DB / KB row | back, traps, rear delts · biceps, forearms | none | SL, ExRx |
| Split squat | quads, glutes · – | hamstrings ½ dropped | squats/leg press don't grow hamstrings (Kubo 2019, MRI 2026); by analogy, low confidence |
| DB curl | biceps · forearms | none | SL |
| Lateral raise | side delts · front delts | none | SL |
| Triceps extension | triceps | none | SL |
| Pull-up, chin-up, lat pulldown | back · biceps, rear delts, forearms | none | SL, ExRx, Youdas 2010; chin-up biceps could be main (kept ½) |
| Dip | chest, front delts, triceps | none | SL |
| Push-up | chest, front delts · triceps | abs ½ dropped | abs only brace (ExRx stabiliser) |
| Plank | abs | none | |
| Leg press | quads, glutes · – | hamstrings ½ dropped | MRI 2026: hamstrings didn't grow |
| KB swing | glutes, hamstrings · traps, forearms | hamstrings ½ → main | Van Gelder 2015, Zebis 2013, Del Monte 2020, McGill 2012 |
| KB clean | glutes, hamstrings · back, biceps, traps, forearms, abs | hamstrings → main; + back ½, + biceps ½ | Lyons 2017 (hamstrings = swing); lats pull the bell in (ExRx joint actions, SL article). **Biceps ½ is Steven's pick (option A, 23:59); the research found it the weakest row** (momentum-driven elbow flexion; only ExRx joint list and Lyons measuring it) |
| KB clean & press | glutes, hamstrings, front delts · back, biceps, traps, forearms, triceps, side delts, abs | as the clean + press | |
| KB snatch | glutes, hamstrings · back, traps, forearms, abs | hamstrings → main; + back ½, + abs ½ | Lyons 2017 (obliques higher than swing), ExRx (shoulder extension on the drop) |
| KB Turkish get-up | abs, glutes, front delts · quads, hamstrings, triceps, side delts, traps | side delts main → ½; rear delts, back dropped; triceps ½ added | ExRx (shoulder mostly static), ACE/FitCraft, St-Onge 2019; a slow, mostly isometric lift |
| KB farmer's carry | forearms, traps · abs, glutes | abs, glutes main → ½; quads, calves, side delts dropped | McGill 2009: grip and traps carry the load |

## Not verified
StrengthLog's lists were not re-read in r67 (taken from the r65 read). ExRx muscle lists for squat, RDL, split squat,
push-up, dip and leg press weren't readable. Lyons 2017 per-muscle numbers are paywalled. NSCA, Muscle & Strength and
Wikipedia were not consulted. Most hypertrophy trials used untrained men.
