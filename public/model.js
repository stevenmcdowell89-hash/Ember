// Ember (health & training): data adapters (real Garmin data or synthetic sample) and every calculation.
// Formula ids (F-xxx) match the in-app Formula log.
import { sampleLift, liftInputs, exList, maxes, sessionLift, liftStrain } from "./lift.js";

export const MODEL = { health: "health monitor v1", load: "load v3", readiness: "readiness v4", sleep: "sleep v2", strain: "strain v8", target: "target v2", healthspan: "longevity v2" };
// Strain v3 scale (same constants as src/sync.js): HR at or above 20% of reserve, then 21 · ln(1 + T/k) / ln(1 + Tmax/k),
// fitted to WHOOP's published activity values (1 h walking ≈ 6.5, 1 h running ≈ 12).
export const STRAIN_TH = 0.2, STRAIN_RAMP = 0.15, STRAIN_B = 3.2, STRAIN_K = 17, STRAIN_TMAX = 1014; // v5 (r29): exponent 3.2, scale fitted to his WHOOP sessions; ramp 0→1 from 20% to 35% HRR (src/sync.js sw)
// v8 (r37): soft top above 16 (same as src/sync.js): 16 + 5·(1 − e^(−(L−16)/5)); nothing below 16 changes, 21 is never reached
export const STRAIN_KNEE = 16, STRAIN_SOFT = 5;
const softTop = (L) => (L <= STRAIN_KNEE ? L : STRAIN_KNEE + STRAIN_SOFT * (1 - Math.exp(-(L - STRAIN_KNEE) / STRAIN_SOFT)));
export const strainScale = (T) => (T == null ? null : softTop((21 * Math.log(1 + T / STRAIN_K)) / Math.log(1 + STRAIN_TMAX / STRAIN_K)));
// Standard normal CDF (Abramowitz–Stegun 7.1.26)
export const phi = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2); return z >= 0 ? (1 + y) / 2 : (1 - y) / 2; };

