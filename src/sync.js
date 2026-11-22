// Background sync: Garmin Personal API → D1. Runs from the hourly cron and from "Sync now".
// Every run is idempotent: rows are upserted by natural key, so a missed or repeated run costs nothing.
// Secrets: env.GARMIN_KEY (Worker secret). Never logged or stored anywhere but the Worker.

const BASE = "https://personal.connectapi.garmin.com";
export const HISTORY_START = "2025-01-01";
const BUDGET = 44; // external calls per run (Workers allow 50)

const ms = (d) => Date.parse(d + "T00:00:00Z");
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const addDays = (d, n) => iso(ms(d) + n * 864e5);
export const londonToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });

export class Garmin {
  constructor(env) { this.env = env; this.calls = 0; this.errors = []; this.token = null; }
  async bearer() {
    if (this.token) return this.token;
    const row = await this.env.DB.prepare("SELECT value FROM meta WHERE key='token'").first();
    if (row) { const t = JSON.parse(row.value); if (t.exp - Date.now() > 3600e3) return (this.token = t.t); }
    this.calls++;
    const r = await fetch(`${BASE}/personalapitoken-service/personal-api/personal-api-key/token`, { method: "POST", headers: { Authorization: `ApiKey ${this.env.GARMIN_KEY}` } });
    if (!r.ok) throw new Error(`token exchange ${r.status}`);
    const t = (await r.text()).trim().replace(/^"|"$/g, "");
    let exp = Date.now() + 23 * 3600e3;
    try { exp = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000; } catch {}
    await this.env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('token', ?)").bind(JSON.stringify({ t, exp })).run();
    return (this.token = t);
  }
  async get(path) {
    if (this.calls >= BUDGET) throw new Error("budget");
    const tok = await this.bearer(); this.calls++;
    const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${tok}` } });
    if (r.status === 404) return null;
    if (r.status === 429) { this.limited = true; throw new Error(`${path.split("?")[0]} 429`); }
    if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status}`);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  async safe(path) { try { return await this.get(path); } catch (e) { if (String(e.message) !== "budget") this.errors.push(String(e.message)); return null; } }
}

// ---------- normalisers ----------
function fromDaily(x) {
  const m = x.movement || {}, h = x.heartRate || {}, s = x.stress || {}, bb = x.bodyBattery || {}, im = x.intensityMinutes || {}, c = x.calories || {}, min = (v) => (v != null ? v / 6e4 : null);
  return { steps: m.steps?.value ?? null, stepGoal: m.steps?.goal ?? null, rhr: h.restingValue ?? null, hrMin: h.minValue ?? null, hrMax: h.maxValue ?? null,
    stress: s.avgLevel ?? null, stressMax: s.maxLevel ?? null, stressQual: s.qualifier ?? null,
    stressLowMin: min(s.lowStressDurationInMillis), stressMedMin: min(s.mediumStressDurationInMillis), stressHighMin: min(s.highStressDurationInMillis), restMin: min(s.restDurationInMillis), activityStressMin: min(s.activityDurationInMillis),
    bbHigh: bb.maxValue ?? null, bbLow: bb.minValue ?? null, bbLatest: bb.latestValue ?? null, bbCharged: bb.chargedValue ?? null, bbDrained: bb.drainedValue ?? null,
    resp: x.respiration?.avgValue ?? null, spo2: x.pulseOx?.avgValue ?? x.pulseOx?.averageValue ?? null, spo2Lo: x.pulseOx?.minValue ?? x.pulseOx?.lowestValue ?? null, kcal: c.burnedTotal ?? null, kcalActive: c.burnedActive ?? null, kcalRest: c.burnedResting ?? null,
    imMod: im.moderate ?? null, imVig: im.vigorous ?? null, imGoal: im.goal ?? null, floors: m.floorsAscended?.value ?? null };
}
function fromSleep(x) {
  const sc = x.sleepScores || {}, al = x.sleepAlignment;
  return { sStart: x.sleepStartTimestampLocal, sEnd: x.sleepEndTimestampLocal, sTotal: x.sleepTimeSeconds / 60, sDeep: (x.deepSleepSeconds || 0) / 60, sLight: (x.lightSleepSeconds || 0) / 60,
    sRem: (x.remSleepSeconds || 0) / 60, sAwake: (x.awakeSleepSeconds || 0) / 60, sNap: (x.napTimeSeconds || 0) / 60, sScore: sc.overall?.value ?? null,
    sQ: { duration: sc.totalDuration?.qualifierKey, stress: sc.stress?.qualifierKey, awake: sc.awakeCount?.qualifierKey, restless: sc.restlessness?.qualifierKey, rem: sc.remPercentage?.qualifierKey, deep: sc.deepPercentage?.qualifierKey, light: sc.lightPercentage?.qualifierKey },
    sAwakeCount: x.awakeCount ?? null, sResp: x.averageRespirationValue ?? null, sRespLo: x.lowestRespirationValue ?? null, sRespHi: x.highestRespirationValue ?? null,
    sStress: x.avgSleepStress ?? null, sHR: x.avgHeartRate ?? null, sNeed: x.sleepNeed?.actual ?? null, sFeedback: x.sleepScoreFeedback ?? null,
    align: al ? { optStart: al.optimalSleepWindowStartMins, optEnd: al.optimalSleepWindowEndMins, optMid: al.optimalSleepWindowMidpointMins, lastMid: al.lastSleepMidpointMins, status: al.status } : undefined };
}
function fromBB(x) {
  return { bbPts: (x.bodyBatteryValuesArray || []).map(([t, v]) => [t, v]),
    bbEv: (x.bodyBatteryActivityEvent || []).map((e) => ({ type: e.eventType, start: e.eventStartTimeGmt, offMin: Math.round((e.timezoneOffset || 0) / 6e4), dur: e.durationInMilliseconds / 6e4, impact: e.bodyBatteryImpact, fb: e.shortFeedback })) };
}
function fromAct(a) {
  return { id: String(a.activityId), name: a.activityName, type: a.activityType?.typeKey, startLocal: a.startTimeLocal, dur: (a.duration || 0) / 60,
    avgHR: a.averageHR ?? null, maxHR: a.maxHR ?? null, zones: [1, 2, 3, 4, 5].map((k) => a[`hrTimeInZone_${k}`] || 0), gLoad: a.activityTrainingLoad ?? null,
    aeTE: a.aerobicTrainingEffect ?? null, anTE: a.anaerobicTrainingEffect ?? null, teLabel: a.trainingEffectLabel ?? null, dist: a.distance ? a.distance / 1000 : null,
    speed: a.averageSpeed ?? null, kcal: a.calories ?? null, bbImpact: a.differenceBodyBattery ?? null, cadence: a.averageRunningCadenceInStepsPerMinute ?? null, elev: a.elevationGain ?? null, pr: !!a.pr, vo2: a.vO2MaxValue ?? null,
    sets: a.summarizedExerciseSets ?? null, totalSets: a.totalSets ?? null, activeSets: a.activeSets ?? null, totalReps: a.totalReps ?? null };
}

