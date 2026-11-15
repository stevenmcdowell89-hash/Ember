// Health & Training Dashboard v1: sample data generator and every calculation in the spec's v1 scope.
// All data here is SYNTHETIC SAMPLE DATA. No Garmin account is connected.
// Formula ids (F-xxx) match the in-app Formula log.

export const MODEL = { load: "load v1", readiness: "readiness v1", sleep: "sleep v1", healthspan: "healthspan v1" };
export const DAYS = 400; // enough for a 6-month healthspan score plus a 6-month history line

// ---------- helpers ----------
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
export const mean = (a) => { const b = a.filter((x) => x != null && !Number.isNaN(x)); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : null; };
export const sd = (a) => { const b = a.filter((x) => x != null); if (b.length < 2) return null; const m = mean(b); return Math.sqrt(b.reduce((s, x) => s + (x - m) ** 2, 0) / (b.length - 1)); };
export const median = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const dayNum = (d) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
export const dateOf = (n) => new Date(n * 864e5);
export const iso = (n) => dateOf(n).toISOString().slice(0, 10);

// circular stats on clock minutes (F-SLP-2)
export const circMean = (mins) => { const a = mins.map((m) => (m / 1440) * 2 * Math.PI); const s = mean(a.map(Math.sin)), c = mean(a.map(Math.cos)); let m = (Math.atan2(s, c) / (2 * Math.PI)) * 1440; return (m + 1440) % 1440; };
export const circSD = (mins) => { const a = mins.map((m) => (m / 1440) * 2 * Math.PI); const s = mean(a.map(Math.sin)), c = mean(a.map(Math.cos)); const R = Math.min(1, Math.hypot(s, c)); return (Math.sqrt(-2 * Math.log(R)) / (2 * Math.PI)) * 1440; };

// ---------- config ----------
export const DEFAULT_CONFIG = { birthYear: 1986, sex: "male", maxHR: 200, tz: "Europe/London", vo2: 47, bodyFat: 18, loadTerm: false };

// ---------- sample data ----------
const CATS = { strength: "Strength", padel: "Padel", run: "Run", walk: "Walk" };
export { CATS };

function genHR(r, cat, durMin, rest) {
  // 5-second samples
  const n = Math.round((durMin * 60) / 5), hr = [];
  let drift = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, warm = Math.min(1, i / 60);
    let target;
    if (cat === "run") { drift += 0.004; target = 128 + 24 * warm + drift + (t > 0.8 ? 20 : 0) + gauss(r) * 2; }
    else if (cat === "padel") { const burst = Math.sin(i / 7) > 0.6 || r() < 0.03; target = 118 + 18 * warm + (burst ? 42 : 0) + gauss(r) * 4; }
    else if (cat === "strength") { const inSet = i % 36 < 8; target = 96 + 12 * warm + (inSet ? 30 : 6) + gauss(r) * 5; }
    else target = 92 + 10 * warm + gauss(r) * 3;
    const prev = hr.length ? hr[hr.length - 1] : rest + 20;
    hr.push(Math.round(prev + (target - prev) * 0.25 + (t > 0.97 ? -2 : 0)));
  }
  return hr;
}

