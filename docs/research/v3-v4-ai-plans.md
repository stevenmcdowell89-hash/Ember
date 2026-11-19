# Ember v3.0 + v4.0: the coach, plans tied to the AI, and the "self-contained APK" question (research, no build)

> **Hard rule added 19 Nov 2026 20:04 (Steven): nothing depends on AI.** Everything except AI-only features (the chat) must
> work fully without AI; AI only enriches. Pushes, reports, insights and the bedtime planner are decided, worded and linked
> by Ember's code; an AI teaser or paragraph is optional and fails soft (timeout, no budget, off switch → the code-written
> version goes out unchanged). Where this document says "the AI writes the notification text", read "the code writes it;
> AI may add a line". Built that way from v10.0 (`docs/handovers/HANDOVER-r44.md`).

Round r35, worker session_01Rng7AEpfuHgzP8E3Mu12NM, 19 Nov 2026. Answers Steven's comments of 19 Nov 13:08–13:12 UTC on
v3.0 (`6j39R64mpgQfcfQg`: three WHOOP screenshots + the APK side question) and v4.0 (`6j39RrMm8qXvhQ5g`: plans tied into the
AI). It builds on `v3-followup-push-ai.md` and `v4-additional-features.md`. Research only: no app code, no deploy, nothing
written to his D1. He hasn't picked A/B/C, so this updates the design and the options; it decides nothing.

## Recorded since (19 Nov, r45): muscle map, "are we forcing something in?"

His challenge (20:02): is this really a good measure for hypertrophy or strain? The honest assessment:

- **Hypertrophy:**
  - **Solid:** weekly sets per muscle. Pelland et al. 2024 meta-regression: dose-response with diminishing returns, and
    fractional counting of indirect sets (×0.5) fit best.
  - **Solid but modest:** closeness to failure. Robinson et al. 2024: hypertrophy rises as estimated RIR falls; strength
    much less so.
  - **Forced, and dropped:** "volume-load ÷ reference set". Tonnage over-weights load, and load matters little for
    hypertrophy across ~30–85% 1RM near failure.
  - **Guidelines, not trials:** MEV/MAV/MRV per muscle (RP). Shown as guideline ranges.
- **Recovery:** the time course after resistance training is about 24–72 h, longer after failure and high volume (e.g.
  Morán-Navarro 2017), with the repeated-bout effect for trained people. **No validated half-life model exists**, so
  "x% recovered" would be false precision. Use 3 coarse states plus a soreness override.
- **Strain:** HR-based Banister load. Session RPE × minutes (Foster) is the validated whole-session RT load. Adding
  muscle sets into HR strain is a heuristic (WHOOP Strength Trainer), so the muscle map doesn't feed strain. The
  existing STRAIN-4 add-on is kept; the KB count is fixed with the same set rule.

**Revised proposal (replaces B; to confirm):**
- weekly sets per muscle, main 1 / supporting 0.5;
- per-set credit by muscle effort: 8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, ≤ 4 = 0.5;
- density blocks count the sets done, rated by the block's last-5-minute muscle effort, capped at ~10 counted sets per
  muscle per session (a heuristic);
- his example (20×5 C&P at effort 7) = 10 sets for shoulders, triceps and glutes, 5 for supporting muscles;
- recovery view = fresh / recovering / still loaded;
- the live KB fix uses the same rule, in v4.0 by default.

## Recorded since (19 Nov, r43): v3.0 requirements complete

- **Coach:** the middle ground is chosen (18:40). The full coach spec is folded into the v3.0 parent description.
- **Reports:** completed by him at 18:40 and folded.
- **Journal, illness/travel mode, bedtime planner B:** bedtime B is built **with v3**, not as a separate v9.3. Nothing
  left; folded.
- **The parent description now holds the full "v3.0 requirements"** (push, coach, reports,
  journal/illness/bedtime) and a "Moved to v4.0" list. The only thing left is his go-ahead on the top-level task.
  Items that come back at build time: his Anthropic API key as a Worker secret, and asking him before any need for
  Workers Paid ($5 a month).
