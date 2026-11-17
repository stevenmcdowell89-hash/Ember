# Health & Training Dashboard

<!-- The landing page (landing/) reads: the heading, Goal, Status, Started, and the first https:// URL under Preview link. Keep those formats. -->

**Goal:** Phone-first Health & Training Dashboard from the v1 spec: readiness, sleep and bedtime planner, training load, activities, and a WHOOP-style healthspan age, every number with its workings. Reads live Garmin Personal API data through the Worker; falls back to labelled sample data.

**Status:** active <!-- active | paused | promoted | dead -->

**Started:** 2026-11-15

**Todoist label:** `CX_HealthDashboard`

**Todoist task:** `6j2jcGjxf8X3fmH8`

## How to run

```bash
cd experiments/health-dashboard
npm install
npx wrangler dev            # local: http://localhost:8787
export CLOUDFLARE_ACCOUNT_ID=$(curl -sS https://api.cloudflare.com/client/v4/accounts | jq -r '.result[0].id')
CLOUDFLARE_API_TOKEN=proxy-injected npx wrangler deploy
```

Secrets live on the Worker only (never in this repo or the bundle):

```bash
wrangler secret put GARMIN_KEY   # Garmin Personal API key
wrangler secret put VIEW_TOKEN   # random token; the private link is <url>/?k=<VIEW_TOKEN>
```

Data flow (round 4): a cron every 15 minutes (`*/15 * * * *`) runs `src/sync.js`, which pulls the Garmin Personal API into
D1 (`migrations/0001_init.sql`): `day` (one JSON row per date), `act`, `intraday` (2-min HR plus a derived strain
curve), `meta` (token cache, cursors, weight, fitness age, zones, sync log) and `input` (check-ins and RPE, shared
across devices). Each run refreshes the last 7 days and the 2 latest days of HR, then backfills history newest first
within a 44-call budget; cursors only move when a slice succeeds, and a Garmin 429 stops the run.
`GET /api/data`, `GET /api/day?date=`, `GET /api/act?id=` (HR/GPS stream from Garmin's activity details endpoint, cached in `act_stream`), `POST /api/sync` (skipped if the last run is under 10 min old, unless `?force=1`) and `POST /api/input` all need the `x-view-token` header.
Without a valid token the app shows sample data. `push_sub` is reserved for Web Push later.
`npm run build` inlines `public/` into `src/assets.js`. `public/model.js` holds the sample-data generator and every
calculation; `public/ui.js` holds the chart, rings and explainer blocks; `public/app.js` is the pages and router (vanilla JS). Bump `BUILD` in `app.js`
and the cache name in `sw.js` on each deploy.

## Preview link

<https://sandbox-health-dashboard.steven-mcdowell-89.workers.dev>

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
- Push notifications (not built): need a VAPID key pair as Worker secrets, the PWA to register a push
  subscription into `push_sub`, a `push` handler in `sw.js`, and rules evaluated at the end of the cron run.
- 2026-11-16 (round 4): **three principles**, applied across the app and written on its "How to read this app" page:
  1. *One navigation rule*: tabs are places; tapping any number, tile or chart opens that thing's detail page (with Back).
     Nothing switches tab or expands in place. Sheets only for settings.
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
