# Ember: round 44 handover (v10.0, v3 round 1: push notifications)

Worker session_01Rng7AGsMCUtdCXJ9Ht43T8, 19 Nov 2026 ~20:06–20:40 UTC. Task `6j39R64mpgQfcfQg` ("Version 3.0 - Serving the
Data"), go-ahead in Steven's comment 20:04. Deployed version 655bd073. Footer: **v10.0 · build 2026-11-19 20:14**.

## Steven's rule (20:04), now a hard requirement
**Nothing depends on AI.** Everything except AI-only features (chat) works fully without AI; AI only enriches. For every push
(morning, after workout, bedtime, Sunday review incl. Longevity, monthly, live nudge) Ember's code decides when, writes the
text and picks the page. A later AI teaser must fail soft: timeout / no budget / off switch → the code-written text goes
out unchanged. Same for the reports (mechanical first, Opus paragraph optional) and coach notes on pages. Recorded in the
README (round 44), both v3 research docs and the task's "v3.0 requirements". **This round makes no AI calls at all.**

## What was built
- `src/push.js` (new): RFC 8291 aes128gcm payload encryption + VAPID (RFC 8292, ES256) on WebCrypto, no npm library.
  `duePushes(state)` is pure: morning, workout, bedtime, Sunday, quiet hours. `runPush(env)` reads D1, dedupes on the log,
  sends to every live phone and logs each attempt. 404/410 marks a subscription `gone` (row kept, never deleted).
- `src/worker.js`: cron = sync, then push check (the push check runs even if the sync throws). New `/api/push*` endpoints;
  `bedplan` added to `/api/input` kinds. `src/sync.js`: `readAll` returns `inputs.bedplan`.
- `migrations/0003_push_log.sql` (applied to the live D1 with `d1 execute --remote --file`; `CREATE TABLE IF NOT EXISTS`,
  also created on demand). `push_sub` already existed from 0001 and is used as is. Nothing dropped or recreated.
- Secrets `VAPID_PUBLIC` / `VAPID_PRIVATE` on Worker `ember` (generated in memory, piped to `wrangler secret bulk`).
- `public/app.js`: `#notify` page (Settings → Notifications), plan panel on `#bedtime`, Today's Tonight card shows
  "your plan HH:MM". `public/sw.js`: push + notificationclick (focus/navigate or open; reports shown/clicked).
  `public/badge-96.png` (white line on transparent, Android status-bar badge). Cache `hd-v10.0`.
- `scripts/test/push.mjs`: 28 checks (BST/GMT, every type's window, dedupe, switches, quiet hours, payload decrypts with
  http_ece, JWT verifies). All pass.

## Rules as built
| Type | When (London time; cron every 15 min) | Opens | Buttons |
|---|---|---|---|
| Morning | today's day row has last night's sleep (sEnd today), before 13:00 | `#readiness` | Recovery, Sleep (`#night/<date>`) |
| Workout | a session that ended < 4 h ago, once per activity id | `#act/<id>` | lifts: Log sets, Session |
| Bedtime | first check within 7 min of (bed − lead); lead 60/90/120 (90 default); bed = tonight's plan, else "usual bedtime" in Notifications, else none | `#bedtime` | Tonight's plan |
| Sunday | Sunday 09:00–21:00 | `#week` | Weekly review, Longevity (`#hs`) |
| Monthly, Live nudge | switches shown, locked off (`ready: false`) until v3 round 3 / round 4 build their content | – | – |
| Test | "Send a test" on `#notify` | `#notify` | – |

Quiet hours default 23:00–07:00: a push waits until they end, or is logged "skipped (quiet hours)" if its window closes
first (e.g. a bedtime reminder due at 23:15). Texts have no figures (Steven: "figures stay in the app"); the bedtime title
has his planned time and the minutes to go. Settings are one set for all his phones (`meta.push_cfg`).

## Checks
- Local `wrangler dev --test-scheduled` with a local D1 and a mock push service on :9999 that decrypts with http_ece:
  test push, a seeded workout and a bedtime plan arrived, decrypted, with TTL/urgency/topic/VAPID headers; a second cron
  run sent nothing (dedupe); `/api/push/seen` stamped "shown" with the right nonce and ignored a wrong one. Nothing test
  went into the live D1 (live `push_sub` has 0 rows; `push_log` is empty).
- Live: `/` 200, `/app.js` BUILD v10.0 (the first curl right after deploy hit an old isolate; 20 s later all v10.0),
  `/sw.js` hd-v10.0, `/badge-96.png` 200, `/api/push` 401 without the key. Sample-mode shots of Today, Notifications
  (incl. the Settings sheet) and Bedtime at 412/800/1280: stamp everywhere, no page errors, no sideways scroll (first
  local run found 330 px on Notifications from nowrap labels; fixed). Shots looked at.
- Not tested here: a real phone receiving a push. That is Steven's step (instructions in the task comment). The
  orchestrator runs live.cjs with the key.

## Known weak points
- Timing granularity is the 15-min cron: morning and workout pushes land up to ~15 min after the data does (and data itself
  lags the watch → phone → Garmin sync). Bedtime goes at the first check within 7 min of its moment (±8 min).
- Xiaomi/HyperOS can hold pushes; the log's "Shown" column shows that delay. Fix: Chrome battery "No restrictions" + Autostart.
- Workout times use the activity's local start time as London time (travel in another timezone would be off).
- Morning push needs the sleep row to land by 13:00; a very late watch sync means no morning push that day.
- Sunday push is fixed at 09:00 (not a setting).
- The "seen" endpoint is open (nonce-protected); worst case someone with a nonce marks one log row shown/clicked.
- If the VAPID keys are ever rotated, every phone must switch notifications on again.

## v3 round plan (remaining)
- **Round 2 (free): pattern engine + journal + illness/travel mode + bedtime planner B.** The code library of checks
  (things you do × outcomes × lags, trends, streaks, records, statistical guard), the ~10-second evening journal (offered
  from the bedtime push: add a "Journal" button), illness/travel mode (pauses targets and pushes except bedtime? decide;
  suggests itself from RHR/HRV), planner B (anchor + nudge) feeding the plan panel's "suggested" time and the bedtime push's
  fallback (replacing "usual bedtime" as the default when nothing is planned, Steven to confirm).
- **Round 3 (AI, ≈ $8/month, fail-soft): coach sheet + insights, report enrichment, weekly-review changes, monthly report.**
  Coach as a minimisable sheet (changes principle 1 in CLAUDE.md, About page and README); Daily Outlook; page coach lines;
  Ask button; $20 hard cap + off switch; weekly review additions (Longevity change, avg bedtime ±, training/zone 4–5
  minutes, hard sets, steps) built mechanically first, Opus paragraph optional; monthly deep dive page + monthly push
  (switch unlocked). Push teaser hook: `compose()` → optional AI line with a 3 s timeout, else unchanged.
- **Round 4: chat + live strain nudge.** Chat inside the coach sheet (AI-only, so it may stop when the budget does); live
  nudge (code rule: strain behind the target window by mid-afternoon on a Build/Maintain day, at most once a day, never
  in quiet hours, unlocks the `nudge` switch).
- Justification for the split: rounds 1–2 cost nothing and keep working if AI is off; round 3 is the first AI spend and
  needs his API key; chat goes last because it is the only AI-only feature.

## Cost
Opus 5.5, no subagents. See the task comment for the get_session figure at hand-back.

## v10.1 (20:34 UTC): bedtime push every night
Steven 20:30: "The bedtime notification should fire every day … 90 mins before recommended or planned bedtime". Bed =
tonight's plan, else `recommendedBed()` (the app's `planner()` from `public/model.js` on the last 35 stored nights, rounded
to 5 min; needs ≥ 5 nights; load term off). "Usual bedtime" removed from settings and logic. Push body says "Your plan" or
"Suggested bedtime". Tests 31/31; local cron sent "Bed at 22:05 tonight / Suggested bedtime …" with no plan. Deployed
81eb6fd4; live stamp `v10.1 · build 2026-11-19 20:34`, sample checks clean at 412/800/1280.
