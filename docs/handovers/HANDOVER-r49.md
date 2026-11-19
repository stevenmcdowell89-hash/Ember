# Ember: round 49 handover (v11.3, no forced weightlifting panel)

Worker session_01Rng7AGsMCUtdCXJ9Ht43T8, 19 Nov 2026 ~21:55–22:05 UTC, briefed by orchestrator
session_01Rng7AEfuYqTA4T5mGJaXs5 on Steven's 21:47 comment ("don't force this … keep it separate, if there are patterns
then use it, if not that's fine"). Task `6j39R64mpgQfcfQg`. Deployed version 934e24a8. Footer: **v11.3 · build 2026-11-19 21:59**.

- Removed the always-on Weightlifting panel on `#patterns` and the engine's `strength` status (patterns v3.1).
- Unchanged: strength is still its own behaviour, never merged into the strain line or into twins; it appears in the top 5
  or New/emerging only when it passes the guard. "New or emerging" left as is (open question with Steven).
- Tests 26/26 (new: no forced status; a planted lifting effect stays its own line, never folded into strain). Live `/` 200,
  `/app.js` v11.3, `sw.js` hd-v11.3; sample-mode checks at 412/800/1280 clean (no errors, no sideways scroll); looked at.