export function generate(todayN) {
  const start = todayN - DAYS + 1, days = [];
  let fitness = 0; // slow trend so 30-day values differ from 6-month ones
  for (let n = start; n <= todayN; n++) {
    const r = mulberry(n * 7919 + 17), i = n - start, recent = todayN - n;
    const dow = dateOf(n).getUTCDay(); // 0 Sun
    fitness = Math.min(1, i / DAYS);
    const weekend = dow === 0 || dow === 6;
    // sleep (wake-date owns the night). minutes relative to wake-date midnight
    const onset = -55 + (weekend ? 35 : 0) + gauss(r) * 25 - fitness * 10; // ~23:05
    const wake = 410 + (weekend ? 55 : 0) + gauss(r) * 15; // ~06:50
    const bouts = []; const nb = Math.round(r() * 3);
    for (let b = 0; b < nb; b++) { const s = onset + 60 + r() * (wake - onset - 120); bouts.push([s, s + 3 + r() * 12]); }
    const awake = bouts.reduce((s, [a, b]) => s + (b - a), 0) + 8 + r() * 10;
    const total = wake - onset - awake;
    const deep = total * (0.16 + r() * 0.05), rem = total * (0.21 + r() * 0.05);
    const nap = !weekend || r() > 0.2 ? 0 : Math.round(15 + r() * 25);
    // illness-ish blip 3 days ago..today: lower HRV, higher RHR (makes readiness amber in the sample)
    const dip = recent <= 4 ? (4 - recent * 0.5) : 0;
    const hrv = Math.exp(Math.log(54 + fitness * 6) + gauss(r) * 0.11 - dip * 0.035);
    const rhr = 53 - fitness * 2.5 + gauss(r) * 1.6 + dip * 0.9;
    const steps = Math.max(1500, Math.round(8400 + (weekend ? 1800 : 0) + gauss(r) * 2600 - (recent < 30 ? 500 : 0)));
    const stress = Math.round(clamp(30 + gauss(r) * 7 + dip * 2, 8, 80));
    const bbWake = Math.round(clamp(78 + gauss(r) * 9 - dip * 5, 20, 100));
    const day = { n, date: iso(n), dow, onset, wake, bouts, total, awake, deep, rem, light: total - deep - rem, nap, hrv, rhr, steps, stress,
      bbWake, bbHigh: Math.min(100, bbWake + Math.round(r() * 6)), bbLow: Math.round(clamp(bbWake - 45 - r() * 25, 5, 60)),
      resp: 14.5 + gauss(r) * 0.6 + dip * 0.15, garminScore: Math.round(clamp(70 + (total - 420) / 4 + gauss(r) * 6, 30, 98)),
      checkin: null, acts: [] };
    // check-in history (sample); today left blank for the user
    if (recent > 0 && r() > 0.12) {
      const c = (b) => Math.round(clamp(b + gauss(r) * 0.7 - (recent <= 3 ? 0.8 : 0), 1, 5));
      day.checkin = { fatigue: c(3.6), soreness: c(3.4), motivation: c(3.9), stress: c(3.5), wellbeing: c(3.8), sample: true };
    }
    // activities: Mon/Wed/Fri strength, Tue/Sat padel, Thu/Sun run, walks often
    const plan = { 1: ["strength"], 2: ["padel"], 3: ["strength"], 4: ["run"], 5: ["strength"], 6: ["padel", "walk"], 0: ["run"] }[dow];
    plan.forEach((cat, k) => {
      if (r() < 0.12) return; // skipped session
      const dur = { strength: 50 + gauss(r) * 8, padel: 85 + gauss(r) * 12, run: 38 + gauss(r) * 9 + fitness * 8, walk: 45 + r() * 30 }[cat];
      const hr = genHR(mulberry(n * 31 + k), cat, Math.max(15, dur), rhr);
      const coverage = cat === "strength" && r() < 0.25 ? 0.6 + r() * 0.15 : 0.92 + r() * 0.08;
      const startMin = cat === "padel" ? 19 * 60 : cat === "run" ? 7 * 60 + 30 : cat === "walk" ? 15 * 60 : 18 * 60 + 15;
      const speed = cat === "run" ? 2.7 + fitness * 0.35 + gauss(r) * 0.12 : cat === "walk" ? 1.4 : null; // m/s
      const rpeBase = { strength: 6.5, padel: 6, run: 5.5, walk: 2 }[cat];
      const act = { id: `${n}-${k}`, n, date: day.date, cat, start: startMin, dur: Math.max(15, dur), hr, coverage, speed,
        dist: speed ? (speed * dur * 60) / 1000 : null, kcal: Math.round(dur * { strength: 6, padel: 9, run: 11, walk: 4 }[cat]),
        tag: cat === "padel" ? (dow === 2 ? "coached" : "social") : null,
        rpe: recent <= 1 || r() < 0.08 ? null : Math.round(clamp(rpeBase + gauss(r) * 1.2, 1, 10)) };
      day.acts.push(act);
    });
    days.push(day);
  }
  return days;
}

