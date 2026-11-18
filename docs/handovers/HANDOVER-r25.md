# Ember: round 25 handover (v8.7, strain v4: option B ramp)

Worker session_01Rng7AFuCnxJcmTTR3PKFbd, 18 Nov 2026 13:50–14:10 UTC. Task `6j3HhvVmRV7wCcrg`; Steven 13:47 picked B and
sent 4 WHOOP screenshots. Page: https://claude.ai/artifact/1vBr8xPFiYc2iCCabT15MG

## Changed
- `src/sync.js`: `sw(x)` = Banister × min(1, (x − 0.2)/0.15) for x ≥ 0.2, used by `strainFrom` (day) and `sessMetrics`
  (session sT). TRIMP/load is unchanged. `STRAIN_RAMP = 0.15`, `STRAIN_V = 4`. The cron at 14:00 ran `recomputeStrain`
  (142 days, 231 sessions); only derived fields changed.
- `public/model.js`: `STRAIN_RAMP`; the zone-estimate fallback in `actMetrics` uses the same ramp. MODEL strain v5.
- `public/app.js`: STRAIN-1/3 ⓘ plain + tex text and the strain page's "what" text describe the ramp. BUILD
  "v8.7 · build 2026-11-18 13:51"; sw cache `hd-v8.7`. README round 25.

## WHOOP screenshots vs Ember (WHOOP · before → after)
3 Nov 12.1 · 11.8 → 10.6 (padel WHOOP 10.8, Ember session 8.7 → 8.6) · 4 Nov 6.7 · 9.0 → 6.8 · 6 Nov 15.9 · 12.6 → 12.0
(padel 15.6 vs session 11.3) · 13 Nov 5.3 · 7.2 → 5.6 · today (13:17) 5.2 · 7.7 → 6.1.
No-workout days over 35 days: average 7.6 → 5.4. Today's target went Maintain 9.5–13.5 → 7.5–13.0.

## Follow-up offered, not built
Padel reads 2–4 points low per session vs WHOOP. The top of the scale (Tmax/k from r13's "1 h run ≈ 12" anchor) could be
refitted to his padel. Needs a decision.

## Checks
Local shoot (strain, target, day pages): clean. Live live.cjs 412/800/1280: v8.7, no page errors, overflow 0 (the first
phone run showed the v8.6 cached service worker; the rerun after the recompute shows v8.7). Shots looked at.
