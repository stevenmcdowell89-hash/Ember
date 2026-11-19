# Ember v3.0 follow-up: rich push, app wrapper, AI model and the extra features (research, no build)

> **Hard rule added 19 Nov 2026 20:04 (Steven): nothing depends on AI.** Everything except AI-only features (the chat) must
> work fully without AI; AI only enriches. Pushes, reports, insights and the bedtime planner are decided, worded and linked
> by Ember's code; an AI teaser or paragraph is optional and fails soft (timeout, no budget, off switch → the code-written
> version goes out unchanged). Where this document says "the AI writes the notification text", read "the code writes it;
> AI may add a line". Built that way from v10.0 (`docs/handovers/HANDOVER-r44.md`).

> **Update (19 Nov, r35):** the WHOOP-style coach, plans tied into the AI and the "self-contained APK" question are in
> [`v3-v4-ai-plans.md`](v3-v4-ai-plans.md). Where they differ, that file wins.

Todoist task `6j39R64mpgQfcfQg`, worker session_01Rng7AEpfuHgzP8E3Mu12NM, 18 Nov 2026. Answers Steven's comment of
18 Nov 22:41 UTC on the first round of research (`v3-serving-the-data.md`). Research only: no app code, no deploy, nothing
written to his D1. Nothing here is decided for him.

## Short answers

- **Rich push without an APK? Yes.** Ember's installed web app can already show notifications that open a specific page
  (Sleep, Recovery, that workout), with up to 2 buttons and a picture. That's standard on Android Chrome. An APK wrapper
  (TWA) adds almost nothing to notifications. A full native app (Capacitor) adds per-type notification channels, an exact
  on-phone bedtime alarm and better odds on Xiaomi, for 1–2 extra rounds and ongoing upkeep.
  **Recommendation: web push first, with a delivery log; go native only if the log shows Xiaomi is losing pushes.**
- **Push as you set it:** morning and post-workout become a one-line prompt that opens Recovery/Sleep or the session;
  bedtime fires 60–120 min (you pick; 90 default) before a bedtime **you set**, and the push opens the planner so you
  can move it.
- **Why Opus?** Opus thinks harder and is better at judging which patterns in your data are real and which are noise.
  Sonnet is close behind, at half the price and faster. Haiku is very cheap but tends to restate numbers, which is the
  Garmin-style AI you don't want. With the statistics worked out by Ember's own code first, **Sonnet 5.5 can do the
  daily insights well**. I'd keep Opus 5.5 for the Sunday review and the monthly deep dive.
  **About $14 a month** for that mix, against about $25 for Opus throughout, $12 for Sonnet throughout and under $1 for
  Haiku. A one-off side-by-side test on a week of your data (about $1) would show the difference before we commit.
- **Evening journal:** worth it. Garmin can't see alcohol, late caffeine, late meals, travel or a stressful day, and
  those are often the biggest movers of HRV and sleep. Without the journal, the AI can't find them. It takes about 10
  seconds a night and can ride the bedtime push. It needs about 3–4 weeks of taps before the first findings.
- **Muscle recovery map:** a body diagram coloured by how loaded each muscle still is, from your logged hard sets. It's
  less useful when you follow a fixed routine. I'd fold it into v4.0 rather than v3.0.
- **HRV-guided plan:** a daily keep-or-swap rule for hard days, based on whether this morning's HRV is inside your
  normal band. It belongs in the v4.0 weekly plan as the daily check on that plan.
- **Best bed window:** the bedtime range your own history says gives your best sleep and next-day HRV. It would set the
  default bedtime in the planner and the bedtime push.
- **Illness/travel mode:** a switch (or a prompt when your resting HR and HRV look ill) that pauses targets and nudges,
  changes the wording to "rest", and keeps sick or jet-lagged days out of your normals and the AI's correlations.
