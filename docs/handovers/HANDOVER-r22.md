# Ember: round 22 handover (v8.6, readiness option 1 built and deployed)

Worker session_01Rng7AFuCnxJcmTTR3PKFbd, 18 Nov 2026 ~11:05–11:20 UTC. Task `6j3G8J4x7f9R2P2g`; Steven 10:56 "Yes on
option 1". Before/after page: https://claude.ai/artifact/Xrr41mePQKjL5v1V9xthCt

## What changed (public/model.js, RDY-5; MODEL.readiness = "readiness v4")
- z_RHR = −(RHR − mean₆₀)/max(SD₆₀, 3), clamp ±3, positive (below-mean) side × 0.3.
- Sleep: slept = total + 0.75·max(0, awake − 30); z = (slept − need)/120, clamp −2..1. `parts.credit`, `parts.slept` kept.
- Scale: score = 100·Φ((c + 0.5)/1), clamp 1–99; constants in exported `READY_SC` {centre 0.5, step 1}. The 90-day
  spread block is gone; `ready.sd` = step, `ready.mu` = −centre (shown on the ⓘ as "Scale centre").
- Weights unchanged (RW 45/30/25). Contributions unchanged in method.
- app.js: RDY-5 plain + tex rewritten; Readiness page "what it is", sleep row (shows "+ N min awake credited"), RHR
  wording, ⓘ inputs. README round 22 entry. BUILD "v8.6 · build 2026-11-18 11:08", cache `hd-v8.6`.
- About page doesn't describe the readiness method, so it wasn't changed. Naming/colours (v8.5) and other pages' normal
  bands untouched.

## Results on live data (match r21 predictions exactly)
Today 13 → 37 (HRV −20, RHR −10, sleep −3); with RHR 48 → 48; RHR 50 → 41 (was 17). 12 Nov 30 → 52; 4 Nov 10 → 33; 11 Nov
2 → 12. WHOOP Nov 11 → 14/18. 90 days red 41% → 19%, green 24% → 42%, mean daily move 29.7 → 23.2. Strain target today
Recover → Maintain (9.5–13.5).

## Checks
Local shoot.cjs (Today, readiness, target, week, past day, night): no errors/overflow. Live live.cjs 412/800/1280: stamp
v8.6, no page errors, overflow 0. Shots looked at.

## Weak points
All-normal night ≈ 69 (green) since centre is his typical (short-sleep) morning; awake credit generous on truly wakeful
nights; still off WHOOP on 4, 7 Nov (red vs yellow), 9, 15 Nov (green vs yellow). Readiness history chart still has an avg
line on top of bands (principle 3), not touched this round.