- **Muscle map (v4.0):** B is agreed. Effort must be **muscular** (not whole-body or cardio) and rated **per exercise
  or block**, not once per multi-lift session. The proposed "Muscle effort" rating:
  - **Definition:** how hard did the working muscles get, ignoring breathing and heart rate.
  - **Scale 1–10** with RIR anchors: 10 = failure, 9 = 1 left, 8 = 2, 7 = 3, 5–6 working, 3–4 light, 1–2 barely.
  - It replaces the reps-left picker for straight sets.
  - Density blocks are rated by the last 5 minutes of the block.
  - The recovery weight factor goes 10 = 1.0, 9 = 0.95, 8 = 0.85, 7 = 0.7, 6 = 0.55, ≤ 5 = 0.4, × 1.25 heavy.
  - Session RPE stays for day strain.

  The live kettlebell undercount fix defaults to v4.0 unless he says otherwise.

## Recorded since (19 Nov, r42): hard sets and kettlebell density work (muscle map)

**His question (18:04):** what is a hard set? Neupert-style 20-minute autoregulated kettlebell work (sub-max, reps left
over) must count. "100 clean & presses with 2×24 kg in 20 min" can't come out as near zero.

**What Ember counts today** (`public/lift.js`, round 17):
- barbell, dumbbell, bodyweight and machine sets count the reps-left share (RIR 0–1 = 1.0, 2–3 = 0.75, 4–5 = 0.4,
  6+ = 0.15);
- kettlebells count by load: kg moved ÷ a reference set of 6 × e1RM (≈ 8 reps at 75%), max 2 per set, **then × the
  same RIR share**.

The basis is the hypertrophy literature, which uses sets near failure as the unit of volume. Refalo 2023 found that
non-failure sets still drive growth given enough volume, and loads from ~30% of 1RM work.

**His example**, as 20 × 5 at 48 kg = 4,800 kg with an e1RM of ≈ 60 kg (ref 360 kg):
- 13.3 raw hard-set equivalents;
- × 0.15 if marked "6+ left" = **2.0**; × 0.4 at "4–5" = 5.3; × 0.75 with no RIR = 10;
- one logged set of 100 = capped at 2 × the share.

**Options:**
- **A.** Volume-load ÷ the reference set with no RIR penalty for KB and timed blocks, above ~30–40% of e1RM.
- **B (recommended).** A for the hypertrophy view; the recovery view weighted by session RPE × minutes (Foster sRPE,
  already asked for strength sessions), × 1.25 for heavy sets, with the half-life.
- **C.** Density vs his own best (reps/min at that load) as a proximity proxy. Weak evidence.

**The live app is affected.** Weekly hard sets per muscle and the lifting part of strain (STRAIN-4) undercount
KB density work by up to ~6×. HR training load isn't affected. The minimal fix is to drop the RIR multiplier on
load-counted KB sets, or add a "timed block" log type. It needs his go: with the bedtime round, or in v4.0.

## Recorded since (19 Nov, r41): requirements folding begins

- **Push: settled and folded** into the v3.0 parent task description, in a "v3.0 requirements" section structured by
  area so the other subtasks can be folded in the same way. He completed the push subtask.
- **Bedtime planner: option B chosen** (17:34):
  - a weekly anchor that moves ≤ 15 min a week;
  - a small nightly nudge for debt and load (≤ 20–30 min);
  - ≤ 15 min change night to night;
  - nudges shrink when SRI is low;
  - it replaces "best bed window".

  It's a live-app change. One question asked: build it now as v9.3 (before v3), or bundle it with v3? The default if he
  doesn't answer is v3.
- **Reports:** all five weekly-review changes agreed, and **each report gets its own Ember page**. Nothing open; ready to
  fold when he completes the subtask.
- **AI coach:** his lean is code-first (A) as the base, but "I don't want the same 5 insights because that's all we've
  coded". The middle ground was explained in four parts:
  1. **A self-running library**, not hand-picked checks:
     - ~15 inputs × ~10 outcomes × 3 lags ≈ 450 comparisons a night, plus trend checks on every metric, streaks and
       records;
     - new journal tags and activity types join automatically;
     - false-discovery control keeps flukes out.
  2. **An AI "run a check" tool:** the coach requests an exact comparison, the code computes it, the AI explains.
  3. **Rotation and novelty:** findings carry a last-shown date; the daily pass prefers new or changed findings;
     cool-downs apply unless a finding moves materially; topics are spread out.
  4. **Growth:** useful AI-requested checks get promoted into the library as configuration rows; Opus proposes new
     checks monthly.

  Cost:
  - library: free in the Worker, possibly spread across the 15-minute runs because of the free-plan CPU limit (Workers
    Paid is $5/month if needed; tell him first);
  - tool checks: +$1–2/month;
  - total ≈ $17 cached, ~$21 worst case, trimmed by dropping the afternoon refresh;
  - the $20 cap holds.

  Recommended; his pick.
