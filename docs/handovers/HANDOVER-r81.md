# Ember: round 81 handover (v18.13, the coach sees all of his data)

Worker session_01Rng7AHStZZKagNVdLHUuDT (Opus 5.5), 29 Nov 2026. Task 6j5vC6VPHVV4GJwg "Another ai limitation".
Orchestrator session_01Rng7AK6r6mxEx93XFDe4yC.
Steven 09:09 (screenshot): asked how often he has hit his strain target window "all time"; the coach said Ember has "not a
record of each day against its target window", only "0 of the last 6 days". Then: "Rather than fixing each of these as I run
into them, can we just get the ai access to the data rather than some weird subset?"

## What was wrong
Each day's target window and whether the day landed below / in / over it has been computed for every day all along
(`d.target.lo/hi/state` in `public/model.js`, used by the Strain target page). None of the coach's tools returned it:
they were hand-picked views (`recent_days` ≤ 21 days, `session_history`, `run_check` ≤ 180 days, `days_like_today` ≤ 120).

## Inventory: what the coach saw vs what exists
- Saw: today/yesterday facts, patterns, plan, ≤ 21 recent days, sessions (all history since v18.12), 180-day checks.
- Not reachable before: per-day target window and result, load / ratio, stress minutes, Body Battery, respiration, zones by
  day, sitting / active minutes, weight, VO2 max, journal tags, RPE, lifting sets, raw Garmin fields, anything older than
  21 days that wasn't a session, the 13 pre-2025 sessions.
