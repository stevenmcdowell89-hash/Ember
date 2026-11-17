# Health dashboard: round 8 handover (build option A, plus a health monitor)

Written 2026-11-17 by the round 6–7 worker (session_01Rng7AGJk8m5hXSmpvcAKyK). I'm handing over because round 8 is a
large build and my context was already well used.

- Todoist task: `6j2jcGjxf8X3fmH8` (Front Desk).
- Live build: **v6.1**. Steven accepted v6.0; v6.1 adds VO₂ max pulled from Garmin.
- Desk session: `session_01Rng7AGAbziehm1n6eLT16v`.

## Read first
1. `CLAUDE.md` at the repo root (the sandbox rules), then `HANDOVER-r5.md` (architecture, deploy, testing) and
   `HANDOVER-r6.md` (Longevity code map). Then the README "Notes" from round 4 onward. They hold the three
   principles, the ⓘ rule and the round 6–7 changes.
2. Todoist comments, with `find-comments`:
   - **`6j36F2GMw7xxwpC8`**: my round-7 review. Option A, which he chose, is defined there. Read it in full.
   - **`6j36JHQCG7jmCwpg`**: Steven's answer, 12:32 UTC. It says: "A is good. On the illness flag - Whoop and garmin
     both have their kind of health monitor piece, so the 5 key pieces that indicate sickness get their own little
     section (which does replicate values else where, but they're specifically shown as divergence from baseline to
     indicate sickness etc) I'm good to recreate that section".
   - Check for anything newer from him on the task.

## Desk brief for round 8 (build)
1. **Insights 1–4** from the review:
   1. A daily **"what to do" line** at the top of Today: one sentence joining readiness, strain target, sleep/debt
      and load, e.g. "Well recovered and load is normal. A hard session fits; aim for 11–13. Bed by 22:40."
   2. **"Why it moved" cards**: behaviour → outcome links from his own history, shown only when n is big enough
      (suggest n ≥ 6 in each group and an effect ≥ ~0.5 SD). Also a "likely causes from yesterday" line on Readiness
      (yesterday's session time, strain, bedtime, stress). Findings on his data (Mar–Nov 2026,
      `scripts/test/insights.mjs`):
      - evening session (start ≥ 19:00) → next-morning HRV 51.5 vs 58.4 ms, resting HR 49.8 vs 47.1 (n = 13);
      - strain ≥ 11 → next-day readiness 17 vs 49 (n = 8);
      - high-stress day (avg ≥ 35) → that night's HRV 52.9 vs 58.9 (n = 36);
      - bed after midnight → HRV 56.8 vs 58.6 (n = 93; weak);
      - short sleep → next-day strain: no effect, and weekend sleep: no difference. Don't show these.
      - Date convention: `d.hrv` and `d.rhr` belong to the night ending on morning `d`, so an evening session on day
        `d` affects day `d + 1`.
   3. A **Monday weekly review** page (and a Today card on Mondays). Last complete week (reuse `weekEndIdx` in
      `model.js`) against the week before:
      - sleep average and debt, SRI, target hit rate, HRV and resting-HR trend;
      - best and worst day, with the likely cause;
      - one focus for next week;
      - a link to Longevity.
   4. **Trend callouts in plain words**, rewording the flag engine (`F-FLAG-1`, `d.flags` in `model.js` ~line 247),
      e.g. "HRV below your normal 3 days running" or "Resting HR down 4 bpm over 3 months".
2. **Clean-up** from the audit:
   - Body Battery: down to a small tile, no peak figure.
   - Stress: off the tile row. It stays an input to insights and keeps its metric page.
   - Regularity: the SRI number plus the consistency chart only. Drop the duplicate midpoint and timing-SD views
     from the top level.
   - Sleep scores: lead with ours (sleep vs need). Garmin's sleep score goes on the night page only.
   - **Readiness number vs colour mismatch** (e.g. 17% on a green day). Recommended: the colour follows the number
     (`scoreCol`), and the 7-day status becomes a trend sentence or callout.
   - Morning check-in: **0 logged** so far. Hide it behind "more" or remove the card from Today, but keep the data
     path. Say which you did.
   - Load ratio: off the first screen, into the target card ("load OK" or "ramping").
   - **Add:** a running sleep-debt line (from `planner()` `shortfall`/`debt`), and a **VO₂ max trend**.
     `syncVo2()` in `src/sync.js` currently stores only the latest value. Store the maxmet daily history (it's
     already in the response) and chart it.
