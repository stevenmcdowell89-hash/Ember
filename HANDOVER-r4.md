# Health dashboard: round 4 handover

Written 2026-11-16 22:45 UTC by the session that built rounds 1–3 (session_01Rng7AEccrzP92nMueJiR9q).
Todoist task `6j2jcGjxf8X3fmH8` (Front Desk). Steven's round-4 feedback is comment `6j322xcjQ4h3gcfg`; read it in
full with find-comments. The answers to his direct questions are already posted (comment `6j323gJPwMG4M9Mg`): do
not repeat them, but deliver every "→ Fix" promised there. Healthspan is out of scope this round.

## Rules that still apply
- Garmin key = Worker secret `GARMIN_KEY` only. Never in the repo, bundle, logs or a Todoist comment.
- `VIEW_TOKEN` is a Worker secret too. The private link token is given to you in your session prompt; don't
  commit it. Don't rotate it (it would break Steven's link).
- Don't write test check-ins or RPE into his real data (`POST /api/input`). Test those in sample mode.
- Every Todoist comment starts with "🤖 ". Only touch this task. Never delete anything.
- Check every screen at phone 412×915 and tablet 800×1280 and 1280×800 before handing back. Bump `BUILD` in
  `public/app.js` and the cache name in `public/sw.js`.
- Steven's meta-rule: when he's specific, fix exactly that. When he says "could be better", research or think
  of a clean solution; don't over-correct literally.

## Architecture (as of v3.0)
- `src/worker.js`: routes `/api/data`, `/api/day?date=`, `POST /api/sync`, `POST /api/input`, plus static
  assets inlined by `scripts/bundle.mjs` into `src/assets.js` (run `npm run build`; static-asset upload fails
  through the sandbox proxy, hence inlining).
- `src/sync.js`: hourly cron (`wrangler.jsonc` → `17 * * * *`) → Garmin Personal API → D1
  (`migrations/0001_init.sql`). Tables: `day` (JSON per date), `act`, `intraday` (2-min HR `[[minuteOfDay,bpm]]`,
  strain curve), `meta`, `input`, `push_sub`. Each run uses about 7 calls once backfill is complete (it is: days
  from 2025-01-01, HR from 2025-10-12). Garmin rate-limits bursts (429): keep runs small.
- `public/model.js`: `fromGarmin()` maps API rows → model days; `sampleData()` when there's no token;
  `buildModel()` computes load, readiness, SRI, flags; `planner()`; healthspan.
- `public/app.js`: single-file UI, hash router (`#`, `#sleep`, `#training`, `#healthspan`, `#m/<metric>`,
  `#day/<date>`, `#act/<id>`, `#consistency`, `#formulas`). `chart()` is a hand-rolled SVG chart, built at
  container width in `mount()` (`charts.x = (w) => chart({w, ...})`).
- `public/styles.css`: v3 flat look (IBM Plex, square panels). Tablet ≥760 two columns, ≥1000 nav rail.
- Deploy: `cd experiments/health-dashboard && npm run build && CLOUDFLARE_ACCOUNT_ID=$(curl -sS https://api.cloudflare.com/client/v4/accounts | jq -r '.result[0].id') CLOUDFLARE_API_TOKEN=proxy-injected npx wrangler deploy`.
- Testing with real data without the key: `curl -H "x-view-token: <token>" <url>/api/data > /tmp/.../real.json`
  (and `/api/day?date=`), then in Playwright set `localStorage['hd.k']='"test"'` and `route('**/api/data*')`
  to the fixture. Keep fixtures in your scratchpad, never in the repo.
- To probe new Garmin endpoints (GPS, FIT), add a temporary token-gated route in `worker.js` that proxies a
  whitelisted GET path through the `Garmin` class in `sync.js`. Remove it before handing back.

## Diagnosis already done (facts)
- The cron is healthy: every run since 18:22 succeeded, ~1–3 s, no errors. "21:17 at 22:01" is just the hourly
  cadence plus the watch→phone→Garmin delay.
- The HR graph stopping at 17:06 was caused by `dayCache` in app.js holding the day's series for the whole
  session. D1 had data to 22:14.
- Strain flaw: `strainFrom()` in sync.js only counts samples with HRR x ≥ 0.30 (about 92 bpm), so daily life
  adds nothing. Real distribution: median day 4.1, padel ~11.6.
- Readiness flatness: the score = mean(z_HRV7, −z_RHR7, z_checkin) mapped −2…+1 → 0–100, and 7-day means barely
  move. Last 8 days ranged 59–70.
- Body Battery: the API only gives ~6 key points a day (`bbPts`) plus events (`bbEv`). There's no intraday
  curve.
- Stress: there's no intraday endpoint (dailyStress → 404). Only daily minutes in rest/low/med/high/activity.
- Data quality: the watch was worn sparsely before Sep 2025 and not overnight Dec 2025 – Feb 2026. RHR outside
  30–100 is filtered in `fromGarmin`.

## Guiding principles to adopt (write them into README and the app's formula/about page)
1. **One navigation rule.** Tabs are places (Today, Sleep, Training, Healthspan). Tapping any number, tile or
   chart opens that thing's **detail page** (push, with Back). It never switches tab and never expands in place.
   Bottom sheets are only for settings and confirmations. Today's tiles must therefore open detail pages (e.g.
   Sleep ring → sleep detail page, not the Sleep tab; Load KPI → load detail page).
2. **Explanation first.** Every detail page opens with a short explainer block: what it is · what good looks
   like (with your value placed on a good/ok/poor scale) · what to do about it. The formula and inputs go in a
   collapsed "How it's calculated" section under that. Replace the current "Workings" sheets that show only
   formulas.
