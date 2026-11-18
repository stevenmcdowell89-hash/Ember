# Ember: round 21 handover (readiness model review vs WHOOP November; no formula change)

Worker session_01Rng7AKEUjraeSkzkNQnWH7, 18 Nov 2026 ~09:59–10:15 UTC. Task `6j3G8J4x7f9R2P2g`; Steven 09:55 (comment
`6j3H3wHhvMG63M28`, WHOOP November screenshot): rejects squashing to yellow (r20 D); wants calculations/weights reviewed;
today = low yellow, today with normal RHR = higher yellow; RHR mostly penalise high. Page: claude.ai artifact (task comment).

## WHOOP Nov 1–18 (screenshot): Y G G Y G G Y Y Y G R Y G G Y Y G Y (18th = 43%, sleep 7:05 vs Garmin 5:56 + 82 awake)
A (now) agrees 11/18: 1Y50 2Y51 3Y65 4R10 5G71 6G78 7R9 8Y49 9G74 10G94 11R2 12R30 13G75 14G70 15Y64 16Y42 17G71 18R13.

## Diagnosis
1. Percentile map (Φ((c − mean90/2)/sd90)) ranks him vs his own days; combined signal is left-skewed → ~41% red.
2. Sleep z = (total − need)/75 is steep, and Garmin "awake" (often counted as sleep by WHOOP) is fully lost.
3. RHR symmetric with SD 2.16 (whole-beat resolution). Asymmetry alone (R1) changes almost nothing (11/18, today 12).
4. HRV z already graded; weight change 45→50 makes little difference.

## Option 1 (recommended), scratchpad fit.mjs/ex.mjs (not committed)
z_HRV: ln vs 60-day, SD floor 0.12. z_RHR: −(RHR − mean)/max(SD, 3); positive (below-mean) side × 0.3.
Sleep: (total + 0.75·max(0, awake − 30) − need)/120, clamp −2..1. Weights .45/.30/.25.
score = 100·Φ((c + 0.5)/1.0), clamp 1–99 (fixed scale centred on his typical morning, c ≈ −0.5).
Results: today 37; today with RHR 48 → 48; bad (HRV 38/RHR 55/4h30) 6; good (66/46/7h40) 86. WHOOP Nov 14/18.
90 days: red 19%, green 42%, mean daily move 23 (A: 41%/24%/30). Option 2 = weights .5/.25/.25 (same results ±1).
Option 3 = no awake credit: today 30, 14/18, red 22%, green 33%.
Implementation: model.js F-RDY-5 block (~line 252) + the spread block (~262); contrib calc unchanged; update RDY-5 text.
