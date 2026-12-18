# Ember: round 82 handover (research: why Whoop gets checked and Ember doesn't)

Worker session_01Rng7AJn7UJximpADKPprJy (Opus 5.5), 18 Dec 2026. Task 6jCM39v4XQJjmPF8.
Steven 13:37: "Whoop is still significantly better, and I find the information there better, and better laid out. When I
have whoop I find myself checking it a lot, not so much with ember. Why?" Vague + a question, so research only. **No app
change, no deploy** (live stays v18.15 · build 2026-11-29 22:41).

## Page
https://claude.ai/artifact/V3TUTPeygFc7mJU5L3xXHX (screenshots of Today/Training/Lifestyle on his data, Whoop research
with sources, side-by-side table, mock-ups of A/B/C). Source kept only in the worker's scratchpad.

## Evidence (his real data, read-only via scripts/d1ro.mjs; nothing written)
- live.cjs 412/800/1280: v18.15, no page errors, overflow 0. Readiness first number in ~1.4 s on the phone.
- Today = 1.6 phone screens, ~35 numbers (not counting axes); strain card alone 7 values. Training 2.9 screens.
- At 13:40 UTC the newest Garmin data was **07:46** (strain 0.0, 67 steps): watch → Garmin Connect upload is the limit;
  Ember's cron is every 15 min. README's usual lag is 30–60 min.
- push_log, last 30 days: morning 23/29 tapped, bedtime 16/29, workout 7/12, Sunday 1/4, Sunday-eve 1/3, weigh-in 3/7.
- input: 1 journal entry in 30 days. ai_log: chat on 5 distinct days (32 calls, $0.30); all AI ≈ $3.6 in 30 days.
- Ember keeps no app-open log, so "opens" = push taps + journal + coach.

## Whoop (subagent research, sources on the page)
Three fixed dials (Sleep/Recovery/Strain), Recovery colour green 67–99 / yellow 34–66 / red 1–33 sets the day; strain
target under the Strain dial; dense below (My Day, Plan, custom dashboard). Strap syncs over BLE in the background so
strain climbs live; target buzz. Journal auto-opens once sleep is processed (morning, about yesterday); streak counter;
weekly/monthly reports; Teams. Criticisms: subscription $199–359/yr, upsells, density, sync gaps.

## Answer given ("why")
1. Design: Ember is read, Whoop is glanced at (three dials + one colour vs a report of ~35 numbers, 5 scales).
2. Design: nothing new on a second look; no "since you last looked"; journal asked at night (Whoop: morning).
3. Garmin's limit: data hours old mid-day; can't be made live, only labelled plainly.
4. Polish: native app + big team; partly closable.

## Options (C_Decision)
- **A · Glance first (recommended):** Today opens on three rings (Sleep %, Readiness % larger/centre, Strain vs target),
  one code-written sentence, a freshness chip ("synced 07:46 · 6 h ago", amber after 2 h), the rest as short rows; strain
  card's 7 numbers move to the Strain target page. Keeps all three principles. 1 round, ~$15–20 Claude, $0 Cloudflare.
- **B · A + reasons to come back:** "since you last looked" line (last-visit time in localStorage, per device), morning
  3-tap check-in in place of the nightly journal, the existing live strain nudge on + a "watch hasn't synced" push.
  2 rounds, ~$30–40. Principles kept.
- **C · Whoop-style rebuild:** Sleep/Recovery/Strain switch, day swiping, Health + Coach tabs. Changes principle 1.
  3–4 rounds, ~$60–90. Doesn't fix the Garmin delay.

## Weak points
Couldn't open Whoop itself; card order varies by tier. No app-open log in Ember. 07:46 may be a bad day. B's "since you
last looked" is per device.

## Cost so far
This worker ≈ $8–12 (incl. a research subagent); no Cloudflare or AI spend.
