import assets from "./assets.js";
import { runSync, readAll, getMeta, strainFrom, Garmin, actStream } from "./sync.js";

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
    if (path === "/api/act") {
      const id = url.searchParams.get("id") || "";
      if (!/^\d{1,20}$/.test(id)) return json({ error: "bad id" }, 400);
      return json((await actStream(env, id)) || { t: [], hr: [], poly: [] });
    }
    if (path === "/api/sync" && req.method === "POST") {
      // Opening the app asks for a fresh pull; skip it if the last run was under 10 minutes ago (Garmin rate-limits bursts)
      const last = await getMeta(env, "last_sync");
      if (last && Date.now() - Date.parse(last.at) < 10 * 60e3 && url.searchParams.get("force") !== "1") return json({ skipped: true, last });
      return json(await runSync(env, { reason: "open" }));
    }
    // TEMPORARY (round 4): re-derive strain v2 from stored intraday rows. Remove after use.
    if (path === "/api/recompute" && req.method === "POST") {
      const { results } = await env.DB.prepare("SELECT date, json FROM intraday").all();
      const ins = env.DB.prepare("UPDATE intraday SET json = ? WHERE date = ?"), out = [], stmts = [];
      const days = await env.DB.prepare("SELECT date, json FROM day").all(), dj = Object.fromEntries(days.results.map((r) => [r.date, JSON.parse(r.json)]));
      const dstmt = env.DB.prepare("UPDATE day SET json = ? WHERE date = ?");
      for (const r of results) { const j = JSON.parse(r.json); const st = strainFrom(j.hr || [], j.rest, j.max); Object.assign(j, st); stmts.push(ins.bind(JSON.stringify(j), r.date));
        if (dj[r.date]) stmts.push(dstmt.bind(JSON.stringify({ ...dj[r.date], ...st }), r.date)); out.push([r.date, st.strainT, st.strain]); }
      for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
      return json({ n: out.length, sample: out.slice(-10) });
    }
    // TEMPORARY (round 4): token-gated probe of whitelisted Garmin GET paths. Remove before hand-back.
    if (path === "/api/probe") {
      const p = url.searchParams.get("p") || "";
      if (!/^\/(sleep-service|activity-service|download-service|wellness-service)\//.test(p)) return json({ error: "path" }, 400);
      const g = new Garmin(env), tok = await g.bearer(), r = await fetch("https://personal.connectapi.garmin.com" + p, { headers: { Authorization: `Bearer ${tok}` } });
      const ct = r.headers.get("content-type") || "";
      if (!ct.includes("json")) { const b = new Uint8Array(await r.arrayBuffer()); return json({ status: r.status, ct, bytes: b.length, head: Array.from(b.slice(0, 8)) }); }
      return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json" } });
    }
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
