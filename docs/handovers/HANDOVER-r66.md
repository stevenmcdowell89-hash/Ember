# Ember: round 66 handover (navigation tidy-up, phase 1: audit + design)

Worker session_01Rng7AJEkqGpM7wEt4srwsc (Opus 5.5), 20 Nov 2026 from ~20:25 UTC. Task 6j3rXmGV5cpcwVr8 ("Navigation tidy-up").
Phase 1 only: no code changed, nothing deployed, nothing written to his D1 (before shots taken from the live app in sample mode,
GET only). Phase 2 waits for the orchestrator's "build" (after Steven answers and the muscle-map worker hands back).

Review page (before/after at phone width, draggable sheet demo): https://claude.ai/artifact/JcZbNE3wb97oZv1FRKhGAJ

## Steven's words (20 Nov, verbatim, UTC)
18:04 (v4): "our navigation starting to become very messy. ..." · 20:10: coach must be a slide up/down window he can drag smaller;
no stats on it, only the AI text; pushes go to an AI-only page he can't minimise; Back sometimes home, sometimes elsewhere; nothing
just-text on Home; no calculation explanations (strain target origin text); Training's growing button row needs a proper place;
"In the screenshot, none of that information needs shown. Only the ai text". 20:14: "The 'records' section is odd and very very
limited". 20:15: review text-explaining-calculations on main pages and general consistency.

## Audit findings (code as of v15.0)
- **Coach sheet** (`openCoach`, app.js ~line 1765): renders title/date, lead, `numRows(X.rows)` stats table, `notesHtml` (likely
  why / what next / worth considering), `.cmove` "one move", look links, gp, "Today's coach ›", chat, two footnotes. Fixed
  height; `minCoach` hides it fully behind `#coachMini` pill; `#askBtn` ✦ floats separately (two floating buttons).
- **Pushes** (`src/push.js`, `public/sw.js`): morning → `/#brief/morning`, workout → `/#brief/workout/<id>`, bedtime →
  `/#brief/bedtime`, nudge → `/#target` (story.js), plus `#night/`, `#log/`, `#act/`, `#journal`, `#week`, `#hs`, `#month/`.
  Action buttons titled "Brief". `Brief()` (app.js ~1872) is a full page: rows table, notes, one move, bed card with Commit,
  "question back", link to the session at the bottom.
- **Back** (`[data-back]` handler, render section): `history.length > 1 ? history.back() : location.hash = ""`. Causes:
  (1) SW `openWindow` for a push when no Ember window → empty history → Today; (2) SW `w.navigate(url)` into an open window →
  Back returns to whatever that window showed before; (3) saves/redirects use `location.hash = ...` (log save → act, routine
  save → routines, plan commit/end → plan, planedit flows) so Back re-enters the form; (4) date arrows (`d/<date>`) and tab taps
  push entries; (5) not-found fallbacks `location.hash = ""` silently go home. Also history.length counts pre-Ember entries.