// ---------- load (F-LOAD-*) ----------
export const ZONES = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]];
export function actMetrics(act, rest, maxHR) {
  const dt = 5, z = [0, 0, 0, 0, 0]; let trimp = 0, bursts = 0, run = 0, sum = 0, mx = 0;
  for (const h of act.hr) {
    const hrr = clamp((h - rest) / (maxHR - rest), 0, 1);
    trimp += (dt / 60) * hrr * 0.64 * Math.exp(1.92 * hrr); // F-LOAD-2 Banister, male coefficients
    const zi = ZONES.findIndex(([a, b]) => hrr >= a && hrr < b); if (zi >= 0) z[zi] += dt;
    if (zi >= 3) { run += dt; } else { if (run >= 30) bursts++; run = 0; }
    sum += h; mx = Math.max(mx, h);
  }
  if (run >= 30) bursts++;
  const avg = sum / act.hr.length;
  return { trimp: act.coverage >= 0.8 ? trimp : null, zones: z, avgHR: avg, maxHR: mx, bursts };
}

export function buildModel(cfg, overrides) {
  const today = dayNum(new Date());
  const days = generate(today);
  // overrides: rpe by activity id, check-in by date
  for (const d of days) {
    if (overrides.checkin[d.date]) d.checkin = { ...overrides.checkin[d.date], sample: false };
    for (const a of d.acts) if (overrides.rpe[a.id] != null) { a.rpe = overrides.rpe[a.id]; a.rpeUser = true; }
  }
  const byDate = Object.fromEntries(days.map((d) => [d.date, d]));
  // 60-day baseline RHR (today excluded) feeds TRIMP's HR rest
  days.forEach((d, i) => { const w = days.slice(Math.max(0, i - 60), i).map((x) => x.rhr); d.rhrBase = w.length >= 14 ? mean(w) : d.rhr; });
  const acts = [];
  for (const d of days) for (const a of d.acts) { Object.assign(a, actMetrics(a, d.rhrBase, cfg.maxHR)); acts.push(a); }

  // missing RPE: per-category linear fit sRPE-per-min against TRIMP-per-min once >=10 rated (F-LOAD-3, heuristic)
  const fits = {};
  for (const cat of Object.keys(CATS)) {
    const pts = acts.filter((a) => a.cat === cat && a.rpe != null && a.trimp != null).map((a) => [a.trimp / a.dur, a.rpe]);
    if (pts.length >= 10) {
      const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
      const b = pts.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / pts.reduce((s, [x]) => s + (x - mx) ** 2, 0 || 1);
      fits[cat] = { a: my - b * mx, b, n: pts.length };
    }
  }
  for (const a of acts) {
    a.rpeUsed = a.rpe; a.rpeEstimated = false;
    if (a.rpe == null && a.trimp != null && fits[a.cat]) { a.rpeUsed = clamp(Math.round((fits[a.cat].a + fits[a.cat].b * (a.trimp / a.dur)) * 10) / 10, 1, 10); a.rpeEstimated = true; }
    a.srpe = a.rpeUsed != null ? a.rpeUsed * a.dur : null; // F-LOAD-1
  }

  // daily load + EWMA acute/chronic (F-LOAD-4)
  const la = 2 / 8, lc = 2 / 29; let A = 0, C = 0;
  days.forEach((d) => {
    d.srpe = d.acts.reduce((s, a) => s + (a.srpe || 0), 0);
    d.trimp = d.acts.reduce((s, a) => s + (a.trimp || 0), 0);
    A = la * d.srpe + (1 - la) * A; C = lc * d.srpe + (1 - lc) * C;
    d.acute = A; d.chronic = C; d.ratio = C > 0 ? A / C : null;
    d.z45 = d.acts.reduce((s, a) => s + (a.zones[3] + a.zones[4]) / 60, 0);
    d.z13 = d.acts.reduce((s, a) => s + (a.zones[0] + a.zones[1] + a.zones[2]) / 60, 0);
    d.strengthMin = d.acts.filter((a) => a.cat === "strength").reduce((s, a) => s + a.dur, 0);
  });

  // readiness (F-RDY-*)
  days.forEach((d, i) => {
    const prior = days.slice(Math.max(0, i - 60), i);
    const wk = days.slice(Math.max(0, i - 6), i + 1);
    const lnPrior = prior.map((x) => Math.log(x.hrv));
    const lnWk = wk.map((x) => Math.log(x.hrv));
    d.hrvZ = prior.length >= 28 && wk.length >= 3 ? (mean(lnWk) - mean(lnPrior)) / sd(lnPrior) : null;
    d.hrv7 = Math.exp(mean(lnWk));
    d.hrvCV = sd(wk.map((x) => x.hrv)) / mean(wk.map((x) => x.hrv));
    const rp = prior.map((x) => x.rhr);
    d.rhrZ = prior.length >= 28 ? (mean(wk.map((x) => x.rhr)) - mean(rp)) / sd(rp) : null;
    d.rhr7 = mean(wk.map((x) => x.rhr));
    d.rhrDailyZ = prior.length >= 28 ? (d.rhr - mean(rp)) / sd(rp) : null;
  });
  days.forEach((d, i) => {
    const hrvS = d.hrvZ == null ? "none" : d.hrvZ < -1 ? "red" : d.hrvZ < -0.5 ? "amber" : d.hrvZ > 1 ? "high" : "green";
    const rhrS = d.rhrZ == null ? "none" : d.rhrZ > 1 ? "red" : d.rhrZ > 0.5 ? "amber" : "green";
    // check-in: flag an item at <=2 or 1 SD below its own 28-day mean
    let ciS = "none", ciFlags = [];
    if (d.checkin) {
      const hist = days.slice(Math.max(0, i - 28), i).filter((x) => x.checkin);
      for (const k of ["fatigue", "soreness", "motivation", "stress", "wellbeing"]) {
        const v = d.checkin[k], h = hist.map((x) => x.checkin[k]);
        const m = mean(h), s = sd(h);
        if (v <= 2 || (s && v < m - s)) ciFlags.push(k);
      }
      ciS = ciFlags.length >= 2 ? "red" : ciFlags.length === 1 ? "amber" : "green";
    }
    const core = [hrvS, rhrS, ciS];
    const reds = core.filter((s) => s === "red").length, ambers = core.filter((s) => s === "amber").length;
    const known = core.filter((s) => s !== "none").length;
    d.ready = { hrv: hrvS, rhr: rhrS, checkin: ciS, ciFlags,
      status: d.hrvZ == null ? "insufficient" : reds || ambers >= 2 ? "red" : ambers === 1 ? "amber" : "green", partial: known < 3 };
    // glance number: equal-weighted mean of z-scores (sign so higher = better)
    const ciZ = d.checkin ? mean(["fatigue", "soreness", "motivation", "stress", "wellbeing"].map((k) => { const h = days.slice(Math.max(0, i - 28), i).filter((x) => x.checkin).map((x) => x.checkin[k]); const s = sd(h); return s ? (d.checkin[k] - mean(h)) / s : 0; })) : null;
    d.ready.glance = mean([d.hrvZ, d.rhrZ != null ? -d.rhrZ : null, ciZ]);
    const yest = days[i - 1];
    d.illness = d.rhrDailyZ != null && yest && yest.rhrDailyZ != null && d.rhrDailyZ > 2 && yest.rhrDailyZ > 2;
  });

  // sleep: SRI over 7 nights (F-SLP-3)
  const sleepState = (wakeIdx) => { const d = days[wakeIdx]; return d ? d : null; };
  days.forEach((d, i) => {
    if (i < 8) { d.sri = null; return; }
    // minute grid from (day i-7) 12:00 to day i 12:00 + 1440 margin, asleep=1
    const base = days[i - 8].n * 1440 + 720, len = 8 * 1440, g = new Uint8Array(len);
    for (let j = i - 8; j <= i; j++) {
      const s = sleepState(j); if (!s) continue;
      const mark = (a, b, v) => { for (let t = Math.max(0, Math.floor(a - base)); t < Math.min(len, Math.ceil(b - base)); t++) g[t] = v; };
      const m0 = s.n * 1440; mark(m0 + s.onset, m0 + s.wake, 1); for (const [a, b] of s.bouts) mark(m0 + a, m0 + b, 0);
      if (s.nap) mark(m0 + 14 * 60, m0 + 14 * 60 + s.nap, 1);
    }
    let same = 0, tot = 0; for (let t = 1440; t < len; t++) { tot++; if (g[t] === g[t - 1440]) same++; }
    d.sri = -100 + 200 * (same / tot);
  });
  days.forEach((d, i) => {
    const w7 = days.slice(Math.max(0, i - 6), i + 1), w28 = days.slice(Math.max(0, i - 27), i + 1);
    d.sleep7 = mean(w7.map((x) => x.total));
    d.onsetSD7 = circSD(w7.map((x) => (x.onset + 1440) % 1440)); d.wakeSD7 = circSD(w7.map((x) => x.wake));
    d.onsetSD28 = circSD(w28.map((x) => (x.onset + 1440) % 1440)); d.wakeSD28 = circSD(w28.map((x) => x.wake));
  });

  // outlier flags against 60-day baseline (|z| >= 2) and drift (3 days >= 1 SD same direction)
  const FLAG_KEYS = { hrv: "HRV", rhr: "Resting HR", total: "Total sleep", onsetC: "Sleep onset", resp: "Respiration" };
  days.forEach((d) => { d.onsetC = d.onset; });
  days.forEach((d, i) => {
    d.flags = [];
    const prior = days.slice(Math.max(0, i - 60), i); if (prior.length < 28) return;
    for (const [k, label] of Object.entries(FLAG_KEYS)) {
      const m = mean(prior.map((x) => x[k])), s = sd(prior.map((x) => x[k]));
      const z = (d[k] - m) / s; d["z_" + k] = z;
      if (Math.abs(z) >= 2) d.flags.push({ kind: "outlier", label, z });
    }
    if (d.illness) d.flags.push({ kind: "illness", label: "Possible illness: resting HR above +2 SD two nights running" });
  });
  days.forEach((d, i) => {
    for (const [k, label] of Object.entries(FLAG_KEYS)) {
      const zs = [i - 2, i - 1, i].map((j) => days[j] && days[j]["z_" + k]);
      if (zs.every((z) => z != null && z >= 1) || zs.every((z) => z != null && z <= -1)) d.flags.push({ kind: "drift", label, z: zs[2] });
    }
  });

  return { days, byDate, acts, fits, today: days[days.length - 1], cfg };
}

