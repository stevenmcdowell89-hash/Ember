# Ember: round 75 handover (v18.4, tidy-ups on v6.0)

Worker session_01Rng7AGes7KYhiwEX4tXEip (Opus 5.5), 23 Nov 2026. Task 6j4FJJpVV4fpvRw8. Orchestrator
session_01Rng7AFtSe9wPHrHQEpPTj9. Steven 08:14 (comment 6j4R26xw5G9M37H8): rename one "exercise minutes"; is Garmin's
sedentary accurate (8 h looks unrealistic); spread the bottom tabs.

## v18.4 · build 2026-11-23 08:45 (cache hd-v18.4)
- **Rename:** plan piece `exMin` (public/plan.js) is now **"Session time"** (label "N min of session time a week", short
  "N min sessions"); `from` text says how it differs. Movement's WHO-linked **Exercise minutes** keeps its name (it is the
  one tied to the guideline and to Lifestyle week / hub rows). The type key `exMin` is unchanged, so saved plans keep working
  and the new name shows everywhere (labels are computed from the type). Exercise minutes ⓘ now points at "Session time".
- **Sedentary:** Movement card "Sitting" → **"Sedentary time"** (Garmin's word). The chart is unchanged: bars plus the
  your-normal band (one reference). The ⓘ is rewritten: what Garmin counts (awake and still, from the wrist; includes standing still,
  driving, lying awake; excludes sleep), why ~14–15 h is normal for an office day, that the 8 h figure is a risk line
  from self-reported sitting rather than a target, and the offset evidence (Ekelund 2016 Lancet: 60–75 min/day moderate activity
  cancels the extra risk of >8 h sitting; Ekelund 2020 BJSM, device-measured: ~30–40 min/day MVPA). New line under
  the headline: "Moving (offsets sitting)" = Garmin active + highly active a day, on a scale of under 30 min (poor), 30–60 min (ok),
  and 1 h+ (good). Garmin's active includes easy walking, so it's a rough guide (said in the ⓘ).
- **Tabs:** `.tabs` uses `grid-auto-flow: column; grid-auto-columns: 1fr` (was `repeat(4, 1fr)` with 3 tabs, hence
  the gap); the desktop rail sets `grid-auto-flow: row`. Measured 3 × 137 px at 412, 3 × 267 at 800; rail at 1280.
- Checks: all `scripts/test/*.mjs` pass; `shots180.cjs` today/move/plan at 412/800/1280: no errors, no sideways scroll,
  no writes. New `scripts/test/tabs184.cjs` measures tab widths. Screens: https://claude.ai/artifact/UiNS2R3JrvNsj8y7xggJV5

## Weak points
- "Moving" uses Garmin's active time, which counts slow walking that the studies wouldn't call moderate, so it flatters a bit.
- The sedentary band is still his own normal; there's no fixed evidence band (a Garmin wrist number can't be compared
  with study figures). If he wants a fixed target, the options are in the hand-back.
- Orchestrator real-data check passed (15h 08m sedentary, normal 14h24–15h38, moving 1h29). Nit: on the 412 sedentary chart the
  "yesterday" label sits on the band's "your normal" label. Handed back 08:50 with C_Test in Needs me.
