import assets from "./assets.js";
import { runSync, readAll, getMeta, actStream, exerciseSets, dailyEvents } from "./sync.js";

// Secrets (wrangler secret put): GARMIN_KEY (Garmin Personal API key), VIEW_TOKEN (link token for real data).
// Nothing secret is in this file, the repo or the bundle. Without a matching token the app shows sample data.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function api(req, env, ctx, path) {
  const url = new URL(req.url);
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
    if (path === "/api/input" && req.method === "POST") {
      const b = await req.json();
      // round 15: lifting logs (sets / routine / exercise / tm) share the same table; nothing is ever deleted
      if (!["checkin", "rpe", "sets", "routine", "exercise", "tm", "rmtest"].includes(b.kind) || typeof b.key !== "string" || !b.key || b.key.length > 40 || JSON.stringify(b.value ?? null).length > 20000) return json({ error: "bad input" }, 400);
      await env.DB.prepare("INSERT OR REPLACE INTO input (kind, key, value, updated_at) VALUES (?, ?, ?, ?)").bind(b.kind, b.key, JSON.stringify(b.value ?? null), Date.now()).run();
      return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

export default {
  async fetch(req, env, ctx) {
    let path = new URL(req.url).pathname;
    if (path.startsWith("/api/")) return api(req, env, ctx, path);
    if (path === "/" || !assets[path]) path = "/index.html";
    const a = assets[path];
    return new Response(a.b64 ? Uint8Array.from(atob(a.body), (c) => c.charCodeAt(0)) : a.body, { headers: { "content-type": a.type, "cache-control": path === "/sw.js" || path === "/index.html" ? "no-cache" : "public, max-age=300" } });
  },
  // Hourly background sync (wrangler.jsonc → triggers.crons). Push notifications would hang off this later.
  async scheduled(event, env, ctx) { ctx.waitUntil(runSync(env, { reason: "cron" })); },
};