// ---------- helpers ----------
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const ok = (x) => x != null && !Number.isNaN(x) && Number.isFinite(x);
export const mean = (a) => { const b = a.filter(ok); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : null; };
export const sd = (a) => { const b = a.filter(ok); if (b.length < 2) return null; const m = mean(b); return Math.sqrt(b.reduce((s, x) => s + (x - m) ** 2, 0) / (b.length - 1)); };
export const median = (a) => { const b = a.filter(ok).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const dayNum = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
export const dateOf = (n) => new Date(n * 864e5);
export const iso = (n) => dateOf(n).toISOString().slice(0, 10);
const lnv = (a) => a.filter((x) => ok(x) && x > 0).map(Math.log);

// circular stats on clock minutes (F-SLP-2)
export const circMean = (mins) => { const a = mins.filter(ok).map((m) => (m / 1440) * 2 * Math.PI); if (!a.length) return null; const s = mean(a.map(Math.sin)), c = mean(a.map(Math.cos)); const m = (Math.atan2(s, c) / (2 * Math.PI)) * 1440; return (m + 1440) % 1440; };
export const circSD = (mins) => { const a = mins.filter(ok).map((m) => (m / 1440) * 2 * Math.PI); if (a.length < 2) return null; const s = mean(a.map(Math.sin)), c = mean(a.map(Math.cos)); const R = Math.min(1, Math.hypot(s, c)); return (Math.sqrt(-2 * Math.log(R)) / (2 * Math.PI)) * 1440; };

// ---------- config ----------
export const DEFAULT_CONFIG = { birthYear: null, sex: "male", maxHR: null, vo2: null, bodyFat: null, loadTerm: false };
export const CATS = { strength: "Strength", padel: "Padel", run: "Run", ride: "Ride", walk: "Walk", other: "Other" };
const TYPE_MAP = { paddelball: "padel", padel: "padel", tennis: "padel", running: "run", treadmill_running: "run", trail_running: "run", strength_training: "strength", walking: "walk", hiking: "walk", cycling: "ride", indoor_cycling: "ride", road_biking: "ride" };
const SAMPLE_ZONES = { floors: [118, 143, 149, 166, 176], max: 193, rest: 48, method: "sample" };

// ---------- real Garmin data → model days ----------
export function fromGarmin(raw) {
  const days = [];
  const byDate = {};
  for (const x of raw.days) {
    const n = Math.round(Date.parse(x.date + "T00:00:00Z") / 864e5);
    const base = n * 864e5;
    const d = { n, date: x.date, dow: dateOf(n).getUTCDay(),
      onset: x.sStart != null ? (x.sStart - base) / 6e4 : null, wake: x.sEnd != null ? (x.sEnd - base) / 6e4 : null,
      total: x.sTotal ?? null, awake: x.sAwake ?? null, deep: x.sDeep ?? null, rem: x.sRem ?? null, light: x.sLight ?? null, nap: x.sNap || 0, bouts: [],
      garminScore: x.sScore ?? null, sleepNeedG: x.sNeed ?? null, hrv: x.hrv ?? null, hrvBaseLow: x.hrvBaseLow, hrvBaseUp: x.hrvBaseUp, hrvStatus: x.hrvStatus,
      rhr: x.rhr != null && x.rhr >= 30 && x.rhr <= 100 ? x.rhr : null, steps: x.steps ?? null, stepGoal: x.stepGoal ?? null, stress: x.stress ?? null,
      stressLowMin: x.stressLowMin, stressMedMin: x.stressMedMin, stressHighMin: x.stressHighMin, restMin: x.restMin,
      bbHigh: x.bbHigh ?? null, bbLow: x.bbLow ?? null, bbLatest: x.bbLatest ?? null, bbCharged: x.bbCharged ?? null, bbDrained: x.bbDrained ?? null,
      resp: x.sResp ?? x.resp ?? null, kcal: x.kcal, kcalActive: x.kcalActive, imMod: x.imMod, imVig: x.imVig, imGoal: x.imGoal, floors: x.floors, sedMin: x.sedMin ?? null, activeMin: x.activeMin ?? null, hiActiveMin: x.hiActiveMin ?? null,
      strain: x.strain ?? null, strainT: x.strainT ?? null, hrEnd: x.hrEnd ?? null, strainCurve: x.strainCurve || null, stressMax: x.stressMax, activityStressMin: x.activityStressMin,
      sQ: x.sQ || null, sAwakeCount: x.sAwakeCount, sRespLo: x.sRespLo, sRespHi: x.sRespHi, sStress: x.sStress, sHR: x.sHR, sFeedback: x.sFeedback, align: x.align || null,
      spo2: x.spo2 ?? null, hrv5mHigh: x.hrv5mHigh, bbPts: x.bbPts || [], bbEv: x.bbEv || [], checkin: null, acts: [] };
    d.mid = d.onset != null && d.wake != null ? (d.onset + d.wake) / 2 : null;
    days.push(d); byDate[d.date] = d;
  }
  for (const a of raw.acts) {
    const date = a.startLocal.slice(0, 10), d = byDate[date]; if (!d) continue;
    const [hh, mm] = a.startLocal.slice(11, 16).split(":").map(Number);
    d.acts.push({ id: a.id, n: d.n, date, name: a.name, cat: TYPE_MAP[a.type] || "other", type: a.type, start: hh * 60 + mm, dur: a.dur,
      zones: a.zones, avgHR: a.avgHR, maxHR: a.maxHR, gLoad: a.gLoad, aeTE: a.aeTE, anTE: a.anTE, teLabel: a.teLabel,
      dist: a.dist && a.dist > 0.3 ? a.dist : null, speed: a.dist && a.dist > 0.3 ? a.speed : null, kcal: a.kcal, bbImpact: a.bbImpact, pr: a.pr, rpe: null, sx: a.sx || null, sets: a.sets || null });
  }
  raw.weight = (raw.weight || []).map((q) => ({ ...q, bf: q.bf > 0 ? q.bf : null }));
  const w = raw.weight.filter((q) => q.bf != null).pop();
  return { days, zones: raw.zones || SAMPLE_ZONES, age: raw.fitage?.age ?? null, bodyFat: w ? w.bf : null, bodyFatDate: w ? w.date : null,
    weight: raw.weight || [], vo2: raw.vo2 || null, vo2Hist: raw.vo2Hist || [], fitage: raw.fitage, fitageHist: raw.fitageHist || [], sleepNeed: raw.sleepNeed, inputs: { checkin: {}, rpe: {}, sets: {}, routine: {}, exercise: {}, tm: {}, rmtest: {}, bedplan: {}, journal: {}, mode: {}, jconf: {}, plan: {}, ...(raw.inputs || {}) }, sync: raw.sync, source: "garmin", generated: raw.generated };
}

// ---------- synthetic sample data (used when no view token) ----------
function genHR(r, cat, durMin) {
  const n = Math.round((durMin * 60) / 5), hr = []; let drift = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, warm = Math.min(1, i / 60); let target;
    if (cat === "run") { drift += 0.004; target = 128 + 24 * warm + drift + (t > 0.8 ? 20 : 0) + gauss(r) * 2; }
    else if (cat === "padel") { const burst = Math.sin(i / 7) > 0.6 || r() < 0.03; target = 112 + 18 * warm + (burst ? 42 : 0) + gauss(r) * 4; }
    else if (cat === "strength") { const inSet = i % 36 < 8; target = 84 + 8 * warm + (inSet ? 24 : 4) + gauss(r) * 5; }
    else target = 92 + 10 * warm + gauss(r) * 3;
    const prev = hr.length ? hr[hr.length - 1] : 70; hr.push(Math.round(prev + (target - prev) * 0.25));
  }
  return hr;
}
export function sampleData(todayN, nDays = 365) {
  const start = todayN - nDays + 1, days = [], Z = SAMPLE_ZONES;
  for (let n = start; n <= todayN; n++) {
    const r = mulberry(n * 7919 + 17), i = n - start, recent = todayN - n, dow = dateOf(n).getUTCDay(), weekend = dow === 0 || dow === 6;
    const fit = i / nDays, dip = recent <= 4 ? 4 - recent * 0.5 : 0;
    const onset = -55 + (weekend ? 35 : 0) + gauss(r) * 25 - fit * 10, wake = 410 + (weekend ? 55 : 0) + gauss(r) * 15;
    const awake = 20 + r() * 25, total = wake - onset - awake, deep = total * (0.16 + r() * 0.05), rem = total * (0.21 + r() * 0.05);
    const steps = Math.max(1500, Math.round(8400 + (weekend ? 1800 : 0) + gauss(r) * 2600 - (recent < 30 ? 500 : 0)));
    const bbHigh = Math.round(clamp(80 + gauss(r) * 9 - dip * 5, 20, 100));
    const d = { n, date: iso(n), dow, onset, wake, bouts: [], total, awake, deep, rem, light: total - deep - rem, nap: 0,
      hrv: Math.exp(Math.log(54 + fit * 6) + gauss(r) * 0.11 - dip * 0.035), rhr: Math.round(50 - fit * 2.5 + gauss(r) * 1.6 + dip * 0.9),
      steps, stepGoal: 8500, stress: Math.round(clamp(30 + gauss(r) * 7 + dip * 2, 8, 80)), bbHigh, bbLow: Math.round(clamp(bbHigh - 50 - r() * 20, 5, 60)), bbLatest: null,
      resp: 14.5 + gauss(r) * 0.6, garminScore: Math.round(clamp(70 + (total - 420) / 4 + gauss(r) * 6, 30, 98)), checkin: null, acts: [] };
    d.mid = (onset + wake) / 2; d.sQ = { duration: total > 420 ? "EXCELLENT" : "FAIR", stress: "GOOD", awake: "GOOD", restless: "GOOD" }; d.sHR = d.rhr + 4; d.sStress = 15; d.sRespLo = 9; d.sRespHi = 18; d.sAwakeCount = 1;
    const T0 = n * 1440; d.bbPts = [[T0 * 6e4, d.bbLow + 4], [(T0 + wake) * 6e4, bbHigh], [(T0 + 780) * 6e4, Math.round((bbHigh + d.bbLow) / 2 + 8)], [(T0 + 1140) * 6e4, d.bbLow + 12], [(T0 + 1300) * 6e4, d.bbLow]];
    d.bbEv = [{ type: "SLEEP", start: iso(n - 1) + "T" + new Date(((onset + 1440) % 1440) * 6e4).toISOString().slice(11, 19), offMin: 0, dur: wake - onset, impact: bbHigh - d.bbLow - 4, fb: "NONE" }, ...(r() < 0.4 ? [{ type: "STRESS", start: d.date + "T14:10:00", offMin: 0, dur: 35, impact: -6, fb: "NONE" }] : [])];
    d.stressHighMin = Math.round(clamp(30 + gauss(r) * 15, 0, 200)); /* v18.3 sitting: derived from steps, no extra random draws (keeps the rest of the sample data unchanged) */ d.activeMin = Math.round(steps / 75); d.hiActiveMin = Math.round(Math.max(0, steps - 6000) / 120); d.sedMin = Math.round(clamp(1440 - 450 - d.activeMin - d.hiActiveMin - (steps % 97), 500, 1000)); d.stressMedMin = Math.round(clamp(110 + gauss(r) * 30, 0, 400)); d.stressLowMin = Math.round(clamp(260 + gauss(r) * 50, 0, 600)); d.restMin = Math.round(clamp(500 + gauss(r) * 40, 300, 700));
    if (recent > 0 && r() > 0.5) { const c = (b) => Math.round(clamp(b + gauss(r) * 0.7 - (recent <= 3 ? 0.8 : 0), 1, 5)); d.checkin = { energy: c(3.6), soreness: c(3.4) }; }
    const plan = { 1: ["strength"], 2: ["padel"], 3: ["strength"], 4: ["run"], 5: ["padel"], 6: ["padel", "walk"], 0: ["run"] }[dow];
    plan.forEach((cat, k) => {
      if (r() < 0.15) return;
      const dur = Math.max(15, { strength: 40 + gauss(r) * 8, padel: 85 + gauss(r) * 12, run: 30 + gauss(r) * 8 + fit * 8, walk: 45 + r() * 30 }[cat]);
      const hr = genHR(mulberry(n * 31 + k), cat, dur), zones = [0, 0, 0, 0, 0];
      for (const h of hr) { for (let z = 4; z >= 0; z--) if (h >= Z.floors[z]) { zones[z] += 5; break; } }
      const speed = cat === "run" ? 2.7 + fit * 0.35 + gauss(r) * 0.12 : cat === "walk" ? 1.4 : null;
      d.acts.push({ id: `s${n}-${k}`, n, date: d.date, cat, start: { padel: 1140, run: 450, walk: 900, strength: 1095 }[cat], dur, zones, hr,
        avgHR: mean(hr), maxHR: Math.max(...hr), gLoad: null, dist: speed ? (speed * dur * 60) / 1000 : null, speed, kcal: Math.round(dur * 8), rpe: null });
    });
    days.push(d);
  }
  for (const d of days) { const T = Math.max(5, d.acts.reduce((s, a) => s + (a.dur * (a.cat === "walk" ? 0.45 : 1.0)), 0) + 38 + (mulberry(d.n)() - 0.5) * 40); d.strainT = T; d.strain = Math.round(strainScale(T) * 10) / 10;
    d.strainCurve = Array.from({ length: 24 }, (_, h) => Math.round(T * Math.min(1, Math.max(0, (h + 1) / 24) ** 1.2))); d.sleepNeedG = 450; }
  const weight = []; for (let k = 0; k < 14; k++) weight.push({ date: iso(todayN - 330 + k * 24), kg: 96 - k * 0.35 + Math.sin(k) * 0.6, bf: 24 - k * 0.15, muscleKg: 40 + k * 0.05 });
  return { days, zones: Z, age: 37, bodyFat: 22, bodyFatDate: weight[13].date, weight, fitage: { age: 37, fitnessAge: 35.2, achievable: 31, comps: { rhr: { value: 48 }, vigorousDaysAvg: { value: 1.5, target: 3 }, vigorousMinutesAvg: { value: 40, target: 75 }, bodyFat: { value: 22, target: 18 } } },
    fitageHist: [], vo2Hist: Array.from({ length: 30 }, (_, k) => ({ date: iso(todayN - 350 + k * 12), v: Math.round((44.5 + k * 0.08 + Math.sin(k / 3) * 0.6) * 10) / 10 })), sleepNeed: null, inputs: { checkin: {}, rpe: {}, ...sampleLift(days.flatMap((d) => d.acts).filter((a) => a.cat === "strength").map((a) => a.id)) }, source: "sample", generated: new Date().toISOString() };
}
// Sample intraday for the day view (HR every 2 min shaped by sleep and sessions)
export function sampleIntraday(d) {
  const r = mulberry(d.n * 977), hr = [];
  for (let m = 0; m < 1440; m += 2) {
    const asleep = (d.onset != null && m >= d.onset + 1440) || (d.wake != null && m < d.wake);
    let b = asleep ? d.rhr + 3 + gauss(r) * 2 : d.rhr + 22 + gauss(r) * 6 + (m > 720 && m < 840 ? 8 : 0);
    for (const a of d.acts) if (m >= a.start && m < a.start + a.dur) b = a.avgHR + gauss(r) * 10;
    hr.push([m, Math.round(b)]);
  }
  return { hr, rest: d.rhr, max: 193, strainCurve: d.strainCurve, strain: d.strain, strainT: d.strainT };
}

