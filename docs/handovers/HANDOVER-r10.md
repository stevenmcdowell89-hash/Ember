# Health dashboard → **Ember**: round 10 handover (promotion)

Written 2026-11-17 ~15:55 UTC by the round 9 worker (session_01Rng7AJfc4N2rYuGCcvMB3j), handing over for context.
Round 9 (v7.2) is done and live; see README Notes "Round 9". Steven picked the name **Ember** and asked for the move.

- Todoist task `6j2jcGjxf8X3fmH8` (Front Desk). Steven's request: comment **`6j37JHJ8VrP5fJp8`** (15:44 UTC):
  > "No day strain before 1st July - is that a Garmin gap? I've created the repo 'Ember' can you move the project there,
  > set up a todoist project, orchestrator etc. Cloudflare is for you too, if you can remove the redundant pieces and add
  > the new ones. Once you've done that I'll add in the keys, though I'm not clear what view token is or is for"
- Desk session: **`session_01Rng7AEqv4ikNRMnWdegf4d`** (send_message the hand-back there).
- The desk already made the Todoist project **Ember** `6j37VCQrmCvMX8Mg` (under ##Claude) with sections: Requests
  `6j37VF4x52rpPcMg`, In progress `6j37VF3w9gxcCWC8`, Needs me `6j37VF4Xxv5xC3Rg`, Decided – awaiting results
  `6j37VF4VPGh8Pgc8`, Parked `6j37VF4f75h4g4C8`. **Don't create another.** The desk updates registry.yaml, desk-PROMPT,
  SKILL and the cheat sheet, starts the Ember orchestrator session and moves the task into Ember after you hand back.
  The name subtask `6j37Fcp5F7jhCFrg` is already completed by the desk.

## Your job (desk brief, pattern = the Golf Europe promotion of 15 Nov)
1. **Repo.** `add_repo` `stevenmcdowell89-hash/Ember` with **push** access. Copy `experiments/health-dashboard` from
   sandbox `claude/health-dashboard` into Ember **main**, at the repo root. Keep the history if that's cheap
   (e.g. `git subtree split --prefix=experiments/health-dashboard` then push that to Ember); otherwise make a clean copy.
   Bring the HANDOVER notes and principles. Add:
   - a README;
   - a CLAUDE.md for the project, covering:
     - Steven's rules: a specific ask means fix exactly that; a vague one means research or compare, don't overcorrect;
     - the three app principles plus one reference per chart;
     - the build stamp, and phone checks at 412 / 800 / 1280;
     - the 🤖 comment prefix;
     - Todoist scope: the Ember project only.

   Rename user-visible "Health dashboard" text to Ember where it makes sense: index.html title, manifest name, app
   header, About. Leave internal storage keys such as `hd.*` and the cache prefix alone, or the phone loses its saved
   token. Bump the build to v8.0 and the cache to `hd-v8`.
   - **Promote skill:** read `/home/user/sandbox/.claude/skills/promote/SKILL.md` for the sandbox side. Follow its
     README/landing steps: Status `promoted` with the new link, and redeploy the landing page. **Skip its Todoist-project
     creation, because the desk already did it.**
2. **Orchestrator docs** in Ember: `docs/orch-PROMPT.md`, `docs/orch-RESUME.md` and `docs/orch-log.md`.
   - Model them on GolfEurope's: `add_repo stevenmcdowell89-hash/GolfEurope` with read access, then copy its
     `docs/orch-PROMPT.md` pattern, pointed at the Ember project and section IDs above.
   - The orchestrator makes its **own Status task in Ember**. It never touches Front Desk, and never reads or writes
     outside the Ember project.
   - It starts its workers in the Ember repo on claude-opus-5-5 while Fable is out.
   - **Don't start the orchestrator session yourself.** The desk does that.
3. **Cloudflare** (api.cloudflare.com is proxy-connected; `CLOUDFLARE_API_TOKEN=proxy-injected`). Steven has asked for
   removal of what's redundant. The inventory I took read-only at 15:55 UTC:
   - Worker **`sandbox-health-dashboard`**:
     - cron `*/15 * * * *`;
     - secrets `GARMIN_KEY` and `VIEW_TOKEN`;
     - D1 binding `DB`, and no KV, R2 or routes;
     - served on workers.dev only.
   - D1 **`sandbox-health-dashboard`**, id `ab10cb4e-196c-42af-aa31-430d433a7458`, about 4.8 MB. This is his data.
   - KV: none of the namespaces belong to the dashboard.

   The other Workers belong to other projects, and the `sandbox` landing Worker stays. **Don't touch either.**

   Recommended order:
   - a. Deploy a new Worker **`ember`** from the Ember repo with the same cron and the same D1 binding.
     - **Bind the existing D1 by its `database_id`**: no data move needed, so nothing can be lost. The database keeps
       the name `sandbox-health-dashboard`. D1 has no safe rename, so don't migrate just to rename it. Say so in the
       write-back, and offer an export/import into a D1 named `ember` later as an option, not something to do now.
     - Run `migrations` only if needed. They should already be applied.
   - b. **VIEW_TOKEN for `ember`:**
     - Generate a fresh random token: `openssl rand -base64 18 | tr '+/' '-_'`.
     - Set it with `wrangler secret put VIEW_TOKEN`, piping the value in.
     - Never commit it or print it in logs. **Do** give Steven the new private link `https://ember.steven-mcdowell-89.workers.dev/?k=<new>`
       in the Todoist comment. That's the same practice as the current link, which is already in his task comments.
     - Use the new link to verify that `ember` serves his real data: `/api/data` has the same number of days and acts
       as the old Worker, and the build stamp says v8.0. Then run the live check at 412 / 800 / 1280
       (`scripts/test/live.cjs` has the URL hard-coded, so parameterise it).
   - c. **GARMIN_KEY can't be copied** (secrets can't be read), so `ember`'s cron will log errors until Steven adds it.
     Deleting the old Worker stops syncing until then. The 7-day refresh catches up afterwards, so a gap of a few hours
     is harmless.
     - Once `ember` is verified, delete Worker `sandbox-health-dashboard`. This also removes its cron and its two
       secrets.
     - **Don't delete the D1**: `ember` uses it now.
     - Name each removed item in the write-back.
   - d. Secrets checklist for Steven:
     - **Rotate the Garmin key first.** It was posted in a task comment on 16 Nov. Make a new key, add it to `ember` as
       `GARMIN_KEY` (Cloudflare dashboard → Workers & Pages → ember → Settings → Variables and Secrets → Add →
       Secret), then revoke the old one.
     - `VIEW_TOKEN` is already set by you. He can change it the same way at any time; it just changes his link.
     - Optional: Cloudflare Access instead of the token, and a custom domain.
