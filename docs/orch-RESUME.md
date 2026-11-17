# Ember orchestrator: RESUME

Newest handover at the top. A new orchestrator session reads the top entry, then follows `docs/orch-PROMPT.md`.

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

- (none)