// Sample activity stream (same shape as /api/act): HR every 5 s, and a loop route for runs and walks
export function sampleStream(a) {
  const hr = a.hr || [], t = hr.map((_, i) => i * 5), poly = [];
  if (a.cat === "run" || a.cat === "walk") { const r = mulberry(a.n); for (let k = 0; k <= 80; k++) { const th = (k / 80) * 2 * Math.PI; poly.push([54.716 + 0.006 * Math.sin(th) + (r() - 0.5) * 0.0004, -6.223 + 0.011 * Math.sin(th) * Math.cos(th) + 0.006 * (1 - Math.cos(th)) + (r() - 0.5) * 0.0006]); } }
  return { t, hr, speed: hr.map(() => a.speed), poly };
}

// ---------- load (F-LOAD-*) ----------
export const STRENGTH_K = 0.25; // TRIMP units per sRPE unit, heuristic (F-LOAD-3)
// Session load and workout strain (F-LOAD-2, F-STRAIN-3). With the session's own HR recording (a.sx, worked out by the
// sync): load = Banister TRIMP over every second above resting, strain units sT = the same weighting on HR at or above
// 20% of reserve. Without one (older sessions, sample data): estimated from Garmin's time in each zone, with time below
// zone 1 counted at min(avgHR, zone-1 floor) — the round-11 quirk the recording fixes.
export function actMetrics(a, rest, Z) {
  const f = Z.floors, mx = Z.max, mids = [(f[0] + f[1]) / 2, (f[1] + f[2]) / 2, (f[2] + f[3]) / 2, (f[3] + f[4]) / 2, (f[4] + mx) / 2];
  const xr = (hr) => clamp((hr - rest) / (mx - rest), 0, 1), bw = (x) => x * 0.64 * Math.exp(1.92 * x);
  const tr = (hr, sec, th = 0) => { const x = xr(hr); if (!(x >= th && x > 0)) return 0; if (th <= 0) return (sec / 60) * bw(x); return (sec / 60) * x * 0.64 * Math.exp(STRAIN_B * x) * Math.min(1, (x - th) / STRAIN_RAMP); }; // strain uses STRAIN_B, load keeps 1.92
  const zsum = a.zones.reduce((s, z) => s + z, 0), below = Math.max(0, a.dur * 60 - zsum), belowHR = a.avgHR ? Math.min(a.avgHR, f[0] - 1) : null;
  const zTrimp = a.zones.reduce((s, z, k) => s + tr(mids[k], z), 0) + (belowHR ? tr(belowHR, below) : 0);
  const zST = a.zones.reduce((s, z, k) => s + tr(mids[k], z, STRAIN_TH), 0) + (belowHR ? tr(belowHR, below, STRAIN_TH) : 0);
  const fromRec = !!(a.sx && a.sx.trimp != null);
  const trimp = fromRec ? a.sx.trimp : zTrimp, sT = fromRec ? a.sx.sT : zST;
  const zoneShare = zsum / (a.dur * 60 || 1);
  const hrWeak = a.cat === "strength" || (a.cat === "other" && a.dur >= 15 && zoneShare < 0.05);
  return { trimp, sT, wStrain: strainScale(sT), fromRec, top: fromRec ? a.sx.top : null, zoneShare, hrWeak, z13: (a.zones[0] + a.zones[1] + a.zones[2]) / 60, z45: (a.zones[3] + a.zones[4]) / 60 };
}

// Illness / travel periods (input kind "mode", v11.0): { kind: "ill" | "travel", from, to | null, cancelled? }
export function modePeriods(inp = {}) { return Object.values(inp || {}).filter((p) => p && !p.cancelled && /^\d{4}-\d\d-\d\d$/.test(p.from) && (p.kind === "ill" || p.kind === "travel")); }
export function modeOn(periods, date) { const p = periods.find((q) => q.from <= date && (!q.to || date <= q.to)); return p ? p.kind : null; }

