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

## v18.7 additions (r78, 23 Nov 2026): 80 more exercises
Steven asked for "a lot more ... with their muscles worked" (task 23 Nov). Same method and rules as above; existing keys and
mappings unchanged. Draft by the r78 worker from the existing rules; checked by an Opus 5.5 research subagent (StrengthLog
pages, ExRx, Plotkin 2023, Camara 2016, Marchetti 2019; ~2 min, 13 tool calls), which changed 4 rows: hip thrust and glute
bridge lost hamstrings ½, sumo deadlift's quads went main → ½ (now as Deadlift), face pull gained side delts ½. "as X" =
follows the existing row's rule and wasn't checked one by one (about 40 rows). New type **cable** (steps like machine).
Timed / distance moves use "(reps = seconds/metres)".

| exercise | main · sup | size, type | sources | note |
|---|---|---|---|---|
| Bulgarian split squat | quads, glutes · – | compound, dumbbell | SL | no hamstrings, as split squat (Kubo 2019) |
| Lunge (forward, reverse or walking) | quads, glutes · – | compound, dumbbell | SL | one entry for forward, reverse and walking: same muscles at RP's 14 (reverse leans more on glutes, not a new muscle). SL: quads, adductors, glutes |
| Step-up | quads, glutes · – | compound, dumbbell | SL | SL lists hamstrings ½; left out under the split-squat rule (goes against SL) |
| Dumbbell goblet squat | quads, glutes · calves | compound, dumbbell | as squat; SL, Kubo 2019 |  |
| Dumbbell Romanian deadlift | glutes, hamstrings · traps, forearms | compound, dumbbell | as RDL; SL, Zebis 2013 |  |
| Single-leg Romanian deadlift | glutes, hamstrings · forearms | compound, dumbbell | as RDL | traps dropped (light load) |
| Sumo deadlift | glutes · quads, hamstrings, traps, forearms | compound, barbell | SL | SL primary glutes + lower back (dropped), quads secondary: same as Deadlift |
| Trap-bar deadlift | quads, glutes · hamstrings, traps, forearms | compound, barbell | SL; Camara 2016 (PMID 26840440) | more quads, less hamstrings than a straight bar |
| Good morning | hamstrings, glutes · – | compound, barbell | ExRx; SL | ExRx target hamstrings, synergist glutes; lower back dropped |
| Hip thrust | glutes · – | compound, barbell | SL; Plotkin 2023 (PMC10349977) | glutes only: hamstrings didn't grow; SL's adductors dropped, quads left out |
| Glute bridge | glutes · – | compound, bodyweight | SL; Plotkin 2023 by analogy | glutes only |
| Bodyweight squat | quads, glutes · – | compound, bodyweight | as squat | calves ½ left out (no load) |
| Pistol squat | quads, glutes · – | compound, bodyweight | as squat |  |
| Wall sit (reps = seconds) | quads · – | isolation, bodyweight | as squat | isometric quads (reps = seconds) |
| Nordic hamstring curl | hamstrings · – | isolation, bodyweight | SL; Maeo 2021 | hamstrings |
| Back extension (45° or flat) | glutes, hamstrings · – | compound, bodyweight | SL | SL: lower back (dropped), glutes, hamstrings |
| Single-leg calf raise / Standing calf raise / Seated calf raise | calves · – | isolation, bodyweight | SL | calves (seated = soleus) |
| Hack squat | quads, glutes · – | compound, machine | as leg press; MRI 2026 | no hamstrings |
| Leg extension | quads · – | isolation, machine | SL | quads |
| Leg curl (lying or seated) | hamstrings · – | isolation, machine | SL (lying and seated); Marchetti 2019 (PMID 31469769) | gastrocnemius helps but calves not counted |
| Hip abduction / Glute kickback (cable) | glutes · – | isolation, machine | SL | glute med/max counted as glutes |
| Incline bench press / Incline dumbbell press / Machine chest press | chest, front delts · triceps | compound, barbell | as bench; bench MRI 2024 |  |
| Close-grip bench press | chest, triceps · front delts | compound, barbell | ExRx; SL | ExRx target triceps, synergists front delts, pecs |
| Diamond push-up / KB floor press | chest, triceps · front delts | compound, bodyweight | ExRx close-grip by analogy | chest, triceps · front delts |
| Dumbbell fly / Cable fly / Pec deck | chest · front delts | isolation, dumbbell | SL | chest · front delts |
| Push press / KB push press | front delts · triceps, side delts, quads, glutes | compound, barbell | SL; as press | leg drive ½ to quads and glutes |
| Landmine press | front delts, chest · triceps | compound, barbell | SL | front delts, chest · triceps |
| Upright row | side delts, traps · front delts, biceps | compound, barbell | ExRx; SL | traps as main is a judgement call (ExRx: synergist) |
| Arnold press / Machine shoulder press / Pike / handstand push-up | front delts · triceps, side delts | compound, dumbbell | as press |  |
| Front raise / Cable lateral raise | front delts · – | isolation, dumbbell | SL | front delts / side delts |
| Rear delt fly / Reverse pec deck | rear delts · traps | isolation, dumbbell | SL | rear delts · traps |
| Face pull | rear delts · traps, side delts | isolation, cable | SL | rotator cuff dropped; traps, side delts ½ |
| Shrug | traps · forearms | isolation, dumbbell | SL | forearms ½ = grip without straps |
| KB thruster | quads, glutes, front delts · triceps, side delts, calves | compound, kb | SL; as front squat + press | SL's hamstrings ½ dropped (squat rule) |
| T-bar row / Inverted row / Seated cable row / Chest-supported row | back, traps, rear delts · biceps, forearms | compound, barbell | as row; ExRx |  |
| Straight-arm pulldown | back · rear delts | isolation, cable | ExRx (pullover) | triceps long head ½ possible, left out |
| Assisted pull-up | back · biceps, rear delts, forearms | compound, machine | as pull-up; Youdas 2010 |  |
| Dead hang (reps = seconds) | forearms · – | isolation, bodyweight | grip | forearms only (reps = seconds) |
| KB deadlift / KB Romanian deadlift | glutes · quads, hamstrings, forearms | compound, kb | as deadlift / RDL | traps dropped (light bell) |
| Barbell / EZ-bar curl / Preacher curl / Incline dumbbell curl / Cable curl | biceps · forearms | isolation, barbell | as curl; SL | biceps · forearms |
| Hammer curl | biceps, forearms · – | isolation, dumbbell | SL | SL forearms ½; kept main (brachioradialis does more here). Low confidence |
| Wrist curl | forearms · – | isolation, dumbbell | SL | forearms |
| Skull crusher / Triceps pushdown / Overhead triceps extension (cable) | triceps · – | isolation, barbell | SL | triceps |
| Bench dip | triceps · chest, front delts | compound, bodyweight | ExRx; SL | target triceps; front delts, pecs ½ |
| Hanging knee raise / Hanging leg raise | abs · forearms | isolation, bodyweight | ExRx; SL | iliopsoas dropped; abs main only if you curl the pelvis up; forearms ½ for grip (as pull-up), low confidence |
| Lying leg raise / Sit-up | abs · – | isolation, bodyweight | ExRx by analogy | hip flexors dropped |
| Ab wheel rollout / Crunch / Cable crunch / Dead bug / Hollow hold (reps = seconds) | abs · – | isolation, bodyweight | SL | abs |
| Russian twist / Side plank (reps = seconds) / Pallof press | abs · – | isolation, bodyweight | SL | obliques = abs |
| Farmer's carry, dumbbells (reps = metres) | forearms, traps · abs, glutes | compound, dumbbell | as KB farmer's carry; McGill 2009 |  |
| KB suitcase carry (reps = metres) | forearms, abs · traps | compound, kb | McGill 2009 | one-sided load: obliques (abs) main |

Not verified (r78): ExRx pages for sumo, trap-bar, back extension and push press didn't load; several StrengthLog muscle
lists are images, so only their text was used. Upright row's traps as main and hammer curl's forearms as main are judgement calls.
