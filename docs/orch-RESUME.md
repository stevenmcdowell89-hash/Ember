# Ember orchestrator: RESUME

Newest handover at the top. A new orchestrator session reads the top entry, then follows `docs/orch-PROMPT.md`.

## State at 17 Nov 2026 16:28 UTC (orchestrator session_01Rng7AFxxkWRWRAV84FEiSw, first poll)

- **Orchestrator:** session_01Rng7AFxxkWRWRAV84FEiSw (lineage depth 5 of 8, so workers start at depth 6).
- **Status task:** `6j37XWMhFmf2Fmpg` (In progress, C_Status). Live comment `6j37XWqgHchH4Cvg` (edit in place).
- **Open items:** promotion task `6j2jcGjxf8X3fmH8` was completed by Steven at 16:53 (keys rotated, GARMIN_KEY set on `ember`,
  old Worker deleted). Request `6j37jV87pfxqgMr8` (v2.0 = workouts; "how is strain calculated for a workout") was handed back at 17:17 by round 11
  (comment 6j37qp24RFGppcf8, HANDOVER-r11.md): Needs me, C_Review + C_Decision, A keep+label / B per-workout strain (rec) / C muscular.
  17:32 Steven (not completed): strain > load, "B is the likely choice", but strength must measure real strain (exercises, muscle
  group, kg, % max, vs 6-month avg, KBs); research. Relayed 17:34 as round 12 (research + design, no build) to the same worker.
  Round 12 handed back 17:38 (comment 6j37x7gFrf4Cv2q8, HANDOVER-r12.md): Needs me C_Review + C_Decision. A Garmin sets only / B routines +
  pre-fill, 3 rounds (rec; round 1 = per-workout HR strain + Garmin sets probe, needs a deploy) / C lifting-only rating.
  19:02 Steven (not completed): "B is fine" (needs exercise list, saved routines, add weights/sets afterwards in Ember) + questions:
  padel 10.5?, lift+padel ≈13?, dog walk ≈ workout?, calibrate vs WHOOP (4 = nothing), does it make sense, how is max found.
  Relayed 19:23 as round 13 (calibration research + answers, no build) to the same worker.
  Round 13 handed back 19:27 (comment 6j38VMHq6cpgjm58, HANDOVER-r13.md): Needs me C_Review + C_Decision. A recal (HR ≥20% HRR,
  refit to WHOOP walk/run) + B R1 (rec) / B R1 on current scale / C recal + strength as a separate hard-sets target.
  On A: brief B round 1 = recal + per-workout HR strain + Garmin exercise probe (deploy, build bump, live.cjs).
  20:17 Steven: "A works" + can give training maxes; heavy KB (100 C&P 2×24 kg) is real muscle load. Task → Decided – awaiting
  results. Round 14 (BUILD, v8.1) relayed 20:29 to the same worker; KB + training-max notes for rounds 2–3.
- **Running workers:** session_01Rng7AGuWAULwMhCRpvsTty (round 14 build v8.1, relayed 20:29).
- **Pending send_later:** `trig_019iZEJyJ4kjqcHb8VooZ27W` (fires 20:50 UTC).
- **Last poll:** 17 Nov 20:29 UTC.

## State at 17 Nov 2026 ~17:00 UTC (setup, written by the promotion worker; no orchestrator has run yet)

- **Ember v8.0 is live:** https://ember.steven-mcdowell-89.workers.dev (Worker `ember`, cron `*/15`, D1
  `ab10cb4e-196c-42af-aa31-430d433a7458`, still named `sandbox-health-dashboard`). Footer should read
  `v8.0 · build 2026-11-17 16:45`. Verified: `/api/data` identical to the old Worker (686 days, 218 activities).
- **Secrets:** `VIEW_TOKEN` is set (new private link in the 🤖 hand-back comment on task `6j2jcGjxf8X3fmH8`). `GARMIN_KEY` is
  **not set yet**: Steven rotates his Garmin key and adds it. Until then reads work and the sync skips cleanly.
- **Old Worker `sandbox-health-dashboard`:** see the hand-back comment for whether it was deleted. If it still exists it
  keeps syncing the same D1 with the old Garmin key, which is harmless; it should go once `ember` has `GARMIN_KEY`.
- **Promotion task** `6j2jcGjxf8X3fmH8` is in Front Desk Needs me with C_Test; the desk moves it into Ember.
- **Status task:** not created yet. Create it on the first poll (In progress, label `C_Status`) and record its id here.
- **Running workers:** none.
- **Pending send_later:** none.
- **Last poll:** none. First poll: look back to 17 Nov 15:30 UTC.

## Running workers

- session_01Rng7AGuWAULwMhCRpvsTty: task 6j37jV87pfxqgMr8, round 14 BUILD v8.1 (relayed 17 Nov 20:29)