export function buildModel(src, cfg, overrides) {
  const days = src.days, Z = { ...src.zones, max: cfg.maxHR || src.zones.max };
  const thisYear = new Date().getFullYear();
  const age = cfg.birthYear ? thisYear - cfg.birthYear : src.age ?? 37;
  const conf = { ...cfg, age, sex: cfg.sex || "male", bodyFat: cfg.bodyFat ?? src.bodyFat, vo2: src.vo2?.value || cfg.vo2 || null, vo2Src: src.vo2?.value ? "garmin" : cfg.vo2 ? "manual" : null, vo2Date: src.vo2?.value ? src.vo2.date : null, maxHR: Z.max };
  for (const d of days) {
    const srvIn = src.inputs || { checkin: {}, rpe: {} };
    const ci = srvIn.checkin[d.date] || overrides.checkin[d.date]; if (ci) d.checkin = { ...ci, mine: true };
    for (const a of d.acts) { const v = srvIn.rpe[a.id] ?? overrides.rpe[a.id]; if (v != null) { a.rpe = v; a.rpeUser = true; } }
  }
  const byDate = Object.fromEntries(days.map((d) => [d.date, d]));
  // v11.0: illness/travel days (Settings → Illness / travel) are marked and left out of every "your normal" window below
  const MODES = modePeriods(src.inputs?.mode); for (const d of days) d.away = modeOn(MODES, d.date);
  const prior = (i, n = 60) => days.slice(Math.max(0, i - n), i).filter((x) => !x.away);
  days.forEach((d, i) => { const w = prior(i).map((x) => x.rhr); d.rhrBase = w.filter(ok).length >= 14 ? mean(w) : d.rhr ?? Z.rest; });
  const acts = [];
  for (const d of days) for (const a of d.acts) {
    Object.assign(a, actMetrics(a, d.rhrBase || Z.rest, Z));
    a.srpe = a.rpe != null ? a.rpe * a.dur : null;
    a.load = a.hrWeak && a.srpe != null ? Math.max(a.trimp, a.srpe * STRENGTH_K) : a.trimp; // F-LOAD-3
    a.loadFromRpe = a.hrWeak && a.srpe != null && a.srpe * STRENGTH_K > a.trimp;
    a.needsRpe = a.hrWeak && a.rpe == null;
    a.hT = a.sT; a.mT = 0; a.wStrainHr = a.wStrain; // heart-rate part; the muscle part is added below (F-STRAIN-4)
    acts.push(a);
  }
  // Muscle part (F-STRAIN-4, round 17): logged sets → hard-set equivalents → the same Banister units as heart rate.
  const LIn = liftInputs(src.inputs), EX = exList(LIn), dateOf = Object.fromEntries(acts.map((a) => [a.id, a.date])), aDate = (id) => dateOf[id] || null;
  const MX = days.length ? maxes(LIn, aDate, days[days.length - 1].date) : {};
  const logged = Object.entries(LIn.sets || {}).map(([id, log]) => ({ id, d: aDate(id), log, S: sessionLift(log, EX, MX) })).filter((x) => x.d && x.S);
  for (const a of acts) {
    const log = LIn.sets?.[a.id]; if (!log?.items?.length) continue;
    const from = iso(a.n - 180), hist = logged.filter((x) => x.id !== a.id && x.d >= from && x.d < a.date).map((x) => x.S);
    const LS = liftStrain(log, EX, MX, hist); if (!LS) continue;
    a.lift = LS; a.mT = LS.units; a.sT = a.hT + a.mT; a.wStrain = strainScale(a.sT);
  }
  // Round 8 fix (F-STRAIN-2): Garmin uploads an activity straight after it's saved, but the all-day HR it's built from can
  // arrive an hour or more later. Any part of a session after the last all-day HR sample is added to day strain from the
  // session's own strain units (same weighting and threshold, so the units match), until the HR catches up and replaces it.
  for (const d of days) {
    if (d.hrEnd == null || !d.acts.length) continue;
    let extra = 0, endMax = 0;
    for (const a of d.acts) { const end = a.start + a.dur, un = Math.min(a.dur, end - Math.max(a.start, d.hrEnd)); if (un > 1 && a.dur > 0) { extra += a.hT * (un / a.dur); endMax = Math.max(endMax, end); } }
    if (extra <= 0) continue;
    d.strainT = (d.strainT || 0) + extra; d.strain = Math.round(strainScale(d.strainT) * 10) / 10; d.strainEst = { extra, upTo: endMax };
    if (d.strainCurve) d.strainCurve = d.strainCurve.map((t, h) => (h >= Math.floor(Math.min(1439, endMax) / 60) ? t + extra : t));
  }
  // Logged sets add their muscle units to the day at the session's end (F-STRAIN-4). d.strainHr keeps the HR-only figure.
  for (const d of days) {
    const mT = d.acts.reduce((t, a) => t + (a.mT || 0), 0); d.strainM = mT; d.strainHr = d.strain; d.strainHrT = d.strainT;
    if (!(mT > 0) || d.strainT == null) continue;
    d.strainT += mT; d.strain = Math.round(strainScale(d.strainT) * 10) / 10;
    if (d.strainCurve) for (const a of d.acts) if (a.mT > 0) { const h0 = Math.floor(Math.min(1439, a.start + a.dur) / 60); d.strainCurve = d.strainCurve.map((t, h) => (h >= h0 ? t + a.mT : t)); }
  }
  // What each session added to the day (F-STRAIN-3): day strain minus the day without the session's strain units.
  for (const d of days) for (const a of d.acts) { if (d.strainT == null) { a.added = null; continue; } const without = Math.max(0, d.strainT - Math.min(a.sT, d.strainT)); a.added = Math.round((strainScale(d.strainT) - strainScale(without)) * 10) / 10; }
  // daily load + EWMA acute/chronic (F-LOAD-4)
  const la = 2 / 8, lc = 2 / 29; let A = 0, C = 0;
  days.forEach((d) => {
    d.load = d.acts.reduce((s, a) => s + a.load, 0);
    A = la * d.load + (1 - la) * A; C = lc * d.load + (1 - lc) * C;
    d.acute = A; d.chronic = C; d.ratio = C > 1 ? A / C : null;
    d.z45 = d.acts.reduce((s, a) => s + a.z45, 0); d.z13 = d.acts.reduce((s, a) => s + a.z13, 0);
    d.strengthMin = d.acts.filter((a) => a.cat === "strength").reduce((s, a) => s + a.dur, 0);
  });
  // readiness (F-RDY-*)
  const CI_KEYS = ["energy", "soreness", "motivation", "stress", "wellbeing"];
  days.forEach((d, i) => {
    const pr = prior(i), wk = days.slice(Math.max(0, i - 6), i + 1);
    const lnP = lnv(pr.map((x) => x.hrv)), lnW = lnv(wk.map((x) => x.hrv));
    d.hrvZ = lnP.length >= 28 && lnW.length >= 3 ? (mean(lnW) - mean(lnP)) / sd(lnP) : null;
    d.hrv7 = lnW.length ? Math.exp(mean(lnW)) : null;
    d.hrvBand = lnP.length >= 28 ? [Math.exp(mean(lnP) - 0.5 * sd(lnP)), Math.exp(mean(lnP) + 0.5 * sd(lnP))] : null;
    d.hrvCV = sd(wk.map((x) => x.hrv)) != null ? sd(wk.map((x) => x.hrv)) / mean(wk.map((x) => x.hrv)) : null;
    const rp = pr.map((x) => x.rhr).filter(ok);
    d.rhr7 = mean(wk.map((x) => x.rhr));
    d.rhrZ = rp.length >= 28 && d.rhr7 != null ? (d.rhr7 - mean(rp)) / (sd(rp) || 1) : null;
    d.rhrDailyZ = rp.length >= 28 && d.rhr != null ? (d.rhr - mean(rp)) / (sd(rp) || 1) : null;
    d.rhrBand = rp.length >= 28 ? [mean(rp) - 0.5 * sd(rp), mean(rp) + 0.5 * sd(rp)] : null;
  });
  days.forEach((d, i) => {
    const hrvS = d.hrvZ == null ? "none" : d.hrvZ < -1 ? "red" : d.hrvZ < -0.5 ? "amber" : d.hrvZ > 1 ? "high" : "green";
    const rhrS = d.rhrZ == null ? "none" : d.rhrZ > 1 ? "red" : d.rhrZ > 0.5 ? "amber" : "green";
    let ciS = "none", ciFlags = [], ciZ = null;
    if (d.checkin) {
      const hist = days.slice(Math.max(0, i - 28), i).filter((x) => x.checkin), zs = [];
      for (const k of CI_KEYS) {
        const v = d.checkin[k]; if (v == null) continue;
        const h = hist.map((x) => x.checkin[k]).filter(ok), m = mean(h), s = sd(h);
        if (v <= 2 || (s && v < m - s)) ciFlags.push(k);
        if (s) zs.push((v - m) / s);
      }
      ciS = ciFlags.length >= 2 ? "red" : ciFlags.length === 1 ? "amber" : "green"; ciZ = mean(zs);
    }
    const core = [hrvS, rhrS, ciS], reds = core.filter((s) => s === "red").length, ambers = core.filter((s) => s === "amber").length;
    d.ready = { hrv: hrvS, rhr: rhrS, checkin: ciS, ciFlags, status: d.hrvZ == null && d.rhrZ == null ? "insufficient" : reds || ambers >= 2 ? "red" : ambers === 1 ? "amber" : "green" };
    d.ready.glance = mean([d.hrvZ, d.rhrZ != null ? -d.rhrZ : null, ciZ]);
    // v3 number (F-RDY-5): last night's HRV and resting HR against your 60-day baseline, plus sleep against need.
    const pr = prior(i), lnP2 = lnv(pr.map((x) => x.hrv)), rp2 = pr.map((x) => x.rhr).filter(ok);
    const zH = lnP2.length >= 28 && ok(d.hrv) && d.hrv > 0 ? clamp((Math.log(d.hrv) - mean(lnP2)) / (sd(lnP2) || 1), -3, 3) : null;
    // v8.6 (option 1): resting HR step is at least 3 bpm (Garmin reports whole beats); a below-normal RHR earns only 30%,
    // because it rarely drops and can't be pushed down short term, while a high one counts in full.
    const zR0 = rp2.length >= 28 && ok(d.rhr) ? clamp(-(d.rhr - mean(rp2)) / Math.max(sd(rp2) || 0, 3), -3, 3) : null, zR = zR0 != null && zR0 > 0 ? zR0 * 0.3 : zR0;
    // sleep: a step every 2 h short of Garmin's need; 75% of Garmin's awake time beyond 30 min counts as sleep (restless
    // but asleep time is where Garmin and WHOOP disagree most)
    const need = d.sleepNeedG || 450, credit = 0.75 * Math.max(0, (d.awake || 0) - 30), slept = ok(d.total) ? d.total + credit : null;
    const zS = slept != null ? clamp((slept - need) / 120, -2, 1) : null;
    d.ready.parts = { hrv: zH, rhr: zR, sleep: zS, need, credit, slept };
    d.ready.comb = combine(zH, zR, zS);
    d.ready.score = null; // set below once the spread of the combined signal is known
  });
  // v8.6 fixed scale (option 1): centred on his typical morning (combined ≈ −0.5), one step = 1 combined SD-unit, normal CDF × 100.
  // Replaces v3's ranking against the last 90 days, which put ~40% of mornings in red by construction.
  days.forEach((d, i) => {
    const c = d.ready.comb; if (c == null) return;
    const c0 = -READY_SC.centre, sc = (v) => Math.round(clamp(phi((v - c0) / READY_SC.step) * 100, 1, 99));
    d.ready.sd = READY_SC.step; d.ready.mu = c0; d.ready.score = sc(c);
    const P = d.ready.parts; d.ready.contrib = {};
    for (const k of ["hrv", "rhr", "sleep"]) if (P[k] != null) { const o = { ...P, [k]: 0 }, cz = combine(o.hrv, o.rhr, o.sleep); d.ready.contrib[k] = d.ready.score - sc(cz); /* vs that signal sitting exactly at your normal */ }
  });
  // SRI over 7 nights from main sleep windows (F-SLP-3)
  days.forEach((d, i) => { d.sri = sriAt(days, i); });
  days.forEach((d, i) => {
    const w7 = days.slice(Math.max(0, i - 6), i + 1), w28 = days.slice(Math.max(0, i - 27), i + 1);
    const on = (w) => w.map((x) => (x.onset == null ? null : (x.onset + 1440) % 1440)), wk = (w) => w.map((x) => x.wake);
    d.sleep7 = mean(w7.map((x) => x.total)); d.onsetSD7 = circSD(on(w7)); d.wakeSD7 = circSD(wk(w7)); d.onsetSD28 = circSD(on(w28)); d.wakeSD28 = circSD(wk(w28));
  });
  // Health monitor (F-HM-1, round 8): overnight signals, each against your own last 60 nights. A signal is out of range
  // when it sits beyond 2 SD of your normal (with a floor, because breathing rate comes in whole numbers). "Off" counts
  // only the illness direction (HRV down; resting HR, sleeping HR, breathing and sleep stress up; SpO₂ down).
  // Overall: 0 off = in range, 1–2 = watch, 3+ = possible illness or a heavy night (HRV, sleeping HR and sleep stress move
  // together after alcohol or a late hard session, so 2 is too eager: on his data 2+ fired 16 times in 8 months). It absorbs the old illness flag
  // (resting HR above +2 SD two mornings running), which still counts as "possible illness" on its own.
  days.forEach((d, i) => {
    const pr = prior(i), out = [];
    for (const S of HM_SIGNALS) {
      const tf = S.log ? (v) => Math.log(v) : (v) => v, back = S.log ? Math.exp : (v) => v;
      const hist = pr.map((x) => x[S.k]).filter((v) => ok(v) && (!S.log || v > 0)).map(tf), v = d[S.k];
      if (hist.length < 14) { out.push({ k: S.k, v: ok(v) ? v : null, state: "none" }); continue; }
      const m = mean(hist), half = Math.max(2 * (sd(hist) || 0), S.floor), lo = back(m - half), hi = back(m + half), base = back(m);
      const state = !ok(v) || (S.log && v <= 0) ? "none" : v < lo ? "low" : v > hi ? "high" : "in";
      out.push({ k: S.k, v: ok(v) ? v : null, base, lo, hi, state, off: state === S.bad, z: ok(v) && v > 0 ? (tf(v) - m) / (sd(hist) || 1) : null });
    }
    const off = out.filter((q) => q.off).length, counted = out.filter((q) => q.state !== "none").length;
    const rhrTwo = d.rhrDailyZ != null && days[i - 1]?.rhrDailyZ != null && d.rhrDailyZ > 2 && days[i - 1].rhrDailyZ > 2;
    const level = counted < 3 ? "none" : off >= 3 || rhrTwo ? "red" : off >= 1 ? "amber" : "green";
    d.health = { signals: out, off, counted, rhrTwo, level };
    d.illness = level === "red";
  });
  // outlier and drift flags (F-FLAG-1)
  const FK = { hrv: "HRV", rhr: "Resting HR", total: "Total sleep", onset: "Sleep onset", resp: "Respiration" };
  days.forEach((d, i) => {
    d.flags = []; const pr = prior(i);
    for (const [k, label] of Object.entries(FK)) {
      const pv = pr.map((x) => x[k]).filter(ok); if (pv.length < 28 || !ok(d[k])) continue;
      const z = (d[k] - mean(pv)) / (sd(pv) || 1); d["z_" + k] = z;
      if (Math.abs(z) >= 2) d.flags.push({ kind: "outlier", label, z });
    }
    if (d.illness) d.flags.push({ kind: "illness", label: d.health.rhrTwo ? "Possible illness: resting HR above +2 SD two nights running" : `Possible illness: ${d.health.off} health-monitor signals outside your normal` });
  });
  days.forEach((d, i) => { for (const [k, label] of Object.entries(FK)) { const zs = [i - 2, i - 1, i].map((j) => days[j] && days[j]["z_" + k]);
    if (zs.every((z) => ok(z) && z >= 1) || zs.every((z) => ok(z) && z <= -1)) d.flags.push({ kind: "drift", label, z: zs[2] }); } });
  // Daily strain target (F-TGT-1, Heuristic, v8.9 / r31): the target is a NUMBER that moves smoothly with this morning's
  // readiness score (tgtPoint), with a ±1 window to aim for. Recover / Maintain / Build are only labels: the readiness word
  // (Poor < 34 / Moderate 34–66 / Good 67+) picks the label, and the point always sits inside that label's pinned range
  // (TARGET_BANDS, pinned in r29). r31 dropped the load-ratio guard-rail (readiness already sees HRV, resting HR and sleep;
  // the ratio stays on screen) and the unused 90-day percentiles. The possible-illness flag still holds the target at Recover.
  // Today's training never moves today's target.
  days.forEach((d, i) => {
    const s = d.ready.score, st0 = d.ready.status, base = s != null ? (s >= 67 ? 2 : s >= 34 ? 1 : 0) : st0 === "red" ? 0 : st0 === "green" ? 2 : 1;
    const sEff = s != null ? s : [17, 50, 83][base], illness = !!d.illness, step = illness ? 0 : base;
    const point = Math.round((illness ? Math.min(tgtPoint(sEff), TGT_ILL) : tgtPoint(sEff)) * 10) / 10;
    const lo = Math.round(Math.max(0, point - TGT_WIN) * 10) / 10, hi = Math.round(Math.min(21, point + TGT_WIN) * 10) / 10;
    const v = d.strain, state = !ok(v) ? null : v < lo ? "below" : v <= hi ? "in" : "over";
    d.target = { ...TARGET_BANDS[step], point, lo, hi, range: [TARGET_BANDS[step].lo, TARGET_BANDS[step].hi], step, base, illness, score: s, ratioY: i > 0 ? days[i - 1].ratio : null, bands: TARGET_BANDS.map((b) => ({ ...b })), state: d.away ? null : state, paused: d.away || null };
  });
  return { days, byDate, acts, today: days[days.length - 1], cfg: conf, Z, src };
}

