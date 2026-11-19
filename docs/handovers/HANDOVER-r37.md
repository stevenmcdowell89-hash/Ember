# Ember: round 37 handover (v9.2, soft top on the strain scale)

Worker session_01Rng7AJN5NJGPEY1ff7mdNK, 19 Nov 2026 ~14:17–14:40 UTC. Task `6j3HhvVmRV7wCcrg`. Steven 14:00 picked r36
option A ("3rd May was a race effort … it being close to the top is fine"). Deployed version e725addd.

## Changed
- `src/sync.js`: `strainRaw(T)` (the old log, uncapped), `softTop(L)` = L up to `STRAIN_KNEE` 16, else
  `16 + STRAIN_SOFT·(1 − e^(−(L−16)/STRAIN_SOFT))` with `STRAIN_SOFT` 5; `strainScale = round(softTop(strainRaw(T)))`.
  The `min(21, …)` clamp is gone (the soft top's ceiling is 21). `STRAIN_V` 7 → cron recompute of stored days and sessions.
- `public/model.js`: same soft top in its `strainScale` (used for session strain, muscle part, top-ups, sample mode).
  MODEL strain v8.
- `public/app.js`: STRAIN-1 plain + tex, STRAIN-3 tex, strain page "what" text describe the soft top. BUILD
  "v9.2 · build 2026-11-19 14:18" (real UTC), cache `hd-v9.2`. v9.0/v9.1 visual changes untouched. README round 37.

## Before → after (T in load units)
Ordinary day 35 → 5.7 (same) · Z2 hour 226 → 13.6 (same) · last night's padel session 440 → 16.8 (same) ·
18 Nov day 581 → 18.2 → 17.8 (WHOOP 17.3) · 24 Jul 764 → 19.6 → 18.6 · Z2 run + padel + ordinary 701 → 19.1 → 18.3 ·
20 Sep run + padel 824 → 20.0 → 18.7 · 3 May race + padel 1185 → 21.0 (capped) → 19.4 · T 5000 → 20.6.
Target ranges pinned, unchanged.

## Checks
Live curl: / 200, /app.js BUILD v9.2, sw.js hd-v9.2. Live sample-mode shoot 412/800/1280 (Today, strain page): stamp
everywhere, no page errors, no sideways scroll (the old 39 px sample overflow is gone after v9.1). Shots looked at.
Orchestrator runs live.cjs with the key.

## Noticed, not changed (out of scope)
The strain ⓘ "What to do with it" still says "padel days around 11–14", which is stale since v8.8 (padel days now ~15–18).
