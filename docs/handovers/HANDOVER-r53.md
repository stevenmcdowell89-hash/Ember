# Ember: round 53 handover (v12.4: no swap, less setup, no AI tropes, "bed as soon as you can")

Worker session_01Rng7AFm3PxZit8bhRC2jmD, 20 Nov 2026 ~07:07–07:25 UTC, briefed by orchestrator
session_01Rng7AG1kC9i1Mg5DqTR9rh on Steven's 19 Nov 23:50 comment (6j3grmR5Q49mGF8g). Deployed version abcce5b9.
Footer: **v12.4 · build 2026-11-20 07:10**, sw `hd-v12.4`. Page: https://claude.ai/artifact/Dsv5EqyokP1NvxdDVGHxeW

## What changed (README round 53 has the detail)
1. **No static→AI swap.** `public/app.js` `aiFill` with `wait`: dots until the AI text; Ember's text back on fail/check/
   timeout (15 s client, 12 s server for insight). Coach sheet and push briefs use it; reports keep their own slot.
2. **Less setup.** `public/coach.js` `whyLines`: one line for last night's signals; ≤3 why lines (2 at wind down);
   `ahead()`: ≤3 next items (2 at wind down, one Tonight line); research notes shortened. Wind-down sample: 305 → 126
   words. AI prompt: one sentence on his numbers at most, ~90 words.
3. **No AI tropes.** Banned list in `SYSTEM_INSIGHT`; `tropesIn()` post-check → one retry → Ember's text. My own
   v12.3 wording had a few "X, not Y" lines; rewritten, and coach.mjs runs the trope check on Ember's text.
4. **Bedtime passed.** `bedPassed()`; chip "bed as soon as you can"; moves "get to bed as soon as you can".

## Checks
coach.mjs, ai.mjs (mocked: tropey → retried → clean used; tropey twice → Ember's text, 2 calls max; hang → bounded),
push.mjs, patterns.mjs pass. Live sample-mode `shots123.cjs` at 412/800/1280: no page errors, no sideways scroll, four
tiles above the fold, chip "bed as soon as you can" at 23:40. Looked at the shots. Stamp + sw curl-checked.
The loading-dots shot is staged (sample mode has no AI): the script puts the dots in. **No real AI calls from me ($0).**
The orchestrator's real-data check should open the coach once with AI on, to see the dots → text and the new style.

## Weak points
- A take that trips the trope check twice costs two calls and shows Ember's text (≈ $0.02 worst case).
- The trope check is pattern-based: it catches the common tells, not every stiff sentence. Triplets aren't checked
  (prompt only), since plain lists of three are often fine.
- The dots wait up to 15 s; first opens of the day (uncached) usually take 4–8 s on Sonnet.
- "Bed has passed" uses the phone clock, until 6 h after the bedtime.

## Cost
Same shape as v12.3; takes are shorter (≈ 90 words), so slightly cheaper per call (≈ $0.008). A retry adds one call.
