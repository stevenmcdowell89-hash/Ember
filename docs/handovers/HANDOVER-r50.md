# Ember: round 50 handover (v12.0, v3 round 3: coach, push briefs, reports; AI wired but dormant)

Worker session_01Rng7AEwdrXYcZ7wx87VkZ9, 19 Nov 2026 ~22:16–22:45 UTC, briefed by orchestrator
session_01Rng7AEfuYqTA4T5mGJaXs5 on Steven's 22:15 "Next phase?". Task `6j39R64mpgQfcfQg`. Deployed version afe81185.
Footer: **v12.0 · build 2026-11-19 22:31**. Screenshots: https://claude.ai/artifact/6hdfNiLa3uh5GinDJqDqZP

All of the brief's items 1–4 shipped in one round (nothing held back). Item 5: no CPU problem (Worker startup 5 ms;
the coach runs on the phone; the cron only adds a short HRV/RHR average and, with a key, one AI call per push).

## What was built (details in the README, round 50)
- `public/coach.js`: the code-written coach (outlook, briefs, page notes, rotation, weekly extras, monthly report).
- `public/app.js`: Daily outlook card → coach sheet (minimise / bring back / close); ✦ Ask button; `#brief/...`;
  weekly rows + hidden Opus slot; `#month/<ym>`; Settings → Coach AI; About page (principle 1 + "The coach ✦");
  Notifications texts. `public/patterns.js` now exports `behaviours`. `public/sw.js` caches coach.js, `hd-v12.0`.
- `src/push.js`: pushes open briefs; `pushState()` words; monthly push (1st, 09:00); AI hook `pushLine()` only when the
  key exists. `src/ai.js`: the AI layer. `src/worker.js`: `/api/ai*`. Dependency added: `@anthropic-ai/sdk` 1.11.0
  (bundled by wrangler; note this SDK version sends the key as `Authorization: Bearer`).
- Principle 1 changed in CLAUDE.md, the About page and the README.

## Checks
- Tests: `coach.mjs` all pass (incl. rotation, the alcohol finding named in the morning brief, monthly), `ai.mjs` all
  pass with a mocked API (no key, off, over cap, good wording, cache, invented number, medical wording, refusal, 500,
  hang → timeout, Opus for reports, strict push lines, chat with/without AI), `push.mjs` all pass, patterns/insights/
  longevity unchanged.
- Local `wrangler dev` with a local D1 and a mock Anthropic server on :9998 (placeholder key in a temporary `.dev.vars`,
  deleted after): `/api/ai` status, enrich (Sonnet), cache hit, monthly (Opus), chat, off switch → plain text and chat
  says "switched off"; spend logged ($0.0033 Sonnet / $0.0066 Opus per mock call). No real API calls were made.
- Live: `/` 200, `/app.js` BUILD v12.0 · build 2026-11-19 22:31, `sw.js` hd-v12.0, `/coach.js` 200, `/api/ai` 401
  without the key. `U=<live> node scripts/test/shots12.cjs` (sample mode; Today, coach, chat, minimised, each brief,
  week, month, sleep + its note, training, about, notify) at 412/800/1280: no page errors, no sideways scroll; looked
  at. `live.cjs` with an empty key: phone Today ok (stamp, ov 0); it then stops at its real-data-only map step, as
  expected in sample mode. The orchestrator runs live.cjs with his key.
- Nothing written to his D1 (the `ai_log` / `ai_cache` tables are created on first use).

## Steven's step (not done here)
Add `ANTHROPIC_API_KEY` as a Worker secret: Cloudflare dashboard → Workers & Pages → ember → Settings → Variables and
Secrets → Add → type Secret, name `ANTHROPIC_API_KEY`, value = his key → Deploy/Save. Never in a comment or the repo.

## Cost
AI when on: ≈ $3–6/month in this round's use (outlook + page notes + briefs + 3 push lines a day on Sonnet, weekly and
monthly paragraphs on Opus; each call ≈ $0.003–0.02, cached per text). The ≈ $17/month estimate assumed regular chat
(round 4 adds the "run a check" tool). Hard cap $20/month. This build: get_session shows no $ figure.

## Known weak points
- The readiness score lives on the phone; the push's state words use last night's HRV and resting HR vs their 30-day
  averages on the Worker, so on rare days push wording and the brief's score can disagree a little.
- AI re-wording happens when a page opens (first open after a change in the text costs a call; repeats are cached).
- The number check is formatting-level (12,000 = 12000; times exact). A number that happens to appear in the facts but
  is used for the wrong thing would pass; the system prompt forbids it.
- Sample data has no patterns, so the sample screenshots show "No new patterns to show today"; rotation is tested in
  `coach.mjs`, and his real data has 4 findings.
- Strength hard sets only count logged sets. Monthly VO₂ max shows "no new reading" when Garmin gave none that month.
- The coach's chat is basic (no "run a check" tool yet): round 4.

## Next (v3 round 4)
Chat proper (with the "run a check" tool: code computes, AI explains) + the live strain nudge (respecting illness/travel
mode), unlocking the `nudge` push switch.
