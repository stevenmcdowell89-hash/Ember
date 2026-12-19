# Ember: round 84 handover (v18.16 "3 rings and a load of text": diagnosis + 3 visual directions)

Worker session_01Rng7AJn7UJximpADKPprJy (Opus 5.5), 19 Dec 2026, same worker as r82/r83. Task 6jCM39v4XQJjmPF8.
Steven 19 Dec 07:54 (only new comment, not completed): "Don't love this - now it's just 3 rings and a load of text, it
doesn't look like a good app". Vague about what he wants instead, so: diagnose + mock-ups, **no deploy** (live stays
v18.16 · build 2026-12-18 15:26).

## Page
https://claude.ai/artifact/27PwtbhfLJiZ7V7ygvPzYg: diagnosis, v18.16 screenshot (his data, 19 Dec 07:22), three HTML phone
mock-ups (A/B/C) drawn on his real last-7-days numbers (pulled read-only from /api/data through public/model.js in node;
nothing written). Source only in the worker's scratchpad.

## Diagnosis
- Below the rings: nine identical text rows (label, grey sub, white number, ›), no icons, colour or shapes: reads as a
  settings menu.
- v18.15's bars, dots and 14-day sparklines became words ("your normal 49–59 ms"); nothing shows where a value sits.
- ~66 px per row for one number; the sentence is body-size prose repeating the rings.
- Whoop (r82 research) has cards under its dials (activities, tonight's sleep, a tile dashboard with small trends).
  r83 copied the dials and dropped the cards.

## Directions (C_Decision)
- **A · Rings + cards (recommended):** keep rings; sentence → one-line pill summary in the hero; 2-column cards with icon,
  domain-coloured number and a 7-day mini chart with the normal band (HRV, RHR), sleep bars vs need (+ debt), Body
  Battery bar + Health dots, steps bar, sessions; Tonight (bedtime + journal) as one wide card. Principles kept.
  1 round, ~$5–10.
- **B · Whoop-style day:** bigger rings with state words; "My day" (session chip / start, Tonight); "Key stats vs your 7
  days" rows with icon, tiny line and coloured ▲▼. Principles kept (tiny charts lean on caption). 1–2 rounds, ~$8–15.
- **C · One hero, no rings:** v18.15 structure restyled: Readiness hero with three driver dots on normal bands, strain as
  one bar with the window, then A's cards. 1 round, ~$5–10. Loses the three-dial look.

## Data used in the mock-ups (19 Dec, real)
Readiness 62 (7d: 55 59 76 21 54 64 62); sleep 7h05 of 7h10 need (7 nights min: 438 417 438 269 469 306 425), debt 3h33;
HRV 51 (50 54 57 45 50 56 51, normal 49–59); RHR 50 (51 52 48 54 51 49 50, normal 48–50.4); strain 1.3, target 12.3,
window 11.3–13.3; Body Battery 83 now, 86 high; steps 116 (yesterday 6,162); health 5/5 in range; bed 22:55.

## Cost
get_session still shows $8.67 for this session (the r82+r83 total) at 08:05; this round's ~$2–4 isn't counted in it yet.
No Cloudflare or AI spend.
