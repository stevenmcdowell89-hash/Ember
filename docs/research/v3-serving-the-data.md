# Ember v3.0 "Serving the data": research (no build)

Todoist task `6j39R64mpgQfcfQg`, worker session_01Rng7AKEUjraeSkzkNQnWH7, 17 Nov 2026. Steven (22:36): push notifications
(morning after sleep is recorded, after any workout, coming up to bed time, each with information) and AI in the app
(insights across the platform; reviews of last night's sleep, an activity, the day so far, the plan for bed). Research
only. **Nothing is built until he says so, after v2.0.**

> **Follow-up (18 Nov):** Steven's answers and the new questions (APK vs PWA, push design, Opus vs Sonnet vs Haiku,
> the extra features, an updated plan) are in [`v3-followup-push-ai.md`](v3-followup-push-ai.md). Where they differ, the
> follow-up wins (e.g. bedtime push 60–120 min before a bedtime he sets; push text is a short prompt, not the data). Example figures are his real data on 17 Nov, read-only.

## 1. Push notifications

### How it works for Ember as it is (PWA + one Worker + D1)
- **Web Push** is the standard way: the installed PWA asks once for permission and registers a push subscription (an
  endpoint at Google's push service, FCM, plus two keys). Ember stores it in D1. The `push_sub` table already exists
  from round 3, so no migration.
- The Worker sends a push by signing a short JWT with a **VAPID** key pair (ES256) and encrypting the payload
  (RFC 8291, aes128gcm). Both run on Workers' built-in WebCrypto, so no paid service is needed. Either use a small
  dependency-free library or about 150 lines of our own code.
- The service worker (`sw.js`) gets a `push` handler that shows the notification and a `notificationclick` handler that
  opens the right Ember page (e.g. `#night/<date>`, `#act/<id>`, `#bedtime`). That keeps the one-navigation rule.
- **Secrets:** `VAPID_PRIVATE` as a Worker secret (Steven adds it, or the worker generates it and sets it with
  `wrangler secret put`); the public key is in the app. Nothing secret goes in the repo.
- **Settings:** an on/off switch per notification type, and quiet hours.

### Reliability on Android Chrome and Xiaomi (HyperOS/MIUI)
- On stock Android, Web Push to an installed PWA (a WebAPK) arrives like a normal app notification, usually within
  seconds. Chrome doesn't need to be open.
- **Xiaomi is the weak spot.** HyperOS battery management can delay or drop background work from Chrome, the same
  issue that delayed Garmin Connect's sync (round 7). One-off phone settings fix most of it:
  - Settings → Apps → **Chrome** (and the Ember app entry, if HyperOS lists it) → Battery saver → **No restrictions**;
  - **Autostart** on;
  - notifications allowed for Ember;
  - optionally, lock Chrome in recent apps.
- **High-urgency** pushes (`Urgency: high`, used sparingly) get through Doze better. A TTL makes stale pushes expire:
  a bedtime nudge that arrives at 01:00 is worse than none.
- Expect occasional delays on Xiaomi even with these settings. We'd log each send and its push-service status in D1,
  so we can see whether pushes were sent on time and whether the phone was the delay.

### The three triggers (all run at the end of the 15-minute cron sync)
| Notification | How Ember knows | Guard rails |
|---|---|---|
| **Morning: sleep recorded** | The sync writes today's `sTotal` / sleep score for the first time (it was missing on the previous run), and HRV for last night is there | Once per date (meta `push_sent`); only after wake; wait up to 30 min for HRV, then send without it |
| **After a workout** | A new activity id appears in `act` | Once per activity id; wait for the recording (`act_stream`, fetched 3 per sync) up to ~20 min so strain is real, else send the zone estimate and say so; for strength, say "log your sets" |
| **Coming up to bed time** | The bedtime planner's suggested bedtime (today: **23:23**) minus a lead time (30 min default) | Once per night; skip if already asleep (HR/sleep data) or if quiet hours |

The cron runs every 15 minutes, so a push lands up to 15 minutes after the trigger. 15 minutes is fine to start; a
tighter bedtime nudge could add a second cron offset by 7 minutes.

### What each would say (his real data, 17 Nov)
- **Morning (≈ 07:30):** "Readiness 71%, well recovered. Slept 6h 12m of 7h 10m needed; sleep debt 1h 42m.
  Today: Build, strain 12.5–15.5." → opens Today.
- **After the 13:23 lift:** "Strength 29 min: strain 8.3 (+1.6 to your day). 7.9 hard sets, shoulders and triceps
  most. Day 11.3 of a 12.5–15.5 target." For an unlogged lift: "Strength 29 min: strain 5.7 from heart rate. Log your
  sets to count the lifting." → opens the session.
- **Bedtime (22:53):** "Bed by 23:23 for 7h 31m before 07:22. Sleep debt 1h 42m: tonight pays back about 25 min." →
  opens Bedtime.
- Optional extras worth considering: health monitor amber/red in the morning; "your 8 Nov run gave VO₂ max 41" when
  Garmin updates it; the Sunday weekly review.

### Costs and effort
- **Cost: £0.** Push services are free; the cron already runs; Workers free plan (100k requests/day, cron triggers, D1
  5 GB / 5M reads a day) has plenty of headroom (≈ 3–6 pushes a day).
- **Effort: about 1 round** (keys, subscribe flow, sw.js handlers, the three triggers with dedupe, settings, a test
  button in sample mode), plus Steven doing the Xiaomi settings once.

## 2. AI insights with the Claude API

### What it would do
- **Sleep review** (morning): last night against his normal and need, what likely moved it (from Ember's existing
  "why it moved" pairs), and one thing for tonight.
- **Activity review** (after a session): strain and load against his last 5, what drove it (HR part vs logged sets),
  where it leaves the day against the target.
- **Day so far** (on demand): strain vs target by now, Body Battery, stress, what fits for the rest of the day.
- **Bed plan** (evening): bedtime, debt payback, what today's load means for tonight's need.
- **Ask Ember** (later): a question box on any page ("why is my HRV down this week?").
- The texts can also fill the push notifications, but the notification text should stay template-based (free,
  instant, no API dependency) with "tap for your review" opening the AI text.

### Which model
| Model | $ per 1M in / out | Fit |
|---|---|---|
| Claude Haiku 5.5 | $0.10 / $0.50 | Cheapest; fine for short rewrites, weaker on careful health reasoning across many numbers |
| Claude Sonnet 5.5 | $2 / $10 | Strong and fast; a sound middle choice |
| **Claude Opus 5.5** | $4 / $20 | Best reasoning per $ of the current line; recommended for reviews that must be right about his numbers |
| Claude Fable 5.2 | $8 / $40 | Most capable; overkill for four short reviews a day |

**Recommendation: Opus 5.5 at low–medium effort** for all four reviews. At his volume the gap to Sonnet is about $4 a
month, and accuracy on numbers matters more than the saving.

### Cost per day and month (arithmetic)
Assumptions per review: ~6,000 tokens of fixed instructions + Ember's formula notes, ~3,000 tokens of his data
(structured JSON for the relevant days), ~1,000 output tokens including thinking. Reviews are hours apart, so the
5-minute prompt cache rarely hits; costs below assume **no cache** (the worst case). Volume: sleep 1 + activity ~1 +
day-so-far 2 + bed 1 = **5 reviews a day**.
- Opus 5.5: input 9,000 × $4/1M = $0.036; output 1,000 × $20/1M = $0.020 → **$0.056 a review** → × 5 = **$0.28 a
  day** → × 30 = **≈ $8.40 a month**.
- Sonnet 5.5: 9,000 × $2/1M = $0.018 + 1,000 × $10/1M = $0.010 → $0.028 → $0.14/day → **≈ $4.20 a month**.
- Haiku 5.5: 9,000 × $0.10/1M = $0.0009 + 1,000 × $0.50/1M = $0.0005 → $0.0014 → **≈ $0.21 a month**.
- Fable 5.2: 9,000 × $8/1M = $0.072 + 1,000 × $40/1M = $0.040 → $0.112 → **≈ $16.80 a month**.
- Adding "Ask Ember" at 5 questions a day on Opus roughly doubles it (≈ $17 a month). A hard monthly cap in the
  Worker (count tokens in D1, stop at e.g. $15) keeps it bounded.
- Reviews are generated once and stored in D1, so reopening a page costs nothing. Workers and D1 stay on the free plan.

### Grounding: no made-up numbers
- The Worker builds a **structured context** from Ember's own model (the same numbers the pages show): today's
  readiness and its parts, last night's sleep vs need, the session's strain/load/zones/sets, his 60-day normals, the
  target band, the health monitor, and the "why it moved" pairs with their counts.
- The prompt says: use only numbers present in the context; name the number you rely on; if something isn't in the
  context, say it isn't known. Output as **structured JSON** (`output_config.format`): headline, 2–4 points each with
  the figures used and the formula id (e.g. `STRAIN-4`, `SLP-5`), one action.
- The Worker then **checks every number** in the output against the context (tolerance for rounding). A review that
  cites an unknown number is regenerated once, then shown without that point. The app shows "Numbers used" under
  each review, linking to the formula page (ⓘ rule).
- Ember's formula log text goes in the fixed part of the prompt, so the model explains with Ember's own definitions.

### Caching
- Prompt caching only helps when calls are close together (5-minute TTL, or 1-hour at a higher write price). Day-so-far
  questions asked in a row will hit it; the four daily reviews mostly won't. It's a small saving either way at this volume.
- Results are cached in D1 by (type, date or activity id, data version), so a review is only regenerated when its
  inputs change (e.g. the recording arrives, sets are logged).

### Safety and medical boundaries
- The reviews are coaching and explanation, not diagnosis. The prompt rules out diagnosing, naming conditions, or
  advising on medication.
- For signals that could be illness (health monitor red, resting HR +2 SD two mornings, very low HRV), the review says
  what changed and suggests rest. If it persists, or if there are symptoms (chest pain, breathlessness, fainting), it
  suggests seeing a GP, with fixed wording written by us, not generated.
- Claude may decline some requests (`stop_reason: "refusal"`); the app falls back to the template text.

### Privacy: what sending his data to the Anthropic API means
- Each review sends the structured context (health numbers, dates, session details; **no name, email or Garmin
  credentials**) from the Worker to Anthropic's API over HTTPS.
- Under Anthropic's commercial API terms, API inputs and outputs are **not used to train models** by default.
  Anthropic keeps them for a limited period for abuse and safety monitoring, then deletes them. The exact retention
  should be checked against Anthropic's current privacy and data-retention pages before go-live; it's his health data.
- The key (`ANTHROPIC_API_KEY`) would be a **Cloudflare Worker secret that Steven adds**, on his own Anthropic Console
  account with billing and a monthly spend limit. Nothing goes in the repo.
- An **off switch**: with AI off, nothing leaves Cloudflare except the Garmin sync.

## 3. Other ideas (short)
| Idea | Seen in | Why it's useful for him | Effort |
|---|---|---|---|
| Evening journal, 1 tap (alcohol, late meal, caffeine, travel, ill) | WHOOP, Bevel | Powers "what moves your recovery" with behaviours, not just training; the strongest WHOOP feature | 1 round; needs him to tap most days |
| Strain coach during the day | WHOOP | "3.2 strain left to hit Build": a live push when he's close, or after a session | Small once push exists |
| Sleep planner push with a wind-down reminder | WHOOP, Oura | A second, earlier nudge (60 min) if he wants it | Tiny |
| Weekly review push on Sunday | WHOOP, Oura | Already built in-app (`#week`); push makes it land | Tiny |
| Training-readiness gate for lifts | Athlytic, Bevel | "Heavy lift fits / keep it to technique" from readiness + yesterday's legs/upper hard sets | Small (uses v2 data) |
| Progressive overload hints | Strong, Hevy, Bevel | "Last time 4×10 @ 42.5, reps left 2–3: try 45 kg" on the log screen | Small–medium |
| Muscle recovery map | Fitbod | Per-muscle "recovered / still loaded" from hard sets and time since | Medium |
| HRV-guided week plan | Athlytic, research (Kiviniemi) | Suggests which days to go hard this week from the HRV trend | Medium |
| Illness / travel mode | WHOOP, Garmin | Pauses targets and streaks; explains low readiness | Small |
| Best bed window | Oura chronotype | Shows his best bed window from his own HRV/sleep-score data | Medium |
| Monthly "fitness report" | Garmin, WHOOP | VO₂ max, resting HR, Longevity factors over the month, in plain words | Small with AI |

## 4. Suggested v3.0 plan
1. **Round 1: push notifications** (morning, after workout, bedtime; templates from Ember's numbers; settings;
   delivery log). Free. Steven does the Xiaomi settings once.
2. **Round 2: AI reviews**: sleep, activity, day so far, bed plan; structured context, number checking, stored
   results, spend cap, off switch. Needs his API key as a Worker secret.
3. **Round 3: insights across the app**: AI text on the weekly review and Longevity, the 1-tap journal feeding "what
   moves your recovery", training-readiness for lifts.
4. **Round 4 (optional): "Ask Ember"** chat on any page.

**Decision (when v2 is done)**
- **A (recommended):** rounds 1–3 in order, Opus 5.5 for reviews (≈ $8–9 a month), templates for the pushes.
- **B:** the same with Sonnet 5.5 (≈ $4 a month); slightly less careful explanations.
- **C:** push only, no AI (free); revisit AI later.