// ---------- D1 helpers ----------
async function mergeDays(env, patches) {
  const dates = Object.keys(patches); if (!dates.length) return;
  const lo = dates.reduce((a, b) => (a < b ? a : b)), hi = dates.reduce((a, b) => (a > b ? a : b));
  const { results } = await env.DB.prepare("SELECT date, json FROM day WHERE date BETWEEN ? AND ?").bind(lo, hi).all();
  const cur = Object.fromEntries(results.map((r) => [r.date, JSON.parse(r.json)]));
  const now = Date.now(), stmt = env.DB.prepare("INSERT OR REPLACE INTO day (date, json, updated_at) VALUES (?, ?, ?)");
  await env.DB.batch(dates.map((d) => stmt.bind(d, JSON.stringify({ ...(cur[d] || {}), ...patches[d], date: d }), now)));
}
export const getMeta = async (env, k, d = null) => { const r = await env.DB.prepare("SELECT value FROM meta WHERE key=?").bind(k).first(); return r ? JSON.parse(r.value) : d; };
export const setMeta = (env, k, v) => env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();

// v18.3 (r74, Steven's v6.0 sitting check): Garmin's per-day summary carries sedentary / active / highly active / sleeping
// seconds (they add up to the whole day). The bulk v2 list may not, so the sync reads the single-day summary: today every
// run, yesterday once a day, and one older day per run going back (cursor bf_sed). Read-only on Garmin; stored in the day
// row's JSON like every other field (no schema change).
const SUMMARY = (d) => `/usersummary-service/usersummary/daily?calendarDate=${d}`;
export function fromSummary(x) {
  if (!x || x.sedentarySeconds == null) return null;
  const m = (v) => (v == null ? null : Math.round(v / 60));
  return { sedMin: m(x.sedentarySeconds), activeMin: m(x.activeSeconds), hiActiveMin: m(x.highlyActiveSeconds), gSleepMin: m(x.sleepingSeconds), sedFullDay: x.durationInMilliseconds === 86400000 };
}
async function syncSummary(g, env, date) { const x = await g.safe(SUMMARY(date)), r = fromSummary(x); if (r) await mergeDays(env, { [date]: r }); return !!r; }

