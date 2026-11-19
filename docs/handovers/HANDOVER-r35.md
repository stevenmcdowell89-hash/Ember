# Ember round r35 handover (research: WHOOP-style coach, plans × AI, self-contained APK)

Written 2026-11-19 by worker session_01Rng7AEpfuHgzP8E3Mu12NM. Research only: no app code, no deploy, no D1 writes.

- Brief: from the orchestrator (session_01Rng7AJjQGJy924xx3ehM8M), 19 Nov 13:30 UTC.
- Tasks:
  - v3.0 `6j39R64mpgQfcfQg`: Steven's comments 6j3XW9pfxqmMgrh8, 6j3XWHJ6Gf2Jwqxg, 6j3XWQ7Vx74gm3V8 (WHOOP screenshots), 6j3XWWh934QCQCv8 (APK);
  - v4.0 `6j39RrMm8qXvhQ5g`: comment 6j3XVwwh83XvVx9g (plans tied into the AI).
- Output:
  - `docs/research/v3-v4-ai-plans.md`, linked from `v3-followup-push-ai.md` and `v4-additional-features.md`;
  - artifact https://claude.ai/artifact/4uw85NRe5oUw3Z2dhEPzzb (r35 part at the top).
- Key conclusions:
  - The coach opens as a **page** (`#coach/<ctx>`), not a sheet, to keep principle 1. Option B changes the principle instead.
  - The AI mix (Sonnet daily/chat, Opus for reports and plan-building) costs ≈ $15.62 (cached) to $19.70 (worst) a month.
  - Plans: Opus turns a sentence into a structured plan; code checks it against the safety rules and measures it each
    sync. Plan mentions are code-flagged (credit / decision now / recoverable risk), ≤ 1 a day.
  - Order: coach + plan hooks in v3, the plan engine as v4 round 1.
  - APK self-contained: no. Calculations are already on the phone; the sync, D1 (his only history) and the AI key stay
    on Cloudflare.
- Steven has not picked A/B/C on v3 or v4. Nothing should be built until he does (after v2.0).