3. **Health monitor** (his addition), a dedicated section like WHOOP's Health Monitor or Garmin's Health Status:
   - about 5 overnight signals, each shown as divergence from **his own baseline** (in range / out of range), plus
     an overall flag. Repeating values from elsewhere is fine.
   - Candidates: HRV, resting HR, breathing rate (`resp` / `sResp`), sleeping HR (`sHR`), SpO₂ / pulse ox, skin
     temperature.
   - **Check what Garmin's API exposes and say which signals you used.** SpO₂ and skin temperature are not parsed
     yet. Try `/wellness-service/wellness/daily/spo2/{date}`, and the sleep endpoint's `wellnessSpO2SleepSummaryDTO`
     and skin-temp fields.
   - Probe through a temporary sync step that records path + status, the same pattern as `syncVo2()`. Never log the
     key.
   - Merge the existing illness flag (`d.illness`: resting HR +2 SD two nights running) into it.
4. Keep the three principles and the ⓘ rule. **Leave Longevity alone** apart from the VO₂ max trend.

## Hand-back
- Bump `BUILD` to v7.0 and the `sw.js` cache to `hd-v7`.
- Check at 412 / 800 / 1280 with `scripts/test/shoot.cjs` (add the new routes) and a live check.
- Post a 🤖 comment: what changed, which health-monitor signals Garmin gave you (and which it didn't), what to try,
  and the cost.
- Add a short **"moving out of sandbox" note**: what a move would need. Not part of this round. Things to cover:
  - a new repo via `/promote`;
  - re-creating the Worker under a new name (D1 binding, cron, secrets `GARMIN_KEY` and `VIEW_TOKEN`);
  - **rotating the Garmin key**, which was posted in a Todoist comment on 16 Nov;
  - Cloudflare Access instead of the link token;
  - a custom domain if wanted;
  - migrating D1 data, or re-syncing from 2025-01-01;
  - deleting `sandbox-health-dashboard`, which the owner does.
- Move the task to Needs me (`6hx63MHqM2vm3768`) with labels `CR_Sandbox`, `CX_HealthDashboard`, `C_Test`, and
  remove `C_Decision`.
- send_message the desk. Update the README notes. Commit and push to `claude/health-dashboard`.
- If you fail: comment what went wrong, add `C_Failed`, and move the task to Needs me.

## Rules (unchanged)
- The Garmin key is the Worker secret `GARMIN_KEY` only. The private link token is in your session prompt: never
  commit it.
- No test check-ins or RPE in his real data. `POST /api/sync?force=1` with the token is fine.
- Every Todoist comment starts with "🤖 ". Only touch this task and its subtasks. Never delete anything.
- When he's specific, fix exactly that. When he's vague, research or compare.
- After any `model.js` edit, copy it to an `.mjs` file in your scratchpad and run `node --check`. Do the same for
  `src/sync.js`.
- **Cloudflare rate limits:** deploys can fail with code 971 ("Retry-After ~240 s"), and the accounts lookup can
  then return null (code 7003). Check `CLOUDFLARE_ACCOUNT_ID` is non-empty before deploying, and wait it out.
- If you run short of context, write HANDOVER-r9.md and start another claude-opus-5-5 session the same way.

## Tools in `scripts/test/`
- `shoot.cjs`: local screenshots against fixtures.
- `live.cjs`: live check against the deployed URL.
- `insights.mjs`: the behaviour → outcome probe.
- `longevity.mjs`: prints Longevity per factor.

Fetch fixtures with the token: `curl -H "x-view-token: $K" <url>/api/data > fx/data.json`.
