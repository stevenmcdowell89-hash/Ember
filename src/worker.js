import assets from "./assets.js";

// Secrets (wrangler secret put): GARMIN_KEY (Garmin Personal API key), VIEW_TOKEN (link token for real data).
// Nothing secret is in this file or the bundle. Without a matching token the app shows sample data.
const BASE = "https://personal.connectapi.garmin.com";
const DAYS = 365;
let tokenCache = null; // { token, exp }

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

async function bearer(env) {
  if (tokenCache && tokenCache.exp - Date.now() > 3600e3) return tokenCache.token;
  const r = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, { method: "POST", headers: { Authorization: `ApiKey ${env.GARMIN_KEY}` } });
  if (!r.ok) throw new Error(`token exchange ${r.status}`);
  const t = (await r.text()).trim().replace(/^"|"$/g, "");
  let exp = Date.now() + 23 * 3600e3;
  try { exp = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000; } catch {}
  tokenCache = { token: t, exp };
  return t;
}

async function g(env, path) {
  const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${await bearer(env)}` } });
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status}`);
  return r.json();
}

// Split [start, end] into windows of n days
function windows(start, end, n) {
  const out = []; let s = start;
  while (s <= end) { const e = Math.min(end, s + (n - 1) * 864e5); out.push([isoDay(s), isoDay(e)]); s = e + 864e5; }
  return out;
}

async function collect(env) {
  const now = Date.now(), end = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const start = end - (DAYS - 1) * 864e5, errors = [];
  const safe = (p) => p.catch((e) => { errors.push(String(e.message || e)); return null; });
  const [dailies, hrvs, sleeps, acts, weight, fitage, zones, sleepToday] = await Promise.all([
    Promise.all(windows(start, end, 180).map(([a, b]) => safe(g(env, `/usersummary-service/v2/dailysummaries?startDate=${a}&endDate=${b}`)))),
    Promise.all(windows(start, end, 180).map(([a, b]) => safe(g(env, `/hrv-service/hrv/daily/${a}/${b}`)))),
    Promise.all(windows(start, end, 28).map(([a, b]) => safe(g(env, `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`)))),
    Promise.all([0, 100, 200].map((o) => safe(g(env, `/activitylist-service/activities/search/activities?start=${o}&limit=100&startDate=${isoDay(start)}&endDate=${isoDay(end + 864e5)}`)))),
    safe(g(env, `/weight-service/weight/range/${isoDay(end - 364 * 864e5)}/${isoDay(end)}?includeAll=true`)),
    safe(g(env, `/fitnessage-service/fitnessage/v2/${isoDay(end)}`)),
    safe(g(env, `/biometric-service/heartRateZones/v2`)),
    safe(g(env, `/sleep-service/sleep/dailySleep?date=${isoDay(end)}`)),
  ]);
  const days = {};
  const day = (d) => (days[d] ||= { date: d });
  for (const w of dailies) for (const x of (w && w.data) || []) {
    const d = day(x.calendarDate), m = x.movement || {}, h = x.heartRate || {}, s = x.stress || {}, bb = x.bodyBattery || {}, im = x.intensityMinutes || {};
    Object.assign(d, { steps: m.steps?.value ?? null, stepGoal: m.steps?.goal ?? null, rhr: h.restingValue ?? null, hrMin: h.minValue ?? null,
      stress: s.avgLevel ?? null, stressHighMin: s.highStressDurationInMillis != null ? s.highStressDurationInMillis / 6e4 : null,
      stressMedMin: s.mediumStressDurationInMillis != null ? s.mediumStressDurationInMillis / 6e4 : null, stressLowMin: s.lowStressDurationInMillis != null ? s.lowStressDurationInMillis / 6e4 : null,
      restMin: s.restDurationInMillis != null ? s.restDurationInMillis / 6e4 : null,
      bbHigh: bb.maxValue ?? null, bbLow: bb.minValue ?? null, bbLatest: bb.latestValue ?? null, bbCharged: bb.chargedValue ?? null, bbDrained: bb.drainedValue ?? null,
      resp: x.respiration?.avgValue ?? null, kcal: x.calories?.burnedTotal ?? null, kcalActive: x.calories?.burnedActive ?? null,
      imMod: im.moderate ?? null, imVig: im.vigorous ?? null, imGoal: im.goal ?? null, floors: m.floorsAscended?.value ?? null });
  }
  for (const w of hrvs) for (const x of (w && w.hrvSummaries) || []) Object.assign(day(x.calendarDate), { hrv: x.lastNightAvg ?? null, hrvWeekly: x.weeklyAvg ?? null, hrvBaseLow: x.baseline?.balancedLow ?? null, hrvBaseUp: x.baseline?.balancedUpper ?? null, hrvStatus: x.status ?? null });
  for (const w of sleeps) for (const x of (Array.isArray(w) ? w : []) ) {
    if (!x.sleepStartTimestampLocal || !x.sleepTimeSeconds) continue;
    Object.assign(day(x.calendarDate), { sStart: x.sleepStartTimestampLocal, sEnd: x.sleepEndTimestampLocal, sTotal: x.sleepTimeSeconds / 60, sDeep: (x.deepSleepSeconds || 0) / 60,
      sLight: (x.lightSleepSeconds || 0) / 60, sRem: (x.remSleepSeconds || 0) / 60, sAwake: (x.awakeSleepSeconds || 0) / 60, sNap: (x.napTimeSeconds || 0) / 60,
      sScore: x.sleepScores?.overall?.value ?? null, sResp: x.averageRespirationValue ?? null, sStress: x.avgSleepStress ?? null, sHR: x.avgHeartRate ?? null, sNeed: x.sleepNeed?.actual ?? null });
  }
  const seen = new Set(), actsOut = [];
  for (const page of acts) for (const a of page || []) {
    if (seen.has(a.activityId)) continue; seen.add(a.activityId);
    actsOut.push({ id: String(a.activityId), name: a.activityName, type: a.activityType?.typeKey, startLocal: a.startTimeLocal, dur: (a.duration || 0) / 60,
      avgHR: a.averageHR ?? null, maxHR: a.maxHR ?? null, zones: [1, 2, 3, 4, 5].map((k) => a[`hrTimeInZone_${k}`] || 0), gLoad: a.activityTrainingLoad ?? null,
      aeTE: a.aerobicTrainingEffect ?? null, anTE: a.anaerobicTrainingEffect ?? null, teLabel: a.trainingEffectLabel ?? null, dist: a.distance ? a.distance / 1000 : null,
      speed: a.averageSpeed ?? null, kcal: a.calories ?? null, bbImpact: a.differenceBodyBattery ?? null, cadence: a.averageRunningCadenceInStepsPerMinute ?? null, pr: !!a.pr });
  }
  const wOut = [];
  for (const x of weight?.dailyWeightSummaries || []) { const l = x.latestWeight; if (l) wOut.push({ date: x.summaryDate, kg: l.weight / 1000, bf: l.bodyFat ?? null, muscleKg: l.muscleMass ? l.muscleMass / 1000 : null }); }
  const z = Array.isArray(zones) ? zones.find((q) => q.sport === "DEFAULT") || zones[0] : null;
  return {
    source: "garmin", generated: new Date().toISOString(), errors,
    days: Object.values(days).sort((a, b) => a.date.localeCompare(b.date)), acts: actsOut.sort((a, b) => a.startLocal.localeCompare(b.startLocal)), weight: wOut,
    fitage: fitage ? { age: fitage.chronologicalAge, fitnessAge: fitage.fitnessAge, achievable: fitage.achievableFitnessAge, vigorousDaysAvg: fitage.components?.vigorousDaysAvg?.value ?? null, vigorousMinutesAvg: fitage.components?.vigorousMinutesAvg?.value ?? null } : null,
    zones: z ? { floors: [z.zone1Floor, z.zone2Floor, z.zone3Floor, z.zone4Floor, z.zone5Floor], max: z.maxHeartRateUsed, rest: z.restingHeartRateUsed, method: z.trainingMethod } : null,
    sleepNeed: sleepToday?.sleepNeed ? { need: sleepToday.sleepNeed.actual, baseline: sleepToday.sleepNeed.baseline, bedStart: sleepToday.sleepNeed.recommendedBedtimeStartMins } : null,
    nextSleepNeed: sleepToday?.nextSleepNeed ? { need: sleepToday.nextSleepNeed.actual } : null,
  };
}

