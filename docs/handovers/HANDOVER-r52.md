# Ember: round 52 handover (v12.3: insight not read-back, Today by time of day, no forced analysis, steps scale)

Worker session_01Rng7AFm3PxZit8bhRC2jmD, 19 Nov 2026 ~23:23–23:50 UTC, briefed by orchestrator
session_01Rng7AEfuYqTA4T5mGJaXs5 on Steven's 23:18 (v3 task) and 23:19 (steps, v5.0 task). Deployed version a8a278dc.
Footer: **v12.3 · build 2026-11-19 23:36**, sw `hd-v12.3`. Screenshots: https://claude.ai/artifact/693bFVsYnTrvYRf5jsqyzM

## What changed (README round 52 has the detail)
1. **Insight, not restatement.** `public/coach.js`: leads and why-lines say what the numbers mean (numbers only in the
   table). `KNOW` (hand-written, attributed research) + `ahead()` + `patternAhead()` give "What it means next"
   (Today/Tonight/Tomorrow/This week) and "Worth considering" with no AI. `src/ai.js`: `mode: "insight"` prompt
   (`SYSTEM_INSIGHT`) and `checkInsight()`; `src/worker.js` passes `mode`. Client sends insight for coach sheets, briefs
   and report summaries (cache key prefix `v3|`), and hides the code notes when the AI take passes.
2. **No forced analysis.** `autoPrompt()`: workout pages, Longevity first open after its weekly refresh, Health monitor
   when amber/red (my "other big change"). Reports keep their own summary. Elsewhere a small ✦; no AI until tapped.
3. **Today by time of day.** `homePhase()`, `homeBrief()`, `dayBrief()`, `chipFor()`. Push lead remembered in
   `hd.pushLead` (default 90) so the phone knows the bedtime-push time.
4. **Layout.** Chip in the date row in place of Today's disabled ›; 412×915: tiles end at 856, tab bar at 864 (v11.3: 857).
5. **Steps chart** band `hi: null` (was 99999 → 120k axis). Only open-ended band in the app.

## The decoupling question (Steven: "maybe it needs decoupled from Ember's own analysis")
What limited it: (a) the prompt said "re-word the text Ember's code wrote" and was handed that text, which was itself a
read-back of his numbers; (b) "use only numbers in the code text", enforced by a checker that rejected every research
figure. So it could only paraphrase. Fix: partly decoupled. The AI now gets his numbers and Ember's findings as
evidence (it can't compute his 90-day patterns itself, and they're real) but writes its own take with wider knowledge;
research figures pass when attributed and kept general. Fully decoupling (raw data, no findings) would lose the
statistics and make every number harder to check, so I didn't.

## Checks
Tests: coach.mjs, ai.mjs (mocked), push.mjs, patterns.mjs all pass; insights/longevity unchanged. Live (sample mode,
`U=<live> node scripts/test/shots123.cjs`) at 412/800/1280: no page errors, no sideways scroll, all four tiles above
the fold in each phase, chip labels per phase, workout prompted, Sleep small, Longevity prompted once then small, steps
axis 0–14k on sample. Looked at the shots. `/app.js` stamp and `sw.js` hd-v12.3 curl-checked.
**No real AI calls from this session** (I don't hold his view token): spend from me $0. The orchestrator's real-data
check should open the coach once from Today and once on a workout (a few cents) to see the new take live.

## Weak points
- The research set is small (about 15 entries); with AI off the same few lines recur across days.
- AI take: the sentence rule is a heuristic. A general sentence could carry a wrong research figure (it's attributed,
  not verified). His numbers are still guarded.
- Phase uses the phone clock and today's Garmin wake; if sleep syncs late, the morning falls back to clock rules
  (before 12:00 = recovery).
- Longevity's "first open" is per app session once seen: if he opens it briefly, the prompt is gone for the week.
- Git: local `main` in this container pointed at an old orphan commit (650a761, v8.5-era orch notes, never on GitHub);
  I moved local main to the rebased work. Nothing on the remote changed.

## Cost
Running cost unchanged in shape: AI only when he opens the coach (as before) or a report. An insight take is a bit
longer (~2.5k tokens in, ~350 out on Sonnet ≈ $0.01), so ≈ $3–7/month at his use, under the $20 cap.