- **Muscle map (v4.0):** his answers:
  - the exercise→muscle mapping is part of each exercise as he adds it;
  - **only sets logged in Ember, never Garmin's**;
  - per-muscle targets from the MEV/MAV/MRV research.

  Heaviness (suggested, to confirm):
  - recovery weight = the existing RIR factor (1.0 / 0.75 / 0.4 / 0.15) × 1.25 for heavy sets (≤ ~6 reps or ≥ 80% e1RM);
  - supporting muscles × 0.5;
  - half-life ~24 h for small muscles, 36–48 h for large;
  - the hypertrophy view counts hard sets only.

## Recorded since (19 Nov, r40): settled items and answers

- **Push:** the bedtime lead is **90 min by default, configurable 60/90/120** (16:31). He asked for a push when a new
  Longevity score is available, if that's separate from the weekly review (17:23). It isn't: `weekEndIdx` makes the
  review and the Longevity score both land on Sunday morning. So it's folded into the Sunday review push unless he
  wants it separate. Push is now fully agreed.
- **AI coach:**
  - models: the **Sonnet + Opus mix** (16:35);
  - budget: **$20 a month as a hard cap** (16:37);
  - reference: WHOOP (useful); anti-reference: Garmin Active Intelligence (not useful).
  - Open: **who works out the patterns.** He was given both approaches:
    - code-first statistics with the AI explaining (proposed: reliable, cheap, checkable, but limited to coded checks);
    - the AI reading raw data (finds the unexpected, but unreliable at maths, about +$5 a month on Sonnet or +$10 on
      Opus, hard to check);
    - a middle ground: the coach asks the code to run a specific comparison on request in chat.
  - Budget check: the mix is ≈ $15.62 a month cached and $19.70 worst case, so it fits. The first trims would be the
    afternoon refresh (−$1.53) and capping chats a day. At the cap: template wording, and the reports still go out
    without the AI paragraph.
- **Reports** (17:15): **built mechanically from data, the same format every time, enriched by AI (Opus) only.** "Its
  own page" meant each **report** gets a page in Ember opened from the push. He read it as "model".
  - Proposed weekly-review changes (not agreed): the Longevity score and change inline; average bedtime ± spread;
    training minutes / zone 4–5 / strength hard sets; steps; later the Opus paragraph and the plan section.
- **Bedtime planner** (17:13): he wants need, debt and load weighed **and** consistency accounted for, with swings
  limited.
  - Today it only anchors on the 28-night circular-mean bedtime, clamped −30/+15. There's no night-to-night limit, no
    SRI weighting, no use of last night's actual bedtime, and no split between weekday and weekend wake times.
  - Options: **A**, a ±15 min/night swing limit plus smaller debt payback when SRI is low; **B (recommended)**, a weekly
    anchor (moves ≤ 15 min a week) plus a small nudge (≤ 20–30 min, ≤ 15 min change a night) that shrinks when SRI is low.
  - It's a live-app change, so it needs his go. It could be a small round before v3, and it covers "best bed window".
- **Muscle map (v4.0)** (17:19):
  - research-backed weekly-set figures per muscle group (hypertrophy, maintenance, minimum effective dose);
  - two views, toggleable or combined: **hypertrophy** (groups against set requirements, showing focus) and **recovery**
    (sets weighted by heaviness with a half-life decay, to spot overwork);
  - every targetable muscle;
  - each workout maps main + supporting muscles.
  - Today: 9 groups, primary muscles only, RIR-weighted hard sets, a weekly per-muscle count exists.
  - Open: the mapping source, the set figures, what counts as "heaviness", Garmin-recorded vs logged sets.
- **v5.0 Tidy Up (Parked):** the earlier text-fit and layout items may be obsolete after v9.x. New item: a focused
  styling review of the Longevity page ("lost a little bit of its focus", nothing major).

## Recorded since (19 Nov, r39): Steven shaped the v3.0 subtasks

- **Push notifications** (15:05): **web app push, no APK for now** ("Web app is fine for now"). "Yes to the rest" moves
  these into agreed:
  - the monthly report as a push;
  - an on/off switch per type;
  - quiet hours;
  - a delivery log.

  **Still open: the exact bedtime lead time** within his 1–2 h (60/90/120). "Yes to the rest" didn't pick a number, so
  the suggestion is a setting that starts at 90 min.
