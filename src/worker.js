import assets from "./assets.js";
import { runSync, readAll } from "./sync.js";

// Secrets (wrangler secret put): GARMIN_KEY (Garmin Personal API key), VIEW_TOKEN (link token for real data).
// Nothing secret is in this file, the repo or the bundle. Without a matching token the app shows sample data.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function api(req, env, ctx, path) {
  const url = new URL(req.url);
  const tok = req.headers.get("x-view-token") || url.searchParams.get("k");
  if (!env.VIEW_TOKEN || !env.GARMIN_KEY || tok !== env.VIEW_TOKEN) return json({ error: "no access" }, 401);
  try {
    if (path === "/api/data") {
      let data = await readAll(env);
      if (!data.days.length) { await runSync(env, { reason: "first-open" }); data = await readAll(env); }
      return json(data);
    }
    if (path === "/api/day") {
      const d = url.searchParams.get("date") || "";
      const r = await env.DB.prepare("SELECT json FROM intraday WHERE date = ?").bind(d).first();
      return json(r ? JSON.parse(r.json) : { hr: [] });
    }
    if (path === "/api/sync" && req.method === "POST") return json(await runSync(env, { reason: "manual" }));
    if (path === "/api/input" && req.method === "POST") {
      const b = await req.json();
      if (!["checkin", "rpe"].includes(b.kind) || typeof b.key !== "string" || b.key.length > 40) return json({ error: "bad input" }, 400);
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
    return new Response(a.body, { headers: { "content-type": a.type, "cache-control": path === "/sw.js" || path === "/index.html" ? "no-cache" : "public, max-age=300" } });
  },
  // Hourly background sync (wrangler.jsonc → triggers.crons). Push notifications would hang off this later.
  async scheduled(event, env, ctx) { ctx.waitUntil(runSync(env, { reason: "cron" })); },
};
