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
