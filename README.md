# Ember

Steven's phone-first health and training app: readiness, sleep and bedtime, day strain, training load, activities and a
weekly longevity (healthspan) age, every number with its workings. It reads his Garmin Personal API data into Cloudflare D1
on a 15-minute cron and serves it through one Worker; without the private key in the link it shows labelled sample data.

Promoted out of the sandbox (`experiments/health-dashboard`, Todoist label `CX_HealthDashboard`) on 17 Nov 2026 at v8.0, with
its full history. Rules for every session are in `CLAUDE.md`; the Todoist orchestrator runs on `docs/orch-PROMPT.md`.

**Status:** active · **Started:** 2026-11-15 · **Todoist project:** Ember `6j37VCQrmCvMX8Mg`

## Live link

<https://ember.steven-mcdowell-89.workers.dev>. Steven's private link adds `?k=<VIEW_TOKEN>`; it is in his Todoist task
comments only, never in this repo. The phone saves the key after the first open.

## How to run and deploy

```bash
npm install
npx wrangler dev            # local: http://localhost:8787
export CLOUDFLARE_ACCOUNT_ID=$(curl -sS https://api.cloudflare.com/client/v4/accounts | jq -r '.result[0].id')
CLOUDFLARE_API_TOKEN=proxy-injected npm run deploy     # npm run build inlines public/ into src/assets.js, then deploys
```

Cloudflare pieces (all on the workers.dev subdomain, no routes):

| Piece | Name | Notes |
|---|---|---|
| Worker | `ember` | cron `*/15 * * * *`, binding `DB` |
| D1 | `sandbox-health-dashboard` (`ab10cb4e-196c-42af-aa31-430d433a7458`) | all his data; kept its old name because D1 has no safe rename |
| Secret | `VIEW_TOKEN` | the `?k=` key in his private link. Not a Garmin or Cloudflare credential |
| Secret | `GARMIN_KEY` | Garmin Personal API key; Steven adds it. Without it reads still work and the sync skips |
| Secret | `ANTHROPIC_API_KEY` | Optional (v12.0). Steven adds it in the Cloudflare dashboard (Workers → ember → Settings → Variables and Secrets). Without it the AI layer (`src/ai.js`) stays dormant and everything except chat works |
| Secret | `VAPID_PUBLIC` / `VAPID_PRIVATE` | Web Push key pair (v10.0), generated in memory and piped to `wrangler secret bulk`; never stored elsewhere. New keys = every phone must switch notifications on again |

Secrets live on the Worker only (never in this repo or the bundle): `wrangler secret put GARMIN_KEY` / `VIEW_TOKEN`.

Data flow: the cron runs `src/sync.js`, which pulls the Garmin Personal API into D1 (`migrations/`): `day` (one JSON row per
date), `act`, `act_stream`, `intraday` (2-min HR plus a derived strain curve), `meta` (token cache, cursors, weight, fitness
age, zones, sync log) and `input` (check-ins and RPE, shared across devices). Each run refreshes the last 7 days and the 2
latest days of HR, then backfills history newest first within a 44-call budget; cursors only move when a slice succeeds, and
a Garmin 429 stops the run. `GET /api/data`, `GET /api/day?date=`, `GET /api/act?id=`, `POST /api/sync` (skipped if the last
run is under 10 min old, unless `?force=1`) and `POST /api/input` all need the `x-view-token` header.

Code: `public/model.js` holds the sample-data generator and every calculation; `public/ui.js` the charts, rings and
explainers; `public/insights.js` the insight lines; `public/app.js` the pages and router (vanilla JS, no framework). Bump
`BUILD` in `app.js` and the cache name in `sw.js` on each deploy (keep the `hd-` prefix and the `hd.*` storage keys).

Checks: `K=<token> node scripts/test/live.cjs <outDir>` (optionally `U=<base url>`) screenshots Today at 412 / 800 / 1280
and reports the build stamp, page errors and sideways scroll. `scripts/test/*.mjs` are model tests.

History: round notes below; the per-round briefs are in `docs/handovers/`.

## Notes

- 2026-11-15: v1 built from the 25-page PDF spec (task comment). **All data is synthetic sample data**
  (400 days, deterministic per date); no Garmin key or account is used. RPE ratings, check-ins and Inputs
  are saved in the phone's localStorage only.
- In v1: Today (readiness lights + status rule, check-in, RPE strip, Body Battery, last night, bedtime
  suggestion, load, flags, healthspan), Readiness workings, Sleep (planner breakdown, duration, bed/wake,
  circular SD, SRI), Load (week view, sRPE vs TRIMP, EWMA acute/chronic, weekly by category), Activities
  (list, detail with last 5/10 comparison, HR trace vs average, zones vs typical, template summary, records),
  Healthspan (age, pace, 6-month line, nine factors with ▼/▲ markers, tap for risk curve, biggest lever),
  Inputs, Formula log with evidence badges. Every underlined number opens its workings.
- Not in v1 (spec milestones 1–4, 8 and parts of 6): Garmin probe and ingest Worker, D1/R2, Cloudflare
  Access, backfill, FIT parsing, lift logging and exercise library, blocks, trends explorer, day strain,
  stress timeline, meals, journal/behaviour impact and the other "borrowed" insights.