3. **Readable charts.** Labelled y-axis with units; gridlines you can track across (lighter vertical guides
   too); an average line labelled "avg"; "you/today" marked; good-range bands where one exists; no unexplained
   colours (every chart gets a one-line caption of how to read it); larger axis text (≥11 px).
4. **Visual direction.** "Looks plain". Research WHOOP, Todoist and MacroFactor; don't copy their assets.
   A suggested direction: keep the dark base, add depth with a slightly lifted card tone and soft 8–10 px
   radius (v3's 3 px felt stark; round 2's 16 px felt "AI generated"); a hero with a big number and
   colour-coded state like WHOOP; MacroFactor-style clean trend cards (number + small chart + delta);
   Todoist-style calm spacing and clear hierarchy. One accent per domain (sleep violet, strain orange, recovery
   green/amber/red).

## Work list, in priority order
1. **Freshness.** Cron every 15 min (`*/15 * * * *`; ~7 calls/run is fine). Opening the app → `POST /api/sync`
   if the last sync is >10 min old (rate-limit server-side via `meta.last_sync`), then reload. Show "data up to
   HH:MM" from the newest HR sample, not the sync time. Remove the `dayCache` staleness: always refetch today.
2. **Strain v2.** In `strainFrom()`: count all samples above that day's resting HR (x > 0), Banister weighting,
   then a log scale: `strain = 21 · ln(1 + T/k) / ln(1 + Tmax/k)`. Calibrate so a rest day ≈ 4–7, a padel day
   ≈ 10–13, and 21 is near-impossible. Recompute history: add a one-off `POST /api/recompute` (token-gated)
   that re-derives strain from stored `intraday` rows, then remove it. Update F["STRAIN-1"] and the explainer.
3. **Readiness v3 number.** Keep the status rule (7-day signals). New 0–100: last-night HRV z, last-night RHR z
   (inverted) and sleep vs need, combined and mapped through a normal CDF ×100 so it spreads 5–95. Show the
   three contributions. Explain on its detail page. Mark it "Heuristic". (Steven was told this in comment
   6j323g…; do it.)
4. **Day detail re-org.** Split the current Day detail: sleep items move to a Sleep night page
   (`#night/<date>`), and readiness-relevant items to readiness detail. Day detail keeps HR, strain, Body
   Battery, stress.
   - HR: add a "Last 4h" window (default when viewing today) next to 24h/12h/6h/1h; show "data up to".
   - Body Battery: a 24-hour line from the key points with sleep and sessions shaded behind, events as markers
     with labels; the metric page shows a daily high–low range bar for 7d+ ranges.
   - Stress: an estimated timeline = HR minus resting HR outside activities and sleep, smoothed 10 min, coloured
     low/med/high, with Garmin "stressful period" BB events marked. Labelled as an estimate. Plus Garmin's daily
     minutes with good/bad guidance (e.g. high-stress minutes vs your 28-day typical) and an explainer.
5. **Sleep explanations.** For each sub-score: your value, the good range, and why. E.g. awakenings: count,
   good ≤ ~2–3 long ones. When they happened: if possible, get the sleep stage timeline. Probe
   `/sleep-service/sleep/dailySleep?date=` fields like `sleepLevels`/`sleepMovement` (it wasn't stored in v3).
   Duration: your value vs Garmin's need and the 7–9 h guidance.
6. **Sleep consistency.** Make it bigger and higher-contrast: thicker bars, the average window clearly
   outlined, the midpoint line labelled. Add a chart of the **average window shifting over time**: weekly
   average bedtime and wake as a band (and the midpoint line) over 3–6 months. SRI explainer (see the answer
   comment: below ~72 higher risk; top fifth above ~87).
7. **Load chart.** A Garmin-style band: chronic load ±(e.g. 0.8–1.3×chronic) as a shaded "optimal" band, with
   acute plotted over it; points outside coloured. Add the range picker (1M/3M/6M/1Y). Explain the ratio
   plainly. Fix the "90-day chart but 28-day values" confusion with the caption.
8. **Activities.**
   - HR chart over the session time. It needs the per-second stream: `GET /download-service/files/activity/{id}`
     returns a ZIP holding a FIT file. Parse it in the Worker (fflate + a small FIT record parser, or the Garmin
     FIT JS SDK) at sync time for new activities. Store a downsampled HR series (e.g. 10 s) and, if present, a
     GPS polyline (downsampled) in a new table `act_stream`. Measure CPU on Workers Free (10 ms limit!). If it's
     too heavy, parse on demand in `/api/act?id=` with the result cached in D1.
   - Compare: overlay the session's HR with the average curve of the last 5/10 of the same type (normalised to %
     of duration), or pick another session.
   - **Map** for GPS sessions: draw the polyline as SVG on a plain dark background (no tile server). If adding
     tiles, use an open tile server with attribution, and check it works through Cloudflare.
   - Expand "against your last 5/10": a dot strip per metric with avg line and "you" marker, rank, and an
     "effort vs similar sessions" summary (pace at HR for runs, HR at duration for padel).
9. **Navigation and principles pass** across all pages (principle 1). Today: every tile → its detail page.
   Add an About/How to read page linking the principles.
10. **Visual direction pass** (principle 4) once the above is in place. Re-shoot screenshots at all three sizes.

## Hand-back
Comment (🤖) with what changed, the private link (same token), the three principles, and the cost. Then move the
task to Front Desk "Needs me" (section `6hx63MHqM2vm3768`) with labels `CR_Sandbox`, `CX_HealthDashboard`,
`C_Test` (remove `C_Ready`/`C_Failed`). Message the desk session that asked you. Update README notes. Commit and
push to `claude/health-dashboard`.