- **Monthly deep dive** (15:04, his wording "Monthly"):
  - covers VO₂ max, resting HR, the HRV trend, sleep, training load and the month's strongest patterns;
  - **plus** his bedtimes, any trends noticed this period and a summary of his activities ("all of that type of stuff");
  - **excludes Longevity** ("that has its own home and updates weekly");
  - the Sunday review's scope is unchanged.

  Still open: whether each report also gets its own page, and which model writes them.
- **Journal: yes. Illness/travel mode: yes** (15:02).
- **Muscle map** moves to v4.0 as its own subtask ("Muscle map (recovery + hypertrophy)"). He has thoughts to add,
  linked to hypertrophy as well as recovery.
- **Best bed window: still open.** He asked how it differs from what Ember has now. The answer given:
  - the existing planner (`planner()` in `public/model.js`, F-SLP-4) sets **how much** sleep he needs tonight. That's his
    usual + 30 min (at least 7 h), plus 25% of the weighted debt up to 45 min, minus naps, plus 15 min on a high-load
    day, divided by sleep efficiency. It counts back from his median wake time and is clamped to −30/+15 min around his
    usual bedtime;
  - a bed window would learn **when** from his outcomes, replacing the "usual bedtime" anchor;
  - the difference is small, and the coach's pattern-finding would surface a better bedtime anyway.

  **Suggested: drop it as a separate feature.** His call.
- The subtask is renamed **"Journal, illness/travel mode, bed window"**. The AI coach subtask has no comment from him yet.

## Recorded since (19 Nov, r38): Steven's decisions and plan spec

**v3.0 coach: option B chosen (13:58).** This is not a build go-ahead; he gives that on the top-level v3.0 task once the
subtasks are shaped.
- The coach opens as a **WHOOP-style sheet**. He can minimise it to check the page it's commenting on, then bring it back
  up to ask questions. His reason: that's smoother than navigating pages.
- **At build time, principle 1 must change in all three places:** `CLAUDE.md`, the About page in `public/app.js` and the
  README notes. Pop-up sheets become allowed for Settings, ⓘ **and the coach**. Not edited now.
