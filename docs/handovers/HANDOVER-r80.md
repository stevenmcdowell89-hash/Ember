# Ember: round 80 handover (v18.12, coach history across all sports and all stored days)

Worker session_01Rng7AFUdg5bWPTsnNkMJox (Opus 5.5), 28 Nov 2026. Task 6j5mFRMf2FcMRWW8 "Couple weird ai responses".
Orchestrator session_01Rng7AK6r6mxEx93XFDe4yC.
Steven 20:29: "Not sure why it couldn't rate other sports originally, then why it only has 180 days?" (two coach screenshots:
"17.5 strain is high - how does this rank against my last year of activities?" answered padel-only, "I can only rank padel",
"only 180 days"; the follow-up ranked padel/runs/rides/strength but skipped walks and other.)

## What was wrong
- **Padel only:** the coach's `session_history` tool (src/coach.js) took ONE required activity type and its description said
  "compare a session with others of its kind". Asked about "my activities" after a padel session, the coach called it once
  for padel and then said it "can only rank padel". Nothing stopped it calling it per sport; it just didn't.
- **180 days:** a hard-coded window in that tool (`i - 180`). The coach's model is built from all of D1 (`readAll`, from
  HISTORY_START 2025-01-01). D1 (read-only query, 28 Nov): `day` 697 rows 2025-01-01 → 2026-11-28; `act` 236 rows from
  2024-10-08 (13 before 2025 aren't loaded by readAll), 223 from 2025, all with HR zones so all have strain. Garmin is not
  the limit here; the tool was.
- **"Some figures aren't from your data":** the chat checks every number in the answer against the facts, prompt and tool
  results (`checkInsight`). Counts the coach worked out itself (e.g. "17 sessions") aren't in any tool result, so the flag
  fires. The new tool returns counts and the rank, so those numbers are now in the data.
- **"Gentle padel":** the model's own wording with no backing (the follow-up admitted it). Not changed; the Backing rule in
  the prompt already forbids it. **27 vs 29 min:** not a contradiction: 27 was the 18 Nov session, 29 today's.

## v18.12 · build 2026-11-28 22:02 (cache hd-v18.12)
- `session_history` → `sessionHistory(M, i, input)`: `activity` optional (left out = every sport incl. walk and other),
  `days` optional (default 365, 0 = everything stored). Returns `historyStartsOn`, the window, count per sport, the
  latest session (today's hardest if there is one today) with its rank by strain, and either every session (≤ 60) or the
  25 highest-strain ones plus a note. Size on a year of sample data: about 4,000 characters (~1,000 tokens) per call.
- Chat prompt: "my activities / my sessions" covers every sport (call without an activity unless he names one); never say
  "can only" for something the tools can do; when data runs out, give the date it starts.
- Not changed: `run_check` still describes "his last 180 days" (a separate comparison tool); the coach's model
  (Sonnet 5.5 for chat) and everything else.
- Checks: tests pass; the tool run on sample data for {}, padel, days 0, walk/30 days. No chat was run against his real data
  (chat writes an AI log row), so the real-data check is the orchestrator's live.cjs pass.
- Deployed (version 69806547-a423-4f29-ad2b-ea3ddf31f746); curl x2 showed the stamp and hd-v18.12. Sample run on live at
  412/800/1280 (Today, Training): no page errors, no sideways scroll, no writes. Page: https://claude.ai/artifact/CsEdBa4gDLn1VR8nYT2okX
- The orchestrator's real-data pass (live.cjs with his key, 22:04) passed: no page errors, overflow 0, map present. It chose not to
  spend a real coach chat (that writes an AI log row into his D1), so the coach answer itself is untested on his data.
- Hand-back 22:04 on 6j5mFRMf2FcMRWW8: why (one-sport tool, 180-day cap, self-counted numbers trip the check), what changed,
  his test ("how does today rank against my last year of activities?"), weak points, cost. Moved to Needs me with C_Test.
- Note: the orchestrator said "activities from 8 Oct 2024"; the coach actually sees from 1 Jan 2025 (readAll's HISTORY_START),
  so the hand-back says 1 Jan 2025 and mentions the 13 older sessions stored but not loaded.