- **Today text-only / calculation text**: strain target `strainEst` line ("Includes X from your session… until Garmin's all-day
  HR catches up"), logged-sets line ("Includes +X… heart rate alone"), `capTxt`, "Keep the rest of the day easy"; SRI tile cap;
  five `howto` link rows (plan, journal, how to use, weekly review, check-in); Inputs RPE box with explanation; "Data up to"
  stile duplicates the header; long chart captions.
- **Training**: button row Routines / Exercise list / Maxes / Muscle map (v15.0). **Records()**: one table, 5 measures
  (`REC`), single best, one sport (padel on "All"), follows the sessions filter `actFilter` in place, no strength, no "new".
- **Other**: Sleep consistency text line duplicates the Regularity tile; Longevity biggest-lever calculation sentences; link
  words differ per card; Target hit tile + Last 7 days chart duplicate; guides spread (Today howto, footer, coach footnote).

## Design proposed (on the page)
1. Coach = bottom sheet with snap points peek (~1 line) / half (default) / full; drag handle; page behind usable at peek/half;
   contents: coach text (AI, or code text when AI off) + chat + ask box only. Footnotes behind an ⓘ by "Coach". One coach
   entry point (peek bar above tabs while a chat is open; ✦ only when closed).
2. Pushes open the underlying page with the sheet at half: morning → Today, workout → act/<id>, bedtime → bedtime page (Commit
   lives there), nudge → Today. Keep `#brief/*` routes as redirects for old notifications. Action titles "Brief" → "Coach".
   "Question back" becomes the last line of the coach text.
3. Back: Ember keeps its own trail (history.state depth / sessionStorage); Back = previous Ember page; arrived from outside
   (push/link, depth 0) → the page's parent tab (act → training, night → sleep, piece → plan, …). Saves use replace; date
   arrows and tab taps use replace. Not-found shows a message with Back.
4. Today: those lines go behind ⓘ / onto their pages; choice 1 = row of four status tiles (Journal, Check-in, Rate N, Week).
5. Choice 2 = Strength tile on Training (mini muscle map + hard sets) → `#strength` hub (Muscle map, Maxes, Routines,
   Exercises, Lifting records, recent strength sessions). Records tile beside it.
6. `#records` page: "new in 30 days" strip, one section per sport with sport-fitting measures, top 3 each, tap → session;
   strength: best e1RM per lift, most hard sets; "record" pill on the activity page; filter no longer touches records.
7. General: one-line chart captions, calc text behind ⓘ on all tabs, uniform "›", merge Target hit into the 7-day card,
   drop the Data tile, choice 3 = guides under ⚙︎ Settings → Guides.
- **Principle 1 new sheet wording** (apply in CLAUDE.md, About page in app.js, README; keep v15.0 view-switch text): "Pop-up
  sheets only for Settings, the ⓘ explainers and the coach: a sheet you drag between peek, half and full height to see and use
  the page underneath. It holds only the coach's words and the chat. A push opens its own page with the coach on top. Links
  inside it open pages as usual. Back returns to the page you came from; from a push or a link, to that page's tab."

## State
- Task comment posted, task moved to Needs me with C_Decision, orchestrator messaged.
- Phase 2 build target: next version after the muscle-map worker's last (v15.x → v16.0), BUILD + sw cache, deploy, curl stamp,
  live.cjs 412/800/1280 in sample mode, artifact of shots, handover update, comment, Needs me + C_Test.

## Phase 2 (build v16.0), from "build" at ~20:50 UTC
Steven 20:46 (comment 6j3vMxrqqH53XMC8): "1. Where would it go if off today? I think A, but what is check in, week etc? It doesn't
really make sense. 2. Tile on training. 3. Settings yes". So: 2A and 3A decided; point 1 OPEN (reply 6j3vQ44MWj9Qm9C8 offers a
revised A: tiles only when there's something to do: "Tonight's journal · N to tick" (18:00+), "How you feel · 2 taps"
(mornings), "Rate your lift · N session"; plan card stays, weekly review = Sunday card + Longevity). **Keep Today's text rows as
they are until he picks**, but build a `todoTiles()` ready to drop in. The review page source is `docs/handovers/r66-nav-review.html`.
Deploys: message the orchestrator (session_01Rng7AJgeopctPGbDJAeDaJ) and wait for OK before the first deploy.