- "Coach as a page" (section 1's recommendation, option A) is superseded where it differs.

**v3.0 agreed list split into subtasks (13:58).** He asked for one subtask per area, each listing only what's agreed so
he can shape them:
- Push notifications
- AI coach (sheet)
- Sunday review + monthly deep dive
- Still to decide: journal, illness/travel mode, best bed window, muscle map

**Native / alarms (13:53):** "it doesn't need to set my alarm or anything – this entire app is guidance, it's up to me to
change the behaviours". That removes the exact-alarm reason for a native app, which weakens v3 option C.

**v4.0 plans spec (13:53), which replaces the plan design in section 2 where they differ:**
- **A plan is a list of specific pieces.** Each piece is picked from a **grouped dropdown** (e.g. Sleep → sleep
  improvement, Training → lifting minutes) with a **value** for it. All the pieces together form the plan.
- **Each piece is measured separately.** The plan is **achieved when all its pieces are met**.
- **The AI builds plans through the same configuration**, the same pieces and values, and a plan is stored as that
  structured configuration. It's **never just a memory, a prompt or free text**.
- **One plan at a time.** A new plan supersedes the old one, and that must be shown as an explicit decision (a confirm
  step that says the current plan will end).
- **Guidance only:** no alarms and nothing on the phone set for him. The app guides; he changes the behaviours.
- **His examples were shapes, not a list.** The flight, wake-time, VO₂ max, strength-minutes, general-fitness and padel
  examples show the kinds of plan. They aren't the required catalogue, and the "Garmin limits" noted against them in
  section 2 aren't constraints on the design.
- Still agreed from 13:08:
  - pieces are measured from what Ember records or shows, with no manual entry except possibly the journal;
  - pushes and the coach acknowledge the plan only when relevant, credit progress, never nag about a miss, and don't
    over-serve it.

## Short answers

- **The WHOOP coach pattern fits Ember**, with one small change to match the app principles:
  - a **Daily Outlook** card on Today opens the coach page, with today's outlook as the first message and chat under it;
  - each tab and each activity page gets an **inline coach line** above the bottom bar; tap it to read the full
    insight and ask follow-ups;
  - a **small round coach button** sits bottom-right on every page and stays small when there's nothing worth saying.
  - The one change: where WHOOP slides up a sheet, Ember opens the coach **as a page with Back** (principle 1). I
    recommend that rather than adding a third kind of pop-up.
- **AI cost goes up because the chat is now central.** A multi-turn conversation resends its history on every turn.
  - The recommended mix is now **≈ $16–20 a month**: $16 if prompt caching works as expected within a conversation, $20
    worst case. It was $13.56.
  - Opus throughout would be **≈ $37 a month** worst case.
  - A Worker cap (e.g. $25) still bounds it.
- **Plans from a sentence work, and nearly all of them measure themselves from Garmin data.** "Up at 4 am for
  Tuesday's flight", "wake at 6 am", "VO₂ max", "strength minutes", "general fitness" and "green recovery before
  Saturday's padel" all map to targets Ember already reads. Garmin is the limit in two places:
  - VO₂ max only updates from outdoor runs/walks/rides with GPS (padel and lifting never move it);
  - nothing sees light, alcohol or caffeine without the journal.
- **Prompts mention a plan only when it's useful.** Ember's code decides first and the AI only writes the line:
  - progress gets credited ("that lift makes 60 of 90 strength minutes");
  - a miss is never mentioned when nothing can be done about it, so no "no strength today" at bedtime;
  - at most one plan mention a day outside the Sunday review.
- **v3 or v4: it straddles.** v3 builds the coach and the plan "hooks" (the relevance rules). The plan engine with
  sentence-to-plan comes as **v4 round 1**, straight after v3, because it needs the coach chat to exist.
- **APK and self-contained: mostly no, and it wouldn't save money.**
  - Ember's calculations **already run on your phone** (`model.js` in the app). Cloudflare only syncs Garmin, stores
    your history and serves it, all on the free plan.
  - Moving the sync and storage onto the phone would make them **less** reliable (Xiaomi kills background work), and
    would put your only copy of history at risk if the phone is lost or reset.
  - The AI key can't safely live inside an APK.
  - What a native app could add on the phone: an offline copy of your data, an exact local bedtime/wake alarm, and
    local notifications.
  - **Recommendation:** keep Cloudflare as the backend. If you want offline viewing, the PWA can do that too.

## 1. The coach, the WHOOP way, in Ember terms

### What WHOOP does (from your three screenshots)
- **Home:** "Steven's Daily Outlook" is a full-width card under the three rings, and a round coach button floats
  bottom-right next to the tab bar.
- **Sleep detail:** a coach bar sits above the bottom edge: "Hi Steven, your high-effort evening left your sleep need
  outpacing your sl…" with a ^ to expand.
- **Stress Monitor:** nothing to say, so it shows only the small round button.

### Ember's version

| Where | What you see | Tap |
|---|---|---|
| **Today** (under the readiness ring and four rings) | A **Daily Outlook** card: "Your outlook for Thu" + one line ("Recovery's middling after a late padel night; keep today easy and bed by 23:00") | Opens **Coach** (`#coach/outlook/<date>`): the full outlook as the first message (recovery, what to focus on today, plan progress if relevant), then a reply box |
| **Sleep, Training, Longevity tabs; each activity page; Bedtime planner** | When there's something worth saying, a **coach line** above the bottom: one sentence, ellipsised, with › | Opens **Coach** for that context (`#coach/sleep/<date>`, `#coach/act/<id>`…): the full insight, its evidence ("12 nights vs 31, −9 ms", source), one thing to try, then the reply box |
| **Every page** | A **small round coach button** bottom-right when there's nothing new | Opens **Coach** with the page's context loaded and suggested questions ("Why is my HRV down this week?") |
| **Push notifications** | The teaser line from round 2 | Opens the same Coach page the line would |

**The rules for the line** (so it stays small most of the time):
- shown only if the daily pass or an event produced an insight for **that** page today that you haven't opened;
- once you've read it, the page goes back to the small button until something new comes in;
- never a restated number. If the only thing to say is "your sleep score was 83", nothing shows.

### Fit with the three app principles (honestly)
1. **One navigation rule:** WHOOP's bar slides up into a sheet. Ember's rule allows pop-up sheets only for Settings
   and ⓘ, and says nothing expands in place. Two ways to resolve it:
   - **(Recommended) Coach is a page.** The line or button opens `#coach/...` with Back, like every other tap in Ember.
     The line itself never expands. The principle text gains one sentence: *"The coach button (bottom-right) and its
     one-line preview are the only floating control; tapping them opens the Coach page."* That edit goes in all three
     places (CLAUDE.md, the About page, the README).
   - **Make the coach a third allowed sheet** (closer to WHOOP: half-height, swipe down to close). This changes the
     principle itself: "sheets for Settings, ⓘ and the coach". It's slightly quicker to dip in and out of, but it breaks
     the "everything is a page with Back" idea that keeps Ember predictable.
2. **Explanations on tap:** the coach doesn't replace the ⓘ. The ⓘ stays "what this number is and how it's worked
   out"; the coach is "what it means for you and what to do".
3. **Readable charts:** a coach message that references a pattern can include one small chart. It follows the same
   chart rules (axis units, one reference band, caption).

### What feeds the coach (unchanged from round 2, plus plans)
- The pattern finder (Ember's code) and the evidence notes.
- **Active plans with their relevance flags** (see 2).
- The daily pass writes the Outlook and every page's line in one call.
- Event insights (after a workout, at the bedtime lead time, the afternoon refresh) update the relevant lines.
- Chat turns use the page's context plus the conversation so far.

### Re-costing (the chat is now the main surface)
Changes from round 2:
- the daily pass grows by about 2k tokens for plans (30k → 32k in);
- chat is modelled as **2 conversations a day of 3 turns each**, where each turn resends the history;
- plans built from a sentence add about 4 a month, on Opus.

**Chat, per conversation:** turn inputs are 20k, 22k and 24k = **66k in** and 3 × 1k = **3k out**. Two a day = **132k in,
6k out**.

On **Sonnet 5.5** ($2 in / $10 out per million):
- Daily pass: 32,000 × $2/1M = $0.064 + 4,000 × $10/1M = $0.040 → **$0.104/day → $3.12/month**
- Events (3/day): 18,000 × $2/1M = $0.036 + 1,500 × $10/1M = $0.015 → $0.051 × 3 = **$0.153/day → $4.59/month**
- Chat, worst case (no cache): 132,000 × $2/1M = $0.264 + 6,000 × $10/1M = $0.060 → **$0.324/day → $9.72/month**
- Chat with prompt caching. Turns minutes apart hit the 5-minute cache: reads at $0.10/M, writes at 1.25 × $2 = $2.50/M.
  - Turn 1: 20k written = $0.050.
  - Turn 2: 20k read ($0.002) + 2k written ($0.005) = $0.007.
  - Turn 3: 22k read ($0.0022) + 2k written ($0.005) = $0.0072.
  - Total ≈ $0.064 a conversation × 2 = $0.128, plus $0.060 output = **$0.188/day → $5.64/month**

On **Opus 5.5** (reports and plan-building):
- Sunday review $0.95/month and monthly deep dive $0.52/month (unchanged).
- Plans from a sentence: 30,000 × $4/1M = $0.120 + 4,000 × $20/1M = $0.080 → $0.20 × 4 = **$0.80/month**.

| Option | Sum | Per month |
|---|---|---|
| **Mix (recommended), with caching** | 3.12 + 4.59 + 5.64 + 0.95 + 0.52 + 0.80 | **≈ $15.62** |
| **Mix, worst case** | 3.12 + 4.59 + 9.72 + 0.95 + 0.52 + 0.80 | **≈ $19.70** |
| Opus throughout, worst case | (3.12 + 4.59 + 9.72) × 2 + 0.95 + 0.52 + 0.80 | ≈ $37.13 |
| Opus throughout, with caching | (3.12 + 4.59 + 5.64) × 2 + 2.27 | ≈ $28.97 |
| Haiku daily + Opus reports (not recommended: restates numbers) | (3.12 + 4.59 + 9.72) ÷ 20 + 2.27 | ≈ $3.14 |

- Every extra conversation a day (3 turns) adds about $2.82 a month on Sonnet with caching ($0.094 a day) or $4.86
  worst case ($0.162 a day); double that on Opus.
- The cap in the Worker (e.g. $25) switches to template text when it's reached, and the coach says so.
- Workers and D1 stay on the free plan.

## 2. Plans tied into the AI (v4.0 × v3.0)

### How a plan gets made
1. You type (or say) it in the Coach or on the Plans page: "I have an early flight next Tuesday and need to be up at
   4 am."
2. The AI (Opus, a few times a month) turns it into a **structured plan**: type, dates, daily or weekly targets, what
   counts as progress, and the end.
3. Ember's code checks it against **safety rules**:
   - sleep shifts no more than 30 min a day;
   - training step-ups no more than ~10–15% a week;
   - no stepping up while the load ratio is over 1.3 or the health monitor is red;
   - one new habit at a time.
4. You see it as a plan page: **Start**, **Edit**, or **Not now**. Nothing starts without your tap.
5. It's stored in D1 and measured automatically every sync. Plans end on their date or when you stop them, and the
   Sunday review shows how they went.

### The plans you named

| Your sentence | What the plan sets | Measured automatically from | Where Garmin is the limit |
|---|---|---|---|
| **"Early flight next Tuesday, up at 4 am"** | A day-by-day bed and wake schedule moving earlier by **20–30 min a day**. From your usual ~07:20 wake that's 3 h 20 m to cover, more than 5 days can shift comfortably, so it plans the most it can (to about 05:15–05:30 by Monday) and treats Monday night as a short night, with tips: morning light, no caffeine after 13:00, an early dinner. Bedtime pushes follow the schedule | Garmin sleep start/end each morning; bedtime kept vs plan | Garmin can't see light exposure or caffeine. A PWA can't set your phone's alarm (a native app could), so you set the alarm yourself |
| **"Start moving my wake time to 6 am"** | Wake 15 min earlier every 2–3 days until 06:00, weekends included (a fixed wake anchors the body clock); bedtime target = wake − your sleep need | Garmin wake time and sleep duration; sleep regularity | Garmin's wake time is when it thinks you woke, which can differ a little from when you got up |
| **"Improve my VO₂ max"** | Weekly: 1 interval session (e.g. 4×4 min at zone 4–5) + 90–150 min of zone 2, built up over 8–12 weeks | Zone minutes from Garmin HR in every activity; Garmin's VO₂ max as the outcome | **VO₂ max only updates from outdoor runs, walks or rides with GPS and HR.** Padel, lifting and indoor sessions never move the number, so the plan counts the training (zone minutes) and treats VO₂ max as slow-moving. It changes over weeks, not days |
| **"Improve my strength training minutes"** | Weekly strength minutes from your 8-week median + one step (e.g. 45 → 60 → 90), and sessions per week | Garmin activities recorded as Strength (duration); hard sets if you log them (optional) | Only sessions recorded on the watch as Strength count. A session not started on the watch is invisible |
| **"Improve general fitness"** | A balanced weekly set: about 150 min moderate or 75 min vigorous (WHO), 2 strength sessions, a steps target, a strain-band day count | Garmin zone minutes, activities, steps; resting HR trend as the outcome | None beyond the above; resting HR is overnight only |
| **"High chance of green recovery before Saturday's padel"** | An event plan for the 3 days before: last hard session by Wednesday, Thursday easy, bed by your best-window time Thu and Fri, sleep ≥ need, steps but no big efforts Friday. It shows **your own odds**: of past days that met these conditions, X% were green (Ember's "good" band) | Garmin activities, strain, sleep and bedtime; Ember readiness on Saturday morning | It raises the odds, it can't guarantee them. Alcohol and late meals, often the biggest factors, only count if you use the journal. "Green" is Ember's readiness band, not WHOOP's |

**No manual entry** except the optional journal: everything above is read from Garmin through the existing sync, or
worked out by Ember. Logging sets stays optional and only adds detail to strength plans.

### "Don't over serve it": when prompts mention a plan
Ember's code (not the AI) sets a **plan flag** for each push and coach line. The AI may write a plan line **only** when
the flag is set, and at most one.
1. **Credit progress:** a session or night that moves a plan forward. "That lift makes 60 of 90 strength minutes this
   week." "Third night on the new bedtime: wake time is now 06:30."
2. **A decision now affects the plan:** the bedtime push on a sleep-shift plan uses the plan's bedtime ("Bed at 22:15
   tonight keeps the flight plan on track"); the morning outlook before the padel event says "easy day today".
3. **At risk, recoverable and actionable now:** e.g. Thursday afternoon on a 2-session week with 0 done, when a session
   still fits today. Not at bedtime, and not when the week can still be made up.

What it never does:
- mention a miss when nothing can be done (no "no strength today" at bedtime: weekly targets are judged on the week's
  pace, not each day);
- repeat a plan line that already appeared in today's earlier push or outlook;
- mention plans in illness/travel mode (paused).

Frequency: **≤ 1 plan mention a day** in pushes and lines, plus the Sunday review's full plan section. A plan with
nothing new stays quiet.

### v3 or v4?
It straddles. Recommended order:
- **v3 rounds 1–4** (push, pattern engine + journal, coach, Ask + reports) build the coach and the **plan hooks**: an
  "active plans" slot in the AI context and the relevance-flag rules, with no plans yet.
- **v4 round 1:** the plan engine, covering sentence-to-plan in the coach, sleep-shift and event plans, and the weekly
  target plans from the v4 research (pick targets or a goal). Plans show on Today, in the pushes (by the rules above)
  and in the Sunday review.
- **v4 round 2:** Longevity-led plans and the HRV keep-or-swap check, then the muscle map and the rest of v4 as before.

Building the plan engine before the coach would mean building plan-making twice: once as forms, again as chat.

## 3. "If we went APK, could most of the processing be self-contained instead of Cloudflare?"

**What runs where today:** Cloudflare (one Worker + D1, free plan) does three jobs:
- the **Garmin sync** every 15 minutes, with the Garmin Personal API key held as a Worker secret (not your Garmin login);
- **storing your history**: D1 is your only copy of data Garmin no longer serves;
- **serving it** to the app.

**All the calculations** (readiness, strain, sleep need, Longevity, the charts) already run **on your phone**, in the
app's own code (`model.js`).

| Piece | Could it move onto the phone? | Should it? |
|---|---|---|
| Calculations | Already there | No change |
| Garmin sync every 15 min | Technically yes (the app would call Garmin itself) | **No.** Android lets apps run background jobs at most every 15 min, Doze defers them, and Xiaomi's battery saver kills them. Syncs would be patchy while the phone sleeps, which is when sleep data lands. The Garmin key would also live on the phone |
| History (D1) | A **copy** could live on the phone (SQLite) for offline viewing | **Never move it.** It's your only copy of history Garmin no longer serves. A lost, reset or replaced phone would lose it. D1 stays the master |
| AI calls | Not safely | **No.** An API key inside an APK can be pulled out by anyone with the file, and the monthly cap must be enforced somewhere you can't bypass by accident. Calls stay in the Worker |
| Push | A native app can show **local** notifications (exact bedtime/wake alarms from your plan) | **Partly.** Morning and post-workout pushes depend on the sync noticing new data, so they still come from the server. The bedtime reminder could be local and exact |
| Laptop view (1280 px) | Lost if everything lived on the phone | Keep the web version |

**Pros of self-contained:** works offline; your data isn't stored with a cloud provider. **Cons:** less reliable sync,
risk to your only history, no laptop/other-device view, the AI still needs a server, and about **3–4 extra rounds** to
rebuild the sync and storage on the phone. It **saves no money**, because Cloudflare already costs £0.

**Recommendation:** keep Cloudflare as the backend. If you go native later (option C), use it for the things only native
does: exact local alarms for the sleep-shift plans, per-type notification channels, an offline copy of your data.
Offline viewing of the last-synced data is also possible in the PWA itself (the service worker can keep the last
`/api/data`), at no extra cost.

## 4. Updated options (for when you say go, after v2.0)

| | What | AI running cost | Build |
|---|---|---|---|
| **A (recommended)** | PWA push; v3 rounds 1–4 with the coach as a **page** (Daily Outlook, page lines, small button); Sonnet 5.5 for the outlook, lines and chat, Opus 5.5 for the Sunday review, monthly deep dive and plan-building; plan hooks in v3; the plan engine as v4 round 1 | **≈ $16–20 a month** (cap $25) | 4 rounds (v3) + 1 (v4 plans) |
| **B** | As A, but the coach opens as a **sheet** like WHOOP (principle 1 changed in CLAUDE.md, the About page and the README) | Same as A | Same |
| **C** | As A, plus a **Capacitor app**: exact on-phone bed/wake alarms for sleep-shift plans, per-type notification channels, offline copy. The backend stays on Cloudflare | Same as A | +1–2 rounds, APK to sideload |

Opus throughout instead of the mix would be about **$29–37 a month** under any of the three. The round-3 side-by-side
test (~$1) is still the way to decide that on real output.
