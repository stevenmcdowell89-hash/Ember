# Ember: round 33 handover (v9.0, visual redesign)

Worker session_01Rng7AGwH5PoDa4YwdQLWtU, 19 Nov 2026 ~10:35–10:50 UTC. Task `6j3Whmq5Hr3W6F4g`. Steven 10:31–10:32:
"In between step as a visual redesign" + `ember-today-handoff.md` and `ember-today-reference.html`; "all the current
functionality should not change in anyway, this is purely a visual steer". Deployed version 4f3c4b42. Before/after page:
https://claude.ai/artifact/VA4rrzxEmStPfu8cuBppn9

## Changed (visual only)
- `public/index.html`: Bricolage Grotesque + Inter (Google Fonts), header = glowing state dot + wordmark + 44 px round
  settings button with a gear icon (same `#inputsBtn`, same handler). theme-color `#110f0e`; manifest colours too.
- `public/ui.js`: `COL` new values, same roles (ember `#ff7a45` strain, coral `#ff8a6b` bad/poor, amber `#f5b83d`, green
  `#5fc9a0`, blue `#8fb0ff`, lavender `#a99bff`, warm greys) + `band`, `bandN`, `soft`. `CAT_COL` matched.
  New `rangeSpark()` (the reference's RangeSparkline: band shaded with both limits labelled, last value labelled, dot ember
  when out of the band; or a dashed threshold).
- `public/styles.css`: `:root` tokens replaced (old names kept so every page follows); a v9.0 layer at the end (cards,
  radii 24/20/18, 10 px gaps, uppercase `.clbl` / `.sec` labels, Bricolage numbers, pills, date nav, tabs with an ember
  indicator, sheets, sleep cards `.sleepc`, Today pieces, 2-column Today grid at ≥ 760 px).
- `public/app.js` Today (`Home`): same values rearranged into the reference's cards: hero (score, word, last-night driver
  grid HRV / RHR / Sleep vs band or need, 0–100 bar, the existing sentence kept underneath); strain card (`targetBar` now
  blue band, ember fill, white "typical by now" tick; `tbKey`; `tgtStats` = the old tgtLine as to-go / room-left / over,
  normal by now, load ×); pairs: Last night (sleep card, bar of % of need) + Health monitor; HRV + RHR; regularity + target
  hit (`dayBars`, blue in band / grey out / ember today); Today so far (band blue); four stat tiles (Body Battery and Steps
  with mini bars); Longevity + Tonight (sleep card); how-to row. The "More detail" fold divider is gone (the design has
  none). Order after that unchanged (Sunday week card after the first pair; Last 7 days, weekly-review link, inputs,
  sessions, check-in). Every card still opens the same page. `--state` CSS var = readiness colour (header dot).
- Strain target page: same bar + key. Sleep heroes (Sleep tab, night, bedtime) and Sleep-tab Tonight use the sleep card.
- BUILD "v9.0 · build 2026-11-19 10:46", cache `hd-v9.0`. README round 33.

## Not built / questions for Steven
- Reference replaces the readiness sentence with the driver grid: both are shown; ask whether to drop the sentence.
- Design colours the strain band blue; the Target page history still colours each day's window red/amber/green by mode
  (its caption explains that), so only Today's band and the strain bars went blue.
- Reference x-axis 00:00–24:00 on Today so far: left as the chart's own ticks (axis code is shared with every chart).
- Health monitor "Out: Sleeping HR" row: shows the existing summary line instead (no new logic).
- "Data to" in the header: the existing chip already says "data to HH:MM" with a green dot on real data.
- App icon not changed (home-screen icon; ask).

## Checks
Sample mode, local, 412/800/1280 over 22 routes incl. a past day, ⓘ sheet, Settings: no page errors, no sideways scroll,
no clipped text (script `scratchpad/bin/sshot.cjs`, not committed; it is shoot.cjs without a key). Live: page, app.js,
sw.js and styles.css show v9.0; `live.cjs` without key: phone stamp v9.0, overflow 0 (map step needs real data). The
orchestrator runs live.cjs with the key.
Weak points: RHR spark's last-value label can touch the line; the hero on desktop stretches to the strain card's height
(empty space); fonts load from Google, so the first offline open falls back to system fonts.