- Judgement calls where the spec is open: vanilla JS + SVG instead of Preact + uPlot (no build step,
  smaller); HR zones = HRR bands 50–60/60–70/70–80/80–90/90–100%; check-in light amber for one flagged item,
  red for two or more; VO₂ age target = 45 (male) / 38 (female) minus 0.3 per year over 30 (the white paper's
  table isn't in the spec); sample birth year 1986, male, VO₂ 47, body fat 18% (all editable under ⚙︎);
  pace computed weekly from the same rolling windows; bedtime card shown all day with a "preview" note
  before 18:00. No Access gate: it is sample data on a public workers.dev URL.

- 2026-11-16 (round 2): live Garmin data via the Worker (`/api/data`, key and view token as Worker secrets).
  All 15 spec endpoints answer; history reaches back to at least Jan 2025, so an API backfill (Path A) works.
  VO₂ max wasn't in the activity list or fitness age. Load is now zone-binned TRIMP from Garmin time-in-zone;
  RPE is only asked for strength (wrist HR misses sets) or sessions without HR. Check-in cut to 2 optional
  taps (energy, soreness) plus 3 more on request. New dashboard-first Today screen (readiness ring, four
  rings, sparkline tiles, healthspan and bedtime), metric pages with 7d/14d/1M/6M/1Y pickers (6M and 1Y
  roll up to weekly), stacked sleep stages, bed/wake bars, zone mix, training-effect rings.
- 2026-11-16 (round 3): hourly background sync into D1 (cron), history back to 2025 (watch worn sparsely before
  Sep 2025 and not overnight Dec 2025 – Feb 2026; RHR outside 30–100 is treated as missing). New: day view with
  2-min HR and 24h/12h/6h/3h/1h windows, day strain (0–21, heuristic) against your typical day, Body Battery charge
  and drain with events, stress mix (the API has no intraday stress), sleep sub-scores, Garmin-style consistency
  chart with midpoints, metric pages with 7d–All, calendar navigation and trend lines, body composition, Garmin
  fitness age beside healthspan, richer factor sheets. Visual pass: IBM Plex, square panels, hairline rules,
  tablet layouts (two columns from 760 px, nav rail from 1000 px). Charts render at container width.
- Push notifications: built in v10.0 (round 44, below).
- 2026-11-16 (round 4): **three principles**, applied across the app and written on its "How to read this app" page:
  1. *One navigation rule*: tabs are places; tapping any number, tile or chart opens that thing's detail page (with Back).
     Nothing switches tab or expands in place. Sheets only for settings. (v15.0: the date arrows and, only where one
     picture has two readings, a view switch, the muscle map's Recovery | Hypertrophy, are the in-place controls.)
     (v16.0: pop-up sheets only for Settings, the ⓘ explainers and the coach: a sheet you drag between peek, half and full
     height to see and use the page underneath. It holds only the coach's words and the chat. A push opens its own page
     with the coach on top. Links inside it open pages as usual. Back returns to the page you came from; from a push or a
     link, to that page's tab.)
  2. *Explanation first*: each detail page opens with what it is, what good looks like (your value placed on a
     good/ok/poor scale) and what to do; the formula and inputs are folded under "How it's calculated".
  3. *Readable charts*: labelled y-axis with units, gridlines both ways, a ring on today, a one-line caption on every
     chart, axis text ≥ 11 px. **One reference per chart** (v4.1, after feedback): where there's a band (your normal or
     a good range) the band is the reference and no avg/7-day dashed line is drawn over it; charts without a band get
     a dashed "avg" line. Any other line has its own colour and is named in the caption. `chart()` in `public/ui.js`
     enforces the avg rule.
  Also: sync every 15 min plus on open, "data up to HH:MM" from the newest HR sample, today's HR never cached;
  strain v2 (all HR above resting, log scale 21·ln(1+T/220)/ln(1+930/220); rest ≈ 6, padel ≈ 10, history recomputed);
  readiness v3 number (last night's HRV, RHR and sleep vs need, normal-CDF spread, contributions shown; the 7-day
  status rule is unchanged); new pages: readiness, night (each sleep sub-score explained), load ratio (band chart,
  1M–1Y), bedtime, about; day page with "Last 4h", 24-hour Body Battery with sleep/sessions/events, an estimated stress
  timeline (HR above resting outside sleep and sessions) and stress minutes vs your 28-day typical; consistency with
  bigger rows and the weekly window shifting over 3–6 months; activities with HR over time, comparison with the
  average of the last 5/10 or a chosen session, a GPS route drawn as SVG, and dot strips with avg/you/rank plus an
  effort summary. Visual pass: lifted cards, 10 px radius, hero number, one accent per domain.
  Not possible from the API: a sleep-stage timeline (so awakening times), a minute-by-minute stress score.
  Garmin's activity details endpoint returns JSON samples and a polyline, so no FIT parsing was needed.
- 2026-11-17 (v4.1): Steven found two white dashed lines (period avg + 7-day avg) inside the HRV band confusing.
  Band charts now carry no extra dashed lines: HRV and resting HR lost both, the load-ratio chart lost the chronic line
  (the band is 0.8–1.3× chronic), the weekly sleep-window chart lost its midpoint line, and sleep duration, SRI,
  strain, steps, readiness history and activity HR (zone bands) lost the avg line. The day HR chart keeps only the
  dotted resting-HR line. Averages stay in the stat tiles under each chart.
- 2026-11-17 (round 5, v5.0): from Steven's 09:34 note.
  - **Calmer Today.** The first screen holds four things: readiness, today's strain target with progress, last night's
    sleep, and the load ratio, plus a "How to use this" link. A "More detail" break (64 px of space) separates them from
    Body Battery, steps, stress, the trend tiles, the day curve, the week chart, healthspan, bedtime, inputs and sessions.
  - **Strain target** (`d.target` in `model.js`, page `#target`, formula `TGT-1`, Heuristic). Readiness picks one of
    three bands: Recover (< 34%), Maintain (34–66%) or Build (67%+). The bands are scaled to the last 90 days of
    strain: Recover = rest−2…rest+1, Maintain = rest+1…hard+1, Build = hard…max(hard+3, top−0.5). Here rest is the
    median strain on no-session days, hard is the 90th percentile and top is the biggest day. On his data that's
    ≈ 4.5–7.5 / 7.5–11.5 / 10.5–13.5. The guard-rail is **yesterday's** load ratio: above 1.3 drops one band, above
    1.5 drops two, and the illness flag forces Recover. Today's training never moves today's target. Progress is
    today's `d.strain` against the band, alongside "a normal day by now". The page shows how the band was set, the
    three bands, a target-vs-actual chart (14d/1M/3M) and hit-rate counts.
  - **Principle 2 is now "Explanations on tap".** Values, targets, "you" markers, bands and charts stay on the page.
    The explanation text (what / what to do / how it's calculated) opens in a bottom sheet from an ⓘ button next to
    the page title, or next to a section title. `explain()` and `info()` live in `public/ui.js`, and a
    MutationObserver in `app.js` pins the page ⓘ to `h1.ptitle`. **Principle 1 changes too: sheets are allowed for
    Settings and for ⓘ explainers.** Prose moved behind ⓘ: readiness contributions and 7-day status, day stress, night
    sub-score reasons, load chart, consistency chart, zones, activity comparison. Chart captions stay.
  - **How to use it** page (`#howto`), linked from Today and About, covering morning, before training, after
    training, evening, weekly and monthly.
  - **Map.** CARTO's free basemaps now return "API KEY REQUIRED" tiles, and OSM's own tile servers aren't meant for
    apps, so routes use **MapLibre GL 4.7.1 (cdnjs, with SRI) and OpenFreeMap's dark style**. Both are free, need no
    key and use OSM data with attribution. MapLibre loads only on an activity page with GPS. On touch screens it uses
    two-finger gestures so the page still scrolls. If the library can't load or there's no WebGL, it falls back to the
    v4 SVG track. Example: run `25005934103` (8 Nov). The service worker now only handles same-origin requests, so it
    doesn't cache tiles or the library (cache `hd-v5`).
- **Round 6 (v6.0, 2026-11-17): healthspan → "Longevity".** Feedback is comment `6j35qV43jJj3H268`; v5.0 elsewhere is
  accepted and unchanged. Worker session_01Rng7AGJk8m5hXSmpvcAKyK.
  - **Name.** The tab, page and Today card now say "Longevity" / "Longevity age". The alternatives offered were
    "Vitality age" and "Long game". Routes stay `#healthspan`, `#hs` and `#factor/<id>` so links keep working.
  - **Weekly, not live.** `weekEndIdx(M, k)` in `model.js` is the last Sunday before today, minus k weeks.
    `healthspan(M)` defaults to it, so the score moves once a week (on Monday) and is compared with last week.
    `hsAge30` is the same score on 30-day means ("heading for").
  - **Resting HR.** The curve was flat below 60 (HR = 1), so it could only cost years. It now credits 9% per 10 bpm
    below 60 down to a floor at 50 bpm: `1.09^((max(50,v)−60)/10)`. On his 47 bpm that's −0.69 yr.
  - **Direction of travel.** `direction(H, id)` compares 30-day years with 6-month years (±0.1 yr → improving or
    slipping, otherwise steady). It's shown on every factor row, on the factor page, and for the headline vs last week.
  - **Levers.** `levers(M)` starts from the last 30 days, values one set step per factor on the curve after the
    overlap weight, and ranks them. Shows the top lever and the next two. Long-term: worth that much once it's the
    6-month average. Formula `HS-4`.
  - **Main page.** Headline (ring, vs last week, heading for, pace), lever, a single "ledger" of nine rows (value ·
    target · years · direction) that sums to the age, the 12-month weekly trend, and Garmin fitness age as a cross-check.
    The marker bars are gone.
  - **Factor page.** 6 mo / 30 d / this week / target; "What it's worth" in years with a plain-words hazard ratio and
    the overlap weight; the chart "6 months vs last 30 days" (weekly rolling 6-month and 30-day means over a target
    band; this fixes the repeated "7" y labels); and "The curve" in **years** (0 = at target), with 6-month and
    30-day markers. A ⓘ on each page holds what it is, why it matters (evidence in plain words), how it counts, and its limits (`FX` in `app.js`).
  - **Research (suggested, not added).** VO₂ max is the strongest factor and is already in the model, but needs a
    value (Garmin's API returned none). The rest overlap what's counted: intensity minutes, sedentary time, HRV,
    BMI or waist, Garmin fitness age, and short vigorous bursts. Details are in the round-6 hand-back comment.
- **Round 7 (v6.1, 2026-11-17): VO₂ max pulled from Garmin, plus a review.** Feedback is comment `6j365jHq4V5V7m88`.
  - `syncVo2()` in `src/sync.js` runs once a day (meta key `vo2_day`). It tries these in order and takes the first
    value: `/metrics-service/metrics/maxmet/daily/{start}/{end}` (this one works: 40.8, dated 2026-11-08), then
    `maxmet/latest`, then `userprofile-service/.../user-settings`, then `vO2MaxValue` on activity summaries (none of
    his have one). It stores `{value, date, source, tried}` in meta `vo2`, and `/api/data` returns it as `vo2`.
  - `buildModel`: Garmin's value wins and the manual entry under Settings is only a fallback (`cfg.vo2Src`, `cfg.vo2Date`).
  - Effect: the VO₂ factor now counts +0.84 yr (40.8 against the age target 42.9). The target formula
    (45 − 0.3/yr after 30, men) is still the v1 placeholder.
  - Only the latest VO₂ value is used, so its 6-month and 30-day figures are the same number. The maxmet daily
    history could feed real averages later.
  - The metrics audit and insights review went in as a 🤖 comment (suggestions only, nothing built).
- **Round 8 (v7.0, 2026-11-17): option A plus a Health monitor.** Decision is comment `6j36JHQCG7jmCwpg`; brief in
  `HANDOVER-r8.md`. Worker session_01Rng7AK1yfDMHg4fVrVGN5o. Longevity untouched apart from a link to the VO₂ max trend.
  - **Garmin probe (what the Personal API exposes for the health monitor).** Breathing rate while asleep: yes
    (`dailySleep`, whole numbers). Sleeping HR and sleep stress: yes (already parsed). **SpO₂: no readings**:
    `/wellness-service/wellness/daily/spo2/{date}` is 404 and the daily summary's `pulseOx` holds only
    `avgAltitudeInMeters` (sleep Pulse Ox is likely off on the watch). `fromDaily` now keeps `pulseOx.avgValue` if it
    ever appears, and the monitor adds it by itself. **Skin temperature: not exposed** (`skinTemp` 404, no fields in the
    sleep responses). Training status (`trainingstatus/aggregated`) is 404 too. The probe step was removed after one run.
  - **Health monitor** (`#health`, `d.health` in `model.js`, `HM_SIGNALS`, formula `HM-1`): HRV, resting HR, sleeping HR,
    breathing rate, sleep stress (+ SpO₂ if present), each against the last 60 nights; normal = mean ± max(2 SD, floor).
    Off = outside in the illness direction. 0 off green, 1–2 amber, 3+ or resting HR > +2 SD two mornings red. It
    replaces the old illness flag (`d.illness` = red), which still holds the strain target at Recover. 2+ was tried
    first and fired 16 times in 8 months (HRV, sleeping HR and sleep stress move together after heavy nights).
  - **Insights** (`public/insights.js`): `whatToDo` (removed in v7.2), `whyCards` +
    `yesterdayCauses` (Readiness page, `INS-1`: shown when n ≥ 6 both sides and gap ≥ 0.5 SD; on his data evening
    session, strain 11+ and high-stress day pass; asleep after midnight doesn't), `callouts` (plain-words Trends on
    Today: runs of ≥ 3 days ≥ 1 SD, single nights ≥ 2 SD, 3-month resting HR / HRV change, SRI best/lowest in 2 months,
    VO₂ max over 6 months), `weeklyReview` (`#week`, `INS-3`; a card on Today on Mondays, a link otherwise).
  - **Clean-up:** Body Battery tile shows "now" with no peak; stress off the Today tiles (metric page kept, input to
    insights); Today's midpoint tile is now Sleep regularity (SRI); the Sleep tab's consistency block shows SRI only
    (bed/wake/midpoint ± SD stay on the Consistency page); Sleep tab leads with % of need (Garmin's score on the night
    page only); readiness colour follows the number, the 7-day status is a sentence ("This week: …"); the load ratio
    card is gone from the first screen (load OK / ramping / light sits in the target card, from yesterday's ratio like
    the target); the **check-in moved off Today** to `#checkin` (link at the bottom of Today), data path unchanged.
  - **Added:** sleep debt (`SLP-5`, `d.debt7`, sum of last 7 nights below the planner's baseline need) on the Today sleep
    card, the Sleep tab and `#m/debt`; **VO₂ max trend** (`#vo2`): `syncVo2()` now stores the maxmet daily history in
    meta `vo2_hist` (first run 2 × 360-day slices: the endpoint 400s over a year; then 60 days) and keeps the last good
    value if every source misses. 117 points back to Dec 2024. Longevity still scores the latest value only.
  - New metric pages: `m/sHR`, `m/sStress`, `m/debt`. How-to page updated. Cache `hd-v7`.
- **v7.1 (2026-11-17 14:20): new sessions before the all-day HR arrives.** Steven's 14:07 report (comment
  `6j36r4Q7pmrcH3Q8`): a 13:23 strength session was listed but "data to 13:26" and strain ignored it. The sync wasn't
  stuck (runs at 13:47 and 14:03 fetched the activity). Garmin uploads an activity straight away, but the all-day HR
  that day strain is built from arrived later (it reached 14:02 at 14:10). Fix: the sync stores `hrEnd` (last HR minute)
  per day; `buildModel` adds the part of any session after `hrEnd` to day strain from the session's own zone TRIMP
  (`d.strainEst`, same Banister units; replaced by real HR once it lands; on his data the estimate gave 4.0 against 4.1
  from real HR). The chip and the KPI say "HR to 13:26 · session to 13:52" when the session is newer than the HR. The
  what-to-do line now counts what's done ("4.1 so far", "in the band", "over the band"). Load and the RPE prompt
  already counted the session.
- **Round 9 (v7.2, 2026-11-17): v1.0 wrap-up tweaks.** Feedback is comments `6j377Mfv9qXRmVfg`, `6j377X4QHfHm7vMg`,
  `6j377jXgjPhvX27g`; brief in `HANDOVER-r9.md`. Worker session_01Rng7AJfc4N2rYuGCcvMB3j. Longevity untouched apart
  from its weekly day.
  - **Workout strain: as designed, parked for a workout phase.** Strain counts HR above resting on a log scale; the
    29-min lift averaged 105 bpm (wrist HR under-reads sets), TRIMP 26.5, so it added about 1.1 (2.9 → 4.0 by 14:00).
    By 15:00 the day was 4.6 against a typical 4.0 (median of the last 28 days, 10 of them session days). One real bug
    in the comparison was fixed: "a normal day by now" read the typical curve at the *end of the current clock hour*,
    while the HR feed lags 30–60 min, so the normal day always looked ahead. It now reads the typical curve at the
    minute the data reaches (`typAt`, `dataMin` in `app.js`), interpolated, and the Today chart's marker sits there.
  - **Trends off Today.** The callouts section is gone from Today (`callouts()` stays in insights.js only as the source
    of the readiness card's "3 days running" sentence). Metric pages now say the change in words under the chart,
    e.g. "Over these 6 months, resting heart rate is up 1.5 bpm on the trend line, from 47 to 48", and the tile is
    "Change over 6M".
  - **The "Today" what-to-do line is removed** (`whatToDo` and `INS-2` deleted). Its parts already live on the cards.
  - **Sleep debt decays** (`SLP-5`, `debtAt`/`DEBT_W` in `model.js`): last 7 nights' shortfall against the baseline need,
    weighted 1, .71, .5, .35, .25, .18, .13 (half-life 2 nights). Basis: Kitamura et al. 2016 (Sci Rep 6:35812: about
    4 nights of extra sleep to repay 1 h of debt) and Van Dongen et al. 2003 (deficits accumulate, so a run of short
    nights must still stack). A steady 1 h/night short settles at ~3 h. Commercial apps do the same shape (RISE: 14
    nights, recent weighted most; weights unpublished). On his data: 1h 42m now (was 3h 30m as a plain sum); 120-day
    median 2h 09m, max 5h 27m. The bedtime planner's payback is now 25% of this debt, max 45 min (was 25% of the plain
    7-night sum), so both agree. The weekly review's debt row is the debt at the week's last night.
  - **Weekly day → Sunday.** Weeks run Sunday–Saturday: `weekEndIdx` = last Saturday before today, so the weekly
    review and the Longevity score land on Sunday morning with complete data (a Mon–Sun week would be half-done on
    Sunday). Today shows the week card on Sundays. How-to, `WEEK_INFO`, `HS-2`, `INS-3` reworded.
  - **Date header on Today** (`.dayhead`): ‹ Today · Tuesday 17 November ›, tap the label for a date picker. Past days
    are `#d/<date>` on the Today tab, so Back works. `Home(date)` renders the model as it stood that day (days sliced to
    that date): readiness, target with "Finished in/under/over the band", the night before, health monitor, that day's
    curve against the 28 days before it, the bedtime that night against the suggestion, sessions that day. No live
    "by now", no RPE inputs or check-in on past days. The About page's one navigation rule now names the date arrows as
    the one in-place control.
  - Cache `hd-v7-2`. Checked locally (all routes) and live at 412 / 800 / 1280: no errors, no overflow.
  - **Moving out of sandbox** (Steven sets up the repo once it's named): rotate the Garmin key first (it was posted in a
    task comment on 16 Nov); re-create the Worker under the new name with the D1 binding, the 15-minute cron and secrets
    `GARMIN_KEY` and `VIEW_TOKEN`; Cloudflare Access instead of the link token; optional custom domain; export/import
    D1 or re-sync from 2025-01-01 (a few hours of cron runs); the owner deletes `sandbox-health-dashboard`.

- 2026-11-17 (round 10, v8.0): **promoted to Ember.** Moved from sandbox `experiments/health-dashboard` with its history
  (subtree split) to this repo's root. New Worker `ember` on the same D1 (bound by id, no data moved) and cron; fresh
  `VIEW_TOKEN`, so a new private link. Reads now need only `VIEW_TOKEN`; the sync skips cleanly until `GARMIN_KEY` is set.
  Visible name is Ember (title, header, manifest, About heading); storage keys `hd.*` and the `hd-` cache prefix unchanged.
  Build v8.0, cache `hd-v8`. `scripts/test/live.cjs` takes `U=` and defaults to the Ember URL. Handovers moved to
  `docs/handovers/`; orchestrator docs in `docs/orch-*.md`. Answers given on the task: no day strain before 1 Jul 2026 is a
  Garmin limit (its all-day HR detail only reaches back ~4–5 months; from now on D1 keeps it).
- **Round 14 (v8.1, 2026-11-17): workout strain, B round 1.** Task `6j37jV87pfxqgMr8`; brief and findings in
  `docs/handovers/HANDOVER-r11..r14.md`.
  - **Strain v3** (`STRAIN-1`): day strain counts 2-min HR at or above 20% of HR reserve (≈76 bpm for him), same Banister
    weighting, scale `21·ln(1+T/5)/ln(1+2300/5)` fitted to WHOOP's published values (1 h walk ≈ 6.5, 1 h run ≈ 12). v2
    counted every sample above resting, so quiet hours were 80–95% of a rest day. History recomputed once from the stored
    HR (`recomputeStrain`, meta `strain_v` = 3). Rest days ≈ 7, padel days ≈ 12; strength target bands rescale themselves.
    Strain page scale = WHOOP's bands (light < 10, moderate 10–13, high 14–17, all out 18+); the "strain 11+" insight is now 13+.
  - **Workout strain** (`STRAIN-3`): each session gets its own 0–21 strain from its recording (`sessMetrics`, meta
    `act_sx`), "added to day", and the hardest 10 minutes' share in the HR chart caption. Activity lists show strain.
  - **Load** (`LOAD-2`) uses the recording's every-second HR (fixes time below zone 1 being counted at the session avg);
    zone estimate only without a recording. Load = HR + rating; strain = HR only for now.
  - **Garmin sets probe**: `/api/sets?id=` (token, read-only) → `exerciseSets` 404. The activity list's
    `summarizedExerciseSets` (now kept on each act) holds one auto-detected "set" per session (e.g. UNKNOWN, 5 reps, no
    weight). Logging has to happen in Ember (round 2).
- **Round 17 (v8.4, 2026-11-17): B round 3, muscle part in strain.** Brief/findings in `docs/handovers/HANDOVER-r17.md`.
  - `STRAIN-4` (Heuristic): logged sets → hard sets (RIR share; kettlebells by load against 6 × e1RM) × size × 0.7 for
    ballistic KB × novelty (≤ 1.2×) × 4 units, added to the session's HR units and the day's before the v3 scale.
    His 13:23 lift: session 5.7 → 8.3, day 10.4 → 11.3. Target band rules unchanged.
  - New `#muscles` / `#muscle/<m>`: hard sets per muscle per Sun–Sat week against the shaded normal band (p25–p75 of
    26 weeks, after 4 logged weeks); no band → dashed avg.
  - Move IQ: not in the Personal API (`dailyEvents` 404, no events in daily summary or Body Battery). Read-only probe
    `/api/events` kept. Cache `hd-v8.4`.
- **Round 22 (v8.6, 2026-11-18): readiness v4 (option 1 from r21).** Task `6j3G8J4x7f9R2P2g`; brief and numbers in
  `docs/handovers/HANDOVER-r21.md` / `HANDOVER-r22.md`.
  - `RDY-5` scoring: fixed scale `100·Φ((c + 0.5)/1)` (`READY_SC` in `model.js`) instead of ranking against the last
    90 days' combined signal; sleep step 120 min with 75% of Garmin awake time beyond 30 min credited as sleep; RHR step
    at least 3 bpm and a below-normal RHR counts ×0.3. Weights unchanged (45/30/25). Readiness is still computed once in
    `buildModel`, so Today, Readiness, the strain target, the weekly review and history all move together.
  - On his data: today 13 → 37; WHOOP Nov colour agreement 11 → 14 of 18; 90-day red 41% → 19%, green 24% → 42%.
  - Naming/colours from v8.5 unchanged (Good / Moderate / Poor, 67+ / 34–66 / < 34). Other pages' "normal" bands
    unchanged. Cache `hd-v8.6`.
- **Round 25 (v8.7, 2026-11-18): strain v4, a gentler low end (option B).** Task `6j3HhvVmRV7wCcrg`; notes in
  `docs/handovers/HANDOVER-r24.md` / `HANDOVER-r25.md`.
  - `STRAIN-1/3`: the strain weight is Banister × a ramp from 0 at 20% HRR to 1 at 35% HRR (about 79 → 101 bpm for him),
    `sw()` in `src/sync.js`, `STRAIN_RAMP` in both files. Load (TRIMP) unchanged. `STRAIN_V` 4, so the sync recomputes
    every stored day's strain and session sT from the stored HR once (derived fields only).
  - Against his WHOOP screenshots: non-workout days now land within 0.3–0.9 of WHOOP (4 Nov 9.0 → 6.8 vs 6.7; 13 Nov
    7.2 → 5.6 vs 5.3). Padel days stay 1.5–4 below WHOOP (follow-up, not built). Cache `hd-v8.7`.
- **Round 29 (v8.8, 2026-11-18): strain v5, a steeper curve fitted to him, and pinned target ranges.** Task
  `6j3HhvVmRV7wCcrg`; notes in `docs/handovers/HANDOVER-r28.md` / `HANDOVER-r29.md`.
  - `STRAIN-1/3`: weight `x·0.64·e^(3.2x)·ramp(x)` (`STRAIN_B` 3.2, was 1.92), scale `k` 17 / `Tmax` 1014, fitted to his
    WHOOP padel sessions and days; the "1 h walk / 1 h run" anchors are gone. Load/TRIMP keeps 1.92. `STRAIN_V` 5, so the
    cron recomputes stored days and session sT from the stored HR (derived fields only).
  - `TGT-1`: bands are fixed (`TARGET_BANDS`: Recover 4.5–7.5, Maintain 7.5–13, Build 12–15, the values on 18 Nov); the
    readiness step, ratio cap and illness rule are unchanged. Steven's rule: the ranges never change, only the number.
  - `STRAIN-4`: `HS_UNITS` 4 → 9 so a hard 20-set lift still scores about like his median padel session on the new scale.
  - Tonight's padel: 12.0 → 16.7 (WHOOP 16.7); day 13.0 → 17.8 (WHOOP 17.3). Cache `hd-v8.8`.
- **Round 30 (research) / 31 (v8.9, 2026-11-18): a target number that moves with readiness.** Task `6j3HhvVmRV7wCcrg`;
  notes in `docs/handovers/HANDOVER-r30.md` / `HANDOVER-r31.md`.
  - `TGT-1` (target v2): `tgtPoint(score)` in `model.js` is a straight line inside each label's range (Poor 1–33 →
    4.5–7.5, Moderate 34–66 → 7.5–13, Good 67–99 → 13–15); the window is target ± 1 (`TGT_WIN`). `d.target.lo/hi` are now
    the window, `d.target.point` the number; the label still comes from the readiness word. Pinned ranges unchanged.
  - Dropped: the load-ratio guard-rail (it double-counted what readiness sees and lowered the target on ~29 of 90 days)
    and the unused 90-day percentiles. The ratio stays on Load and the Today chip as information.
  - Kept: the possible-illness hold (Recover, target at most 6 = `TGT_ILL`) and the muscle part. Strain numbers unchanged
    (his WHOOP 7 Nov 4.5 / 12 Nov 5.2: he's fine with Ember's low end sitting below WHOOP's). Cache `hd-v8.9`.
- **Round 32 (v8.10, 2026-11-18): strain measured from his normal resting HR.** Task `6j3HhvVmRV7wCcrg`; notes in
  `docs/handovers/HANDOVER-r32.md`. `STRAIN-1/3`: heart-rate reserve starts at `rhrBaseFor()` (mean of the previous 60
  days' resting HR, ≥ 14 values) instead of that morning's resting HR, so a high resting HR after a hard day, poor sleep or
  illness no longer makes the same effort score less. Readiness and load/TRIMP keep that day's resting HR. `STRAIN_V` 6
  (cron recompute of stored days and sessions; intraday rows gain `restBase`). Padel sessions move ≤ 0.2, so no refit.
  Cache `hd-v8.10`. Known: sample mode shows a 39 px sideways overflow on phone Today (sample-data tile); real data is 0.
- **Round 33 (v9.0, 19 Nov 2026): visual redesign, no functional change.** Steven's design steer (`ember-today-reference`,
  board E). See `docs/handovers/HANDOVER-r33.md`. New tokens in `styles.css :root` (warm dark `#110f0e`, cards `#1a1715`,
  sleep cards `#17162a`, ember `#ff7a45`, blue band `#2f4470`/`#8fb0ff`) and in `ui.js COL` (same roles, new values);
  Bricolage Grotesque for numbers, Inter for text; 24/20/18 px radii, 10 px gaps; uppercase card labels (`.clbl`). Today
  rebuilt into the reference's cards from the same values: readiness hero with last-night driver grid and 0–100 bar,
  strain card with blue band / ember fill / white "typical by now" tick + key + stat row, half-card pairs, `rangeSpark()`
  (ui.js) for HRV / resting HR / regularity, day bars for target hit, four stat tiles. Other pages pick the look up through
  the tokens; sleep heroes and Tonight use the lavender sleep card. The three principles are unchanged. Cache `hd-v9.0`.
- **Round 34 (v9.1, 19 Nov 2026): Steven's answers to r33.** Today's readiness sentence dropped (grid stays); new
  home-screen icon (svg + 192/512/180 PNGs, apple-touch-icon); the bundler now carries PNGs as base64. Cache `hd-v9.1`.
  Notes in `docs/handovers/HANDOVER-r34.md`.
- **Round 37 (v9.2, 2026-11-19): soft top on the strain scale.** Task `6j3HhvVmRV7wCcrg`; notes in
  `docs/handovers/HANDOVER-r37.md`. `strainScale` in `src/sync.js` and `public/model.js`: the log value L is unchanged up
  to 16; above it, `16 + 5·(1 − e^(−(L−16)/5))`, so 21 is approached but never reached (it used to clamp at 21 from
  T ≈ 1014). `STRAIN_V` 7 (cron recompute of derived strain). Yesterday 18.2 → 17.8, 24 Jul 19.6 → 18.6; ranges unchanged.
- **Round 44 (v10.0, 2026-11-19): v3 round 1, push notifications.** Task `6j39R64mpgQfcfQg`; notes and the v3 round plan in
  `docs/handovers/HANDOVER-r44.md`.
  - **Rule from Steven (19 Nov 20:04): nothing depends on AI.** Every push (and later every report) is decided, worded and
    linked by Ember's own code. AI may only enrich (e.g. a teaser line) and must fail soft: on a timeout, no budget or the
    off switch, the code-written text goes out unchanged. Only AI-only features (the chat) may need AI. No AI in this round.
  - `src/push.js`: Web Push (RFC 8291 aes128gcm + VAPID ES256 on WebCrypto, no library). `duePushes()` is pure and tested
    (`node scripts/test/push.mjs [node_modules with http_ece]`). The 15-min cron runs the sync, then `runPush()` (even if
    the sync failed). Types: morning (last night's sleep in, until 13:00 → `#readiness` + Sleep button), workout (ended
    < 4 h ago → `#act/<id>`, lifts get Log sets), bedtime (lead 60/90/120 before tonight's plan, else his usual bedtime →
    `#bedtime`), Sunday 09:00–21:00 (→ `#week` + Longevity button). Monthly and live nudge exist as switches but stay off
    (`ready: false`) until their rounds. Quiet hours (default 23:00–07:00) hold a push; if its window closes first it is
    logged as skipped. Each type+key goes once (sent/skipped, or 3 failures).
  - D1: `push_sub` (existing table; rows never deleted, `off`/`gone` in the JSON), new `push_log` (0003, also created on
    demand), settings in `meta.push_cfg`, nightly plans in `input` kind `bedplan` (key = evening date).
  - API: `GET /api/push`, `POST /api/push/{sub,unsub,cfg,test}` (view token); `POST /api/push/seen` (no token: the SW
    proves the push with the nonce inside the encrypted payload, and can only stamp shown/clicked on that row).
  - App: Settings → Notifications page `#notify` (this phone on/off + test, per-type switches, lead, usual bedtime, quiet
    hours, delivery log with Sent / Shown delay / Tapped); "Your plan for tonight" on `#bedtime`; Today's Tonight card
    shows the plan. `sw.js` shows the push (badge `badge-96.png`) and on tap focuses Ember and opens the page (Back works).
    Cache `hd-v10.0`.
- **v10.1 (2026-11-19): bedtime push every night** (Steven 20:30). Lead (60/90/120, 90 default) before tonight's plan if he
  made one, otherwise before Ember's recommended bedtime: `recommendedBed()` in `src/push.js` runs the app's own
  `planner()` (imported from `public/model.js`) on the last 35 stored nights, rounded to 5 min like the "Use suggested"
  button (the per-phone load-term setting counts as off). The "usual bedtime" setting from v10.0 is gone. Cache `hd-v10.1`.
- **Round 46 (v11.0, 2026-11-19): v3 round 2, no AI.** Notes in `docs/handovers/HANDOVER-r46.md`.
  - **Bedtime planner B** (`plannerB()` in `public/model.js`, `SLP-4` v2): a weekly anchor (usual wake − baseline need ÷
    efficiency, within −30/+15 of the usual bedtime, ≤ 15 min/week) minus a nudge (¼ weighted debt + 10 min after strain
    14+, ≤ 30 min, less naps, × SRI weight 0.25–1); tonight ≤ 15 min from last night. Replayed from 12 weeks back on every
    call (stateless), so the app and the bedtime push agree. `sriSeries()` gives the same SRI as `sriAt()` in one pass.
    The Worker runs it only 17:00–03:00 and caches it in `meta.bed_rec` for an hour (free-plan CPU). "Bedtime load term"
    setting removed (the big-day nudge replaces it).
  - **Evening journal** `#journal` (input kind `journal`, key = evening date, `{ tags: [] }`; an empty save = a clean evening).
    Default tags + his own. Links: Today, Bedtime page, Settings, and a "Journal" button on the bedtime push.
  - **Illness / travel mode** `#mode` (input kind `mode`, `{ kind, from, to, cancelled }`). Marked days (`d.away`) are left
    out of every 60-day "normal" in `buildModel` (rhrBase, HRV/RHR bands and z, readiness, health monitor, flags), of
    planner B's anchor and of the patterns; the strain target is paused (`target.paused`, no hit/miss). Suggested on Today
    when the health monitor says possible illness; never switches itself on.
  - **Pattern engine** `public/patterns.js` (pure, runs on the phone once per data day; the Worker's free CPU is too small):
    behaviours × 8 outcomes × 3 lags over 180 days, Welch t + Benjamini–Hochberg q ≤ 0.10 + |d| ≥ 0.35 + a minimum real
    difference; trends (30 vs 90 days), streaks, records. Findings → `POST /api/patterns` → table `pattern` (0004; first/
    last seen) + `meta.pattern_run`. Shown on a minimal `#patterns` page (linked from the journal and Settings) so the
    findings can be checked before the AI round explains them. Tests: `node scripts/test/patterns.mjs`.
- **Round 47 (v11.1, 2026-11-19): journal and patterns rebuilt** (Steven 21:08). Notes in `docs/handovers/HANDOVER-r47.md`.
  - **Journal**: a catalogue of 52 behaviours in 8 sections (`JOURNAL_CATALOG` in `public/patterns.js`; drink & food,
    evening & sleep habits, stress & mood, health & body, supplements & medication, recovery practices, travel & schedule,
    social & family), some with an amount (alcohol units) or time (last caffeine). **My journal** = the tracked ones
    (`input` kind `jconf`, key `me`: `{ tracked, custom }`; defaults to the v11.0 seven), edited on `#myjournal`; his own
    behaviours can be added. The nightly entry `#journal[/date]` shows only tracked ones as Yes/No rows, one Save; ‹ › go
    back 14 evenings to fix one. Entries now store `{ tags, amt, time, tracked }`; untapped tracked = a real "no".
  - **Patterns v2**: last 90 days, lag 0 only, exact timing words ("that night's …" = the sleep starting that evening;
    "next morning's readiness / resting HR"). Behaviours only (journal, activity types, evening/morning training, hard and
    long sessions, rest days, step bands, bedtime timing); no strain-as-cause; bedtime never vs sleep length. One finding
    per behaviour: headline readiness, else sleep score, else the strongest; other outcomes folded into "Also". Twins
    (≥ 70% of the rarer one's days shared) merged. Page = top 5 better, top 5 worse, new/emerging; says why if fewer.
  - **Plans (v4.0)**: a plan adds the journal behaviours it relies on to his tracked list by default if missing.
- **Round 48 (v11.2, 2026-11-19): patterns v3** (Steven 21:31). Notes in `docs/handovers/HANDOVER-r48.md`.
  - **Strain is a behaviour again**: high-strain days (his top quarter over 180 days, 12.3+ now). Strain vs activity, his
    rule: when an activity (padel, runs, rides, walks) shows the same effect, Ember tests high-strain days WITHOUT that
    activity against ordinary days without it (p < 0.05, |d| ≥ 0.35, same direction). Holds → one strain line (activity
    dropped, named in a note); doesn't → the activity line (strain dropped). Strength is never merged.
  - **Weightlifting** is its own behaviour, never merged into strain. (v11.3: no forced panel; it shows only if it has a pattern.)
  - **Lasting effects**: lag 1 (the following night, readiness the morning after next) tested for the behaviours found,
    leaving out days where the behaviour repeated the next day; shown as "Lasts: still …" on the same line only if it passes
    the guard on its own AND goes the same way (an opposite move is a rebound, not a lasting effect).

- 2026-11-19 (round 50, **v12.0, v3 round 3: the coach, push briefs, reports; AI wired but dormant**). Built code-first
  under Steven's 20:04 rule (nothing depends on AI; chat is the only AI-only part).
  - **Principle 1 changes** (CLAUDE.md, About page, here): pop-up sheets are allowed for Settings, the ⓘ explainers **and
    the coach**, which you can minimise to check the page underneath and bring back. Links inside it open pages as usual
    (the coach minimises over the new page).
  - `public/coach.js` (no AI): numbers vs his 30-day normal, the likely why (last night's signals vs band, yesterday's
    behaviours that his own Patterns findings say cost or help him, the week's strain vs targets, sleep debt, health
    monitor), one move, a question back; plain wording + research lines for findings; **rotation** (new/changed first,
    a shown finding waits 7 days unless |Δd| ≥ 0.3, one per topic); briefs for morning / workout / bedtime; page notes;
    weekly extras; the monthly report. Fixed GP wording when the health monitor is red.
  - App: Daily outlook card on Today → coach sheet; ✦ Ask button on every page (a one-line note where the page has one);
    `#brief/morning|bedtime|workout/<id>` (bedtime card with Commit = the existing bedtime plan input); weekly review rows
    (Longevity age, average bedtime ± min, training time, zone 4–5 min, hard sets, steps a day) + an Opus slot hidden
    without AI; `#month/<YYYY-MM>` monthly report (VO₂ max, RHR, HRV avg + trend, sleep, bedtimes, training, activities,
    trends noticed = moved ≥ 0.5 SD vs the month before, strongest patterns); Settings → Coach AI (status, spend, off switch).
  - Pushes open their briefs; morning/bedtime wording follows `pushState()` (last night's HRV and RHR vs 30-day averages,
    words only, no figures); **monthly push** on the 1st 09:00–21:00 (switch unlocked; a pre-v12 locked-off `false` is
    reset via `cfg.v = 2`).
  - `src/ai.js` (official `@anthropic-ai/sdk`): Sonnet 5.5 day to day, Opus 5.5 for report paragraphs, server-side
    refusal fallback (`fallbacks: "default"`). It only re-words a code-written text; every number in the reply must appear
    in that text or its facts (push lines: no new numbers at all), diagnosis wording is rejected; timeout (8 s pages, 3 s
    pushes, a hard race), errors, refusals, the off switch (`meta.ai_cfg`) or the **$20/month cap** (D1 `ai_log`, worst
    case of each call checked before sending) → the code text unchanged. Cached per text in `ai_cache`. Endpoints
    `/api/ai` (status), `/api/ai/cfg`, `/api/ai/enrich`, `/api/ai/chat`.
  - Tests: `scripts/test/ai.mjs` (mocked API), `scripts/test/coach.mjs`, push.mjs extended; `scripts/test/shots12.cjs`
    (sample-mode pages + coach at 3 sizes; `U=<url>` to run against the live Worker).

- 2026-11-19 (round 52, **v12.3: insight not read-back, Today by time of day, no forced analysis, steps scale**). Steven
  23:18 / 23:19. Details in `docs/handovers/HANDOVER-r52.md`.
  - **Coach prose = meaning.** His numbers are in each coach's table once; the lead and the why lines no longer repeat
    them. New sections "What it means next" (Today / Tonight / Tomorrow / This week) and "Worth considering", from a
    hand-written knowledge set `KNOW` in `public/coach.js` (attributed: Kiviniemi 2007, Stutz 2019, Gabbett 2016,
    Windred 2024, Mandsager 2018, sleep-need consensus) plus his own patterns ("you did X; on your data X → next
    morning's readiness N lower"). No AI needed.
  - **AI = the coach's own take** (`mode: "insight"` in `src/ai.js`, Sonnet; reports on Opus): it gets his numbers (the
    table) and Ember's notes as evidence, not as a script, and is told not to read the numbers back. **Number check**
    `checkInsight()`: sentence by sentence, a sentence about him (you/your) may only use his numbers; a sentence with no
    "you" that is attributed to research or the population may carry its own figures. Push lines stay strict (no new
    figures). Diagnosis wording still rejected. When the take passes, it replaces the code notes; table and move stay.
  - **Today:** the Daily outlook block is gone. A chip in the date row (where Today's always-disabled › was) follows the
    phase (`homePhase`): recovery from wake until wake + 2 h (wake = today's Garmin sleep end), the day so far after that,
    wind down from the bedtime push (tonight's plan, else the suggested bedtime, minus the push lead) until 05:00. Tapping it
    opens that phase's coach (`homeBrief`: morning brief / `dayBrief` / bedtime brief). Readiness, strain, last night and
    the Health monitor fit at 412 × 915 again (same positions as v11.3). Sample mode only: `?ph=recovery|day|winddown`.
  - **✦ button:** small everywhere; a one-line prompt only via `autoPrompt()`: a workout (`act`, `log`), Longevity's
    first open after its weekly refresh (`hd.hsCoachSeen`), the Health monitor when amber/red. Reports keep their own
    auto summary. No AI call until the coach is opened.
  - **Steps chart:** its "8k+" band ran to 99,999 and the chart scaled to it (axis 120k). `hi: null` = open to the top,
    so the axis follows his data. It was the only open-ended band.
  - Tests: coach.mjs (prose has no figures, later/consider present, phase switching incl. plans after midnight and late
    wakes, chip labels, auto-prompt rules), ai.mjs (his numbers guarded, research figures allowed, insight prompt, push
    strict, chat). `scripts/test/shots123.cjs` (sample mode, 3 sizes, fold check; `U=<url>` for the live Worker).

- 2026-11-20 (round 53, **v12.4: no static→AI swap, less setup, no AI tropes, "bed as soon as you can"**). Steven 19 Nov
  23:50. Details in `docs/handovers/HANDOVER-r53.md`.
  - With AI on, `aiFill(..., { wait: true })` shows three dots (`.aidots`) and hides Ember's notes until the AI take
    arrives; if it fails a check, errors or takes over `AI_WAIT` (15 s), Ember's own text is put back. Server: insight
    calls get 12 s. Cache prefix `v4|`.
  - Less setup: last night's signals fold into one line ("Overnight: HRV low, resting HR up…"), at most 2–3 why lines
    and 2–3 "next" items (one Tonight line at wind down); research notes shortened. AI prompt: at most one sentence on
    his numbers, ~90 words, client asks for 100.
  - Tropes: `SYSTEM_INSIGHT` lists the banned patterns; `TROPES`/`tropesIn()` in `src/ai.js` post-checks every AI text
    (em dash, "it's not X, it's Y", "not just X but Y", "here's the thing", "let's…", stock vocabulary and phrases, a
    closing question; curly apostrophes normalised). A hit → one retry with the hits named (logged "retried"), a second
    hit → Ember's text (logged "rejected", why "style"). Ember's own text passes the same check (coach.mjs).
  - `bedPassed(nowMin, bed)` in coach.js: from the planned/suggested bedtime until 6 h after, the chip says "bed as soon
    as you can" and the moves say "get to bed as soon as you can". Sample-mode shots: `?ph=winddown&at=23:40`.

- 2026-11-20 (round 54, **v12.5: the morning push never fired; style rules in the prompt only**). Steven 08:21.
  - **Missed morning push:** `duePushes` checked `String(today.sEnd).slice(0, 10) === L.date`, but D1 stores `sEnd` as
    Garmin's `sleepEndTimestampLocal`, epoch ms of the local wall clock, so the test compared "1795159804" with a date and
    never matched. No morning push had ever queued since v10.0 (the unit tests used string `sEnd`, which is why they
    passed). Fix: `wakeDate()` in `src/push.js` (number → ISO date of the local-wall epoch; strings still work); tests
    with his real-shaped row. Other triggers checked: workout uses `startLocal` (a Garmin string; both "T" and space forms
    parse), bedtime uses plans/recommended times (strings) and `recommendedBed` already treats `sStart`/`sEnd` as
    numbers, Sunday and monthly use only the London clock. None had the mismatch.
  - **Style:** the banned-pattern list stays in `SYSTEM_INSIGHT`; the `tropesIn()` post-check and its retry/reject path
    are gone (one call per take). A test-only copy of the list keeps Ember's own text clean (coach.mjs).

- 2026-11-20 (round 56, **v13.0: the morning coach, option C**). Steven 10:46 "Go C" (research r55, HANDOVER-r55/r56).
  - `public/story.js` (pure, shared): `stories()` works out what's different about a morning from his own history, ranked:
    - rebound/dip, with how his past low mornings went;
    - yesterday's session against others of its kind;
    - a pattern that held or broke (closer to its with-days or without-days mean);
    - last night against the last two weeks;
    - today's window against his high-strain pattern;
    - a quiet morning.
    Each story is facts plus one code line and a figure-free push. `runCheck()` is an ad-hoc comparison; `guard()` is BH
    over the morning's checks plus the library's tests (q < 0.1 = "finding").
  - `src/coach.js`: when the morning push is due, the cron builds the model on the server (~130 ms on his 538 days;
    Workers Paid has been active on the account since at least 9 Nov). `morningCoach()` is a Sonnet 5.5 tool loop: Ember's
    stories (optional, facts only), recent days, session history, `run_check`, then `publish` (push title/body without
    figures, a brief of up to 110 words, an angle). Limits: 7 turns, 55 s. It gets a memory of the last 7 mornings' angles
    (meta `coach_mem`); its result is stored in meta `coach_am`. Fail soft:
    - no key, off or over budget → the code's top story is the push;
    - late, no publish or a number about him not found in any tool result → the code's top story is the push;
    - figures in the push → the code push line goes out and the AI brief is kept;
    - a run that died mid-loop is not retried;
    - an exception → the old plain line.
  - API: `GET /api/ai/coach` (today's take), `POST /api/ai/coach/dry {date}` (replays any morning; stores only the spend log).
  - Phone: the morning brief leads with the stored coach take (AI) or the story lines (no canned research lines).
  - Tests: `node scripts/test/coachai.mjs [export-dir]` covers stories, the guard, the mocked tool loop, the fake-D1 cron
    path and an optional replay of his real mornings.

- 2026-11-20 (round 57, **v13.1: the coach must look before it publishes**). Publish refused until it has used a look
  tool; one retry on a failed number check; tonight's bedtime in its data; batch dry-run. `docs/handovers/HANDOVER-r57.md`.

- 2026-11-20 (round 58, **v13.2: the coach engine on the rest of the day + chat checks**). Steven 11:37 / 13:55.
  - `src/coach.js`: `coachLoop()` is one tool loop for four surfaces (`SURFACES`): morning, **day so far**, **evening**,
    **after a workout**. Each has its own question and HIS DATA; the rules are shared (publish refused until it has
    looked, number guard with one retry, no medical wording, $20 cap, fail soft to Ember's own text).
  - New in the prompt for every surface: a claim about what usually happens to him needs backing (a library pattern,
    counts from a tool, or a `run_check`: "if you don't run it, don't make the claim"); no "research suggests" padding;
    a subject that led two of the last three takes shouldn't lead again. **`ember_stories` is withheld until the coach
    has looked at his data itself** (it then opens as a cross-check), so it forms its own angle first.
  - `public/story.js`: `soFar()` (strain so far against his usual by this time of day, from each day's hourly strain
    curve; a projected finish; the window; steps and goal), `daysLike()` (the `days_like_today` tool: past days that
    stood like today at this time, how they finished, that night and the next morning; counts only), `asOf()` (a replayed
    day cut to how it stood at a time). Night story wording fixed ("A broken night", not "A most broken night").
  - **When each runs:** the morning with its push (as before). The evening with the bedtime push and a session with the
    after-workout push (the push body is the coach's line; Ember's title stays; a strength push keeps "log your sets"),
    or on first open if he gets there first. The day so far on open. All stored in `ai_cache` (`coach|day|<date>|<3-hour
    block>|<sessions>`, `coach|evening|<date>`, `coach|workout|<id>`): repeat opens cost nothing; a failed evening or
    workout run is not retried. Each surface keeps a 7-take memory and sees what he was already told today.
  - **Chat** (`chatCoach`): the same look tools plus `run_check` (code computes, the AI explains), up to four tool calls;
    it also gets his library patterns.
  - API: `POST /api/ai/coach/take {surface, id?}`; `POST /api/ai/coach/dry {surface, date|dates, at?, id?}` replays any
    surface (stores only the spend log).
  - Phone: the bedtime and workout briefs and Today's coach chip (day / wind down / recovery) show the stored take; Ember's
    own text if AI is off, late or fails. Tests: `scripts/test/coachday.mjs`.

- 2026-11-20 (round 59, **v13.3: the live strain nudge**). Requirements: "Live strain nudge during the day".
  - `nudge()` in `public/story.js` (pure, no AI; Ember's code decides and words it, no figures in the push). **At most
    one a day**, only when he can still act and wouldn't get there anyway:
    - **short** (15:30–19:00): at least 1.0 short of today's window, a usual rest-of-day (median of the last 28 days from
      this hour) wouldn't reach it, he doesn't usually train later on this weekday (under half of the last 8), and it
      isn't a recovery day;
    - **over** (12:00–20:00): past the top of the window on a recovery day, unless an after-workout push went in the
      last 2 hours (its brief already says it).
    Never in illness/travel mode (target paused), never when today's heart-rate data is over 75 minutes old. Quiet hours
    apply as for every push (skipped, not sent late, if they outlast its window).
  - `src/push.js`: `TYPES.nudge` unlocked, **off by default** (Settings → Notifications → "Live strain nudge"). When on,
    the cron builds the model between 12:00 and 20:00 until one has gone that day. Logged in the delivery log as "Strain
    nudge". `POST /api/push/nudge/dry {dates, at}` replays the decision for past days (sends and stores nothing).
  - It opens `#brief/day` (new: "Your day so far" as a page, with the coach's day take when AI is on). `walkFor()` in
    `public/coach.js` turns the gap into minutes of his own walking pace (median strain per minute of his logged walks);
    the move line uses it when it's an hour or less. Tests: `scripts/test/nudge.mjs`.

- 2026-11-20 (round 60, **v13.4: v13.3 reviewed and finished, plus the v13.2 follow-ups**; Opus worker).
  - Nudge review (`nudge()` kept as built; it is sound against the requirements): the after-workout rule now covers
    **both** kinds (no nudge within 2 h of an after-workout push); the cron reads today's row first and builds the model
    only when today's heart rate is fresh (a build is ~0.1 s CPU, at most 32 a day: negligible on Workers Paid). With the
    switch off nothing is built and nothing can queue (two guards: `runPush` and `duePushes`).
  - **The one move** can no longer contradict the AI take: every coach surface publishes its own `move` (number-checked
    like the brief); when a take is shown it replaces Ember's code-written move line under it (`coachTake()` in
    `public/app.js`); an older take without one hides the code line.
  - **Strain or padel, one fact everywhere:** the library (`public/patterns.js`, 90 days) decides per date whether high
    strain's effect holds without the activity (strain note) or is activity-specific (activity note). The coach and chat
    prompts now say that note is the answer; `run_check` gained `when.without` (that activity's days leave both sides), so
    a "without padel" claim can be tested properly; the chat gets the whole pattern list (was cut at 3,000 characters).
  - **Morning checks:** the morning job now names what to test (what about yesterday explains this morning) with an
    example `run_check`, like the evening's. Nothing forces a finding.
  - **Research filler:** the AI has no research set: the "small research set" is the app's own explainer sources, not
    in any prompt. "Exercise physiology research suggests…" was the model's general knowledge. Prompt-only tidy: the chat
    now has the coach's "no research padding" line.
  - Dry runs (`/api/ai/coach/dry`) now return each take's `move`, the checks it ran (`checked`) and `library`: the
    strain/padel lines of the pattern library as of each date.
- 2026-11-20 (round 61, **v13.5: the pattern library grows over time**). Requirements: "checks that prove useful are
  promoted into the library as configuration, and Opus proposes new checks monthly". `src/library.js`:
  - **Log:** every `run_check` the coach (morning, day, evening, workout) or the chat runs on live data goes into D1
    `check_log` (spec, outcome, n, difference, q, verdict). Dry runs are not logged.
  - **Promotion (code, daily after 04:00 London):** a check whose verdict was "finding" on 2+ separate days in the last
    60 days becomes configuration: an `input` row kind `libcheck` (`{when, label, status: promoted, source: coach}`),
    never deleted. A single activity or rest days alone are already built in and never promoted.
  - **Monthly proposal (Opus, the 1st from 09:30 London, one call ≈ $0.02–0.05):** Opus sees the library, what passes
    and last month's checks, and proposes up to 3; code validates each spec (known fields, no built-ins, no duplicates)
    and adds it **on trial**. A trial not passing after 90 days is retired (kept, marked, no longer tested).
  - **The library:** `runPatterns(…, { extra })` tests every promoted/trial check exactly like a built-in behaviour,
    against every outcome, inside the same fluke guard (so it shows only if it passes; each extra check adds tests to
    the guard, hence at most 10 active). Phone (`libBehaviours()` in `public/story.js`) and Worker (`modelFor`) agree.
  - **Patterns page:** a "Checks the library has added" panel (what, when, why, and whether it's showing).
  - `GET /api/ai/library` (view token): the configuration plus the last 60 days of logged checks, grouped.
    Tests: `scripts/test/library.mjs` (node:sqlite stands in for D1; the Opus call is mocked).
- 2026-11-20 (**v13.6: the strain nudge tuned on his data**). The orchestrator's replay (21 Oct–19 Nov) had 16–19 sends
  in 30 days at 16:30/18:00, all one line: his windows usually sit well above his ordinary full day, so being short is
  his normal state. Now (`NUDGE` in `public/story.js`): "short" only when the gap is 1–3 strain points (closable with a
  walk or a short session), and at most **2 nudges in any 7 days** (either kind; `runPush` counts sent nudges in
  push_log, `nudgeDry` simulates the cap in date order). Wording names the action, with a build-day variant; still no
  figures. `nudgeDry` adds `gap` per day and a `skips` tally.
- 2026-11-20 (round 63, **v14.0: weekly plans, v4 round 1**). Steven 16:57/16:59/17:01: plans are habit trackers, picked in
  WHOOP's three sections. `public/plan.js` (pure, shared with the Worker from round 2):
  - **Pieces** in Metrics (sleep hours, asleep by / up by on N nights, SRI, steps, days over X steps, exercise / zone 4–5 /
    zone 1–3 / strength minutes, strain-window days, rest days), Behaviours (a journal item done, or gone without, on N
    evenings) and Activities (N sessions of a type). No outcome pieces (readiness, HRV, RHR, VO₂ max). Up to 6, validated by
    `cleanPlan` (the AI drafts in round 2 go through it too).
  - **Stored** as D1 `input` kind `plan`, one row per plan, never deleted; replacing (always through a confirm page) closes
    the old one the same day as "replaced"; "End plan" marks it "ended". Neither week counts as missed.
  - **Measured** per Sun–Sat week (the nights ending Sun–Sat morning for sleep pieces; journal evenings Sun–Sat). Part weeks
    scale count and total targets; illness/travel days leave the week (all away = paused). States: met / on track / behind /
    out of reach / missed. "Weeks met" counts met vs missed weeks.
  - **Pages:** a Today card → `#plan` (pace per piece, weeks met, past weeks) → `#piece/<i>` (12 weeks of bars with the target
    as the band, the week day by day) · `#planedit` builder (your usual beside every piece, code-built quick starts, warnings
    that never block) · a Plan section in the weekly review (Keep / Step up / Edit). Plans add the journal behaviours they
    use to My journal. Sample mode seeds a demo plan in memory.
  - Tests: `scripts/test/plan.mjs`; screens: `scripts/test/shots140.cjs` (sample mode, asserts no writes).
    `docs/handovers/HANDOVER-r63.md` has rounds 2–4, including the principle-1 change the muscle-map toggle (1B) needs.
- 2026-11-20 (round 65, **v15.0 + v15.1, v4 rounds 3–4: the muscle map, Longevity "Make this my plan", the HRV check**).
  Brief and details in `docs/handovers/HANDOVER-r65.md`.
  - **Principle 1 changes** (CLAUDE.md, About page, here): the in-place controls are the date arrows and, only where one
    picture has two readings, a view switch: the muscle map's Recovery | Hypertrophy (Steven's 1B, 20 Nov 16:57).
  - `public/lift.js`: RP's 14 muscles (`MUSCLE_INFO`, RP's current ranges from rpstrength.com, checked 20 Nov), main and
    supporting muscles per exercise (`exMuscles` also maps old 9-group custom exercises), muscle effort 1–10 (`EFFORT`,
    `effOf`; old reps-left logs convert 0–1→9, 2–3→8, 4–5→6, 6+→4; no tap = 7), counting (`sessionLift`: sets × credit,
    main 1 / supporting ½, cap 10 per muscle per session), `volZone`, `recovery` (3 states, 48/72 h +24 h windows, sore
    override, input kind `sore`). KB fix: strain counts KB sets like any lift (no more kg ÷ reference set).
  - App: `#muscles` (body map + switch, `hd.musView`), `#muscle/<m>`, effort picker and KB "Timed block" on Log sets,
    exercise list with main/supporting. Formula log: MUSCLE-1, MUSCLE-2, STRAIN-4 updated.
  - v15.1: Longevity "Make this my plan" under the biggest lever (habit pieces only, opens the builder, nothing saved until
    Start); the HRV check in `planFact` (kind `hrv`, morning only, only with a hard piece and when the week still fits).
- 2026-11-20 (round 66, **v16.0: the navigation tidy-up**). Brief, audit, design and build notes in
  `docs/handovers/HANDOVER-r66.md` (review page source `docs/handovers/r66-nav-review.html`).
  - **Principle 1 changes** (CLAUDE.md, About page, here): the coach is a sheet you drag between peek, half and full; it holds
    only the coach's words and the chat; a push opens its own page with the coach on top; Back returns to the page you came
    from, and from a push or a link to that page's tab. The v15.0 view-switch wording stays.
  - **Coach sheet** (`openCoach`, `snapCoach`, `bindCoachDrag`, `pushBrief` in `public/app.js`): peek (72 px, docked above the
    tab bar) / half (55%) / full (92%); no backdrop at peek and half; stats table, "one move", pattern links, Today's coach
    link and footnotes gone (footnotes behind its ⓘ). The `#coachMini` pill is gone; ✦ shows only when the sheet is closed.
  - **Pushes:** `/#?coach=morning`, `/#act/<id>?coach=workout`, `/#bedtime?coach=bedtime`, `/#?coach=day` (strain nudge).
    The router strips `?coach=` and opens the sheet at half with that brief. `#brief/<kind>[/arg]` redirects (old
    notifications). Action buttons say "Coach". The Brief page is gone.
  - **Back:** each history entry carries `{ d, t }` (depth and the trail of Ember pages behind it). `go(hash, {replace})`,
    `done(hash)` (after a save: step back to that page if it's in the trail, else replace), `goBack()` (d = 0 → the route's
    parent from `PARENT`). Date arrows, date pickers and tab taps replace. Not-found pages say so (`NotFound`).
  - **Today:** strain-target calculation lines behind the card's ⓘ (`tgtFacts`, also on the Target page); no SRI caption, no
    "Data up to" tile, Target hit merged into the Last 7 days card, Steps as a tile beside Sleep regularity, one-line chart
    captions, "How to use this" moved to Settings → Guides. `todoTiles(live)` is written but off (`TODO_TILES = false`).
  - **Training:** Strength and Records tiles replace the button row; new `#strength` hub and `#records` page (`recordBook`:
    per-sport measures, top 3, "new in 30 days", strength e1RM per lift); a Record pill on a session that holds a #1.
  - Uniform "›" on tappable cards; Sleep's SRI line, Training's load-ratio sentence and Longevity's lever calculation moved
    behind ⓘ; Settings has a Guides section; the footer keeps only the build stamp.
- 2026-11-21 (round 67, **v16.6: no-tap credit, short sets pooled by reps, consensus exercise muscles**). Brief and details
  in `docs/handovers/HANDOVER-r67.md`; sources per exercise in `docs/research/exercise-muscles.md`.
  - `sessionLift`: no effort tap = full credit on the muscle map (strain and the recovery window still read it as 7). Sets
    of 5 reps or fewer are pooled by reps: `setEq(reps)` = 1 if reps ≥ 6, else reps ÷ 6 (heuristic, labelled an estimate).
    In a complex, a muscle's reps per round = the reps of the parts at its best role. Items carry `noTap`, `short`, `per`;
    the session page says "counts N sets", "short sets pooled by reps" and "no effort tap, so full credit".
  - `EXERCISES`: Ember's consensus of StrengthLog, ExRx, Jefit and EMG/MRI studies (no `src`, no source links in the app;
    tag "Ember's estimate"). His saved edits still win. MUSCLE-1 is now v16.6 / Heuristic.
- 2026-11-21 (round 68, **v16.7: hypertrophy colours, one named scale, MEV/MAV/MRV explained**). Brief and details in
  `docs/handovers/HANDOVER-r68.md`; research on other ways to grade per-muscle volume in
  `docs/research/hypertrophy-volume-models.md` (options A/B/C put to Steven; the model is unchanged until he picks).
  - `VOL_UI`: five colours that differ in lightness as well as hue (grey, light blue, green, yellow, orange-red; closest pair
    under a colour-blind simulation ΔE ≈ 21, was 4). Names in order: Below minimum · Minimum met · Productive · High · Over
    max (keys unchanged). `volScale(mi)` draws them as one labelled strip under the map (landmark names) and on a muscle's
    page (its own numbers); `volBar` tints its track by zone. `VOL_AIM` says what to aim for.
  - `volZone`: 0 sets is always Below minimum (rear delts / traps / abs have MEV 0). Map ⓘ, muscle ⓘ, chart caption and
    MUSCLE-1 explain MEV (floor), MAV (target) and MRV (ceiling) in plain words. Recovery view unchanged.
- 2026-11-21 (round 69, **v16.8: one hypertrophy scale for every muscle; the body-clock window chart**). Brief and details
  in `docs/handovers/HANDOVER-r69.md`.
  - Steven picked option B (11:12). `lift.js` `VOL_EDGES = [4, 10, 20, 30]` (Pelland 2026 efficiency tiers, fractional
    sets/7 days) grades every muscle: Little or none < 4 (and 0) · Some growth 4–10 · Productive 10–20 (target) ·
    Diminishing returns 20–30 · Very high > 30. RP's per-muscle MEV/MAV/MRV were removed from `MUSCLE_INFO` and from all
    text; keys and colours unchanged, so past weeks re-grade automatically. `VOL_DIFF` answers "growing vs productive".
  - Sleep → Consistency "How your window is shifting" is now the **body-clock window** (option D, 11:14): `model.js`
    `anchorHistory(days, weeks)` replays planner B (SLP-4) over the period (+4 weeks warm-up) via its new `onDay` hook and
    reads each Sun–Sat week on its last day: anchor bedtime → usual wake. No actual-night bars. This week always equals
    tonight's planner anchor (the bedtime page). `chart()` takes `youText` for the "now 22:26–06:56" ring label; x labels
    are capped at 3–4 ticks so dates no longer overlap.
- 2026-11-22 (round 70, **v17.0 + v17.1: v5.0 "Tidy up", one release**). Brief and details in
  `docs/handovers/HANDOVER-r70.md`. Items 1–6 were re-checked in sample mode first: all six still needed work.
  - **Today:** "Today's sessions" (that day's own sessions, under the day's strain chart) replaces "Recent sessions"; the
    Longevity age tile is gone (Tonight now pairs with Tonight's journal); the strain card's big number is the strain so far
    and the target sits small on the right; the "Today so far" ring reads "4.6 by 08:00" (was "data to 4.6"); the Health
    monitor tile opens that day's night from a past day (`#health/<date>`, its grid ends on that night).
  - **Text fit:** chart tooltips stay inside the screen (wrap when long, `public/ui.js`); the Health monitor word wraps.
  - **Longevity page:** the ring is the one hero number; "6.3 yrs younger" and the lever title one size down; plan and
    weekly-review links moved below the trend.
  - **"On track", one meaning** (`public/plan.js`): pace-based (at or ahead of an even pace for the days gone) in the header,
    each section and each piece. v14.4's "to do" state is gone: a piece with nothing due yet is on track.
  - **Coach wording:** a "not clear" run_check is left out, never hedged ("worth testing"); `HEDGE` in `src/coach.js` refuses
    a take that hedges once, then cuts the sentence. Readiness bands go to the coach with their meaning (`READY_BANDS`,
    `readinessBand` in `dayFacts`): green 67+ = peak, yellow 34–66 = about normal, red < 34 = low; only red may be called low.
    A tone line (warm, plain words). Code text: yellow mornings read "an ordinary morning"; a dip that stays yellow is
    "Down on yesterday", not "A low morning". Patterns lines read as sentences (`soft` on each finding; `text` unchanged
    for the coach and library).
  - **v17.1, a lift without a watch session:** Strength → "Log a lift without a watch session" (`#log/new` → `#log/m-<id>`).
    The sets log carries `manual: { date, start, dur }`; it counts on the muscle map, recovery and maxes, never in strain
    (model.js only adds sets to a Garmin session).
  - **v17.1, activity overviews** (`#sport/<type>`, Training → Your activities, and "All padel ›" on a session): one page per
    type with 8+ sessions, same design: sessions a week/month, typical session (12-month medians), the year's sessions as
    dots against your usual range (middle half), sessions per month, evening (from 19:00) vs daytime vs days without:
    that night's sleep and HRV, next morning's readiness and resting HR. Averages only; links the tested Patterns line if
    there is one.
  - **v17.1, weigh-in reminder** (`src/push.js` type `weighin`): x days after the last Garmin weigh-in, at his time, then once
    in each further x days until a reading arrives. x (3–30), the time and on/off in Settings → Notifications. On by
    default (7 days, 08:00).
- 2026-11-22 (round 71, **v17.2: two of the v5.0 weak points**, Steven 11:01). Details in `docs/handovers/HANDOVER-r71.md`.
  - **Activity overview rates** ("a week", "a month", the monthly avg and the Training tiles) count from the first session of
    that activity when it's more than a week/month inside the window ("since 22 Sep"); `sportRate()` in app.js.
  - **Manual lifts** (no watch session) show in that day's sessions (day view and Home) at the date and start entered, and
    count in strength Records (hard sets, length). Still no strain.
- 2026-11-22 (round 74, **v18.0: v6.0 option A, Today · Training · Lifestyle**, Steven 22:59 "Go for it"). The r73 mock-up set
  the layout (what goes on which page and where each tap leads), not the look: moved cards keep their charts, and every new
  page has real charts (principle 3). Details in `docs/handovers/HANDOVER-r74.md`.
  - **Principle 1 wording**: the tabs are now Today, Training and Lifestyle. Lifestyle is a short hub (`LifeHub`): the
    Longevity hero, focus · plan, then one row each for Sleep, Movement, Heart & health, Stress & recharge, Body, Habits and
    Lifestyle week, each opening its own page (`#sleep`, `#move`, `#heart`, `#stressp`, `#body`, `#habits`, `#lweek`).
    `#sleep` and `#healthspan` (old tabs) are pages now, with Back to Lifestyle; old links still land on them.
  - **Today** lost Your week, Last 7 days, the VO₂ max tile and the Sleep regularity tile. The plan card shows only today's
    pieces (`todayPieces`). Steps use 8,000 everywhere (`STEP_TARGET`), not Garmin's daily goal.
  - **Training** gained Last 7 days (top), the Training week card and a VO₂ max card (`#vo2`'s home tab is now Training).
  - **Weekly review** split into Training week (`#tweek`, day-by-day strain vs target) and Lifestyle week (`#lweek`, sleep
    and steps by day); `#week` redirects to `#lweek`.
  - **New cards with charts** (r72 ideas 1, 3, 4 pulled into v18.0): Movement › exercise minutes (zone 1–5 minutes in
    sessions, zone 4–5 counted twice; weekly bars against the WHO 150–300 band; `exMinDay`); Heart & health › 12-month resting
    HR and HRV (weekly means against your normal at the time); Stress & recharge › daily high-stress minutes and Body Battery
    charge against your normal (middle half of the last 90 days; `normalBand`), labelled Garmin's estimate. Hub rows carry
    sparklines. The plan's "Exercise minutes" piece still counts whole session length (a different number).
- 2026-11-22 (round 74, **v18.1: the Sunday pushes and the monthly report**). Training week push Sunday 09:00 (keeps the old
  `sunday` switch, opens `#tweek`); new `sundayEve` Lifestyle week push Sunday 18:00–22:00 (opens `#lweek`, button 2
  Longevity). Bedtime and the weight pages (`#m/weight`, weigh-in push) go Back to Lifestyle (`parentOf(r, arg)`). Monthly
  report: a Training half (sessions, time, zones 4–5, load, hard sets, days in target, VO₂ max, activities), a Lifestyle half
  (sleep, bedtimes, steps, resting HR, HRV, readiness) and "A year ago" (steps, resting HR, sleep, VO₂ max for the same month).
- 2026-11-22 (round 74, **v18.2: weekend shift**, r72 idea 2). `#wshift` (card on the Sleep page, row in the Lifestyle week):
  sleep midpoint on the nights ending Sat and Sun minus the week's weeknights (`weekendShift`), 12 weekend bars against an
  under-1-h band (social jet lag, Roenneberg 2012). Lifestyle week also gains exercise minutes, high stress and recharge rows.
  Movement's exercise headline is last full week (this week so far beside it). Chart "you" labels stay clear of the x-axis.
- 2026-11-22 (round 74, **v18.3: sitting time**). The probe (read-only, 21 Nov) showed Garmin's single-day summary carries
  sedentary / active / highly active / sleeping seconds (they sum to 24 h). The sync now reads it (`fromSummary`,
  `/usersummary-service/usersummary/daily`): today every run, yesterday once a day, one older day per run back to 2025-01-01
  (cursor `bf_sed`), stored in the day row JSON (`sedMin`, `activeMin`, `hiActiveMin`, `gSleepMin`; no schema change).
  Movement › Sitting: 30 finished days against your normal (dashed avg until there are enough days). Garmin limit: its
  intensity minutes were 0 on 21 Nov despite 48 min "highly active", which is why Ember counts zone minutes itself.
  `/api/events?which=v2` probes whether the bulk v2 list carries sedentary time too.
- 2026-11-23 (round 75, **v18.4: tidy-ups**): plan piece "Session time", Movement "Sedentary time" with a Moving line, tabs
  spread evenly. Details in `docs/handovers/HANDOVER-r75.md`.
- 2026-11-23 (round 76, **v18.5: All sessions page**, Steven 10:27 "limit how many previous sessions are showing"). Training's
  long Sessions list (40 rows + sport chips) is now **Recent sessions** (the latest 5) and an **All sessions ›** row that
  opens `#sessions`: every session newest first, one panel per month with its count, the sport chips moved there (Back →
  Training). Details in `docs/handovers/HANDOVER-r76.md`.
- 2026-11-23 (round 78, **v18.7: 80 more exercises**, Steven 18:03 "add a lot more to the exercise list, with their muscles
  worked"). `EXERCISES` in public/lift.js goes from 31 to 111: everything he named (calf raises standing/seated/single-leg,
  hanging knee raise, Bulgarian split squat, lunge, DB/single-leg/KB RDL) plus common barbell, dumbbell, kettlebell,
  bodyweight, cable and machine lifts. Same muscle method; existing keys and mappings unchanged; notes per exercise in
  `docs/research/exercise-muscles.md`. New type **cable** (own group; steps 2 kg like machine). The Exercises page gets a
  **Search** box (filters rows by name, muscle or type; empty groups hide). The log picker stays a native
  grouped select. Details in `docs/handovers/HANDOVER-r78.md`.
- 2026-11-28 (round 79, **v18.8–v18.11: the strain target card shows how the day built up**, Steven 11:27/11:28 "that big strain
  target widget is to show how I've gotten to that level of strain, not just how the target came to be"). Tapping Today's
  strain target card opens the Strain target page, which now leads with strain so far (big) beside the target and window,
  the bar, then the **Today so far** curve (same chart as Today's panel: your typical day dashed, target band; tap → the
  day page) and **Today's sessions**. How the target was set, the history chart and the load ratio follow; the what / why /
  formula stay behind the page ⓘ. The chart is one shared helper, `dayCurve()`. On a past day the card now opens
  `#target/<date>` (that day's curve, sessions and how its target was set; a Day › button) instead of the day page. The
  "Today so far" panel on Today is unchanged. v18.9: the curve's ring sits on the strain line (`chart()` option `youOn`), not the typical-day line. v18.10 (Steven 17:40): the day page's sections (heart rate, Body Battery, stress, sessions; shared helper `daySecs`) are on the target page itself, and the "How today's target was set" section is gone (the ⓘ keeps the explanation). v18.11 (18:18): the "Today so far" panel is removed from Today; that graph now lives only on the target page. Details in `docs/handovers/HANDOVER-r79.md`.
- 2026-11-28 (round 80, **v18.12: coach history across every sport and all stored days**, Steven 20:29 "Not sure why it
  couldn't rate other sports originally, then why it only has 180 days?"). The coach's `session_history` tool took one sport
  and stopped at 180 days; it now covers every sport unless one is named, defaults to a year (0 = all stored, from 1 Jan
  2025), and returns counts, today's rank by strain and where history starts. The chat prompt says "my activities" means
  every sport and never "can only". Details in `docs/handovers/HANDOVER-r80.md`.
- 2026-11-29 (round 81, **v18.13: the coach sees all of his data**, Steven 09:09 "can we just get the ai access to the data
  rather than some weird subset?"). Instead of more special-purpose tools, the coach has two general read-only ones
  (`src/data.js`). **`daily_data`**: any of ~60 daily figures Ember stores or works out (readiness, HRV, resting HR, sleep
  stages and timing, strain, each day's own target window `targetLo/targetHi` and whether the day landed `below/in/over`
  it, load, steps, zones, sessions and sports, stress, Body Battery, weight, VO2 max, journal tags, RPE), any date range
  over all loaded history, listed or grouped by week / month / year / all with counts and % for words and mean / min / max
  for numbers, plus `where` filters. It says where a figure starts and why (`dataStarts`: day strain needs Garmin's
  all-day HR, which runs from 1 Jul 2026 with one stray December day). **`query_data`** (chat only): one SQLite SELECT
  over `day, act, intraday, act_stream, input, pattern`, wrapped in `LIMIT 201`, results capped at 12,000 characters;
  refused: anything but SELECT/WITH, `;`, write keywords, `meta` (holds the Garmin login), push, AI and log tables,
  `sqlite_*`, pragmas. It reaches the 13 pre-2025 sessions, which `readAll` (HISTORY_START 2025-01-01) still doesn't load
  into the model (there are no day rows before 2025 to hang them on). `daily_data` is on every coach surface; the chat
  prompt says to look with the tools before ever saying "can't / only have", and to name the date data starts when it
  genuinely runs out. Chat: up to 5 tool rounds, 40 s. Numbers the tools return pass the "not from your data" check.
  Cost: ~2,500 more input tokens per AI call (tool definitions), cached within a question. Details in
  `docs/handovers/HANDOVER-r81.md`.
  v18.14 (Steven 20:15 "??"): the chat's "question for your GP" line false-fired on his strain-target question because
  the medical word list (`MEDICAL`, src/ai.js) ran over the coach's answer and held training words ("dose", "depressed").
  Those words are out; the chat now uses `medicalGuard`: GP line only for a health question (`MEDICAL_Q`), otherwise only
  a sentence naming a condition is cut. Trips are logged as `medical wording: <word>`.
  v18.15 (Steven 22:35): no more swapping or cutting. When the medical word list fires, the coach's text is kept whole
  with "The following is not medical advice." in front (chat, page texts, push coaches, plan drafts). The word list, the
  per-trigger log (`flagged`, `medical wording: <word>`) and the prompts' no-diagnosis rules stay.
- **Round 82 (research, 18 Dec 2026): why Whoop gets checked and Ember doesn't.** Task `6jCM39v4XQJjmPF8`; no app change.
  Answer + options A/B/C in `docs/handovers/HANDOVER-r82.md`. He chose **A** (15:12 "Do A").
- **Round 83 (v18.16, 2026-12-18): glance-first Today (option A).** Today opens on three rings in one hero card: Sleep %
  of need, Readiness % (larger, centre; its colour is the day's colour) and Strain so far on 0–21 with today's target
  window marked on the ring. Each ring opens its own page (last night, Readiness, Strain target). Under them one
  sentence written by code (no AI): the readiness word, the night, health signals if off, and the strain aim / room left
  / over. Then today's sessions (only if any) and one list of short rows (Health monitor, HRV and resting HR with their
  normal, last night + sleep debt, sessions, steps, Body Battery, tonight's bedtime, journal), each opening its page.
  The strain card, the HRV/RHR sparkline tiles and the step / Body Battery / sessions tiles left Today; the strain card's
  stat row (to reach window, normal by now, load) moved to the Strain target page. Header chip: "synced HH:MM · n ago"
  from the newest Garmin data (all-day HR or a later session end), amber after 2 h (`STALE_MIN`); when stale, the strain
  ring says "as of HH:MM" and the sentence says strain and steps are behind until the watch syncs (Garmin's limit:
  Ember's cron is every 15 min, the gap is the watch's upload). Principles unchanged.