// ---------- bedtime planner (F-SLP-4) ----------
export function planner(M) {
  const days = M.days, i = days.length - 1, last28 = days.slice(i - 27, i + 1), last7 = days.slice(i - 6, i + 1);
  const habitual = median(last28.map((d) => d.total));
  const B = Math.max(420, habitual + 30);
  const shortfall = last7.reduce((s, d) => s + Math.max(0, B - d.total), 0);
  const naps = last7[last7.length - 1].nap || 0;
  const debt = Math.max(0, Math.min(0.25 * shortfall, 45) - naps);
  const meanLoad28 = mean(last28.map((d) => d.srpe));
  const loadOn = M.cfg.loadTerm && days[i].srpe > 1.5 * meanLoad28;
  const need = B + debt + (loadOn ? 15 : 0);
  const SE = Math.min(0.9, median(last28.map((d) => d.total / (d.wake - d.onset))));
  const wakeTarget = median(last28.map((d) => d.wake));
  const usual = circMean(last28.map((d) => (d.onset + 1440) % 1440));
  const usualRel = usual > 720 ? usual - 1440 : usual; // relative to midnight
  const raw = wakeTarget - need / SE;
  const bedtime = clamp(raw, usualRel - 30, usualRel + 15);
  const awake28 = median(last28.map((d) => d.awake));
  const lateHard = days[i].acts.some((a) => a.rpeUsed >= 7 && a.start + a.dur > (1440 + bedtime) - 60);
  return { habitual, B, shortfall, debt, naps, loadOn, meanLoad28, need, SE, wakeTarget, usualRel, raw, bedtime, clamped: raw !== bedtime, awake28, lateHard };
}

