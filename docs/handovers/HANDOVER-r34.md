# Ember: round 34 handover (v9.1, icon + readiness sentence)

Worker session_01Rng7AGwH5PoDa4YwdQLWtU, 19 Nov 2026 ~11:36–11:50 UTC. Task `6j3Whmq5Hr3W6F4g`. Steven 11:30 answered the
six r33 questions: 1 yes (drop the sentence), 5 yes (restyle the icon), 2/3/4/6 no change. Deployed version 25c4fd2d.
Screenshots: https://claude.ai/artifact/VA4rrzxEmStPfu8cuBppn9 (v9.1 section at the top).

## Changed
- `public/app.js` Today hero: the "Last night: …" sentence is gone; the HRV / RHR / Sleep grid and 0–100 bar stay.
  `lastNightLine()` is still used on the Readiness page (hero), unchanged. BUILD "v9.1 · build 2026-11-19 11:38".
- Icon: `public/icon.svg` redrawn (warm dark `#110f0e` full-bleed square, soft ember glow, the pulse line in ember
  `#ff7a45` ending in an `#ffb38a` dot, all inside the maskable safe zone). New `icon-192.png`, `icon-512.png`,
  `apple-touch-icon.png` (180) rendered from it; manifest lists svg + both PNGs (name, short_name, start_url unchanged);
  `index.html` adds `<link rel="apple-touch-icon">`.
- `scripts/bundle.mjs`: PNGs bundled as base64 (`b64: true`); `src/worker.js` decodes them when serving. Text assets
  unchanged.
- `public/ui.js rangeSpark`: 14 px top/bottom room so the last-value label no longer sits on the line (purely visual).
- `public/sw.js` cache `hd-v9.1`.

## Checks
Sample mode 412/800/1280, 22 routes + past day + ⓘ sheet + Settings: no errors, no sideways scroll, no clipped text.
Live: `/` has the apple-touch-icon link, `/app.js` v9.1, `/sw.js` hd-v9.1, `/icon-512.png` is a valid 512×512 PNG,
the manifest lists the PNGs. The orchestrator runs live.cjs with the key.
Weak points: installed home-screen icons refresh on the phone's own schedule (Android re-checks the manifest
periodically, often within a day; iOS keeps the old icon until the shortcut is removed and re-added to the Home Screen).