4. **His two questions** (my findings, verify if cheap):
   - a. **No day strain before 1 July.** Day strain comes from Garmin's all-day 2-minute heart rate. The backfill cursor
     (`bf_hr`) has already walked back to 2025-10-11 with no errors, but every day before 2026-07-01 came back with no HR
     samples. `/api/day` returns 0 samples for 2026-05-01, 2026-01-15 and 2025-11-01, and only 2025-12-24 has any.
     His daily resting HR, HRV and sleep exist for those dates, so the watch was worn. **So it's Garmin:** the Personal
     API only seems to serve about 4–5 months of all-day HR detail. Nothing on our side can recover it. From now on
     it's kept in D1 for good.
   - b. **View token, in plain words:**
     - The workers.dev URL is public, so the app only shows his real data when the request carries a secret key: the
       `?k=` part of his private link.
     - The phone saves it after the first open. Without it, anyone opening the URL sees sample data only.
     - `VIEW_TOKEN` is that key, stored on the Worker. It isn't a Garmin or Cloudflare credential.
     - For `ember` you set a new one and give him the new link. Cloudflare Access (email login) can replace it later.
5. **Hand back.**
   - Post a 🤖 comment on `6j2jcGjxf8X3fmH8` covering:
     - what moved, and the new phone link;
     - the secrets checklist;
     - the two answers;
     - what you deleted.
   - Move the task to Front Desk **Needs me** `6hx63MHqM2vm3768` with labels `CR_Sandbox`, `CX_HealthDashboard`,
     `C_Test`. Remove `C_Ready`, `C_Failed` and `C_Decision`.
   - send_message the desk `session_01Rng7AEqv4ikNRMnWdegf4d` with:
     - the Ember commit;
     - the Worker URL;
     - the deleted items;
     - the orch-PROMPT path.
   - If anything is risky or unclear (for example, data that can't be moved cleanly), stop and ask with a `C_Decision`
     subtask (A/B/C plus a recommendation). Never guess.

## Rules
- Never delete anything in Todoist. Every comment starts "🤖 ". Only this task and its subtasks until the move.
- The old private token is in this session's prompt only. Never commit any token or key. The Garmin key stays a
  secret only.
- No test check-ins or RPE in his real data.
- If you run short of context, write HANDOVER-r11.md and start another claude-opus-5-5 session the same way.