- **Your yes/no, noted:** live strain nudge yes; Sunday review push yes; monthly deep-dive report yes; heavy-lift
  readiness and progressive-overload hints no (you're running a routine).

## 1. APK or PWA: can notifications be fully rich?

### What a PWA on Android Chrome can do today
Ember is already an installable PWA (`manifest.webmanifest`, `sw.js`). When it's installed from Chrome, Android mints a
**WebAPK**: a real app entry in the launcher and app settings, with its own notification permission. Web Push on it
supports:

| Feature | Android Chrome PWA | Notes |
|---|---|---|
| Open a specific page on tap | **Yes** | `notificationclick` focuses Ember and routes to `#readiness`, `#night/<date>`, `#act/<id>`, `#bedtime` |
| Action buttons | **Yes, up to 2** | e.g. "Sleep" / "Recovery", or "Review" / "Log sets"; each opens its own page |
| Big picture | **Yes** | `image`, shown when expanded; e.g. a small chart rendered by the Worker |
| Icon, badge, vibration, replace-in-place (`tag`) | **Yes** | one notification per type, updated rather than stacked |
| Works with the app closed | **Yes** | delivered by Google's push service (FCM) through Chrome |
| Separate notification channels per type (own sound, importance, mute) | **No** | Android groups a site's notifications; our own per-type switches in Settings cover it |
| Scheduled local notifications on the phone | **No** | the Notification Triggers API was abandoned; the Worker must send each push at the time |
| Inline reply, custom layouts, progress bars, home-screen widgets | **No** | native-only |
| Delivery on Xiaomi HyperOS | **Usually, sometimes late** | Chrome is the receiver, so battery saving on Chrome can delay it |

So the "link to a specific place in the app" part needs no APK. Those limits are Android/Chrome's, not Ember's.

### The three ways to ship it

| | PWA Web Push (as is) | TWA APK (Bubblewrap / PWABuilder) | Capacitor app |
|---|---|---|---|
| What it is | The installed web app | A thin Android app that opens the same site in Chrome, full screen | A native Android app with Ember's web code inside a WebView |
| Notifications | Rich: deep link, 2 buttons, image | Same as the PWA (Chrome still receives the push and shows it under the app's name) | Native: per-type channels, more buttons, big text/picture, exact local alarms |
| Bedtime reminder | Sent by the Worker cron (within 15 min of the time) | Same | Can be an **exact alarm set on the phone** from your planned bedtime, even offline |
| Xiaomi reliability | Depends on Chrome's battery settings | Same as the PWA | Better: high-priority FCM to its own app; still needs Autostart + No restrictions |
| Updates | Every Worker deploy, instantly | Site updates instantly; the APK rarely changes | Can load the live site, so most updates still land with a deploy; native changes need a new APK |
| Install | Already done (Chrome → Install) | Sideload the APK (allow "install unknown apps" once) or Play Store ($25 one-off) | Sideload or Play Store |
| Extra setup | VAPID key pair (Worker secret) | `assetlinks.json` served by the Worker, an APK signing key kept by you | Firebase project (free), FCM service-account key as a Worker secret, signing key, Android build tools |
| Cost | £0 | £0 (Play Store $25 optional) | £0 to run (FCM is free); Play Store $25 optional |
| Effort | **~1 round** (already planned) | **+½ round** | **+1–2 rounds**, then rebuild/sideload for native changes |
| Risk | Low | Low | Medium: a second codebase; our cloud sessions may need extra network access to download the Android build tools |

### Recommendation
1. **Build Web Push first** (the v3 round 1 already planned), with a delivery log in D1: when the Worker sent each push,
   what the push service answered, and when the notification was tapped.
2. Do the Xiaomi settings once (Chrome and the Ember app → Battery saver → No restrictions; Autostart on).
3. **After a week, read the log.** If pushes arrive on time, stop there. If Xiaomi is holding them, a **Capacitor app** is
   the step that actually changes delivery. A TWA alone wouldn't, because Chrome would still be the receiver.
4. A TWA is only worth it if you want an Ember APK for its own sake. It looks the same as the installed PWA.

## 2. The push design you set

All three are short prompts. The data stays in the app, and the page opens with its AI insight already written (see 3).

| Push | When | What it says (example) | Tap / buttons |
|---|---|---|---|
| **Morning** | First sync after last night's sleep and HRV land (wait up to 30 min for HRV); once per date; not before you wake | "Morning. Your recovery and sleep are ready." With AI on, one teaser line, e.g. "Deep sleep was your best in 3 weeks. See why." No figures dump. | Tap → **Recovery** (readiness page). Buttons: **Sleep** · **Recovery** |
| **After a workout** | New activity in the sync, waiting up to ~20 min for the recording; once per activity | "Strength session saved. Your review is ready." Unlogged lift: "Strength session saved. Log your sets to count it." | Tap → **that session**. Buttons: **Review** · **Log sets** (strength only) |
| **Bedtime** | **60–120 min before your planned bedtime** (you pick the lead; default 90 min) | "Bed at 23:00 is in 90 min. Plan tonight." AI teaser possible: "Big leg day: aim for the full 8 h tonight." | Tap → **Bedtime planner**, where you can move tonight's bedtime. Buttons: **Plan** · **Journal** (if the journal is on) |

**Planning the bedtime yourself**
- Settings gets **Planned bedtime**: one time for every night, or weeknight/weekend times. The planner page gets
  **"Tonight: 23:00 · change"**. Ember's suggestion (from sleep need, debt and wake time, later the best bed window)
  shows next to it as a suggestion, not the plan.
- The push uses **your** time. If you move tonight's bedtime after the push, nothing re-fires. An optional second nudge
  ("lights out in 15 min") is off by default.
- Skipped if you're already asleep, in quiet hours, or in illness/travel mode with nudges paused.

**Timing:** the cron runs every 15 minutes, so the Worker sends within 15 minutes of the trigger. That's fine with a
60–120 min lead. Only a Capacitor app could fire at the exact minute.

**Also on push** (from your yes list): the Sunday review (Sunday evening, opens `#week`), the monthly deep dive (1st of
the month), and the live strain nudge (at most once a day, e.g. "3.2 strain left to hit Build: a 30 min walk does it",
only if the day's target is reachable and it's before ~19:00).

**Settings:** an on/off switch per push type, lead time, quiet hours and "AI teaser lines" on/off.

## 3. The AI: which model, what it costs, and how it gives real insights

### Opus vs Sonnet vs Haiku in plain words (Claude 5 family, current prices)

| | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|
| Price per 1M tokens (in / out) | $0.10 / $0.50 | $2 / $10 | $4 / $20 |
| Model id | `claude-haiku-5-5` | `claude-sonnet-5-5` | `claude-opus-5-5` |
| What it's good at | Short, fast, templated writing; summaries | Strong reasoning on most tasks; fast | The deepest reasoning; weighing many signals, nuance, caveats |
| On this job | Tends to restate the numbers it's given ("HRV was 52 ms"). That's the Garmin Connect style you don't want. Fine for rewording a notification line | Explains precomputed patterns well and links them to research. Good for daily insights and chat | Best at choosing which of 20 candidate patterns actually matter, spotting lagged or combined effects, and writing a monthly story |
| Typical wait (rough, not measured) | 1–3 s | 5–15 s | 10–30 s |

The wait only matters for chat. Insights for pushes and pages are written by the cron before you open the app.

**The bigger lever isn't the model.** WHOOP-style insights come from **Ember's own code doing the statistics first**
(see below) and the model explaining them. A language model doing correlations over a raw table is slow, expensive and
unreliable at any tier. With the stats precomputed, the gap between Sonnet and Opus narrows a lot on daily work. Haiku
still struggles to say *why* something matters.

### Cost at the usage you described (the arithmetic)
The scope is bigger than in round 1: insights now feed every push and every section, plus chat and two reports.
Assumed volumes and sizes:
- **Daily insight pass** (1 a day, after the morning sync): writes the Recovery, Sleep, Training and Longevity insight
  boxes and the morning teaser in one call. In: 6k tokens of fixed instructions and evidence notes + 24k of data and
  precomputed patterns = 30k. Out: 4k.
- **Event insights** (3 a day: after a workout, bedtime, an afternoon "day so far" refresh). In: 18k. Out: 1.5k each.
- **Chat** (3 questions a day). In: 20k (page context + recent history). Out: 1k each.
- **Sunday review** (weekly). In: 40k. Out: 3k.
- **Monthly deep dive**. In: 80k. Out: 10k.
- No prompt-cache savings assumed (calls are hours apart), so these are worst-case. Stored results mean reopening a page
  costs nothing.

Per call on **Opus 5.5** ($4 in / $20 out per million):
- Daily pass: 30,000 × $4/1M = $0.120 + 4,000 × $20/1M = $0.080 → **$0.200**
- Event insight: 18,000 × $4/1M = $0.072 + 1,500 × $20/1M = $0.030 → **$0.102** × 3 = $0.306
- Chat: 20,000 × $4/1M = $0.080 + 1,000 × $20/1M = $0.020 → **$0.100** × 3 = $0.300
- Per day: $0.200 + $0.306 + $0.300 = **$0.806** → × 30 = **$24.18**
- Sunday: 40,000 × $4/1M = $0.160 + 3,000 × $20/1M = $0.060 → $0.220 × 4.3 = **$0.95**
- Monthly: 80,000 × $4/1M = $0.320 + 10,000 × $20/1M = $0.200 → **$0.52**
- **Opus throughout: ≈ $25.65 a month**

**Sonnet 5.5** is exactly half Opus on both prices: **≈ $12.83 a month** ($0.403 a day).
**Haiku 5.5** is 1/40 of Opus on both: **≈ $0.64 a month**.
**Mix (recommended): Sonnet for daily, events and chat ($0.403 × 30 = $12.09) + Opus for Sunday and monthly
($0.95 + $0.52 = $1.47) ≈ $13.56 a month.**
Without chat, take off $9.00 (Opus) or $4.50 (Sonnet / the mix).

A hard monthly cap in the Worker (tokens counted in D1, e.g. stop at $20 and fall back to templates) keeps it bounded.
The API key stays a Worker secret on your own Anthropic account, with your own spend limit there too.

**Model test before committing (~$1):** once the key is in, run the daily pass for the same 7 days on all three models,
show you the three versions side by side without saying which is which, and you pick. Sending your data to the API for
this is read-only on D1 (nothing written).

### The AI surface you described
- **An insight card at the top of each place:** Today/Recovery, Sleep, Training, Longevity, and each activity page.
  It has a headline and 1–3 insights. Each insight shows the evidence in one line ("12 nights vs 31, −9 ms"), a link to
  the study it leans on, and one thing to try. Tapping an insight opens **its own page** (the pattern's chart, the
  nights it's based on, the reasoning), with Back. That's the one-navigation rule, so nothing expands in place.
- **Ask Ember**, an "Ask about this" line at the bottom of each card that opens the chat **as a page**, pre-loaded with
  where you came from (e.g. last night's sleep). It's a page rather than a pop-up because the app principles keep
  pop-ups for Settings and ⓘ only.
- **The same insight feeds the push teaser**, so the morning line and the Recovery card agree.

### How it gets WHOOP-coach insights instead of restated numbers
1. **Pattern finder (Ember's code, free):** every night it tests candidate links between things you do and how you
   recover. Late bedtime, bedtime regularity, hard sessions, leg days, late workouts, steps, stress, and the journal tags
   (alcohol, late caffeine, late meal, travel, ill) are each checked against next-night HRV, resting HR, sleep score,
   deep sleep and readiness, including 1–2 day lags. It also checks trends (7 days against 60) and streaks. It keeps a
   finding only with enough nights on both sides (≥ 5 each) and an effect bigger than your normal day-to-day wobble.
   Each finding gets an n, an effect size and a confidence.
2. **Evidence notes:** a short fixed library of what the research says, each with its source. Examples:
   - Sleep regularity predicts health outcomes as strongly as duration (Windred et al., *Sleep* 2024).
   - Alcohol lowers overnight HRV in a dose-dependent way (Pietilä et al., *JMIR Mental Health* 2018).
   - Caffeine 6 h before bed still costs sleep (Drake et al., *J Clin Sleep Med* 2013).
   - Evening exercise doesn't harm sleep unless it's vigorous within about an hour of bed (Stutz et al., *Sports Med* 2019).
   - HRV-guided training (Kiviniemi et al. 2007).
   - Zone 2 and VO₂ max for longevity.

   The model may only cite from this library.
3. **The model writes:** it picks the 1–3 findings that matter most today and explains them in plain words, linked to
   the evidence, with one concrete thing to try. The prompt forbids sentences that only report a number: every figure
   has to say what it means or what to do.
4. **Checks:** every number is checked against the data (as in round 1), and findings are stored, so it doesn't repeat
   itself and can follow up: "You tried bed before 23:00 on 5 of 7 nights. HRV is up 6 ms on those mornings."
5. Medical boundary, privacy and the off switch are unchanged from round 1 (you said those were fine).

*Illustration of the style only, not a finding from your data:* "On the 9 nights this month you went to bed after
23:30, your next-morning HRV averaged 8 ms below the nights before 23:00. That's a bigger effect than any training day.
Large studies find regular sleep timing matters about as much as duration. Try 23:00 ± 30 min this week; I'll report
back Sunday."

## 4. The feature questions

### Evening journal: the pitch
- **What it is:** one screen, about 10 seconds. You pick up to 6 toggles once (e.g. alcohol, caffeine after 14:00, big
  meal within 2 h of bed, screens in bed, stressful day, travel/ill). Every evening they start as "no", so a normal night
  is one tap ("nothing today").
- **Why it's worth it:** Garmin measures your training, sleep and stress, but not what you *did*. For most people the
  biggest everyday swings in HRV and sleep come from alcohol, late caffeine, late meals and stress, not training. Without
  the journal, the AI's correlations can only ever find training and bedtime effects. With it, Ember can tell you things
  like "a drink costs you about 9 ms of HRV and 20 min of deep sleep, more than your hardest session", from your own
  nights. That's the WHOOP insight people rate most.
- **Low friction:** it rides the **bedtime push** you're getting anyway ("Plan tonight · Journal"), so there's no extra
  prompt. Answers save to D1 like your check-ins.
- **The costs:** it only works if you tap on most nights. The first findings need about 3–4 weeks (≥ 5 "yes" nights per
  item). Yes/no is coarse: "had a drink" doesn't say how many. It can add a 1/2/3+ count for alcohol later. Rare
  behaviours may never collect enough nights to say anything.
- **Effort:** small (part of a round). **Cost:** £0.

### Muscle recovery map
- **What it is:** a front/back body outline with each muscle group coloured from "fresh" to "still loaded". It's built
  from the hard sets you log (v2 already counts hard sets per muscle) with a recovery decay of about 48–72 h for big
  groups at high volume and less for small groups or low volume. Runs and rides add some leg load from heart-rate strain.
  Your soreness check-in can nudge it.
- **What it tells you:** "legs 45% recovered, chest fresh". It can also flag when a routine day lands on a muscle that's
  still loaded, or when one group never gets loaded.
- **The catch for you:** with a fixed routine it mostly confirms the routine is spaced sensibly. It's a model estimate,
  not a measurement, and it's only as good as your logging.
- **Suggestion:** move it to **v4.0** with the weekly plan, where "is this muscle ready for Thursday's session?" is a real
  question. About 1 round.

### HRV-guided plan
- **What it is:** each morning, compare your HRV (7-day rolling average) with your normal band. Inside or above the band:
  the planned hard day goes ahead. Below it: swap to easy or rest. Two or more days below: back off for the week.
- **Evidence:** a handful of small trials (Kiviniemi 2007 onwards, in runners and cyclists) found similar or slightly
  better fitness gains with fewer hard sessions. The evidence is promising but small.
- **Fit with v4.0:** you're right that it belongs in the weekly plan. The plan holds your routine; the HRV rule is the
  daily "keep or swap" check on each day of it, shown on Today and in the morning push. For lifting it would only ever
  say "keep it as planned" or "lighter today", never change the routine.
- **Suggestion:** **v4.0**, as part of the weekly plan. There's nothing extra to build in v3.0.

### Best bed window
- **What it is:** from your own history, the bedtime range (e.g. "22:45–23:15") that goes with your best nights: sleep
  score, deep sleep, next-morning HRV and readiness. It works like Oura's chronotype, but measured from your outcomes
  rather than a questionnaire.
- **How:** group about 6 months of nights by bedtime in 15-minute steps (circular maths, because bedtimes wrap round
  midnight), adjust for training load and sleep debt, and keep the window only where the difference beats your normal
  wobble. It's re-checked monthly. Your history goes back to Jan 2025, so there's enough data, as long as your bedtimes
  vary enough to compare.
- **Where it shows:** as the default "suggested" bedtime in the planner, the bedtime push's default plan, and a line in
  the monthly report.
- **Effort:** small–medium.

### Illness / travel mode
- **What it is:** a switch on Today (ill · travelling · off). Ember also **suggests** it when resting HR is +2 SD and HRV
  is low for 2 mornings, or when your timezone changes. While it's on:
  - strain targets and the live nudge pause, and readiness wording changes to "recovering: rest is the target";
  - those days are **left out of your normals** and the pattern finder, so a flu week doesn't drag down your "normal"
    HRV or fake a correlation;
  - travel mode handles the time difference in the bedtime planner and pushes.
- It offers to switch off when resting HR and HRV are back in your band for 2 days.
- **Effort:** small. It matters more once the AI is reading your baselines.

### Your yes/no, noted
- **Yes:** live strain nudge; Sunday review push; monthly deep-dive report (a full monthly report: VO₂ max, resting HR,
  HRV trend, sleep, training load, Longevity factors, the month's strongest patterns, written by Opus).
- **No:** heavy-lift readiness gate; progressive-overload hints. Dropped.

## 5. Updated v3.0 plan

| Round | What | Running cost | Needs from you |
|---|---|---|---|
| **1. Push** | Web Push (VAPID), subscribe flow, deep links + 2 buttons, planned bedtime setting + 60–120 min lead, morning / post-workout / bedtime / Sunday pushes (template text), per-type switches, quiet hours, delivery log | £0 | Xiaomi battery settings once; allow notifications |
| **2. Pattern engine + inputs** | Pattern finder (code, no AI), evening journal on the bedtime push, illness/travel mode, best bed window feeding the planner | £0 | Tap the journal most nights |
| **3. AI coach** | Model test (~$1), insight cards on every place + activity pages, insight detail pages, push teasers, number checks, spend cap, off switch | ≈ $7.60 a month (Sonnet: daily pass $0.100 + 3 events $0.153 = $0.253 a day) | Anthropic API key as a Worker secret |
| **4. Ask Ember + reports** | Chat page from any card, monthly deep dive (push + page), live strain nudge, AI Sunday review | + ≈ $4.50 chat (Sonnet) + ≈ $1.47 reports (Opus) → ≈ $13.56 a month in total | — |
| **Later (v4.0)** | Muscle recovery map, HRV-guided keep/swap inside the weekly plan | — | — |
| **Only if the push log says so** | Capacitor app for native push | £0 + 1–2 rounds | Sideload an APK |

Build effort is about 4 rounds of worker sessions, plus 1–2 if a native app is needed later. Each round's session usage
is reported when it hands back.

**Options (for when you say go, after v2.0):**
- **A (recommended):** PWA push, rounds 1–4 in order, Sonnet 5.5 for daily insights and chat, Opus 5.5 for the Sunday
  review and the monthly deep dive. **≈ $13.50 a month** for the AI, capped. Native app only if the delivery log shows
  it's needed.
- **B:** the same, Opus 5.5 throughout. **≈ $25.50 a month.** It's a little sharper day to day; the side-by-side test
  would show whether that's worth $12 a month to you.
- **C:** go native now with a Capacitor app (exact bedtime alarm, per-type channels, best Xiaomi odds) plus the AI as in
  A. Same ≈ $13.50 a month, **+1–2 rounds**, and an APK to sideload and update.

Either way the model can be switched later with one setting. The round 3 test lets you pick on real output rather than
on my description.
