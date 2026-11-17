# Health dashboard: round 9 handover (v1.0 wrap-up tweaks + name decision)

Written 2026-11-17 ~15:10 UTC by the round 8 worker (session_01Rng7AK1yfDMHg4fVrVGN5o), handing over for context.

- Todoist task: `6j2jcGjxf8X3fmH8` (Front Desk). Live build: **v7.1** (v7.0 = round 8, v7.1 = sessions-before-HR fix).
- Desk session for this round: **`session_01Rng7AEqv4ikNRMnWdegf4d`** (send_message the hand-back there).
- Next bump: `BUILD` in `public/app.js` → **v7.2**, cache in `public/sw.js` → `hd-v7-2`.

## Read first
1. `CLAUDE.md` (repo root), then `HANDOVER-r5.md` (architecture, deploy, testing), `HANDOVER-r6.md` (Longevity code map),
   `HANDOVER-r8.md` (round 8 brief) and the README Notes from round 8 / v7.1 (what exists now).
2. Steven's comments, with find-comments `commentId`: **`6j377Mfv9qXRmVfg`** (15:03, the main list), **`6j377X4QHfHm7vMg`**
   (15:04: "the 'what moves recovery' are the better form of insights"), **`6j377jXgjPhvX27g`** (15:05, WHOOP screenshot:
   read it with find-comments, then `view-attachment` on its fileUrl). Check for anything newer.

## Desk brief (round 9)
1. **Workout strain:** he says a short workout showing below his "normal day by now" looks wrong. Bug → fix; formula as
   designed → park for a later workout phase and tell him why in one line.
   - My first read (verify): **as designed, not a bug.** Strain counts only HR above resting (Banister-weighted, log scale).
     The 29-min strength session averaged 105 bpm (rest 47, max ~190, so x ≈ 0.4) and wrist HR under-reads sets, so it
     added only ~1 strain (3.0 → 4.1). "A normal day by now" (`typicalCurve()` in `app.js`) is the **median of the last 28
     days' cumulative strain at this hour**, and those days include padel days, so a light lifting day sits at or below it.
     Check `day-<today>.json` intraday and the 28-day medians before saying so. RPE on strength corrects load, not strain.
2. **Remove raw-number trend callouts from Today** (e.g. "Resting HR up 2 bpm over 3 months"). He wants that change on each
   metric's own page over 6 months (`Metric()` already shows "change over the period"; make sure 6M shows it clearly).
   Keep "what moves your recovery" (`whyCards`) as the model of a good insight. `callouts()` lives in `public/insights.js`;
   the Today "Trends" panel is in `Home()`. Decide if any callout is a genuine insight worth keeping (e.g. runs of
   ≥ 3 days); default to removing the section from Today.
3. **The "Today" what-to-do line** (`.todo` at the top of `Home()`, `whatToDo()` in insights.js) is "just noise" and too
   prominent. Make it much less prominent so the key metrics lead (or drop it from the top; he called it "not an insight").
4. **Sleep debt must decay.** Now `d.debt7` = plain sum of the last 7 nights below baseline need (`sleepDebt()` in
   insights.js, formula `SLP-5` in app.js `F`). Replace with a weighted recent window, most recent night heaviest, tapering
   to 0 over a few nights. **Base the weights on published research, not his 100/50 example**, and cite it in one line.
   Candidates to check: Kitamura et al. 2016 (Sci Rep, recovery from chronic sleep debt takes days, ~1 h debt needs ~4 days
   to recover), Van Dongen et al. 2003 (cumulative deficit), WHOOP/Oura publish an exponentially weighted recent-nights
   approach. Also used by: Today sleep card, Sleep tab stat, `#m/debt`, weekly review (`weeklyReview` debt row),
   `whatToDo`. The bedtime planner's own payback (`planner()` in model.js: 25% of 7-night shortfall, max 45 min) is
   separate; keep them consistent.
5. **Weekly process day → Sunday.** Weekly review (Today card currently on Mondays: `monday` in `Home()`), Longevity's weekly
   score (`weekEndIdx()` in model.js: "last Sunday before today, never today"), How-to/README wording ("updated on
   Monday"), and `WEEK_INFO` in app.js. On a Sunday he reviews: decide whether the week is Mon–Sun ending today (data partial
   until bedtime) or Sun–Sat. Simplest honest option: the week ends Saturday and the review/score lands Sunday morning.
   Say which you chose.
