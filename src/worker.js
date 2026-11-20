import assets from "./assets.js";
import { runSync, readAll, getMeta, actStream, exerciseSets, dailyEvents } from "./sync.js";
import { runPush, pushTest, nudgeDry, ensureTables, getCfg, cleanCfg, subId, TYPES, LEADS } from "./push.js";
import { d1Store, aiStatus, enrich, chat, runReports, REPORT_TIMEOUT, CAP_USD } from "./ai.js";
import { dryRun, surfaceTake, chatCoach, modelFor } from "./coach.js";
import { draftPlan } from "./plans.js";
import { planCtx, planFact } from "../public/plan.js";
import { libraryCron, libList, ensureLog } from "./library.js";

// Secrets (wrangler secret put): GARMIN_KEY (Garmin Personal API key), VIEW_TOKEN (link token for real data),
// VAPID_PUBLIC / VAPID_PRIVATE (Web Push key pair, v10.0; see src/push.js), ANTHROPIC_API_KEY (optional, v12.0: the AI
// layer in src/ai.js stays dormant without it; Steven adds it himself in the Cloudflare dashboard).
// Nothing secret is in this file, the repo or the bundle. Without a matching token the app shows sample data.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function api(req, env, ctx, path) {
  const url = new URL(req.url);
  // The service worker reports "shown" / "tapped" for a push it received. It has no view token, so it proves the push
  // instead with the one-off nonce that came inside the encrypted payload. It can only stamp that one log row.
  if (path === "/api/push/seen" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    if (!Number.isInteger(b.id) || typeof b.n !== "string" || !["shown", "clicked"].includes(b.ev)) return json({ error: "bad" }, 400);
    await env.DB.prepare(`UPDATE push_log SET ${b.ev}_at = COALESCE(${b.ev}_at, ?) WHERE id = ? AND nonce = ?`).bind(Date.now(), b.id, b.n).run();
    return json({ ok: true });
  }
  const tok = req.headers.get("x-view-token") || url.searchParams.get("k");
  // Reads come from D1, so they need only the view token; syncing also needs GARMIN_KEY (see runSync).
  if (!env.VIEW_TOKEN || tok !== env.VIEW_TOKEN) return json({ error: "no access" }, 401);
  try {
    if (path === "/api/data") {
      let data = await readAll(env);
      if (!data.days.length && env.GARMIN_KEY) { await runSync(env, { reason: "first-open" }); data = await readAll(env); }
      return json(data);
    }
    if (path === "/api/day") {
      const d = url.searchParams.get("date") || "";
      const r = await env.DB.prepare("SELECT json FROM intraday WHERE date = ?").bind(d).first();
      return json(r ? JSON.parse(r.json) : { hr: [] });
    }
    if (path === "/api/act") {
      const id = url.searchParams.get("id") || "";
      if (!/^\d{1,20}$/.test(id)) return json({ error: "bad id" }, 400);
      return json((await actStream(env, id)) || { t: [], hr: [], poly: [] });
    }
    if (path === "/api/sets") {
      // Round 14 probe: Garmin's exercise sets for one activity, passed through read-only (nothing stored).
      const id = url.searchParams.get("id") || "";
      if (!/^\d{1,20}$/.test(id)) return json({ error: "bad id" }, 400);
      if (!env.GARMIN_KEY) return json({ error: "GARMIN_KEY not set" }, 503);
      return json(await exerciseSets(env, id));
    }
    if (path === "/api/events") {
      // Round 17 probe: Garmin's daily events (Move IQ) for one date, passed through read-only (nothing stored).
      const d = url.searchParams.get("date") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return json({ error: "bad date" }, 400);
      if (!env.GARMIN_KEY) return json({ error: "GARMIN_KEY not set" }, 503);
      const e = url.searchParams.get("end"); if (e && !/^\d{4}-\d{2}-\d{2}$/.test(e)) return json({ error: "bad end" }, 400);
      return json(await dailyEvents(env, d, url.searchParams.get("which") || "daily", e));
    }
    if (path === "/api/sync" && req.method === "POST") {
      // Opening the app asks for a fresh pull; skip it if the last run was under 10 minutes ago (Garmin rate-limits bursts)
      const last = await getMeta(env, "last_sync");
      if (last && Date.now() - Date.parse(last.at) < 10 * 60e3 && url.searchParams.get("force") !== "1") return json({ skipped: true, last });
      return json(await runSync(env, { reason: "open" }));
    }
    if (path.startsWith("/api/push")) return pushApi(req, env, path);
    if (path === "/api/patterns") return patternsApi(req, env);
    if (path.startsWith("/api/ai")) return aiApi(req, env, path, ctx);
    if (path === "/api/input" && req.method === "POST") {
      const b = await req.json();
      // round 15: lifting logs (sets / routine / exercise / tm) share the same table; nothing is ever deleted
      if (!["checkin", "rpe", "sets", "routine", "exercise", "tm", "rmtest", "bedplan", "journal", "mode", "jconf", "plan", "sore"].includes(b.kind) || typeof b.key !== "string" || !b.key || b.key.length > 40 || JSON.stringify(b.value ?? null).length > 20000) return json({ error: "bad input" }, 400);
      await env.DB.prepare("INSERT OR REPLACE INTO input (kind, key, value, updated_at) VALUES (?, ?, ?, ?)").bind(b.kind, b.key, JSON.stringify(b.value ?? null), Date.now()).run();
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

// Pattern engine results (v11.0). The phone runs public/patterns.js (no AI) and stores the day's findings here; each
// finding keeps its first-seen date so a later round can prefer new or changed ones. Rows are only added or updated.
async function patternsApi(req, env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS pattern (id TEXT PRIMARY KEY, json TEXT NOT NULL, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL)").run();
  if (req.method === "GET") {
    const [run, rows] = await Promise.all([env.DB.prepare("SELECT value FROM meta WHERE key='pattern_run'").first(), env.DB.prepare("SELECT id, json, first_seen, last_seen FROM pattern ORDER BY last_seen DESC LIMIT 200").all()]);
    return json({ run: run ? JSON.parse(run.value) : null, findings: rows.results.map((r) => ({ ...JSON.parse(r.json), firstSeen: r.first_seen, lastSeen: r.last_seen })) });
  }
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  const b = await req.json().catch(() => null);
  if (!b || !/^\d{4}-\d\d-\d\d$/.test(b.date) || !Array.isArray(b.findings) || b.findings.length > 300 || JSON.stringify(b).length > 200000) return json({ error: "bad patterns" }, 400);
  const st = env.DB.prepare("INSERT INTO pattern (id, json, first_seen, last_seen) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, last_seen = excluded.last_seen");
  const ok = b.findings.filter((f) => f && typeof f.id === "string" && f.id.length <= 120 && typeof f.text === "string");
  if (ok.length) await env.DB.batch(ok.map((f) => st.bind(f.id, JSON.stringify(f), b.date, b.date)));
  await env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('pattern_run', ?)").bind(JSON.stringify({ v: String(b.v || ""), date: b.date, tests: +b.tests || 0, window: +b.window || 0, ids: ok.map((f) => f.id), at: Date.now() })).run();
  return json({ ok: true, n: ok.length });
}

// AI (v12.0): status + the off switch, re-wording a code-written text (fail-soft: the code text comes back on any problem),
// and chat (the only AI-only feature). The phone sends the text its own code wrote plus the numbers behind it.
const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
async function aiApi(req, env, path, ctx) {
  const store = d1Store(env);
  if (path === "/api/ai" && req.method === "GET") return json({ ...(await aiStatus(env, store)), log: await store.recent(15) });
  // v13.0: this morning's coach take (written by the cron when the sleep lands), and a dry-run replay of any morning that
  // stores nothing but the spend log (the orchestrator's real-data check; it never sends a push)
  if (path === "/api/ai/coach" && req.method === "GET") { const r = await env.DB.prepare("SELECT value FROM meta WHERE key='coach_am'").first(); return json(r ? JSON.parse(r.value) : {}); }
  // v13.2: {surface: "morning"|"day"|"evening"|"workout", date | dates, at?: "HH:MM", id?} (see dryRun in src/coach.js)
  if (path === "/api/ai/coach/dry" && req.method === "POST") { const b = await req.json().catch(() => ({})); const dates = Array.isArray(b.dates) ? b.dates.map((x) => str(x, 10)) : str(b.date, 10); if (!(Array.isArray(dates) ? dates.length : /^\d{4}-\d\d-\d\d$/.test(dates))) return json({ error: "bad date(s)" }, 400); return json(await dryRun(env, store, dates, { surface: str(b.surface, 10) || "morning", at: str(b.at, 5) || null, id: str(b.id, 30) || null })); }
  // v13.2: the coach's take for the day so far, the evening or a session: the stored one, or written now (once) and stored
  // v13.5: the grown library (configuration) and the last 60 days of logged checks, summarised (read-only)
  if (path === "/api/ai/library" && req.method === "GET") { await ensureLog(env); const log = (await env.DB.prepare("SELECT surface, wkey, outcome, verdict, COUNT(*) AS n, COUNT(DISTINCT date) AS days FROM check_log WHERE at > ? GROUP BY surface, wkey, outcome, verdict ORDER BY n DESC LIMIT 100").bind(Date.now() - 60 * 864e5).all()).results; return json({ library: await libList(env), checks: log }); }
  if (path === "/api/ai/coach/take" && req.method === "POST") { const b = await req.json().catch(() => ({})); return json(await surfaceTake(env, store, str(b.surface, 10), { id: str(b.id, 30) || null, deadline: 30000 })); }
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  const b = await req.json().catch(() => ({}));
  if (path === "/api/ai/cfg") { await store.setCfg({ on: !!b.on }); return json(await aiStatus(env, store)); }
  if (path === "/api/ai/enrich") {
    const kind = str(b.kind, 40), text = str(b.text, 4000);
    if (!/^[a-z:/-]{2,40}$/.test(kind) || !text) return json({ error: "bad" }, 400);
    const r = await enrich(env, store, { kind, key: str(b.key, 120), text, facts: str(b.facts, 6000), words: Math.min(220, +b.words || 90), report: !!b.report, mode: b.mode === "insight" ? "insight" : "reword" });
    // a queued report paragraph is written straight after this response (the cron retries it with a longer timeout)
    if (r.why === "pending" && ctx) ctx.waitUntil(runReports(env, store, { timeout: REPORT_TIMEOUT.request, max: 1 }).catch(() => {}));
    return json(r);
  }
  // v14.3: a plan draft without the chat (dry run: one Opus call, nothing saved), and the plan fact each coach surface would get
  // right now (code only, no AI, ignores the once-a-day mark)
  if (path === "/api/ai/plan/draft") { const st = await aiStatus(env, store); if (!st.active) return json({ fail: st.why }); const { M, journal, inputs } = await modelFor(env); return json(await draftPlan(env, store, { goal: str(b.goal, 160), M, journal, jconf: inputs.jconf?.me })); }
  if (path === "/api/ai/plan/facts") { const { M, journal, inputs } = await modelFor(env), C = planCtx(M, journal, inputs.jconf?.me?.custom || []); const now = +str(b.at, 5).replace(":", "") || null, nm = now ? Math.floor(now / 100) * 60 + (now % 100) : 12 * 60;
    return json({ today: C.today, used: await store.getCache(`planmention|${C.today}`), surfaces: Object.fromEntries(["morning", "day", "evening", "workout"].map((sf) => [sf, planFact(inputs.plan || {}, C, sf, sf === "morning" ? 420 : nm)])) }); }
  if (path === "/api/ai/chat") return json(await chatCoach(env, store, { messages: Array.isArray(b.messages) ? b.messages : [], facts: str(b.facts, 6000), context: str(b.context, 300) }));
  return json({ error: "not found" }, 404);
}

// Notifications (v10.0): settings, this phone's subscription, a test push and the delivery log
async function pushApi(req, env, path) {
  await ensureTables(env);
  if (path === "/api/push" && req.method === "GET") {
    const [cfg, subs, log] = await Promise.all([getCfg(env), env.DB.prepare("SELECT endpoint, json, created_at FROM push_sub").all(), env.DB.prepare("SELECT id, type, key, sub, status, code, detail, due_at, sent_at, shown_at, clicked_at FROM push_log ORDER BY id DESC LIMIT 40").all()]);
    const phones = await Promise.all(subs.results.map(async (r) => { const j = JSON.parse(r.json); return { id: await subId(r.endpoint), device: j.device || "", created: r.created_at, off: !!j.off, gone: !!j.gone }; }));
    return json({ key: env.VAPID_PUBLIC || null, cfg, types: TYPES, leads: LEADS, phones, log: log.results });
  }
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  const b = await req.json().catch(() => ({}));
  if (path === "/api/push/sub") {
    const s = b.sub; if (!s || typeof s.endpoint !== "string" || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000 || !s.keys?.p256dh || !s.keys?.auth) return json({ error: "bad subscription" }, 400);
    const row = { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) }, device: String(b.device || "").slice(0, 80) };
    await env.DB.prepare("INSERT INTO push_sub (endpoint, json, created_at) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET json = excluded.json").bind(row.endpoint, JSON.stringify(row), Date.now()).run();
    return json({ ok: true, id: await subId(row.endpoint) });
  }
  if (path === "/api/push/unsub") {
    // Never deleted: the row is kept and marked off, so the log can still name the phone
    const r = await env.DB.prepare("SELECT json FROM push_sub WHERE endpoint = ?").bind(String(b.endpoint || "")).first();
    if (r) await env.DB.prepare("UPDATE push_sub SET json = ? WHERE endpoint = ?").bind(JSON.stringify({ ...JSON.parse(r.json), off: Date.now() }), b.endpoint).run();
    return json({ ok: true });
  }
  if (path === "/api/push/cfg") { const c = cleanCfg(b.cfg); await env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('push_cfg', ?)").bind(JSON.stringify(c)).run(); return json({ ok: true, cfg: c }); }
  // v13.3: replay the strain-nudge decision for past days at a time of day (sends nothing, stores nothing)
  if (path === "/api/push/nudge/dry") { const dates = Array.isArray(b.dates) ? b.dates.map((x) => str(x, 10)) : [str(b.date, 10)]; return json(await nudgeDry(env, dates, /^\d\d:\d\d$/.test(b.at || "") ? b.at : "16:00")); }
  if (path === "/api/push/test") { if (!env.VAPID_PUBLIC) return json({ error: "VAPID keys not set" }, 503); return json({ results: await pushTest(env) }); }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(req, env, ctx) {
    let path = new URL(req.url).pathname;
    if (path.startsWith("/api/")) return api(req, env, ctx, path);
    if (path === "/" || !assets[path]) path = "/index.html";
    const a = assets[path];
    return new Response(a.b64 ? Uint8Array.from(atob(a.body), (c) => c.charCodeAt(0)) : a.body, { headers: { "content-type": a.type, "cache-control": path === "/sw.js" || path === "/index.html" ? "no-cache" : "public, max-age=300" } });
  },
  // 15-minute background sync (wrangler.jsonc → triggers.crons), then the push check on whatever is now stored.
  // The push check runs even if the Garmin sync failed (a bedtime reminder doesn't need fresh data).
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      try { await runSync(env, { reason: "cron" }); } catch (e) { console.log("sync", String(e.message || e)); }
      try { await runPush(env); } catch (e) { console.log("push", String(e.message || e)); }
      try { await runReports(env, d1Store(env)); } catch (e) { console.log("reports", String(e.message || e)); } // v12.1: Opus paragraphs
      try { await libraryCron(env, d1Store(env), { modelFor }); } catch (e) { console.log("library", String(e.message || e)); } // v13.5: the library grows
    })());
  },
};
