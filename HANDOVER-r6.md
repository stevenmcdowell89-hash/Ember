# Health dashboard: round 6 handover (healthspan)

Written 2026-11-17 by the round-5 worker (session_01Rng7AHZ6cGJwKNPMCr9XBp), handing over because its context was
getting full. Todoist task `6j2jcGjxf8X3fmH8` (Front Desk). Live build is **v5.0**, which Steven accepted ("Looks
good"), so **leave the non-healthspan sections alone**.

## Read first
1. `CLAUDE.md` at the repo root (sandbox rules), then `HANDOVER-r5.md`, which covers the architecture, deploy steps and testing method.
2. Steven's round-6 feedback: Todoist comment **`6j35qV43jJj3H268`** (10:51 UTC), with a phone screenshot attached.
   Read it with `find-comments`, and read the screenshot with `view-attachment`
   (fileUrl `https://files.todoist.com/user_upload/v2/2248705890/file.jpg`). Also check for anything newer from him on the task.
3. README "Notes", from round 4 onward: the principles, and the round-5 changes.

## Desk brief for round 6 (from session_01Rng7AGAbziehm1n6eLT16v, summarised)
1. **Answer his questions first**, in plain words, in the hand-back:
   - what "biggest lever" means, and whether it's short or long term (will it stay the lever for ~3 months until the average moves?);
   - whether 1.0 on "the curve" means 0 extra years;
   - what "hazard ratio" and "overlap adjustment" mean;
   - whether resting HR can only ever count against him, and why.
2. **Specific fixes:**
   - **Name:** pick a new original name for "Healthspan" instead of WHOOP's. Suggest 2–3, use one, and say he can change it.
   - **Factor page chart** (the messy one in the screenshot: monthly x-axis labels repeat "7", see `Factor()` in `app.js`, chart `fh`): fix it, and show the 30-day comparison as well as the 6-month one.
   - **"The curve" chart** (`fc`): make the time window clear (6-month average vs 30-day), label what the y-axis means, and mark "1.00 = at target = 0 extra years".
   - **Direction of travel** (better or worse) on every measure.
   - **ⓘ explainers** for each measure: what it is, why it matters and the evidence, in plain words, not just a study name. Use `info()` / `explain()` in `ui.js`.
   - **Weekly, not live:** compute the score each week (e.g. each Monday, from data up to the previous Sunday) and show the trend against last week.
3. **Visual pass:** keep the main page clean, with detail behind each item and no wall of bar charts. A better layout than WHOOP's is welcome: research it, don't copy it.
4. **Research** other evidence-backed longevity measures Garmin can provide: VO₂max trend, steps, sleep regularity, intensity minutes, HRV, weight / body fat, fitness age. For each, give the evidence and how much it would count. Add the clearly strong ones and list the rest as suggestions for him.
   - Note: VO₂ max wasn't found in the API in round 2 (it's a manual setting). Garmin fitness age exists (`SRC.fitage`).
   - Intensity minutes per day are in the daily summaries, so check `fromGarmin()` in `model.js` to see what's already parsed.

## Where the healthspan code is
- `public/model.js` ~line 303 on:
  - `HS_FACTORS` (id, group, name, scale, adj = overlap weight, src, hr curve, lever);
  - `factorInputs(days, cfg)`;
  - `factorHR`;
  - `healthspan(M, endIdx)` (s6 = 6-month and s30 = 30-day parts, hsAge, pace);
  - `biggestLever(M)`.
  - The formula `HS-2` adds Σ adj·10·ln(HR), so HR 1.0 = 0 years. The RHR factor curve is probably capped at HR ≥ 1 (worth checking: that's likely why it only ever counts negatively).
- `public/app.js`:
  - `Healthspan(pushed)` (`#healthspan` tab and `#hs`);
  - `Factor(id)` (`#factor/<id>`);
  - `TGT` targets / `tgtOf`;
  - the "Healthspan age" card in `Home()`'s `.duo`.
- Formula log entries `HS-2` and `HS-3` are in `F` in `app.js`.

## What round 5 added (so you don't redo it)
- **Strain target:** `d.target` in `model.js` (formula `TGT-1`), with the `#target` page.
- **Calmer Today:** the "More detail" fold.
- **How-to page:** `#howto`.
- **ⓘ explainers:**
  - `info(title, body)` returns an ⓘ button; `explain()` with no title becomes the page's ⓘ, pinned to `h1.ptitle` by a MutationObserver in `app.js`.
  - Sheets are allowed for Settings and for ⓘ explainers.
- **Map:** MapLibre 4.7.1 with OpenFreeMap dark tiles (CARTO now needs a key, and OSM's own tile servers block apps).
- **Service worker:** handles same-origin requests only; cache `hd-v5`.
- **Next bumps:** `BUILD` in `public/app.js` to v6.0, and `public/sw.js` to `hd-v6`.

## Testing (now in the repo)
- `scripts/test/shoot.cjs`: local screenshots at 412 / 800 / 1280 against fixtures, recording page errors and overflow.
  - Fetch fixtures into your scratchpad with the token as `x-view-token`, from `/api/data`, `/api/day?date=` and `/api/act?id=`.
  - Usage: `node scripts/test/shoot.cjs public <fx> <out> "healthspan,hs,factor/rhr"`. Add those routes to its `routes` list first: it only shoots the routes listed there.
  - Playwright needs the proxy bypass for localhost, which is already in the script.
- `scripts/test/live.cjs`: `K=<token> node scripts/test/live.cjs <out>`, run against the deployed URL.
- After any `model.js` edit: copy it to `x.mjs` and run `node --check x.mjs`.

## Rules (unchanged)
- The Garmin key lives only as the Worker secret `GARMIN_KEY`. The private link token is in your session prompt: never commit it.
- No test check-ins or RPE in his real data.
- Every Todoist comment starts with "🤖 ". Only touch this task and its subtasks. Never delete anything.
- When he's specific, fix exactly that. When he's vague, research or compare; don't overcorrect.
- Hand back:
  - a 🤖 comment that answers his questions first, then covers what changed, the research suggestions and the cost (Cloudflare free tier);
  - move the task to Needs me (`6hx63MHqM2vm3768`) with labels `CR_Sandbox`, `CX_HealthDashboard`, `C_Test`;
  - send_message the desk session `session_01Rng7AGAbziehm1n6eLT16v`;
  - update the README notes, then commit and push to `claude/health-dashboard`.
- If you fail: comment what went wrong, add `C_Failed`, and move the task to Needs me.