// Health monitor signals (F-HM-1). k = day field, bad = the illness direction, floor = minimum half-width of "your normal".
// SpO₂ only appears if Garmin returns it (sleep Pulse Ox on); skin temperature isn't in the Personal API.
export const HM_SIGNALS = [
  { k: "hrv", name: "HRV", unit: "ms", bad: "low", log: true, floor: 0.12, d: 0 },
  { k: "rhr", name: "Resting HR", unit: "bpm", bad: "high", floor: 3, d: 0 },
  { k: "sHR", name: "Sleeping HR", unit: "bpm", bad: "high", floor: 3, d: 0 },
  { k: "resp", name: "Breathing rate", unit: "br/min", bad: "high", floor: 1, d: 1 },
  { k: "sStress", name: "Sleep stress", unit: "", bad: "high", floor: 6, d: 0 },
  { k: "spo2", name: "Blood oxygen", unit: "%", bad: "low", floor: 2, d: 0 },
];

// weights for the v3 readiness number; missing signals drop out and the rest are re-weighted
const RW = { hrv: 0.45, rhr: 0.3, sleep: 0.25 };
function combine(h, r, sl) { let w = 0, v = 0; for (const [k, z] of [["hrv", h], ["rhr", r], ["sleep", sl]]) if (z != null) { w += RW[k]; v += RW[k] * z; } return w ? v / w : null; }
export const READY_W = RW;
// strain target ranges, pinned 18 Nov 2026 (r29): Steven's rule is that the ranges never change, only the strain number does
export const TARGET_BANDS = [{ k: "recover", name: "Recover", lo: 4.5, hi: 7.5 }, { k: "maintain", name: "Maintain", lo: 7.5, hi: 13 }, { k: "build", name: "Build", lo: 12, hi: 15 }];
// v8.9 (r31): target point from the readiness score, straight-line inside each label's range so it never leaves it:
// Poor 1–33 → 4.5–7.5 · Moderate 34–66 → 7.5–13 · Good 67–99 → 13–15. TGT_WIN = the ±window; TGT_ILL = most an illness day asks.
export const TGT_WIN = 1, TGT_ILL = 6;
export const tgtPoint = (s) => { const c = Math.max(1, Math.min(99, s)); return c < 34 ? 4.5 + (3 * (c - 1)) / 32 : c < 67 ? 7.5 + (5.5 * (c - 34)) / 32 : 13 + (2 * (c - 67)) / 32; };
// fixed readiness scale: score = 100·Φ((c + centre) / step)
export const READY_SC = { centre: 0.5, step: 1 };