- D1 (read-only, 29 Nov): `day` 698 rows 2025-01-01 →; `act` 236 (13 in 2024); `intraday` 153 rows: 1 on 2025-12-24, then
  continuous from 2026-07-01 (backfill finished at 2025-10-11, so this is Garmin's limit). Day strain needs all-day HR, so
  **day strain and the target result exist from 1 Jul 2026 (plus one December day)**; readiness and the window itself go
  back to 1 Jan 2025. `meta` holds the Garmin login (`token`), so it is never exposed.

## v18.13 · build 2026-11-29 10:13 (cache hd-v18.13)
- New `src/data.js`, two general read-only tools:
  - `daily_data` (all coach surfaces + chat): ~60 named daily metrics off the same model the phone runs, any range over all
    loaded history; `group` day (≤ 120 rows, else a summary) / week / month / year / all; counts + % for words, mean / min /
    max (+ total for minutes, steps, sessions) for numbers; `where` filters (=, !=, >, >=, <, <=, contains).
    `firstDayWithData` per metric and `dataStarts` with the reason when a figure starts late (Garmin's all-day HR etc.).
  - `query_data` (chat only): one SELECT / WITH over `day, act, intraday, act_stream, input, pattern`; wrapped in
    `SELECT * FROM (…) LIMIT 201`, 200 rows, 12,000 chars. Refused: non-SELECT, `;`, write keywords, `meta`, `push_*`,
    `ai_*`, `check_log`, `sqlite_*`, pragmas, `d1_migrations`, `_cf_KV` (word match after stripping string literals, so
    quoted identifiers are caught too). D1 itself has no read-only mode; the guard is the deny list + the SELECT wrapper.
- Chat prompt: "you can see ALL of his data"; look with daily_data / query_data before ever saying "can't / don't have /
  only have"; when data genuinely runs out, say what exists and from when; count with the tools, not by hand. Morning /
  day / evening / workout prompts: daily_data counts as backing; never say Ember lacks something without looking.
- Chat loop: up to 4 tool rounds + a forced answer (was 3), deadline 40 s (was 28 s). Tool results still feed
  `checkInsight`, so counts and % the tools return pass the "not from your data" check.
- HISTORY_START unchanged: the 13 pre-2025 sessions have no day rows to attach to in the model; `query_data` reaches them.
- `scripts/test/live.cjs`: with K unset or `sample`, it opens the coach sheet instead of a real session page.

## Real-data answer to his question (tool output, read-only)
`daily_data {metrics:[targetResult], group:all}`: 153 days with a result; in the window 14 (9 %), below 102 (67 %), over
37 (24 %); runs from 2026-07-01. By month (Jul–Nov): in 2, 2, 1, 5, 3.

## Cost
- Before: chat ≈ 4,300 input tokens per call, 1–2 calls a question, about $0.01–0.02 a question (Sonnet 5.5, ai_log).
- After: tool definitions add ~9,000 characters ≈ 2,500 input tokens to every chat call (~2,000 for the push coaches).
  Cached within a question (first call writes ≈ $0.006, later calls read ≈ $0.0003). Expect ~$0.015–0.03 a question as it
  will call tools more. Push coaches: ≈ +$0.005 a run, about +$0.7 a month; chat at his current rate about +$0.3 a month.
  Cap stays $20 / month.

## Checks
- `node scripts/test/coachday.mjs` (3 new checks: all-time count via daily_data passes the number check; query_data runs a
  capped SELECT; refuses meta), coachai, coach, ai, aibug, plan, library, patterns: all pass.
- Tools run against his real D1 through `scripts/d1ro.mjs` (SELECT only). No chat was run on his data (that writes an AI
  log row); the real-data check is the orchestrator's.
- Deployed version 8d48c16d-a5eb-44f3-ae67-0fc08f0f370d; curl: stamp and hd-v18.13. live.cjs sample at 412/800/1280: no
  page errors, overflow 0.

## Weak points
- The model may still answer from FACTS without calling a tool; the prompt now tells it to look first, but it's a prompt.
- query_data's guard is a deny list on words; a table added later must be added to SQL_TABLES / DENY deliberately.
- `in` the window is rare (9 %): the ±1 window is narrow; not changed here.

## Hand-back
- Orchestrator's real-data live.cjs (10:17): stamp right at 412/800/1280, no page errors, overflow 0, map canvas present.
  It did not spend a real coach chat.
- Screenshots page: https://claude.ai/artifact/PNYRDrdsqvVfmKywUiy1cp
- 10:17 comment on 6j5vC6VPHVV4GJwg: what changed, his test question and expected answer (14 of 153, 9 %, from 1 Jul 2026,
  Garmin's all-day HR limit), footer, links, cost before/after, weak points. Moved to Needs me with C_Test.

## Fix round: v18.14 · build 2026-11-29 21:20 (cache hd-v18.14)
Steven 20:15 "??": on the Lifestyle week page he asked "How many times in past year have I landed in my strain target? How
many below and how many above" and got "That sounds like a question for your GP rather than a coach…".
- **What tripped it:** not his question and not the page. ai_log shows two chat calls at 20:12 (8.6k in / 103 out = a tool
  call, then 9.0k in / 239 out = the answer), so the coach did look at the data. The chat then ran `MEDICAL` (a word list,
  src/ai.js) over the coach's ANSWER and swapped any match for the GP line. The answer text isn't stored, so the exact
  word can't be named; the list held everyday training words, `dose` ("training dose") and `depress\w*` ("depressed
  HRV"), the likely culprits. The rejection wasn't logged either.
- **Changed:** `MEDICAL` drops `dose` and `depress\w*` (keeps depression, depressive, antidepressant, dosage, medication,
  medicine). New `medicalGuard(question, answer)` for the chat (`chatCoach` and the fallback `chat`): the GP line only when
  his QUESTION is about health (`MEDICAL_Q`: symptoms, conditions, pain, medication, supplements, doctor/GP, "should I be
  worried"…; "dose of training" excluded). For a data question, only a sentence naming a condition is cut and the rest
  of the answer stands; GP line only if nothing is left. Every trip now logs `medical wording: <word>` in ai_log
  (status rejected or trimmed). Push coaches, page texts and plan drafts keep using `MEDICAL` as before (narrower now).
- **Tests:** coachday.mjs +11: his exact wording through chatCoach with an answer containing "training dose" and
  "depressed HRV" → data answer, numbers pass; 4 near variants keep their answer; 4 real health questions (apnoea,
  melatonin dose, infection, depression) still get the GP line; the log names the word. All suites pass.
- **Real data, tool path (read-only, 21:20):** daily_data {targetResult, days 365, group all}: 153 days with a result,
  in 14 (9 %), below 101 (66 %), over 38 (25 %); runs from 2026-07-01. (Today, 29 Nov, moved from below to over at
  strain 12.2 against 9.6–11.6, hence 101/38 instead of the morning's 102/37.)
- Deployed version 0b3e3416-daf8-4128-b538-3f91acf6b696; curl: stamp and hd-v18.14; live.cjs sample 412/800/1280: no
  page errors, overflow 0.
- Orchestrator's real-data live.cjs (21:22): stamp right at 412/800/1280, no page errors, overflow 0, map present.
- 21:22 hand-back comment on 6j5vC6VPHVV4GJwg (what tripped it, what changed, re-ask test with 14/101/38 of 153, footer,
  links, cost, weak point). Moved to Needs me with C_Test.

## Round 3: v18.15 · build 2026-11-29 22:41 (cache hd-v18.15)
Steven 22:35: "Just to avoid this in future, can we tweak the guardrails. Let it prefix with something like 'the following
is not medical advice ' when it does trigger. Just means if we have a false positive it can still get through, but
guardrails are still in place".
- When the `MEDICAL` word list fires, the AI text is now kept whole with `NOT_MED` ("The following is not medical
  advice.") and a blank line in front (`medPrefix` / `medicalGuard(answer)` in src/ai.js). Nothing is swapped for the GP line
  or cut any more. v18.14's `MEDICAL_Q`, `GP_LINE` and sentence-cutting are gone.
- Where it applies: the chat (`chatCoach` and the fallback `chat`); page/brief rewrites (`enrich`: was the code text,
  now the AI text with the prefix, `notMedical: true`); the push coaches (`coachLoop`: medical wording no longer refuses or
  retries; the brief gets the prefix, and a push body whose push text carries a listed word starts "Not medical advice.");
  plan drafts (summary prefixed instead of the code summary; a piece's why line gets the sentence inline).
- Kept: the word list (v18.14 version), a log row per trigger (`status: flagged`, `detail: medical wording: <word>`), and
  the prompts' no-diagnosis / no-medication rules.
- Tests: coachday (his wording + 4 data variants come through unprefixed; 4 real health questions get the coach's whole
  answer with the prefix and a logged word), ai.mjs and coachai.mjs updated from "rejected" to "kept with prefix". All pass.
- Deployed version 9f420497-8e38-4588-86f5-a89e8be4b418; curl: stamp and hd-v18.15; live.cjs sample 412/800/1280: no
  page errors, overflow 0.
- Orchestrator's real-data live.cjs (22:44): stamp right at 412/800/1280, no page errors, overflow 0.
- 22:43 hand-back comment on 6j5vC6VPHVV4GJwg (what changed incl. the push "Not medical advice." variant, his re-ask test,
  footer, links, cost, weak points). Moved to Needs me with C_Test.
