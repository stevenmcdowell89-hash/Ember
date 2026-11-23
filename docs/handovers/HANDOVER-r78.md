# Ember: round 78 handover (v18.7, 80 more exercises)

Worker session_01Rng7AFDeXT1q3X5MFFr6WQ (Opus 5.5), 23 Nov 2026. Task 6j4X4CH5x8hHRvgg. Orchestrator session_01Rng7AGH2gxd93tLNEs1GWd.
Steven 18:03: "Can we add a lot more to the exercise list, with their muscles worked etc. Lateral raises, calf raises, hanging
knee raises, Bulgarians, rdls, lunges, split squats etc etc and a lot more you can find info for."

## v18.7 · build 2026-11-23 18:14 (cache hd-v18.7)
- **`EXERCISES` (public/lift.js): 31 → 111.** The 31 existing rows and their keys are byte-identical (the orchestrator checked).
  80 new rows are appended after `kb-carry`, grouped by legs, chest, shoulders, back, arms, abs/carries.
  - Named by him: Standing, seated and single-leg calf raise; Hanging knee raise (plus hanging and lying leg raise); Bulgarian split
    squat; Lunge (one entry, "forward, reverse or walking": same muscles at RP's 14); DB RDL, single-leg RDL, KB RDL. Lateral raise,
    split squat and the barbell RDL already existed.
  - Plus common lifts across barbell, dumbbell, KB, bodyweight, cable and machine (hip thrust, glute bridge, leg curl/extension,
    hack squat, sumo and trap-bar deadlift, good morning, Nordic, back extension, incline/close-grip bench, flyes, pec deck,
    push press, Arnold press, upright row, face pull, rear-delt fly, shrug, T-bar/cable/chest-supported/inverted rows, curls,
    skull crusher, pushdown, ab wheel, crunches, Pallof press, carries, and so on).
  - Timed or distance moves follow "(reps = seconds/metres)": wall sit, dead hang, side plank, hollow hold, DB farmer's carry,
    KB suitcase carry.
- **Muscles:** same method as v16.6 (RP's 14 keys; main 1, sup ½; lower back, adductors, rotator cuff, serratus and hip flexors
  dropped; obliques count as abs). The worker drafted them from the existing rules, then an Opus 5.5 subagent checked them against
  StrengthLog, ExRx, Plotkin 2023, Camara 2016 and Marchetti 2019. That check changed 4 rows: hip thrust and glute bridge are
  glutes only; sumo deadlift is the same as Deadlift; face pull gets side delts ½. The notes for every exercise are in
  `docs/research/exercise-muscles.md` under "v18.7 additions".
- **New type `cable`** (`TYPES`, `TYPE_LABEL`): it gets its own group on the Exercises page, in the log picker and in the "Add your own"
  type select. `kgStep` falls through to 2, as for machines. It isn't `kb`, so complexes, bells and the ballistic discount are
  unaffected. No ballistic flags were added: the discount only applies to `kb`, and none of the new KB moves are swings or cleans.
- **Exercises page Search box** (`#ex-q`): it filters rows by name, muscles or type (each row's `data-s`), hides groups that
  end up empty, and shows "Nothing matches. Add it below." when nothing does. The input has no `type` so it picks up the app's
  input style. The label is "Search": "Find an exercise" pushed the box 14 px past the panel at 412.
  The log picker stays a native `<select>` with optgroups (6 groups). The phone's own picker scrolls it fine.
- The ⓘ on the Exercise list now says the list grew to N built-ins on 23 Nov and mentions Search. No principle changes.
- README notes: a round 78 entry.

## Checks
- `scripts/test/*.mjs`: all pass (after `npm install`).
- Local sample mode (`shots180.cjs` exercises, exercise/…, log/new, plus a scratch script for search and picker) at 412, 800
  and 1280: no page errors, no sideways scroll, no POSTs. Search for "calf" gives the 3 calf raises; "zzz" shows the empty
  message; clearing it shows all 111.
- Live after deploy: curl showed the stamp, `hd-v18.7`, and 111 `E(` rows in /lift.js. `live.cjs` without the key gave no page
  errors and no overflow; its phone-map step needs real data and was skipped. `shots180` against live passed clean.
- Screenshots: https://claude.ai/artifact/Myri78p668Lc4hSSHc6NF7

## Weak points
- About 40 of the 80 follow an existing row's rule ("as squat", "as row") and weren't checked one by one.
- Judgement calls: upright row (traps as main), hammer curl (forearms as main; StrengthLog gives ½), and hanging raises
  (abs as main, hip flexors don't count; forearms ½ for grip).
- Search matches substrings: "calf" doesn't find "Calves ½" on squats; "calves" does.
- The Exercise list is long (about 8 screens on a phone) when the search box is empty.