// ---------- bedtime planner (F-SLP-4) ----------
// Sleep debt (F-SLP-5, v7.2): a recency-weighted sum of the last 7 nights' shortfall. A night's shortfall counts in full
// the next morning and halves every 2 nights (1, .71, .5, .35, .25, .18, .13), so it has mostly faded after ~4 nights
// (Kitamura 2016: about 4 nights of extra sleep to repay 1 h of debt) but a run of short nights still stacks
// (Van Dongen 2003: deficits accumulate). A steady 1 h a night short settles at about 3 h instead of growing forever.
export const DEBT_W = Array.from({ length: 7 }, (_, k) => 0.5 ** (k / 2));
export function debtAt(days, i, B) {
  let s = 0, any = false;
  for (let k = 0; k < DEBT_W.length && i - k >= 0; k++) { const d = days[i - k]; if (d.total != null) { any = true; s += DEBT_W[k] * Math.max(0, B - d.total); } }
  return any ? s : null;
}
// ---------- bedtime planner B, "anchor + nudge" (F-SLP-4 v2, v3 round 2, v11.0) ----------
// A steady ANCHOR bedtime: your usual wake time minus your baseline need (÷ sleep efficiency), recalculated each Sunday
// and moved at most 15 min a week towards that week's value. TONIGHT = anchor − a small NUDGE for sleep debt (a quarter of
// the weighted debt) and a big day (strain ≥ 14 today, +10 min), capped at 30 min, less any nap, and shrunk when your
// regularity (SRI) is low. Tonight never moves more than 15 min from last night's suggestion. Illness/travel days are left
// out of the anchor, and travel days get no nudge. The whole series is replayed from 12 weeks back on every call, so the
// app and the Worker (src/push.js, for the bedtime push) get the same answer from the same stored nights, with no state.
// days: [{ n, date, dow, onset, wake, total, awake, nap, strain, away }] oldest first; the last is tonight's date.
export const PLAN_B = { weekStep: 15, nightStep: 15, nudgeCap: 30, debtShare: 0.25, bigStrain: 14, bigMin: 10, sriLo: 60, sriHi: 80, sriMinW: 0.25, replayDays: 84 };
export function sriAt(days, i) {
  if (i < 8) return null;
  const span = days.slice(i - 7, i + 1); if (span.filter((s) => s.onset != null).length < 6) return null;
  const base = days[i - 8].n * 1440 + 720, len = 8 * 1440, g = new Uint8Array(len);
  for (let j = i - 8; j <= i; j++) { const s = days[j]; if (!s || s.onset == null || s.wake == null) continue;
    const m0 = s.n * 1440; for (let t = Math.max(0, Math.floor(m0 + s.onset - base)); t < Math.min(len, Math.ceil(m0 + s.wake - base)); t++) g[t] = 1; }
  let same = 0, tot = 0; for (let t = 1440; t < len; t++) { tot++; if (g[t] === g[t - 1440]) same++; }
  return -100 + 200 * (same / tot);
}
// SRI for every day from i0 to i1 in one pass (same result as sriAt, O(days) instead of O(days × 8 × 1440)): one sleep/wake
// grid from noon of day i0−8, a running "same state as 24 h earlier" sum, and each day's 7-day window read off it.
export function sriSeries(days, i0, i1) {
  const out = {}, s0 = Math.max(0, i0 - 8); if (i1 < 8) return out;
  const base = days[s0].n * 1440 + 720, len = (days[i1].n - days[s0].n) * 1440 + 1, g = new Uint8Array(len), cum = new Int32Array(len + 1);
  for (let j = s0; j <= i1; j++) { const s = days[j]; if (!s || s.onset == null || s.wake == null) continue;
    const m0 = s.n * 1440; for (let t = Math.max(0, Math.floor(m0 + s.onset - base)); t < Math.min(len, Math.ceil(m0 + s.wake - base)); t++) g[t] = 1; }
  for (let t = 0; t < len; t++) cum[t + 1] = cum[t] + (t >= 1440 && g[t] === g[t - 1440] ? 1 : 0);
  for (let i = Math.max(8, i0); i <= i1; i++) {
    const span = days.slice(i - 7, i + 1); if (span.filter((q) => q.onset != null).length < 6) { out[i] = null; continue; }
    const a = (days[i - 8].n - days[s0].n) * 1440 + 1440, b = a + 7 * 1440; // window [noon i−7, noon i)
    out[i] = -100 + 200 * ((cum[Math.min(b, len)] - cum[a]) / (7 * 1440));
  }
  return out;
}
function anchorRaw(days, i) {
  const w = days.slice(Math.max(0, i - 27), i + 1).filter((d) => !d.away && d.total != null && d.onset != null && d.wake != null);
  if (w.length < 5) return null;
  const habitual = median(w.map((d) => d.total)), B = Math.max(420, habitual + 30);
  const SE = Math.min(0.9, median(w.map((d) => d.total / (d.wake - d.onset))) || 0.9), wake = median(w.map((d) => d.wake));
  const usual = circMean(w.map((d) => (d.onset + 1440) % 1440)), usualRel = usual > 720 ? usual - 1440 : usual;
  const raw = wake - B / SE; // the sleep window that fits your need before your usual wake
  return { habitual, B, SE, wake, usualRel, raw, value: clamp(raw, usualRel - 30, usualRel + 15) };
}
export function plannerB(days, opt = {}) {
  const K = { ...PLAN_B, ...opt }, last = days.length - 1; if (last < 7) return null;
  let anchor = null, prev = null, out = null; const i0 = Math.max(7, last - K.replayDays), SRI = sriSeries(days, i0, last);
  for (let i = i0; i <= last; i++) {
    const d = days[i], A = anchorRaw(days, i);
    if (A && (anchor == null || d.dow === 0)) anchor = anchor == null ? A.value : clamp(A.value, anchor - K.weekStep, anchor + K.weekStep);
    if (anchor == null) continue;
    if (K.onDay) K.onDay(i, anchor, A);
    const B = A?.B ?? 450;
    const shortfall = debtAt(days, d.total != null ? i : i - 1, B) || 0;
    const sri = SRI[i] ?? null, sriW = sri == null ? 1 : clamp((sri - K.sriLo) / (K.sriHi - K.sriLo), K.sriMinW, 1);
    const debtPart = Math.min(K.debtShare * shortfall, 45), bigPart = d.strain != null && d.strain >= K.bigStrain ? K.bigMin : 0, naps = d.nap || 0;
    const nudge = d.away === "travel" ? 0 : Math.max(0, Math.min(K.nudgeCap, debtPart + bigPart) - naps) * sriW;
    const want = anchor - nudge, bedtime = prev == null ? want : clamp(want, prev - K.nightStep, prev + K.nightStep);
    if (i === last) out = { ...(A || {}), anchor, shortfall, debtPart, bigPart, naps, sri, sriW, nudge, want, prev, bedtime, held: Math.abs(want - bedtime) > 0.5 };
    prev = bedtime;
  }
  return out;
}
// The body-clock window over time (Sleep → Consistency, v16.8): the planner above replayed over the whole period, so every
// week's window follows its rules exactly (anchor recalculated Sundays, moves ≤ 15 min a week, illness/travel days left
// out). Each week (Sun–Sat, the last one ends today) reads its last day: anchor bedtime → usual wake (that day's 4-week
// median wake). A long replay warms up 4 weeks before the first shown week, then a check that it lands on the same anchor
// as tonight's planner (the bedtime page): if they differ the history is shifted at the start only, so "now" always agrees.
export function anchorHistory(days, weeks, opt = {}) {
  const last = days.length - 1; if (last < 7) return [];
  const per = {}; plannerB(days, { ...opt, replayDays: weeks * 7 + 28, onDay: (i, anchor, A) => (per[i] = { anchor, wake: A?.wake ?? null }) });
  const now = plannerB(days, opt);
  let e = last, out = [];
  while (out.length < weeks && e >= 0) { const s = e - days[e].dow; out.unshift({ i: e, from: days[Math.max(0, s)].date, to: days[e].date, ...(per[e] || { anchor: null, wake: null }) }); e = s - 1; }
  // Keep "now" equal to the bedtime page (its replay starts later, so on rare histories it may not have converged yet).
  if (now && out.length) { const L = out[out.length - 1]; if (L.anchor != null && Math.abs(L.anchor - now.anchor) > 0.5) { L.anchor = now.anchor; L.reset = true; } if (now.wake != null) L.wake = now.wake; }
  return out;
}
// The app's view of tonight (Bedtime page, Today, Sleep). Planner B since v11.0; the fields the pages read are kept.
export function planner(M) {
  const days = M.days, i = days.length - 1, P = plannerB(days) || {};
  const B = P.B ?? 450, SE = P.SE ?? 0.9, wakeTarget = P.wake ?? 7 * 60;
  const bedtime = Math.round((P.bedtime ?? wakeTarget - B / SE) / 5) * 5; // shown rounded to 5 min, as the bedtime push uses it
  return { ...P, B, SE, wakeTarget, habitual: P.habitual ?? null, debt: P.debtPart ?? 0, need: (wakeTarget - bedtime) * SE, bedtime, raw: P.raw ?? bedtime, clamped: P.raw != null && Math.abs(P.raw - (P.anchor ?? P.raw)) > 0.5, garminNeed: days[i].sleepNeedG };
}