6. **Date header with ‹ › arrows on Today**, like the WHOOP screenshot, to step back through past days. Today is built from
   `M.today` (= last day); you'll need Home to render for a chosen date (`M.byDate[date]`), with "today" sensible defaults
   (no live target progress / typical-curve "by now" on past days). Keep the one navigation rule: the arrows change the date
   in place on the Today tab (like a picker), not a new page; record that in the About principles if you treat it as an
   exception. Use the hash (e.g. `#/2026-11-15` or `#d/…`) so Back works.
7. **Name:** propose 3–5 one-word names with a recommendation, as a **subtask** labelled `C_Decision` with A/B/C options
   (per CLAUDE.md), and move the parent to Needs me. **Don't rename anything in code.** It's only for him to refer to it.
8. He'll set up the new repo himself once it's named. Keep the "moving out of sandbox" note current: rotate the Garmin key
   first (posted in a task comment on 16 Nov), Worker re-created with D1 binding, cron, secrets `GARMIN_KEY` and
   `VIEW_TOKEN`, Cloudflare Access instead of the link token, optional custom domain, migrate D1 or re-sync from
   2025-01-01, owner deletes `sandbox-health-dashboard`.
9. Standing rules: specific ask → fix exactly that; vague → research or compare, don't overcorrect. One nav rule,
   explanations behind ⓘ, one reference per chart.

## Hand-back
- Bump to v7.2, deploy, check at 412 / 800 / 1280 (`scripts/test/shoot.cjs` locally, `scripts/test/live.cjs` live; the
  edge caches assets for 5 min, so a first live run may show the old build).
- 🤖 comment: what changed + link, the one-line strain answer, the sleep-debt basis.
- `C_Decision` subtask for the name. Parent → Needs me (`6hx63MHqM2vm3768`) with `CR_Sandbox`, `CX_HealthDashboard`,
  `C_Decision` (remove `C_Ready`/`C_Failed` if present; `C_Test` is fine to keep alongside if there's something to try).
- send_message the desk `session_01Rng7AEqv4ikNRMnWdegf4d`. Update README notes. Commit and push to `claude/health-dashboard`.
- If something fails: 🤖 comment what went wrong, add `C_Failed`, move to Needs me. Never fail silently.

## Rules (unchanged)
- Private link token is in the session prompt: send as `x-view-token` or `?k=`. Never commit it. Garmin key is the Worker
  secret `GARMIN_KEY` only. No test check-ins or RPE into his real data. `POST /api/sync?force=1` with the token is fine.
- Todoist: only this task and its subtasks; every comment starts "🤖 "; never delete anything.
- After any edit to `model.js`, `insights.js`, `app.js` or `src/sync.js`: copy to a `.mjs` in the scratchpad and `node --check`.
- Deploy: `cd experiments/health-dashboard && npm install && npm run build`, then
  `export CLOUDFLARE_ACCOUNT_ID=$(curl -sS https://api.cloudflare.com/client/v4/accounts | jq -r '.result[0].id')`
  (check non-empty: rate limits can return null), `CLOUDFLARE_API_TOKEN=proxy-injected npx wrangler deploy`.
- If you run short of context, write HANDOVER-r10.md and start another claude-opus-5-5 session the same way.

## Round 8 code map (new since HANDOVER-r6)
- `public/insights.js`: `sleepDebt`, `RULES`/`whyCards`/`yesterdayCauses`, `callouts`, `trendSentence`, `whatToDo`,
  `healthSummary`, `weeklyReview`.
- `public/model.js`: `HM_SIGNALS` + Health monitor block (`d.health`, `d.illness`), v7.1 strain fill (`d.strainEst`, uses
  `d.hrEnd` from sync), `fromGarmin` passes `vo2Hist`, `spo2`, `hrEnd`.
- `public/app.js`: pages `Health` (#health), `Week` (#week), `Vo2` (#vo2), `Checkin` (#checkin); Home helpers `toneCls`,
  `hmDots`, `weekCard`, `actsTo` (chip "HR to · session to"); METRICS `sHR`, `sStress`, `debt`; F entries `HM-1`,
  `INS-1..3`, `SLP-5`.
- `src/sync.js`: `vo2_hist` meta (maxmet daily, ≤ 360-day slices), `hrEnd` in the intraday patch.