// ---------- sync units ----------
async function syncDays(g, env, start, end) {
  const [daily, hrv, sleep, bb] = await Promise.all([
    g.safe(`/usersummary-service/v2/dailysummaries?startDate=${start}&endDate=${end}`),
    g.safe(`/hrv-service/hrv/daily/${start}/${end}`),
    g.safe(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${start}&endDate=${end}`),
    g.safe(`/wellness-service/wellness/bodyBattery/reports/daily?startDate=${start}&endDate=${end}`),
  ]);
  const p = {}, at = (d) => (p[d] ||= {});
  for (const x of daily?.data || []) Object.assign(at(x.calendarDate), fromDaily(x));
  for (const x of hrv?.hrvSummaries || []) Object.assign(at(x.calendarDate), { hrv: x.lastNightAvg ?? null, hrv5mHigh: x.lastNight5MinHigh ?? null, hrvWeekly: x.weeklyAvg ?? null, hrvBaseLow: x.baseline?.balancedLow ?? null, hrvBaseUp: x.baseline?.balancedUpper ?? null, hrvStatus: x.status ?? null });
  for (const x of Array.isArray(sleep) ? sleep : []) if (x.sleepStartTimestampLocal && x.sleepTimeSeconds) Object.assign(at(x.calendarDate), fromSleep(x));
  for (const x of Array.isArray(bb) ? bb : []) Object.assign(at(x.date), fromBB(x));
  for (const d of Object.keys(p)) if (d < start || d > end) delete p[d];
  await mergeDays(env, p);
  return Object.keys(p).length;
}

// Day strain (v3 round 14, v4 round 25, v5 round 29): Banister-weighted time with HR at or above 20% of heart-rate reserve (walking, stairs and
// chores count; sitting at 65–75 bpm doesn't), then a log scale fitted to WHOOP's published activity values:
// 1 h walking ≈ 6.5 and 1 h running ≈ 12 (his own walk T ≈ 28, run T ≈ 161 per hour). 21 stays close to impossible.
// v2 counted every sample above resting, so quiet hours made up 80–95% of a rest day and sessions barely showed.
// v4 (round 25): readings between 20% and 35% of heart-rate reserve (about 79–101 bpm for him) count partly, ramping
// from 0 to full, so getting ready, stairs and a stroll for coffee no longer count like a proper walk. Above 35% as before.
// v5 (round 29): the strain weight rises more steeply with intensity (Banister exponent 3.2 instead of the textbook 1.92),
// and the 0–21 scale was refitted to his own WHOOP padel sessions and days (k 17, Tmax 1014) instead of generic
// "1 h walk / 1 h run" anchors. A minute at 165 bpm now counts about 3.7× a minute at 125 (was 2.6×). Load/TRIMP keeps 1.92.
// v6 (round 32): heart-rate reserve is measured from his NORMAL resting HR (the mean of the previous 60 days' resting HR,
// as readiness's rhrBase), not that morning's. Before v6 a high resting HR after a hard day, bad sleep or illness raised
// the starting point of the scale, so the same walking scored less on exactly the days it costs more. Readiness still
// uses that day's resting HR (that is where "running hot" shows), and so does load/TRIMP.
export const STRAIN_TH = 0.2, STRAIN_RAMP = 0.15, STRAIN_B = 3.2, STRAIN_K = 17, STRAIN_TMAX = 1014, STRAIN_V = 7;
// baseline resting HR per date: mean of the previous 60 calendar days' resting HR (at least 14 values), else that day's
export function rhrBaseFor(rhrByDate, date) {
  const t = Date.parse(date + "T00:00:00Z"), v = [];
  for (let k = 1; k <= 60; k++) { const r = rhrByDate[new Date(t - k * 864e5).toISOString().slice(0, 10)]; if (r) v.push(r); }
  return v.length >= 14 ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : rhrByDate[date] || null;
}
async function rhrMap(env, from) {
  const rows = (await env.DB.prepare("SELECT date, json FROM day WHERE date >= ?").bind(from).all()).results;
  return Object.fromEntries(rows.map((r) => [r.date, JSON.parse(r.json).rhr]).filter(([, v]) => v));
}
// v7 (round 37): soft top. Below 16 the log scale is unchanged; above 16 each extra point takes progressively more load
// (16 + 5·(1 − e^(−(L−16)/5))), so the scale only approaches 21 and never reaches it (WHOOP-like). No hard cap needed.
export const STRAIN_KNEE = 16, STRAIN_SOFT = 5;
export const strainRaw = (T) => (21 * Math.log(1 + T / STRAIN_K)) / Math.log(1 + STRAIN_TMAX / STRAIN_K);
export const softTop = (L) => (L <= STRAIN_KNEE ? L : STRAIN_KNEE + STRAIN_SOFT * (1 - Math.exp(-(L - STRAIN_KNEE) / STRAIN_SOFT)));
export const strainScale = (T) => (T == null ? null : Math.round(softTop(strainRaw(T)) * 10) / 10);
const bw = (x) => x * 0.64 * Math.exp(1.92 * x);
// strain weight: Banister-type weight with exponent STRAIN_B × a ramp from 0 at STRAIN_TH to 1 at STRAIN_TH + STRAIN_RAMP (load/TRIMP keeps plain bw)
export const sw = (x) => { if (x < STRAIN_TH) return 0; const c = Math.min(1, x); return c * 0.64 * Math.exp(STRAIN_B * c) * Math.min(1, (x - STRAIN_TH) / STRAIN_RAMP); };
export function strainFrom(hr, rest, max) {
  let T = 0; const curve = new Array(24).fill(0);
  for (let i = 0; i < hr.length; i++) {
    const [m, b] = hr[i], next = hr[i + 1] ? hr[i + 1][0] : m + 2, dt = Math.min(5, Math.max(0, next - m));
    const x = (b - rest) / (max - rest); T += dt * sw(x);
    curve[Math.min(23, Math.floor(m / 60))] = T;
  }
  for (let h = 1; h < 24; h++) if (curve[h] < curve[h - 1]) curve[h] = curve[h - 1];
  return { strainT: Math.round(T * 10) / 10, strain: strainScale(T), strainCurve: curve.map((v) => Math.round(v)), strainV: STRAIN_V, hrEnd: hr.length ? hr[hr.length - 1][0] : null };
}
// Session metrics from the activity's own HR recording (round 14). sT: strain units (same threshold as day strain),
// trimp: full Banister TRIMP for load (every second above resting, so lifting sets count at their real HR),
// top: the 10-minute stretch that gave the most strain, as a share of the session.
export function sessMetrics(s, rest, max, restLoad = rest) {
  if (!s || !s.t || s.t.length < 10) return null;
  let sT = 0, trimp = 0; const pts = [];
  for (let i = 0; i < s.t.length - 1; i++) {
    const b = s.hr[i]; if (b == null) continue; const dt = Math.max(0, Math.min(60, s.t[i + 1] - s.t[i])) / 60, x = (b - rest) / (max - rest), xl = (b - restLoad) / (max - restLoad);
    if (xl > 0) trimp += dt * bw(Math.min(1, xl)); const v = dt * sw(x); sT += v; pts.push([s.t[i], v]);
  }
  let best = { from: 0, to: 0, v: 0 }, j = 0, run = 0;
  for (let i = 0; i < pts.length; i++) { run += pts[i][1]; while (pts[i][0] - pts[j][0] > 600) { run -= pts[j][1]; j++; } if (run > best.v) best = { from: pts[j][0], to: pts[i][0], v: run }; }
  const r = (v) => Math.round(v * 10) / 10;
  return { sT: r(sT), trimp: r(trimp), rest, restLoad, max, top: sT > 0 ? { from: best.from, to: best.to, share: Math.round((best.v / sT) * 100) / 100 } : null, v: STRAIN_V };
}
async function actSx(env, id, s) {
  const a = await env.DB.prepare("SELECT start_local FROM act WHERE id = ?").bind(id).first(); if (!a) return;
  const d = a.start_local.slice(0, 10), day = await env.DB.prepare("SELECT json FROM day WHERE date = ?").bind(d).first(), z = await getMeta(env, "zones");
  const dayR = (day && JSON.parse(day.json).rhr) || z?.rest || 50, base = rhrBaseFor(await rhrMap(env, new Date(Date.parse(d) - 61 * 864e5).toISOString().slice(0, 10)), d) || dayR;
  const max = z?.max || 190, mx = sessMetrics(s, base, max, dayR); if (!mx) return;
  const all = await getMeta(env, "act_sx", {}); all[id] = mx; await setMeta(env, "act_sx", all);
}
// One-off recompute when the strain formula changes: every stored day of 2-min HR and every stored session recording.
// Only derived numbers are rewritten (strain, curve; session metrics); the HR itself is untouched.
export async function recomputeStrain(env) {
  if ((await getMeta(env, "strain_v")) === STRAIN_V) return null;
  const rows = (await env.DB.prepare("SELECT date, json FROM intraday").all()).results, now = Date.now(), patches = {}, stmts = [];
  const RH = await rhrMap(env, HISTORY_START);
  const ins = env.DB.prepare("INSERT OR REPLACE INTO intraday (date, json, updated_at) VALUES (?, ?, ?)");
  for (const r of rows) { const j = JSON.parse(r.json); if (!j.hr) continue; const restBase = rhrBaseFor(RH, r.date) || j.rest, st = strainFrom(j.hr, restBase, j.max); stmts.push(ins.bind(r.date, JSON.stringify({ ...j, restBase, ...st }), now)); patches[r.date] = st; }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  await mergeDays(env, patches);
  const z = await getMeta(env, "zones"), max = z?.max || 190, sx = {};
  const acts = (await env.DB.prepare("SELECT a.id, a.start_local, s.json FROM act a JOIN act_stream s ON s.id = a.id").all()).results;
  for (const a of acts) { const d = a.start_local.slice(0, 10), dayR = RH[d] || z?.rest || 50, mx = sessMetrics(JSON.parse(a.json), rhrBaseFor(RH, d) || dayR, max, dayR); if (mx) sx[a.id] = mx; }
  await setMeta(env, "act_sx", sx); await setMeta(env, "strain_v", STRAIN_V);
  return { days: stmts.length, sessions: Object.keys(sx).length };
}
async function syncIntraday(g, env, dates, zones) {
  const res = await Promise.all(dates.map((d) => g.safe(`/wellness-service/wellness/dailyHeartRate?date=${d}`)));
  const days = await env.DB.prepare(`SELECT date, json FROM day WHERE date IN (${dates.map(() => "?").join(",")})`).bind(...dates).all();
  const dj = Object.fromEntries(days.results.map((r) => [r.date, JSON.parse(r.json)]));
  const RH = await rhrMap(env, new Date(Date.parse(dates.slice().sort()[0]) - 61 * 864e5).toISOString().slice(0, 10));
  const now = Date.now(), ins = env.DB.prepare("INSERT OR REPLACE INTO intraday (date, json, updated_at) VALUES (?, ?, ?)"), stmts = [], patches = {}, upto = {};
  dates.forEach((d, i) => {
    const x = res[i]; if (!x || !x.heartRateValues) return;
    const off = Date.parse(x.startTimestampLocal + "Z") - Date.parse(x.startTimestampGMT + "Z"), mid = ms(d);
    const hr = x.heartRateValues.filter((v) => v[1] != null).map(([t, b]) => [Math.round((t + off - mid) / 6e4), b]).filter(([m]) => m >= 0 && m < 1440);
    const day = dj[d] || {}, rest = day.rhr || x.restingHeartRate || 50, max = zones?.max || 190;
    const restBase = rhrBaseFor(RH, d) || rest, st = strainFrom(hr, restBase, max);
    stmts.push(ins.bind(d, JSON.stringify({ hr, rest, restBase, max, ...st }), now));
    patches[d] = st; if (hr.length) upto[d] = hr[hr.length - 1][0];
  });
  if (stmts.length) await env.DB.batch(stmts);
  await mergeDays(env, patches);
  // newest HR sample we hold (shown in the app as "data up to")
  const newest = Object.keys(upto).sort().pop();
  if (newest) { const cur = await getMeta(env, "hr_upto"); if (!cur || cur.date < newest || (cur.date === newest && cur.min < upto[newest])) await setMeta(env, "hr_upto", { date: newest, min: upto[newest] }); }
  return stmts.length;
}
async function syncActs(g, env, start, limit) {
  const page = await g.safe(`/activitylist-service/activities/search/activities?start=${start}&limit=${limit}`);
  if (!Array.isArray(page)) return { n: 0, oldest: null };
  const stmt = env.DB.prepare("INSERT OR REPLACE INTO act (id, start_local, json) VALUES (?, ?, ?)");
  const rows = page.map(fromAct).filter((a) => a.startLocal);
  if (rows.length) await env.DB.batch(rows.map((a) => stmt.bind(a.id, a.startLocal, JSON.stringify(a))));
  return { n: rows.length, oldest: rows.length ? rows[rows.length - 1].startLocal.slice(0, 10) : null };
}

// ---------- one run ----------
export async function runSync(env, { reason = "cron" } = {}) {
  // No Garmin key yet (e.g. a fresh Worker): skip without touching cursors or the sync log.
  if (!env.GARMIN_KEY) return { reason, skipped: true, error: "GARMIN_KEY not set" };
  const g = new Garmin(env), t0 = Date.now(), today = londonToday(), log = { reason, at: new Date().toISOString() };
  const zones = await getMeta(env, "zones");
  try { const rc = await recomputeStrain(env); if (rc) log.recompute = rc; } catch (e) { log.recomputeErr = String(e.message || e); }
  // 1. recent window (late syncs and edits land here)
  log.recent = await syncDays(g, env, addDays(today, -6), today);
  log.acts = (await syncActs(g, env, 0, 30)).n;
  log.intraday = await syncIntraday(g, env, [today, addDays(today, -1)], zones);
  // 1a. v18.3 sitting time: today every run, yesterday once a day (it finishes after midnight)
  try { log.sed = await syncSummary(g, env, today); if ((await getMeta(env, "sed_y")) !== today && (await syncSummary(g, env, addDays(today, -1)))) await setMeta(env, "sed_y", today); } catch (e) { g.errors.push("sed " + e.message); }
  // 1b. streams for recent activities that don't have one yet (3 per run at most)
  try {
    const { results } = await env.DB.prepare("SELECT a.id FROM act a LEFT JOIN act_stream s ON s.id = a.id WHERE s.id IS NULL ORDER BY a.start_local DESC LIMIT 3").all();
    log.streams = 0; for (const r of results) { if (g.limited || g.calls > 20) break; if (await actStream(env, r.id, g).catch(() => null)) log.streams++; }
  } catch (e) { g.errors.push("streams " + e.message); }
  // 2. once a day: slow-moving data
  if ((await getMeta(env, "daily_done")) !== today) {
    const [w, fa, z, sl] = await Promise.all([g.safe(`/weight-service/weight/range/${addDays(today, -730)}/${today}?includeAll=true`), g.safe(`/fitnessage-service/fitnessage/v2/${today}`), g.safe(`/biometric-service/heartRateZones/v2`), g.safe(`/sleep-service/sleep/dailySleep?date=${today}`)]);
    if (w) await setMeta(env, "weight", (w.dailyWeightSummaries || []).map((x) => x.latestWeight).filter(Boolean).map((l) => ({ date: l.calendarDate, kg: l.weight / 1000, bf: l.bodyFat ?? null, muscleKg: l.muscleMass ? l.muscleMass / 1000 : null, boneKg: l.boneMass ? l.boneMass / 1000 : null, water: l.bodyWater ?? null, bmi: l.bmi ?? null })).sort((a, b) => a.date.localeCompare(b.date)));
    if (fa) { const f = { date: today, age: fa.chronologicalAge, fitnessAge: fa.fitnessAge, achievable: fa.achievableFitnessAge, comps: Object.fromEntries(Object.entries(fa.components || {}).map(([k, v]) => [k, { value: v.value, target: v.targetValue ?? null, potentialAge: v.potentialAge ?? null }])) };
      await setMeta(env, "fitage", f); const hist = await getMeta(env, "fitage_hist", []); if (!hist.length || hist[hist.length - 1].date !== today) { hist.push({ date: today, fitnessAge: f.fitnessAge }); await setMeta(env, "fitage_hist", hist.slice(-400)); } }
    if (Array.isArray(z)) { const q = z.find((x) => x.sport === "DEFAULT") || z[0]; if (q) await setMeta(env, "zones", { floors: [q.zone1Floor, q.zone2Floor, q.zone3Floor, q.zone4Floor, q.zone5Floor], max: q.maxHeartRateUsed, rest: q.restingHeartRateUsed, method: q.trainingMethod }); }
    if (sl) { await setMeta(env, "sleepNeed", { need: sl.nextSleepNeed?.actual ?? sl.sleepNeed?.actual, bedStart: sl.nextSleepNeed?.recommendedBedtimeStartMins }); await mergeDays(env, { [today]: fromSleep(sl) }); }
    if (w || fa) await setMeta(env, "daily_done", today);
  }
  // 2b. once a day: VO₂ max (round 7). Tries Garmin's maxmet endpoints, then user settings, then the newest activity
  // that carries one. Records what each source returned (path + status only) so a miss can be explained.
  if ((await getMeta(env, "vo2_day3")) !== today && !g.limited) { try { await syncVo2(g, env, today); await setMeta(env, "vo2_day3", today); } catch (e) { g.errors.push("vo2 " + e.message); } }
  // 3. backfill, newest first, one bounded slice per run
  // Cursors only advance when a slice succeeds; a 429 stops the backfill until the next run.
  let bfDay = await getMeta(env, "bf_day", addDays(today, -7)); const dayCap = g.calls + 16;
  while (bfDay >= HISTORY_START && g.calls + 4 <= dayCap && !g.limited) { const s = addDays(bfDay, -27) < HISTORY_START ? HISTORY_START : addDays(bfDay, -27); const e0 = g.errors.length; await syncDays(g, env, s, bfDay); if (g.errors.length > e0) break; bfDay = addDays(s, -1); if (Date.now() - t0 > 20e3) break; }
  await setMeta(env, "bf_day", bfDay);
  // v18.3: one older day of sitting time per run, newest first (about 96 days a day of runs)
  let bfSed = await getMeta(env, "bf_sed", addDays(today, -2));
  if (bfSed >= HISTORY_START && g.calls < BUDGET - 1 && !g.limited) { const e0 = g.errors.length; await syncSummary(g, env, bfSed); if (g.errors.length === e0) { bfSed = addDays(bfSed, -1); await setMeta(env, "bf_sed", bfSed); } }
  let bfHr = await getMeta(env, "bf_hr", addDays(today, -2)); const hrStop = addDays(today, -400);
  while (bfHr >= hrStop && g.calls + 4 <= BUDGET - 1 && !g.limited) { const ds = [bfHr, addDays(bfHr, -1), addDays(bfHr, -2), addDays(bfHr, -3)].filter((d) => d >= hrStop); const e0 = g.errors.length; await syncIntraday(g, env, ds, zones); if (g.errors.length > e0) break; bfHr = addDays(ds[ds.length - 1], -1); if (Date.now() - t0 > 20e3) break; }
  await setMeta(env, "bf_hr", bfHr);
  let bfAct = await getMeta(env, "bf_act", 30);
  if (bfAct >= 0 && g.calls < BUDGET && !g.limited) { const r = await syncActs(g, env, bfAct, 100); bfAct = !r.n || (r.oldest && r.oldest < HISTORY_START) ? -1 : bfAct + r.n; await setMeta(env, "bf_act", bfAct); }
  Object.assign(log, { calls: g.calls, ms: Date.now() - t0, errors: g.errors.slice(0, 5), bfDay, bfHr, bfAct });
  await setMeta(env, "last_sync", log);
  const hist = await getMeta(env, "sync_log", []); hist.push(log); await setMeta(env, "sync_log", hist.slice(-48));
  return log;
}

async function syncVo2(g, env, today) {
  const tried = [], probe = async (path) => { try { const x = await g.get(path); tried.push([path.split("?")[0].replace(/\d{4}-\d\d-\d\d/g, "{date}"), x == null ? "404/empty" : "ok"]); return x; } catch (e) { tried.push([path.split("?")[0].replace(/\d{4}-\d\d-\d\d/g, "{date}"), String(e.message).split(" ").pop()]); return null; } };
  let best = null; const take = (value, date, source) => { if (value > 10 && value < 90 && (!best || (date || "") > (best.date || ""))) best = { value, date, source }; };
  // The endpoint refuses ranges over a year (400), so the first run backfills two 360-day slices; later runs fetch 60 days.
  const have = await getMeta(env, "vo2_hist"), slices = have?.length ? [[addDays(today, -60), today]] : [[addDays(today, -359), today], [addDays(today, -719), addDays(today, -360)]];
  const rows = [];
  for (const [a, b] of slices) { const x = await probe(`/metrics-service/metrics/maxmet/daily/${a}/${b}`); if (Array.isArray(x)) rows.push(...x); }
  const hist = [];
  for (const r of rows) { const q = r.generic || r, v = q.vo2MaxPreciseValue ?? q.vo2MaxValue; take(v, q.calendarDate, "maxmet daily"); if (v > 10 && v < 90 && q.calendarDate) hist.push({ date: q.calendarDate, v: Math.round(v * 10) / 10 }); }
  // round 8: keep the daily history for the VO₂ max trend (merged with what we already hold, newest wins per date)
  if (hist.length) { const old = await getMeta(env, "vo2_hist", []), byD = Object.fromEntries(old.map((h) => [h.date, h])); for (const h of hist) byD[h.date] = h; await setMeta(env, "vo2_hist", Object.values(byD).sort((a, b) => a.date.localeCompare(b.date)).slice(-800)); }
  if (!best) { const l = await probe(`/metrics-service/metrics/maxmet/latest/${today}`); const q = l?.generic || l?.[0]?.generic || l; if (q) take(q.vo2MaxPreciseValue ?? q.vo2MaxValue, q.calendarDate, "maxmet latest"); }
  if (!best) { const u = await probe(`/userprofile-service/userprofile/user-settings`); const d = u?.userData; if (d) take(d.vo2MaxRunning ?? d.vo2MaxCycling, null, "user settings"); }
  const { results } = await env.DB.prepare("SELECT json FROM act ORDER BY start_local DESC LIMIT 200").all();
  for (const r of results) { const a = JSON.parse(r.json); if (a.vo2) { if (!best || !best.date) take(a.vo2, a.startLocal.slice(0, 10), "activity " + a.id); tried.push(["activity summaries", "ok"]); break; } }
  if (!results.some((r) => JSON.parse(r.json).vo2)) tried.push(["activity summaries (vO2MaxValue)", "none"]);
  const prev = await getMeta(env, "vo2"); // keep the last good value if every source misses today
  await setMeta(env, "vo2", { ...(best || (prev?.value ? { value: prev.value, date: prev.date, source: prev.source } : { value: null })), checked: today, tried });
}

// ---------- read side ----------
export async function readAll(env) {
  const [days, acts, metas, inputs] = await Promise.all([
    env.DB.prepare("SELECT json FROM day WHERE date >= ? ORDER BY date").bind(HISTORY_START).all(),
    env.DB.prepare("SELECT json FROM act WHERE start_local >= ? ORDER BY start_local").bind(HISTORY_START).all(),
    env.DB.prepare("SELECT key, value FROM meta WHERE key IN ('weight','fitage','fitage_hist','zones','sleepNeed','vo2','vo2_hist','last_sync','bf_day','bf_hr','hr_upto','act_sx')").all(),
    env.DB.prepare("SELECT kind, key, value FROM input").all(),
  ]);
  const m = Object.fromEntries(metas.results.map((r) => [r.key, JSON.parse(r.value)]));
  const inp = { checkin: {}, rpe: {}, sets: {}, routine: {}, exercise: {}, tm: {}, rmtest: {}, bedplan: {}, journal: {}, mode: {}, jconf: {}, libcheck: {}, plan: {} }; for (const r of inputs.results) if (inp[r.kind]) inp[r.kind][r.key] = JSON.parse(r.value);
  return { source: "garmin", generated: m.last_sync?.at || null, sync: { last: m.last_sync || null, bfDay: m.bf_day, bfHr: m.bf_hr, hrUpto: m.hr_upto || null },
    days: days.results.map((r) => JSON.parse(r.json)), acts: acts.results.map((r) => { const a = JSON.parse(r.json); if (m.act_sx?.[a.id]) a.sx = m.act_sx[a.id]; return a; }), weight: m.weight || [], fitage: m.fitage || null, fitageHist: m.fitage_hist || [],
    zones: m.zones || null, sleepNeed: m.sleepNeed || null, vo2: m.vo2 || null, vo2Hist: m.vo2_hist || [], inputs: inp };
}

// ---------- activity streams (HR over time, GPS route) ----------
// Garmin's activity details endpoint returns ~300 downsampled samples plus a polyline, as JSON, so no FIT parsing.
export function streamFrom(x) {
  const idx = Object.fromEntries((x?.metricDescriptors || []).map((m) => [m.key, m.metricsIndex]));
  const get = (row, k) => (idx[k] == null ? null : row.metrics[idx[k]]);
  const t0 = (x?.activityDetailMetrics || [])[0], ts0 = t0 ? get(t0, "directTimestamp") : null;
  const pts = (x?.activityDetailMetrics || []).map((r) => {
    const t = get(r, "sumElapsedDuration") ?? get(r, "sumDuration") ?? (get(r, "directTimestamp") != null && ts0 != null ? (get(r, "directTimestamp") - ts0) / 1000 : null);
    return [t == null ? null : Math.round(t), get(r, "directHeartRate"), get(r, "directSpeed"), get(r, "directElevation"), get(r, "sumDistance")];
  }).filter((p) => p[0] != null);
  const r1 = (v, k = 1) => (v == null ? null : Math.round(v * k) / k);
  const poly = (x?.geoPolylineDTO?.polyline || []).filter((p) => p.valid !== false && p.lat != null).map((p) => [r1(p.lat, 1e5), r1(p.lon, 1e5)]);
  return { t: pts.map((p) => p[0]), hr: pts.map((p) => r1(p[1])), speed: pts.map((p) => r1(p[2], 100)), elev: pts.map((p) => r1(p[3], 10)), dist: pts.map((p) => r1(p[4])), poly };
}
export async function actStream(env, id, g = null) {
  const row = await env.DB.prepare("SELECT json FROM act_stream WHERE id = ?").bind(id).first();
  if (row) return JSON.parse(row.json);
  g ||= new Garmin(env);
  const x = await g.get(`/activity-service/activity/${encodeURIComponent(id)}/details?maxChartSize=400&maxPolylineSize=400`);
  if (!x) return null;
  const s = streamFrom(x);
  await env.DB.prepare("INSERT OR REPLACE INTO act_stream (id, json, updated_at) VALUES (?, ?, ?)").bind(id, JSON.stringify(s), Date.now()).run();
  await actSx(env, id, s).catch(() => null);
  return s;
}

// Round 17 probe: does Garmin return Move IQ auto-detected events for a date? Read-only, nothing stored.
// Round 20: Garmin Training Readiness probe (single date, and a date range if Garmin serves one). Read-only, nothing stored.
export const EVENT_PATHS = { daily: (d) => `/wellness-service/wellness/dailyEvents?calendarDate=${d}`, summary: (d) => `/usersummary-service/usersummary/daily?calendarDate=${d}`,
  v2: (d, e) => `/usersummary-service/v2/dailysummaries?startDate=${d}&endDate=${e || d}`, // v18.3: does the bulk list carry sedentary time?
  tr: (d) => `/metrics-service/metrics/trainingreadiness/${d}`, trRange: (d, e) => `/metrics-service/metrics/trainingreadiness/${d}/${e}` };
export async function dailyEvents(env, date, which = "daily", end = null) {
  const g = new Garmin(env), f = EVENT_PATHS[which] || EVENT_PATHS.daily;
  return { which, body: await g.safe(f(date, end)), calls: g.calls, errors: g.errors };
}

// Round 14 probe: what Garmin returns for a strength session's exercise sets. Read-only, nothing stored.
export async function exerciseSets(env, id) {
  const g = new Garmin(env);
  return { exerciseSets: await g.safe(`/activity-service/activity/${encodeURIComponent(id)}/exerciseSets`), calls: g.calls, errors: g.errors };
}