// ---------- healthspan (F-HS-*) ----------
// piecewise-linear in ln(HR) between knots, flat beyond ends
const pw = (knots) => (x) => {
  if (x <= knots[0][0]) return knots[0][1];
  for (let k = 1; k < knots.length; k++) if (x <= knots[k][0]) {
    const [x0, h0] = knots[k - 1], [x1, h1] = knots[k];
    return Math.exp(Math.log(h0) + ((x - x0) / (x1 - x0)) * (Math.log(h1) - Math.log(h0)));
  }
  return knots[knots.length - 1][1];
};
export const vo2Target = (age, sex) => (sex === "female" ? 38 : 45) - Math.max(0, age - 30) * 0.3; // see README: ambiguity
export const HS_FACTORS = [
  { id: "sleepDur", group: "Sleep", name: "Sleep duration", unit: "h", scale: [5, 8], target: "7–9 h", adj: 0.65, src: "Saint-Maurice 2024", ev: "Adapted",
    hr: pw([[4, 1.55], [5, 1.29], [6, 1.12], [7, 1.0], [9, 1.0]]), fmt: (v) => v.toFixed(1) + " h", lever: (v) => v + 20 / 60, leverTxt: "+20 min sleep" },
  { id: "sri", group: "Sleep", name: "Sleep regularity", unit: "SRI", scale: [40, 100], target: "≥ 71.6", adj: 0.85, src: "Windred 2024", ev: "Adapted",
    hr: pw([[63, 1.17], [71.6, 1.0], [75, 0.94], [81, 0.88], [85, 0.84], [91, 0.82]]), fmt: (v) => v.toFixed(0), lever: (v) => v + 5, leverTxt: "+5 SRI" },
  { id: "steps", group: "Activity", name: "Steps", unit: "/day", scale: [0, 16000], target: "8,000", adj: 0.65, src: "Paluch 2022", ev: "Adapted",
    hr: pw([[3500, 1.83], [5800, 1.1], [8000, 1.0], [10000, 0.9]]), fmt: (v) => Math.round(v).toLocaleString("en-GB"), lever: (v) => v + 1000, leverTxt: "+1,000 steps" },
  { id: "z13", group: "Activity", name: "Zone 1–3 time", unit: "min/wk", scale: [0, 180], target: "75 min/wk", adj: 1, src: "Lee 2022", ev: "Adapted",
    hr: pw([[10, 1.14], [47, 1.04], [75, 1.0], [187, 0.91], [337, 0.84], [525, 0.785], [600, 0.77]]), fmt: (v) => Math.round(v) + " min/wk", lever: (v) => v + 30, leverTxt: "+30 min zone 2/wk" },
  { id: "z45", group: "Activity", name: "Zone 4–5 time", unit: "min/wk", scale: [0, 60], target: "10 min/wk", adj: 1, src: "Ahmadi 2022", ev: "Adapted",
    hr: pw([[2, 1.13], [10, 1.0], [15, 0.93], [54, 0.72]]), fmt: (v) => Math.round(v) + " min/wk", lever: (v) => v + 10, leverTxt: "+10 min zone 4–5/wk" },
  { id: "strength", group: "Activity", name: "Strength time", unit: "min/wk", scale: [0, 120], target: "40–120 min/wk", adj: 1, src: "Momma 2022", ev: "Adapted",
    hr: pw([[0, 1.2], [20, 1.09], [40, 1.0], [120, 1.0]]), fmt: (v) => Math.round(v) + " min/wk", lever: (v) => v + 20, leverTxt: "+20 min strength/wk" },
  { id: "vo2", group: "Fitness", name: "VO₂ max", unit: "", scale: [15, 70], target: "age target", adj: 1, src: "Kodama 2009", ev: "Adapted", manual: true,
    hrAge: (v, age, sex) => Math.max(0.7, Math.pow(0.87, (v - vo2Target(age, sex)) / 3.5)), fmt: (v) => v.toFixed(0), lever: (v) => v + 2, leverTxt: "+2 VO₂ max" },
  { id: "rhr", group: "Fitness", name: "Resting HR", unit: "bpm", scale: [80, 40], target: "≤ 60 bpm", adj: 0.8, src: "Zhang 2016", ev: "Adapted",
    hr: (v) => (v > 60 ? Math.pow(1.09, (v - 60) / 10) : 1), fmt: (v) => v.toFixed(0) + " bpm", lever: (v) => v - 2, leverTxt: "−2 bpm" },
  { id: "lean", group: "Fitness", name: "Lean mass", unit: "%", scale: [60, 90], target: "≥ 80% (≤20% fat)", adj: 1, src: "Jayedi 2022", ev: "Adapted", manual: true,
    hrBF: (bf) => (bf > 20 ? Math.pow(1.11, (bf - 20) / 10) : 1), fmt: (v) => v.toFixed(0) + "%", lever: (v) => v + 2, leverTxt: "+2% lean mass" },
];

