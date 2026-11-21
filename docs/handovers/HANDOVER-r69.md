# Ember: round 69 handover (v16.8: one hypertrophy scale; body-clock window chart)

Worker session_01Rng7AEmX9RRbVLdyVQT7D8 (Opus 5.5), 21 Nov 2026 ~11:40–. Tasks 6j39RrMm8qXvhQ5g (v4.0) and
6j43F8C8P48HcG8g (sleep window chart, under v5.0).
Steven 11:12 (v4): "I think we switch to B yes, go ahead"; asked "'growing' Vs 'productive'? Difference?".
Steven 10:16 / 11:14 (sleep chart): show "what my body is attuned to, not what I've been doing"; no actual nights.

## 1. Hypertrophy: option B (public/lift.js, public/app.js)
- `VOL_EDGES = [4, 10, 20, 30]`; `volZone`: v ≤ 0 or < 4 under · < 10 building · ≤ 20 in · ≤ 30 high · else over.
  Same five keys and v16.7 colours; past weeks re-grade on render.
- Names: **Little or none · Some growth · Productive · Diminishing returns · Very high**. "Growing" became "Some growth"
  because his question showed "growing vs productive" read as the same thing; the label now says it's less.
- RP data (mv/mev/mav/mrv) removed from `MUSCLE_INFO`. `volScale()` shows the shared numbers; `volBar` ticks 4 and 20,
  labels 10 and 20, productive band outlined. Tiles: "target 10–20". Weekly chart band = 10–20 (one reference).
- `VOL_DIFF` (in map ⓘ and muscle ⓘ) answers his question; MUSCLE-1 (v16.8) text/tex/src rewritten (Pelland 2026).
- muscle.mjs: zone test rewritten for the one scale (28 checks).

## 2. Sleep: body-clock window (public/model.js, public/app.js, public/ui.js)
- `plannerB(days, { onDay })` hook (no behaviour change; push.js tests pass). `anchorHistory(days, weeks)` replays it over
  weeks×7+28 days, reads each Sun–Sat week on its last day (anchor, A.wake). Last week is forced equal to `plannerB(days)`
  (the bedtime page's 84-day replay) and flagged `reset` if the long replay hadn't converged (would show as a step > 15 min
  in the last week; not seen in sample data).
- Chart: band anchor → usual wake, wake line (sleep violet) and anchor line (ink) with dots, ring on this week labelled
  "now HH:MM–HH:MM" (`youText`), hourly gridlines, 3–4 x labels, caption with the minutes moved since the first week and
  illness/travel days left out. ⓘ on the section; SLP-2 and SLP-4 formula text say what it shows. 3M/6M kept.
- Sample mode: now 22:26–06:56, matches the bedtime page's anchor 22:26 / wake 06:56.

## Checks
All scripts/test suites pass (after `npm install`). `scripts/test/shots168.cjs` (map hyper + ⓘ, chest + ⓘ, hamstrings,
consistency 3M/6M + ⓘ) at 412/800/1280, local sample mode: no page errors, no sideways scroll, no writes.

## Weak points
- On a 22:00–08:00 axis a 15-min weekly move is small; the caption states the minutes. A zoomed "edges only" view would show
  drift better if he wants it.
- Usual wake is the planner's 4-week median wake (moves daily, not capped at 15 min/week); only the anchor is stepped.
- Pelland's upper tiers rest on sparse data; mostly young men.

## Deploy
Orchestrator OK 11:47; deployed 11:48, version 206620aa. Stamp curl-checked (app.js "v16.8 · build 2026-11-21 11:44", sw
hd-v16.8). Live keyless shots168 at 412/800/1280: clean (no page errors, no sideways scroll, no writes).
Screens page: https://claude.ai/artifact/J2awLmT94umVZyMufq2EXe
Orchestrator real-data check 11:52: passed (now 23:31–07:20 = bedtime page; 6M smooth, bedtime +29 min, wake +21 min since
24 May; chest 4.0 Some growth, front delts 15.2 / glutes 15.8 Productive, quads 3.5 / rear delts 0 Little or none).
Hand-backs posted 11:52 (6j446r7943j3GFx8 on v4, 6j446r6VjHfwcmC8 on the sleep chart). v4 → Needs me + C_Test. The sleep
chart is a subtask of v5.0: labelled C_Test but left under its parent (a section move would detach it); the orchestrator
moves v5.0. Cost: session counter $3.61 (Opus 5.5), ~15 min, no subagents, no AI calls, nothing written to his D1.
