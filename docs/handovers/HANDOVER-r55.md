# Ember: round 55 handover (research: why the morning push and brief read as stats, options A/B/C)

Worker session_01Rng7AFCrPxSVcwSh8BZC7Y, 20 Nov 2026 ~08:36–08:50 UTC, briefed by orchestrator
session_01Rng7AG1kC9i1Mg5DqTR9rh on Steven's 08:34 comment ("still stats driven rather than insights driven. This is a big
gap"). **Research only: no code changed, no deploy, no build bump, no AI calls on his key, nothing written to D1.**
Page (phone-friendly): https://claude.ai/artifact/UD84Dezxqqxcq2yLnMRWds

## Diagnosis
1. **Push** (`src/push.js` `MORNING_BODY`): three fixed sentences keyed on `pushState()` (HRV/RHR above/near/below). The AI
   teaser (`pushLine`, strict) only gets those words (`S.words`), so it can only say "HRV and resting HR look settled".
   The 08:30 push that went out was the AI line (ai_log `push:morning ok`, ai_cache `push:morning|2026-11-20`), not the
   plain `MORNING_BODY.good` the orchestrator quoted.
2. **Brief AI** (`public/app.js` `aiFill(… takeText(B), rowFacts(B) …)`, `src/ai.js` `SYSTEM_INSIGHT`): input = six table
   rows + Ember's code text, which includes the stock `KNOW` lines. It paraphrases them ("Green days don't bank" =
   `KNOW.good.today`; Windred 2024 = `KNOW.winddown.consider`, cited in both today's brief and page note).
3. **Missing inputs:** change since yesterday (readiness 14→68, HRV 41→56, RHR 54→48), last night's structure and Garmin's
   own grades (`sQ`, `sFeedback`, `garminScore`, awake 10 vs 43/82 min), yesterday's session details (start, z45) against
   same-type sessions, how past similar mornings went, whether today's target collides with his patterns.
4. **Patterns applied blindly** (`whyLines`/`ahead` use `didOn` only): 20 Nov listed "late night → −10" and "rest day →
   +22" together; 16 Nov said "padel → −30" when readiness was at his normal (61 vs 61).
5. **Headline misread:** "well above your usual" (68 vs 58) when HRV and RHR were exactly normal; the 30-day mean is pulled
   down by padel crash days.
6. **Chat has no history** (his 08:33 screenshot: "I don't have a per-activity history to draw on").

## Options (detail and rewritten mornings on the page)
- **A** Better prompt + raw context; drop stock lines from the AI input. AI-off path unchanged. ~½ round, $3–7/month.
- **B (recommended)** Code "story" checks each morning, ranked: bounce-back/dip with his own history, pattern held or
  broke (and what differed), session vs its own kind, last night stood out, today's target vs his patterns, quiet day.
  Top story → code-written push title/body (figure-free) and brief headline; AI words the prose and may word the teaser.
  Fixes 4 and 5. ~1 round, same running cost ($0.006–0.008 a brief).
- **C** AI with "run a check" tools, writing the brief in the background when sleep lands. Most surprising finds,
  least predictable, AI-off no better. 1.5–2 rounds, ~$6–12/month.

## Real-data facts used (read-only SELECT export of day/act/meta/input/ai_log/push_log/ai_cache)
- Padel: 14 evening games (17:01–20:02 starts) → next-morning readiness avg 29; one 11:29 game (15 Nov) → 61. 18 Nov game:
  27 min z4–5 (others 0–7), strain 17.8 (others ≤15.8).
- Low mornings (<25) followed by a rest day, 21 Aug–31 Oct: 6 of 7 back above 50 next morning; 19 Nov repeated it (14→68).
- Model rebuilt locally with `fromGarmin` + `buildModel` + `runPatterns` + `sleepDebt`; 20 Nov readiness 68 matches live.
  Script: worker scratchpad `real.mjs` (not committed; it reads an export that holds his data).

## Weak points
- Example rewrites under A and C are mine, written as each option would plausibly produce; real AI output would vary.
- The daytime-padel finding is n = 1 and is labelled so.
- WHOOP's Apr 2026 page was read via a reader service (direct fetch 403); Oura/Athlytic/Bevel push wording not found.

## Cost
No AI calls on his key ($0). His month so far: $0.12, ~25 calls. Session: Opus 5.5 + one research subagent; get_session
gives no $ figure.

## Follow-up (09:25): Steven asked "What's the downside to C?" (09:20, waived AI-off quality and "finds nothing")
Answered in comment 6j3mrVfrf9CfmFh8. C's remaining downsides:
- false findings from ad-hoc checks, guarded by code returning n and the Patterns fluke test, BH-counted over the morning's checks;
- inconsistency (fix: a 7-morning memory of what it said);
- 20–40 s per tool loop, so the push lands up to ~1 min later;
- free-plan 10 ms CPU, so Workers Paid $5/mo is very likely needed (asked him; alternative is running it on the phone, but then the push carries no insight);
- ~$0.05 a brief, ~$7–11/mo AI;
- ~2 rounds, with quality testable only on real mornings;
- more data sent to Anthropic.

Revised pick: **hybrid**. Round 1 = B (story checks, free plan, same cost). Round 2 = C on top, with B's checks as its first
tools plus guarded run-a-check and memory. Needs Workers Paid if he agrees. Default on complete-without-comment: hybrid with Workers Paid.

## Follow-up (09:42): "Is there a chance B railroads the AI answers again?" (09:28)
Answered in comment posted ~09:42. Yes, moderate. Guards in B:
- facts/evidence only, no sentences, and the KNOW lines are removed from the AI input;
- the stories are candidates the AI may pick, combine or ignore;
- the wider context goes in too;
- a replay of past mornings checks for restatement before ship.

Remaining risk: it will usually lead with the top story, and with ~6 story types it can feel samey after weeks. The hybrid
cuts this further: in round 2 the stories become optional tools, plus its own checks and a 7-morning memory. Recommendation
unchanged (hybrid). Alternative offered: straight to C, same 2 rounds and cost, nothing visible until the end.

## Follow-up (~09:58): "The work is fast. Any other benefits of doing B first?" (09:47)
Answered: none worth a separate release. These benefits are real but small, or are just build order inside one round:
- a baseline;
- proving the checks and fluke guard before the AI calls them;
- free plan a little longer;
- a story-based fallback push (kept either way).

**Final recommendation: straight to C**, built in this order: story checks + fluke guard (tested on his past mornings) →
AI loop with those as its first tools + run-a-check + 7-morning memory → server-side when sleep lands, push carries the
best finding, top-story fallback if late. ~$7–11/mo AI + Workers Paid $5/mo.
Complete with no comment = straight to C with Workers Paid approved. "C, no Workers Paid" = phone-side, plain push.