function factorInputs(days, cfg) {
  const wk = (k) => (mean(days.map((d) => d[k])) || 0) * 7;
  return {
    sleepDur: mean(days.map((d) => d.total)) / 60, sri: mean(days.map((d) => d.sri)), steps: mean(days.map((d) => d.steps)),
    z13: wk("z13"), z45: wk("z45"), strength: wk("strengthMin"), vo2: cfg.vo2 || null, rhr: mean(days.map((d) => d.rhr)),
    lean: cfg.bodyFat ? 100 - cfg.bodyFat : null,
  };
}
export function factorHR(f, v, age, sex) {
  if (v == null) return 1;
  if (f.id === "vo2") return f.hrAge(v, age, sex);
  if (f.id === "lean") return f.hrBF(100 - v);
  return f.hr(v);
}
function score(inputs, age, sex) {
  let adj = 0, raw = 0; const parts = {};
  for (const f of HS_FACTORS) { const h = factorHR(f, inputs[f.id], age, sex); const dt = 10 * Math.log(h); parts[f.id] = { v: inputs[f.id], hr: h, dt, adjDt: f.adj * dt }; adj += f.adj * dt; raw += dt; }
  return { adj, raw, parts };
}
export function healthspan(M, endIdx = M.days.length - 1) {
  const { days, cfg } = M;
  const endDate = dateOf(days[endIdx].n);
  const age = endDate.getUTCFullYear() - cfg.birthYear + endDate.getUTCMonth() / 12;
  const six = days.slice(Math.max(0, endIdx - 181), endIdx + 1), thirty = days.slice(Math.max(0, endIdx - 29), endIdx + 1);
  const s6 = score(factorInputs(six, cfg), age, cfg.sex), s30 = score(factorInputs(thirty, cfg), age, cfg.sex);
  const pace = clamp((0.5 + (s30.adj - s6.adj)) / 0.5, -1, 3); // F-HS-3
  return { age, hsAge: age + s6.adj, s6, s30, pace, enough: six.length >= 182 };
}
export function biggestLever(M) {
  const h = healthspan(M), age = h.age;
  let best = null;
  for (const f of HS_FACTORS) {
    const v = h.s6.parts[f.id].v; if (v == null) continue;
    const gain = f.adj * 10 * (Math.log(factorHR(f, f.lever(v), age, M.cfg.sex)) - Math.log(factorHR(f, v, age, M.cfg.sex)));
    if (!best || gain < best.gain) best = { f, gain };
  }
  return best;
}
