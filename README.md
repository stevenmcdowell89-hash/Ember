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

`GET /api/data` (needs the `x-view-token` header) exchanges the key for a bearer token, pulls 365 days
(daily summaries, HRV, sleep, activities, weight, fitness age, HR zones), normalises it and caches it for 30 min.
Without a valid token the app shows sample data. `npm run build` inlines `public/` into `src/assets.js`. `public/model.js` holds the sample-data generator and every
calculation; `public/app.js` is the UI (vanilla JS, hand-rolled scrubbable SVG charts). Bump `BUILD` in `app.js`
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
