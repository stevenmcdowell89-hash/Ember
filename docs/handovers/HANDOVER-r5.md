# Health dashboard: round 5 handover

Written 2026-11-17 by the round 4 worker (session_01Rng7AHpCDTnBXFirnA6U8d), whose context was full.
Todoist task `6j2jcGjxf8X3fmH8` (Front Desk). Steven's round-5 feedback is comment `6j35Ph836wF3jm48` (09:34 UTC,
from desktop Chrome); read it in full with find-comments. The desk brief (session_01Rng7AGAbziehm1n6eLT16v) is
copied below. Live build is v4.1. Healthspan stays out of scope unless he sends his separate notes.

## Rules that still apply
- Garmin key = Worker secret `GARMIN_KEY` only. `VIEW_TOKEN` is a Worker secret. The private link token is in your
  session prompt; never commit it, never rotate it.
- Don't write test check-ins or RPE into his real data (`POST /api/input`). Test those in sample mode.
- Every Todoist comment starts with "🤖 ". Only touch this task and its subtasks. Never delete anything.
- Check at phone 412×915 and desktop 1280×800 (and tablet 800×1280). Bump `BUILD` in `public/app.js` and the cache
  name in `public/sw.js` (`hd-v4` → `hd-v5`).
- Steven's meta-rule: when he's specific, fix exactly that. When he's vague, research or compare; don't overcorrect.

## Desk brief for round 5 (summary)
1. **Today screen:** calmer first view. Lead with a few key items (readiness, today's strain target/steer, last
   night's sleep, maybe load), more whitespace, detail further down the scroll. Compare Whoop and Todoist.
2. **Strain target:** answer his question first in the hand-back (strain target vs acute:chronic load). Then a daily
   strain target range driven by readiness, with load ratio as the guard-rail, shown on Today with progress towards
   it. Explain the method, mark it Heuristic, keep it simple.
   Suggested start: target band from readiness (e.g. <34 → 4–8, 34–66 → 8–12, 67+ → 11–15, scaled to his own
   distribution: rest ≈ 6, padel ≈ 10, max ever ≈ 15), capped down one step if the load ratio is > 1.3 and down two
   if > 1.5. Progress = today's `d.strain` against the band.
3. **Explainers behind an ⓘ pop-out:** keep values, targets, "you" markers, bands and charts visible; hide only the
   explanation text (`explain()` in `public/ui.js` renders what / good / todo / how). Suggest: ⓘ button in each
   section header opens a bottom sheet with the text. Update principle 2 in three places (About page in app.js,
   README notes, F/plain text unaffected) and note that sheets are now allowed for ⓘ explainers as well as Settings
   (principle 1 text says "sheets only for settings").
4. **"How to use it"** routine page (morning / before training / after): in-app, linked from Today and About;
   summarise it in the hand-back comment.
5. **Map:** v4.0 draws the GPS polyline as a plain SVG (`routeSvg()` in app.js) with **no map tiles**, so he likely
   doesn't recognise it as a map; he asked for a "map view". Probably add real tiles: Leaflet from cdnjs + an open
   tile server with attribution (OSM tiles or CARTO dark), and check it works through Cloudflare / on Android Chrome
   and desktop Chrome. Only outdoor sessions have GPS: e.g. the run `25005934103` (8 Nov, County Antrim, 117 polyline
   points). Padel is indoor, no GPS. Streams come from `GET /api/act?id=` (cached in D1 `act_stream`; the cron
   prefetches 3 per run). Tell him which activity to open.

## Architecture (v4.1)
- `src/worker.js`: `/api/data`, `/api/day?date=`, `/api/act?id=`, `POST /api/sync` (skips if last < 10 min, `?force=1`),
  `POST /api/input`; static assets inlined by `npm run build` (`scripts/bundle.mjs` → `src/assets.js`).
- `src/sync.js`: cron `*/15 * * * *`; strain v2 `strainFrom()` (all HR above resting, `21·ln(1+T/220)/ln(1+930/220)`);
  `hr_upto` meta for "data up to"; `actStream()` from `/activity-service/activity/{id}/details` (JSON, no FIT).
- `public/model.js`: `buildModel()` — readiness v3 number (`d.ready.score`, `parts`, `contrib`), 7-day status
  (`d.ready.status`), load EWMA (`d.acute`, `d.chronic`, `d.ratio`), SRI, planner, healthspan. `strainScale()`.
- `public/ui.js`: `chart()` (rule: one reference per chart; band wins over avg), `ring`, `spark`, `explain()`,
  `scaleBar()`.
- `public/app.js`: pages + hash router. Home, Readiness, DayView, Night, Metric (METRICS dict with what/scale/todo),
  Load, Sleep, Bedtime, Consistency, Training, Activity, Healthspan, Factor, About, Formulas; `Inputs()` sheet.
- `public/styles.css`: v4 look (lifted cards, 10px radius, hero number, domain accents).
- Deploy: `cd experiments/health-dashboard && npm run build && CLOUDFLARE_ACCOUNT_ID=$(curl -sS https://api.cloudflare.com/client/v4/accounts | jq -r '.result[0].id') CLOUDFLARE_API_TOKEN=proxy-injected npx wrangler deploy`.

## Testing method (worked well in round 4)
- Fixtures into your scratchpad: `curl -H "x-view-token: <token>" <url>/api/data > real.json`, plus `/api/day?date=`
  for recent days and `/api/act?id=` for a few activities.
- Playwright script: serve `public/` with a tiny node http server, `addInitScript` setting
  `localStorage['hd.k']='"test"'`, `route('**/api/data*')` etc. to the fixtures, stub `/sw.js`, screenshot each route at
  412/800/1280, and record `pageerror` and horizontal overflow (`scrollWidth - innerWidth`).
- After any model.js edit, syntax-check by copying to `x.mjs` and running `node --check` (a stray `//` once broke the
  deployed app).
- Then a live check against the deployed URL with `?k=<token>`.

## Hand-back
🤖 comment: answer the strain-target question first, then what changed, the how-to-use routine summary, which activity
shows the map, and the cost (Cloudflare free tier). Move the task to Front Desk "Needs me" (section
`6hx63MHqM2vm3768`) with labels `CR_Sandbox`, `CX_HealthDashboard`, `C_Test`. send_message the desk session
`session_01Rng7AGAbziehm1n6eLT16v`. Update README notes. Commit and push to `claude/health-dashboard`. If you run
short of context, write HANDOVER-r6.md and start another claude-opus-5-5 session the same way.