// ---------- healthspan (F-HS-*) ----------
const pw = (knots) => (x) => {
  if (x <= knots[0][0]) return knots[0][1];
  for (let k = 1; k < knots.length; k++) if (x <= knots[k][0]) { const [x0, h0] = knots[k - 1], [x1, h1] = knots[k]; return Math.exp(Math.log(h0) + ((x - x0) / (x1 - x0)) * (Math.log(h1) - Math.log(h0))); }
  return knots[knots.length - 1][1];
};
export const vo2Target = (age, sex) => (sex === "female" ? 38 : 45) - Math.max(0, age - 30) * 0.3;
export const HS_FACTORS = [
  { id: "sleepDur", group: "Sleep", name: "Sleep duration", scale: [5, 8], target: "7–9 h", adj: 0.65, src: "Saint-Maurice 2024", ev: "Adapted", hr: pw([[4, 1.55], [5, 1.29], [6, 1.12], [7, 1.0], [9, 1.0]]), fmt: (v) => v.toFixed(1) + " h", lever: (v) => v + 20 / 60, leverTxt: "+20 min sleep a night" },
  { id: "sri", group: "Sleep", name: "Sleep regularity", scale: [40, 100], target: "≥ 71.6", adj: 0.85, src: "Windred 2024", ev: "Adapted", hr: pw([[63, 1.17], [71.6, 1.0], [75, 0.94], [81, 0.88], [85, 0.84], [91, 0.82]]), fmt: (v) => v.toFixed(0), lever: (v) => v + 5, leverTxt: "+5 SRI (steadier bed and wake times)" },
  { id: "steps", group: "Activity", name: "Steps", scale: [0, 16000], target: "8,000", adj: 0.65, src: "Paluch 2022", ev: "Adapted", hr: pw([[3500, 1.83], [5800, 1.1], [8000, 1.0], [10000, 0.9]]), fmt: (v) => Math.round(v).toLocaleString("en-GB"), lever: (v) => v + 1000, leverTxt: "+1,000 steps a day" },
  { id: "z13", group: "Activity", name: "Zone 1–3 time", scale: [0, 180], target: "75 min/wk", adj: 1, src: "Lee 2022", ev: "Adapted", hr: pw([[10, 1.14], [47, 1.04], [75, 1.0], [187, 0.91], [337, 0.84], [525, 0.785], [600, 0.77]]), fmt: (v) => Math.round(v) + " min/wk", lever: (v) => v + 30, leverTxt: "+30 min zone 2 a week" },
  { id: "z45", group: "Activity", name: "Zone 4–5 time", scale: [0, 60], target: "10 min/wk", adj: 1, src: "Ahmadi 2022", ev: "Adapted", hr: pw([[2, 1.13], [10, 1.0], [15, 0.93], [54, 0.72]]), fmt: (v) => Math.round(v) + " min/wk", lever: (v) => v + 10, leverTxt: "+10 min zone 4–5 a week" },
  { id: "strength", group: "Activity", name: "Strength time", scale: [0, 120], target: "40–120 min/wk", adj: 1, src: "Momma 2022", ev: "Adapted", hr: pw([[0, 1.2], [20, 1.09], [40, 1.0], [120, 1.0]]), fmt: (v) => Math.round(v) + " min/wk", lever: (v) => v + 20, leverTxt: "+20 min strength a week" },
  { id: "vo2", group: "Fitness", name: "VO₂ max", scale: [15, 70], target: "age target", adj: 1, src: "Kodama 2009", ev: "Adapted", manual: true, hrAge: (v, age, sex) => Math.max(0.7, Math.pow(0.87, (v - vo2Target(age, sex)) / 3.5)), fmt: (v) => v.toFixed(0), lever: (v) => v + 2, leverTxt: "+2 VO₂ max" },
  { id: "rhr", group: "Fitness", name: "Resting HR", scale: [80, 40], target: "≤ 60 bpm", adj: 0.8, src: "Zhang 2016", ev: "Adapted", hr: (v) => Math.pow(1.09, (Math.max(50, v) - 60) / 10), fmt: (v) => v.toFixed(0) + " bpm", lever: (v) => v - 2, leverTxt: "−2 bpm resting HR" },
  { id: "lean", group: "Fitness", name: "Lean mass", scale: [60, 90], target: "≥ 80%", adj: 1, src: "Jayedi 2022", ev: "Adapted", manual: true, hrBF: (bf) => (bf > 20 ? Math.pow(1.11, (bf - 20) / 10) : 1), fmt: (v) => v.toFixed(0) + "%", lever: (v) => v + 2, leverTxt: "+2% lean mass" },
];
export function factorInputs(days, cfg) {
  const wk = (k) => (mean(days.map((d) => d[k])) || 0) * 7;
  return { sleepDur: mean(days.map((d) => d.total)) / 60 || null, sri: mean(days.map((d) => d.sri)), steps: mean(days.map((d) => d.steps)),
    z13: wk("z13"), z45: wk("z45"), strength: wk("strengthMin"), vo2: cfg.vo2 || null, rhr: mean(days.map((d) => d.rhr)), lean: cfg.bodyFat ? 100 - cfg.bodyFat : null };
}
export function factorHR(f, v, age, sex) { if (v == null) return 1; if (f.id === "vo2") return f.hrAge(v, age, sex); if (f.id === "lean") return f.hrBF(100 - v); return f.hr(v); }
function score(inputs, age, sex) {
  let adj = 0, raw = 0; const parts = {};
  for (const f of HS_FACTORS) { const h = factorHR(f, inputs[f.id], age, sex), dt = 10 * Math.log(h); parts[f.id] = { v: inputs[f.id], hr: h, dt, adjDt: f.adj * dt }; adj += f.adj * dt; raw += dt; }
  return { adj, raw, parts };
}
// Round 6: the score is weekly. v7.2: weeks run Sunday–Saturday, so the last complete week ends on Saturday and the score
// and review land on Sunday morning (Steven reviews on Sundays). Computed from data up to that Saturday, so it
// only moves once a week and can be compared with last week. The 6-month part sets the age; the 30-day part is where
// your current habits are taking it (pace and direction of travel).
export function weekEndIdx(M, weeksBack = 0) {
  const days = M.days; let i = days.length - 2; // never today: today's week isn't finished
  while (i > 0 && days[i].dow !== 6) i--; // last Saturday before today
  return Math.max(0, i - 7 * weeksBack);
}
export function healthspan(M, endIdx = weekEndIdx(M)) {
  const { days, cfg } = M, age = cfg.age;
  const six = days.slice(Math.max(0, endIdx - 181), endIdx + 1), thirty = days.slice(Math.max(0, endIdx - 29), endIdx + 1), seven = days.slice(Math.max(0, endIdx - 6), endIdx + 1);
  const s6 = score(factorInputs(six, cfg), age, cfg.sex), s30 = score(factorInputs(thirty, cfg), age, cfg.sex);
  return { age, hsAge: age + s6.adj, hsAge30: age + s30.adj, s6, s30, w7: factorInputs(seven, cfg), pace: clamp((0.5 + (s30.adj - s6.adj)) / 0.5, -1, 3), enough: six.length >= 182, endIdx, end: days[endIdx]?.date, start: days[Math.max(0, endIdx - 6)]?.date };
}
// Direction of travel for one factor: the 30-day contribution against the 6-month one (in years, after overlap).
// Negative = fewer years = better. "steady" inside ±0.1 yr, or when both sit on the flat part of the curve.
export function direction(H, id) { const a = H.s6.parts[id], b = H.s30.parts[id]; if (a.v == null || b.v == null) return { dir: "none", d: null }; const d = b.adjDt - a.adjDt; return { dir: d < -0.1 ? "better" : d > 0.1 ? "worse" : "steady", d }; }
// Levers (F-HS-4): starting from your last 30 days (current habits), what one realistic step on each factor is worth
// once it has become your 6-month average. Long-term by design: the headline uses the 6-month average.
export function levers(M, H = healthspan(M)) {
  const out = [];
  for (const f of HS_FACTORS) { const v = H.s30.parts[f.id].v ?? H.s6.parts[f.id].v; if (v == null) continue;
    const gain = f.adj * 10 * (Math.log(factorHR(f, f.lever(v), H.age, M.cfg.sex)) - Math.log(factorHR(f, v, H.age, M.cfg.sex)));
    if (gain < -0.01) out.push({ f, gain, from: v, to: f.lever(v) }); }
  return out.sort((a, b) => a.gain - b.gain);
}
export function biggestLever(M) { return levers(M)[0] || null; }
// Weekly series of one factor's rolling 6-month and 30-day averages (for its detail chart)
export function factorWeekly(M, id, weeks = 26) {
  const out = [], e0 = weekEndIdx(M);
  for (let w = weeks - 1; w >= 0; w--) { const e = e0 - w * 7; if (e < 29) continue;
    const six = M.days.slice(Math.max(0, e - 181), e + 1), thirty = M.days.slice(e - 29, e + 1);
    out.push({ date: M.days[e].date, v6: factorInputs(six, M.cfg)[id], v30: factorInputs(thirty, M.cfg)[id] }); }
  return out;
}