async function api(req, env, ctx) {
  const url = new URL(req.url);
  const tok = req.headers.get("x-view-token") || url.searchParams.get("k");
  if (!env.VIEW_TOKEN || !env.GARMIN_KEY || tok !== env.VIEW_TOKEN) return json({ error: "no access" }, 401);
  const cache = caches.default, key = new Request("https://cache.local/garmin-v1");
  if (!url.searchParams.has("refresh")) { const hit = await cache.match(key); if (hit) return new Response(hit.body, { headers: { "content-type": "application/json", "x-cache": "hit", "cache-control": "no-store" } }); }
  try {
    const data = await collect(env);
    const body = JSON.stringify(data);
    ctx.waitUntil(cache.put(key, new Response(body, { headers: { "content-type": "application/json", "cache-control": "max-age=1800" } })));
    return new Response(body, { headers: { "content-type": "application/json", "x-cache": "miss", "cache-control": "no-store" } });
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}

export default {
  async fetch(req, env, ctx) {
    let path = new URL(req.url).pathname;
    if (path === "/api/data") return api(req, env, ctx);
    if (path === "/" || !assets[path]) path = "/index.html";
    const a = assets[path];
    return new Response(a.body, { headers: { "content-type": a.type, "cache-control": path === "/sw.js" || path === "/index.html" ? "no-cache" : "public, max-age=300" } });
  },
};