## v16.0 build notes
Built 20 Nov 2026 ~21:00–21:25 UTC by a worker on the r66 session. `BUILD = "v16.0 · build 2026-11-20 21:20"`, sw cache
`hd-v16.0`. **Not deployed** (orchestrator's call). Checked in sample mode only (public/ served statically, no `?k=`, no POSTs).

**What changed (all in `public/app.js` unless named)**
- **Coach sheet**: `coachState { open, snap, page, brief, chat }`, `coachEl`, `snapCoach(k)`, `bindCoachDrag`, `openCoach(page,
  { brief, arg, snap, ask })`, `closeCoach`, `minCoach` (→ peek), `pushBrief(kind, arg, C)` (the old `Brief()` logic incl.
  `morningStories`), `notesParas`, `coachInfo` (old footnotes, behind the sheet's ⓘ). Snaps: peek 72 px, half 55% vh, full
  92% vh capped above the tab bar (`coachBottom()` = tab bar height on phones, 0 at ≥1000 px where tabs are on the left).
  Drag on the handle/header (pointer events on the window, no capture, so a tap still clicks the handle); flick ≥0.5 px/ms
  goes one snap further; a flick down from peek, or dragging below ~43 px, closes. Tap handle = peek ↔ half; tap the peek
  line = half. Backdrop only at full (tap → half). `body.coach-on` pads the page by the sheet height so nothing is stuck
  under it. hashchange and links in the sheet → peek. AI: unchanged calls (`aiFill`, `coachTake`), the take replaces
  `#cLead` + `#cNotes`; the "question back" stays the last paragraph. Removed: `numRows`, `aiMark`, `lookHtml`, `notesHtml`,
  `.cmove`, gp line, "Today's coach ›", fallback note, footnotes, `#coachMini`, `Brief()`. CSS: `.csheet` block in styles.css.
- **Push URLs**: `#<page>?coach=<kind>` (`/#?coach=morning`, `/#act/<id>?coach=workout`, `/#bedtime?coach=bedtime`,
  `/#?coach=day`). `render()` strips the `?coach` part with `replaceState` (no hashchange) and opens the sheet at half after
  the page renders (`pendingCoach`, also works before data loads). `#brief/…` → `briefRedirect()` + `location.replace`.
  `src/push.js` + `public/story.js` (nudge) send the new form; action titles "Brief" → "Coach". Tests updated
  (`push.mjs`, `nudge.mjs`). The bedtime page's "Plan this time / Use suggested" is the commit (it was already there).
- **Back**: `history.state = { d, t }` (depth, trail of Ember hashes behind). `go(hash, { replace })`, `done(hash)` (after a
  save: `history.go(-n)` back to that page if it's in the trail, else replace), `goBack()` (d = 0 → `parentOf(route)` via
  `PARENT`, replace), `tabOfRoute` (the tab highlighted when arriving from outside). Every `location.hash =` is now
  `go`/`done`/`NotFound`. Date arrows (anything in `.datenav`, `.dayhead`, `.seg`) and tab taps replace; date inputs replace.
  Clicks on a `[data-go]` inside a `.seg` now navigate (the Monthly report's ‹ › were swallowed before). SW: unchanged
  behaviour (reuse the window), comment says why it lands at depth 0 (an entry Ember didn't make has no state).
- **Today**: `tgtFacts(d, T, live)` feeds the strain card's ⓘ and the Target page; `tgtStats` lost "Keep the rest of the day
  easy"; SRI cap gone; Target hit tile merged into Last 7 days ("N of M days in the target"); Steps became a tile with a
  14-day spark beside Sleep regularity (keeps the pair balanced); stiles = Body Battery, VO₂ max, Sessions; "How to use this"
  row gone; captions one line. `todoTiles(live)` + `TODO_TILES = false` (guarded call already in Home above the plan card).
- **Training / Strength / Records**: `strengthSummary()` (hard sets 7 d, muscles in range, 14 recovery chips), `Strength()`
  (`#strength`), `recordBook()` (memoised per model; `REC_M`, `REC_FOR`; top 3, ties go to the earlier session; `newOnes`
  = #1 set in last 30 days; strength lifts from `maxes()`), `Records(sel)` (`#records`, `#records/<cat>` scrolls), `recLatest`,
  Record pills on `Activity` (`.rpills`, tap → that sport's records).
- **Wider review**: all `more("words ›")` → `more("›")`; Sleep's compact SRI line removed; Training load ratio = value + band
  word, sentence behind ⓘ, one-line caption; Longevity biggest lever keeps headline + yr, calculation sentence behind ⓘ;
  Settings → Guides (howto, about, formulas, `about/coach` scrolls to the coach section); footer = build stamp only.
- **Principle 1** wording updated in CLAUDE.md, the About page and README (round note added).

**Checks**: all `scripts/test/*.mjs` pass; `npm run build` OK; Playwright at 412/800/1280: no page errors, no sideways scroll,
no POSTs; Today→act→Back = Today; deep `#act/<id>` Back = training; push URL shows the act with the sheet at half, Back =
training; `#brief/workout/<id>` and `#brief/morning` redirect; snaps peek/half/full, backdrop tap, handle taps, tabs usable
at peek; date arrows ×2 → night → Back = the day; routine Save → routines, Back → strength; `#act/nope` = Not found.

**Weak points / not done**
- The coach's code-written "one move" (`X.move.txt`) is no longer shown anywhere in the sheet (the box was removed as asked);
  the AI still gets it in `takeText`. If Steven misses it, add it as a plain paragraph.
- Push body texts still say "Tap for today's brief: … one thing to do" (src/push.js `MORNING_BODY`, story.js); words only.
- Pace records use whole-session average (dur ÷ dist), walks count from 3 km (spec said runs ≥5 km; walks unspecified).
- Records "Most hard sets" is `a.lift.hard` (logged sessions only); strength e1RM has no top 3 (one value per lift).
- Hardware back after a push into an already-open window still steps to what that window showed before (that entry exists
  in the browser's history); the in-app Back goes to the tab. A `postMessage` + `location.replace` from the SW would fix it.
- Not tested on a real phone: touch drag uses the same pointer events (touch-action: none on the header).

## Deployed (worker r66)
- v16.0 deployed 21:30 UTC, version f4040c2b. Live stamp `v16.0 · build 2026-11-20 21:30`, sw `hd-v16.0` (curl-checked).
- Live sample-mode check (412/800/1280): no page errors, no sideways scroll, no POSTs; `#brief/morning` redirects to Today+coach.
  `scripts/test/live.cjs` needs his key (orchestrator runs it). Screens: https://claude.ai/artifact/B9ug6m3MqVDdw9Act6umrq
- After the subagent: push bodies no longer say "brief"/"one move"; whole hard-set records shown as integers.
- Hand-back comment 6j3vfrx6PgvfMGJ8; task in Needs me with C_Decision + C_Test (point 1 still open; todoTiles behind
  TODO_TILES=false in app.js: flip it and remove the old rows when he picks revised A).
- v16.1 (21:37, version d207d63e): Strength tile on Training and the Strength page's muscle-map tile now read
  "N sessions · M sets" (sets actually done, `S.sets` from sessionLift, last 7 days) instead of the summed per-muscle credits
  (orchestrator caught "110 hard sets"). Per-muscle numbers stay on the map only.
- v16.2 (21:40, version 978937bf): sessionLift returns `rounds` (a complex round = 1 set); the Strength tiles count rounds, and there is now a space before "session".

## Point 1, round 2 (22:07)
Steven 21:56 (6j3vmcXR86xxWXCg): check-in seems redundant; journal = a tile further down Today; plan = a tile when one
exists; rate your lift lives in the session, not Today. Reply 6j3vqVrh9pCgXh3g + layout page
https://claude.ai/artifact/QTsMw8MU4pz2bMn2oNffBv. Proposed Today order: date+chip, readiness, strain target, last night |
health, plan tile (only while running), HRV | RHR, SRI | steps, today-so-far chart, BB · VO2 · sessions, longevity | tonight,
journal tile ("N to tick" / "Done ✓"), last 7 days, recent sessions. Off Today: RPE box (session page only; row keeps "rate
it"), "Start a plan" tile on Longevity by the lever, weekly review link on Longevity (Sunday card stays), how-to row.
Check-in: his D1 has 0 check-ins (read-only count). Options A remove (rec) / B Readiness page only / C keep. Complete with no
comment = layout + A. Waiting; no build until the orchestrator clears it.
- v16.5 (22:29, version 6f0eb137), from Steven's "A" (22:11): Today order as proposed; `journalTile()` replaces todoTiles and
  TODO_TILES (removed); plan card only while running; text rows, Inputs/RPE box and check-in row gone from Today; Longevity gets
  "Start a plan" (no plan) + "Weekly review" tiles under the lever; check-in route, HowTo step, Readiness table row and RDY-4
  formula line removed. Model untouched (stored check-ins would still count; there are none). Screens:
  https://claude.ai/artifact/RRB94dNhkHWVMM97CvKMXy. Hand-back 6j3vxPcFj572p99g, Needs me + C_Test.
