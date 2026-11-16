import { fromGarmin, sampleData, buildModel, planner, healthspan, biggestLever, HS_FACTORS, factorHR, vo2Target, DEFAULT_CONFIG, CATS, MODEL, STRENGTH_K, mean, dayNum } from "./model.js";

const BUILD = "v2.0 · build 2026-11-16";
const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");

// ---------- persistence (this phone only) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("hd." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hd." + k, JSON.stringify(v)); } catch {} },
};
let cfg = { ...DEFAULT_CONFIG, ...store.get("cfg", {}) };
let overrides = { rpe: store.get("rpe", {}), checkin: store.get("checkin", {}) };
let SRC = null, M = null, loadState = { status: "loading", msg: "" };
const rebuild = () => { M = buildModel(SRC, cfg, overrides); };

// view token from ?k= → this phone, then stripped from the address bar
(() => { const u = new URL(location.href), k = u.searchParams.get("k"); if (k) { store.set("k", k); u.searchParams.delete("k"); history.replaceState(null, "", u.pathname + u.hash); } })();

async function loadData(refresh = false) {
  const k = store.get("k", null);
  if (!k) { SRC = sampleData(dayNum(new Date())); loadState = { status: "sample" }; rebuild(); render(); return; }
  const cached = store.get("raw", null);
  if (cached && !SRC) { SRC = fromGarmin(cached); loadState = { status: "garmin", msg: "cached" }; rebuild(); render(); }
  try {
    const r = await fetch("/api/data" + (refresh ? "?refresh=1" : ""), { headers: { "x-view-token": k } });
    if (!r.ok) throw new Error(r.status === 401 ? "link token not accepted" : "Garmin fetch failed (" + r.status + ")");
    const raw = await r.json(); store.set("raw", raw);
    SRC = fromGarmin(raw); loadState = { status: "garmin", msg: "" };
  } catch (e) {
    if (!SRC) { SRC = sampleData(dayNum(new Date())); loadState = { status: "sample", msg: String(e.message) }; }
    else loadState = { status: "garmin", msg: "offline: last sync" };
  }
  rebuild(); render();
}

// ---------- formatting ----------
const hm = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = Math.round(min); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
const clock = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const f0 = (x) => (x == null || Number.isNaN(x) ? "–" : Math.round(x).toLocaleString("en-GB"));
const f1 = (x) => (x == null || Number.isNaN(x) ? "–" : x.toFixed(1));
const f2 = (x) => (x == null || Number.isNaN(x) ? "–" : x.toFixed(2));
const sgn = (x, d = 1) => (x == null || Number.isNaN(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(d));
const dlabel = (s) => new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const short = (s) => new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const wday = (s) => new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2);
const ICON = { strength: "🏋️", padel: "🎾", run: "🏃", ride: "🚴", walk: "🚶", other: "⏱️" };
const CAT_COL = { strength: "#b18cff", padel: "#3fd0d4", run: "#3ddc97", ride: "#f5b942", walk: "#8b95a3", other: "#5a6373" };
const COL = { green: "#3ddc97", amber: "#f5b942", red: "#ff6b6b", blue: "#5aa9ff", violet: "#b18cff", teal: "#3fd0d4", grey: "#4a5260", orange: "#ff9f43" };
const ST_COL = { green: COL.green, amber: COL.amber, red: COL.red, high: COL.blue, none: COL.grey, insufficient: COL.grey };
const badge = (ev) => `<span class="badge b-${ev}">${ev === "Heuristic" ? "My heuristic" : ev}</span>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isSample = () => SRC && SRC.source === "sample";

// ---------- formula log ----------
const F = {
  "LOAD-2": { name: "Session load (zone TRIMP)", v: MODEL.load, ev: "Adapted", tex: "TRIMP = Σ_zones (t_z / 60) · x · 0.64 e^(1.92 x)\nx = (HR_mid(z) − HR_rest) / (HR_max − HR_rest)\nzone mids from your Garmin zone floors; time below zone 1 at min(avg HR, zone-1 floor)\nHR_rest = 60-day baseline RHR, HR_max from Garmin zones", src: "Banister 1991 (male coefficients), binned by Garmin time-in-zone instead of the 1 Hz stream" },
  "LOAD-3": { name: "Strength top-up from RPE", v: MODEL.load, ev: "Heuristic", tex: `strength load = max(TRIMP, RPE × minutes × ${STRENGTH_K})\nRPE asked only for strength or sessions with no HR`, src: "My heuristic: wrist HR misses short sets" },
  "LOAD-4": { name: "Load against your normal", v: MODEL.load, ev: "Adapted", tex: "L_t = λ x_t + (1 − λ) L_{t−1}\nλ_acute = 2/8, λ_chronic = 2/29; ratio = acute / chronic", src: "Williams et al. 2017. Injury value disputed (Impellizzeri 2020): descriptive only" },
  "RDY-1": { name: "HRV signal", v: MODEL.readiness, ev: "Adapted", tex: "z = (mean₇ ln HRV − mean₆₀ ln HRV) / SD₆₀\namber < −0.5, red < −1.0, > +1 \"unusually high\"", src: "Vesterinen 2016; Javaloyes 2019; Plews 2013/2014" },
  "RDY-2": { name: "Resting HR signal", v: MODEL.readiness, ev: "Adapted", tex: "z = (mean₇ RHR − mean₆₀ RHR) / SD₆₀\namber > +0.5, red > +1", src: "Radin 2020" },
  "RDY-4": { name: "Readiness", v: MODEL.readiness, ev: "Heuristic", tex: "status: red if any signal red or two amber; amber if one amber; else green\nsignals: HRV, resting HR, check-in (optional: energy, soreness)\nring score = mean(z_HRV, −z_RHR, z_check-in) mapped −2…+1 → 0…100", src: "Heuristic v1; no validated composite exists. The 0–100 mapping is presentation only" },
  "SLP-3": { name: "Sleep Regularity Index", v: MODEL.sleep, ev: "Adapted", tex: "SRI = −100 + 200 · P(same sleep/wake state 24 h apart), 7 days\nbuilt from Garmin's main sleep window (no stage timeline yet)", src: "Phillips 2017; Windred 2024" },
  "SLP-4": { name: "Bedtime planner", v: MODEL.sleep, ev: "Adapted", tex: "need = B + min(0.25 × 7-day shortfall, 45) − naps\nB = max(7 h, habitual + 30)\nbedtime = wake target − need / SE (≤ 0.90), clamped usual −30/+15", src: "Klerman & Dijk 2005; Kitamura 2016; Schyvens 2025" },
  "HS-2": { name: "Healthspan age", v: MODEL.healthspan, ev: "Adapted", tex: "age + Σ a_i · 10 ln HR_i (6-month means)\na: sleep 0.65, SRI 0.85, RHR 0.8, steps 0.65, others 1", src: "WHOOP white paper method; curves rebuilt from cited studies" },
  "HS-3": { name: "Pace of ageing", v: MODEL.healthspan, ev: "Adapted", tex: "pace = (0.5 + (Δt₃₀ − Δt₆ₘ)) / 0.5, clamped [−1, 3]", src: "WHOOP definition" },
  "FLAG-1": { name: "Outlier and drift flags", v: "trends v1", ev: "Heuristic", tex: "|z| ≥ 2 vs 60-day baseline; drift = 3 days ≥ 1 SD same direction", src: "My heuristics" },
};
const workings = new Map(); let wid = 0;
const W = (fid, text, inputs = {}) => { const k = "w" + ++wid; workings.set(k, { fid, inputs }); return `<span class="w" data-w="${k}">${text}</span>`; };
function openWorkings(k) {
  const { fid, inputs } = workings.get(k), f = F[fid];
  sheet(`<h3>${f.name} ${badge(f.ev)}</h3><div class="muted small">${fid} · ${f.v}</div><div class="formula">${esc(f.tex)}</div>
    ${Object.keys(inputs).length ? `<table class="kv">${Object.entries(inputs).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>` : ""}
    <p class="small muted">Source: ${esc(f.src)}</p>`);
}
function sheet(html) { const s = $("#sheet"); s.innerHTML = `<div class="grab"></div>${html}`; s.hidden = false; $("#sheetBg").hidden = false; s.scrollTop = 0; }
function closeSheet() { $("#sheet").hidden = true; $("#sheetBg").hidden = true; }
$("#sheetBg").onclick = closeSheet;

// ---------- visual primitives ----------
function ring(pct, color, size = 92, stroke = 9, inner = "", track = "#232a34") {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0));
  return `<div class="ringwrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="ring-in">${inner}</div></div>`;
}
function spark(vals, color, { w = 120, h = 34, band, bars = false } = {}) {
  const v = vals.map((x) => (x == null || Number.isNaN(x) ? null : x)), okv = v.filter((x) => x != null);
  if (okv.length < 2) return `<svg width="100%" height="${h}"></svg>`;
  let lo = Math.min(...okv, ...(band || [])), hi = Math.max(...okv, ...(band || [])); if (hi === lo) hi = lo + 1;
  if (bars) lo = Math.min(0, lo);
  const X = (i) => (bars ? ((i + 0.5) / v.length) * w : (i / (v.length - 1)) * (w - 6) + 3), Y = (x) => h - 3 - ((x - lo) / (hi - lo)) * (h - 6);
  let s = `<svg class="spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`;
  if (band) s += `<rect x="0" width="${w}" y="${Y(band[1])}" height="${Math.max(1, Y(band[0]) - Y(band[1]))}" fill="${color}" opacity=".14"/>`;
  if (bars) { const bw = (w / v.length) * 0.62; v.forEach((x, i) => { if (x != null) s += `<rect x="${X(i) - bw / 2}" y="${Y(x)}" width="${bw}" height="${Math.max(1, Y(lo) - Y(x))}" rx="1.5" fill="${color}" opacity="${i === v.length - 1 ? 1 : 0.5}"/>`; }); }
  else { let p = ""; v.forEach((x, i) => { if (x == null) return; p += `${p ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`; });
    const first = v.findIndex((x) => x != null), last = v.length - 1 - [...v].reverse().findIndex((x) => x != null);
    s += `<path d="${p}L${X(last)},${h}L${X(first)},${h}Z" fill="${color}" opacity=".14"/><path d="${p}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`; }
  return s + "</svg>";
}

// full chart: scrubbable, optional baseline band, bars (stackable) or lines
const tip = $("#tip");
function chart({ x, series, h = 170, yMin, yMax, band, refs = [], fmt = f1, xfmt = short, y2 }) {
  const W0 = 360, pad = { l: 34, r: y2 ? 30 : 8, t: 10, b: 20 }, iw = W0 - pad.l - pad.r, ih = h - pad.t - pad.b, n = x.length;
  const primary = series.filter((s) => !s.axis2), stacked = primary.some((s) => s.stack);
  let vals = primary.flatMap((s) => s.v).filter((v) => v != null && Number.isFinite(v));
  if (stacked) vals = vals.concat(x.map((_, i) => primary.filter((s) => s.stack).reduce((a, s) => a + (s.v[i] || 0), 0)));
  const bandVals = band ? band.flat().filter((v) => v != null) : [];
  let lo = yMin ?? Math.min(...vals, ...bandVals, ...refs.map((r) => r.y)), hi = yMax ?? Math.max(...vals, ...bandVals, ...refs.map((r) => r.y));
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1; } if (hi === lo) hi = lo + 1;
  const hasBars = primary.some((s) => s.bars), padv = (hi - lo) * 0.08;
  if (yMin == null) lo = hasBars && lo >= 0 ? 0 : lo >= 0 ? Math.max(0, lo - padv) : lo - padv; if (yMax == null) hi += padv;
  const X = (i) => pad.l + (n === 1 ? iw / 2 : hasBars ? ((i + 0.5) / n) * iw : (i / (n - 1)) * iw), Y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  let Y2; if (y2) { const v2 = series.filter((s) => s.axis2).flatMap((s) => s.v).filter((v) => v != null); const a = y2.min ?? Math.min(...v2), b = y2.max ?? Math.max(...v2); Y2 = (v) => pad.t + ih - ((v - a) / (b - a || 1)) * ih; y2.a = a; y2.b = b; }
  const gid = "g" + Math.random().toString(36).slice(2, 7);
  let s = `<svg viewBox="0 0 ${W0} ${h}" preserveAspectRatio="none"><defs>${series.map((se, k) => `<linearGradient id="${gid}${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.c}" stop-opacity=".38"/><stop offset="1" stop-color="${se.c}" stop-opacity="0"/></linearGradient>`).join("")}</defs>`;
  for (let k = 0; k <= 3; k++) { const v = lo + ((hi - lo) * k) / 3; s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#222933"/><text class="ax" x="${pad.l - 5}" y="${Y(v) + 3}" text-anchor="end">${fmt(v)}</text>`; }
  if (y2) for (let k = 0; k <= 2; k++) { const v = y2.a + ((y2.b - y2.a) * k) / 2; s += `<text class="ax" x="${W0 - pad.r + 4}" y="${Y2(v) + 3}">${(y2.fmt || f1)(v)}</text>`; }
  const ticks = Math.min(n <= 7 ? n - 1 : n <= 14 ? 6 : 4, n - 1);
  for (let k = 0; k <= ticks; k++) { const i = Math.round((k / Math.max(1, ticks)) * (n - 1)); s += `<text class="ax" x="${X(i)}" y="${h - 5}" text-anchor="middle">${xfmt(x[i])}</text>`; }
  if (band) { let p = ""; for (let i = 0; i < n; i++) if (band[1][i] != null) p += `${p ? "L" : "M"}${X(i)},${Y(band[1][i])}`; for (let i = n - 1; i >= 0; i--) if (band[0][i] != null) p += `L${X(i)},${Y(band[0][i])}`; if (p) s += `<path d="${p}Z" fill="#5aa9ff22"/>`; }
  refs.forEach((r) => (s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="${r.c || "#8b95a3"}" stroke-dasharray="4 3" opacity=".85"/><text class="ax" x="${W0 - pad.r - 2}" y="${Y(r.y) - 4}" text-anchor="end" style="fill:${r.c || "#8b95a3"}">${r.label || ""}</text>`));
  const bw = Math.max(2, (iw / n) * 0.66), base = x.map(() => 0);
  series.forEach((se, k) => {
    const YY = se.axis2 ? Y2 : Y;
    if (se.bars) se.v.forEach((v, i) => { if (v == null || v === 0) return; const b0 = se.stack ? base[i] : Math.max(lo, 0), top = se.stack ? b0 + v : v, col = se.colorFn ? se.colorFn(v, i) : se.c;
      s += `<rect x="${X(i) - bw / 2}" y="${YY(top)}" width="${bw}" height="${Math.max(1, YY(b0) - YY(top))}" rx="${Math.min(4, bw / 3)}" fill="${col}"/>`; if (se.stack) base[i] += v; });
    else { const segs = []; let p = "", xs = []; se.v.forEach((v, i) => { if (v == null) { if (p) segs.push([p, xs]); p = ""; xs = []; return; } p += `${p ? "L" : "M"}${X(i).toFixed(1)},${YY(v).toFixed(1)}`; xs.push(X(i)); }); if (p) segs.push([p, xs]);
      if (se.area) segs.forEach(([sg, xx]) => (s += `<path d="${sg}L${xx[xx.length - 1]},${pad.t + ih}L${xx[0]},${pad.t + ih}Z" fill="url(#${gid}${k})"/>`));
      segs.forEach(([sg]) => (s += `<path d="${sg}" fill="none" stroke="${se.c}" stroke-width="${se.w || 2.2}" stroke-linejoin="round" stroke-linecap="round" ${se.dash ? 'stroke-dasharray="4 3"' : ""}/>`));
      if (se.dots) se.v.forEach((v, i) => { if (v != null) s += `<circle cx="${X(i)}" cy="${YY(v)}" r="${se.r || 2.8}" fill="${se.c}"/>`; }); }
  });
  s += `<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" stroke="#e8ecf1" stroke-width="1" visibility="hidden"/></svg>`;
  const el = document.createElement("div"); el.className = "chart"; el.innerHTML = s;
  const svg = el.firstChild, cross = svg.querySelector(".cross");
  const move = (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W0;
    const i = Math.max(0, Math.min(n - 1, hasBars ? Math.floor(((px - pad.l) / iw) * n) : Math.round(((px - pad.l) / iw) * (n - 1))));
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    tip.hidden = false; tip.style.left = Math.min(innerWidth - 90, Math.max(90, r.left + (X(i) / W0) * r.width)) + "px"; tip.style.top = r.top + "px";
    tip.innerHTML = `<b>${xfmt(x[i], true)}</b> ` + series.filter((se) => !se.hideTip).map((se) => `<span style="color:${se.c}">${se.label}: ${se.v[i] == null ? "–" : (se.fmt || fmt)(se.v[i])}</span>`).join(" · ");
  };
  const end = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); move(e); });
  svg.addEventListener("pointermove", (e) => { if (e.pressure > 0 || e.pointerType === "mouse") move(e); });
  ["pointerup", "pointercancel", "pointerleave"].forEach((t) => svg.addEventListener(t, end));
  return el;
}
const legend = (items) => `<div class="legend">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div>`;
const charts = {}; const slot = (id) => `<div data-chart="${id}"></div>`;
const mount = () => { for (const [id, el] of Object.entries(charts)) { const s = view.querySelector(`[data-chart="${id}"]`); if (s) s.replaceWith(el); } };

// ---------- timeframes ----------
const RANGES = [["7d", 7], ["14d", 14], ["1M", 30], ["6M", 182], ["1Y", 365]];
let range = store.get("range", "1M");
const rangePicker = () => `<div class="seg range">${RANGES.map(([k]) => `<button data-range="${k}" class="${range === k ? "on" : ""}">${k}</button>`).join("")}</div>`;
const weeksOf = (ds) => { const wk = []; for (let i = ds.length; i > 0; i -= 7) wk.unshift(ds.slice(Math.max(0, i - 7), i)); return wk; };

const METRICS = {
  readiness: { name: "Readiness", c: COL.green, fn: (d) => d.ready.score, fmt: f0, yMin: 0, yMax: 100, ev: "Heuristic", note: "Score = mean of your HRV, resting HR and (if done) check-in z-scores, mapped to 0–100. The status rule decides the colour.", fid: "RDY-4" },
  hrv: { name: "HRV (overnight)", unit: "ms", c: COL.blue, fn: (d) => d.hrv, fmt: f0, band: (d) => d.hrvBand, ev: "Adapted", note: "Shaded: your 60-day baseline ±0.5 SD. Single nights are noisy; the 7-day mean (dashed) drives readiness.", fid: "RDY-1", line7: (d) => d.hrv7 },
  rhr: { name: "Resting heart rate", unit: "bpm", c: COL.red, fn: (d) => d.rhr, fmt: f0, band: (d) => d.rhrBand, ev: "Adapted", note: "Shaded: 60-day baseline ±0.5 SD. A sustained rise above it can mean fatigue or illness.", fid: "RDY-2", line7: (d) => d.rhr7 },
  sleep: { name: "Sleep", c: COL.violet, fn: (d) => (d.total == null ? null : d.total / 60), fmt: (v) => hm(v * 60), bars: true, ref: { y: 7, label: "7 h" }, ev: "Established", note: "Garmin total sleep time, awake excluded. Dashed: 7 hours." },
  sri: { name: "Sleep regularity (SRI)", c: COL.teal, fn: (d) => d.sri, fmt: f0, ref: { y: 71.6, label: "target" }, ev: "Adapted", note: "Chance you're in the same state (asleep or awake) at the same minute 24 h apart, over 7 days.", fid: "SLP-3" },
  bb: { name: "Body Battery peak", c: COL.green, fn: (d) => d.bbHigh, fmt: f0, yMin: 0, yMax: 100, bars: true, ev: "Presentation", note: "Garmin's score, day's high (usually on waking). Shown beside readiness, never as an input: it already uses HRV and stress." },
  steps: { name: "Steps", c: COL.teal, fn: (d) => d.steps, fmt: f0, bars: true, ref: { y: 8000, label: "8k" }, ev: "Established", note: "Daily steps from Garmin. The healthspan curve flattens above 8–10k." },
  stress: { name: "Stress (all-day avg)", c: COL.amber, fn: (d) => d.stress, fmt: f0, bars: true, ev: "Presentation", note: "Garmin all-day average stress (0–100), derived from HRV. Lower is calmer." },
  load: { name: "Training load", unit: "TRIMP", c: COL.green, fn: (d) => d.load, fmt: f0, bars: true, sum: true, ev: "Adapted", note: "Daily sum of session TRIMP from your Garmin time-in-zone. 6M and 1Y show weekly totals.", fid: "LOAD-2" },
  resp: { name: "Respiration (sleep)", unit: "br/min", c: COL.teal, fn: (d) => d.resp, fmt: f1, ev: "Presentation", note: "Average breathing rate overnight. A jump of 1–2 above normal often comes before illness." },
};

function statusChip() {
  if (loadState.status === "loading") return `<span class="src">Loading…</span>`;
  if (isSample()) return `<span class="sample">SAMPLE DATA</span>`;
  const t = new Date(SRC.generated);
  return `<span class="src live">● Garmin ${t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}${loadState.msg ? " · " + loadState.msg : ""}</span>`;
}

// ---------- TODAY: the core dashboard ----------
const stateTxt = { green: "Good to go", amber: "Take care", red: "Back off", none: "No data", high: "Unusually high", insufficient: "Building baseline" };
const paceBand = (p) => (p < 0 ? "reversing" : p < 1 ? "slowing" : Math.abs(p - 1) < 0.05 ? "steady" : "accelerating");
function Home() {
  const d = M.today, R = d.ready, P = planner(M), H = healthspan(M), last = M.days.slice(-7), y = M.days[M.days.length - 2];
  const sl = d.total != null ? d : y, need = sl.sleepNeedG || P.need, stepGoal = d.stepGoal || 8000, bbNow = d.bbLatest ?? d.bbHigh, ratio = d.ratio;
  const loadCol = ratio == null ? COL.grey : ratio > 1.5 ? COL.amber : ratio < 0.8 ? COL.blue : COL.green;
  const weekLoad = last.reduce((s, q) => s + q.load, 0);
  const tile = (go, label, value, sub, sp, col) => `<div class="tile tap" data-go="${go}"><div class="row sp"><span class="tl">${label}</span><span class="tv" style="color:${col}">${value}</span></div>${sp}<div class="tsub">${sub}</div></div>`;
  const chip = (label, st, z) => `<span class="pill" style="--c:${ST_COL[st]}"><i></i>${label}${z == null ? "" : ` <b>${z > 0 ? "▲" : "▼"}${Math.abs(z).toFixed(1)}</b>`}</span>`;
  const un = M.days.slice(-3).flatMap((q) => q.acts).filter((a) => a.needsRpe);
  const ciDone = !!overrides.checkin[d.date];
  let html = `
  <section class="hero card tap" data-go="m/readiness">
    ${ring(R.score == null ? 0 : R.score / 100, ST_COL[R.status], 124, 12, `<div class="rv">${R.score ?? "–"}</div><div class="rl">readiness</div>`)}
    <div class="hero-r"><div class="muted small">${dlabel(d.date)}</div><div class="status" style="color:${ST_COL[R.status]}">${stateTxt[R.status]}</div>
      <div class="pills">${chip("HRV", R.hrv, d.hrvZ)}${chip("RHR", R.rhr, d.rhrZ == null ? null : d.rhrZ)}${chip(ciDone ? "Check-in" : "Check-in –", R.checkin, null)}</div>
      <div class="small muted">${d.flags.length ? `⚑ ${d.flags.length} flag${d.flags.length > 1 ? "s" : ""} below` : "No flags"} · Body Battery ${f0(bbNow)}</div></div>
  </section>
  <section class="rings">
    <div class="rcard tap" data-go="sleep">${ring(sl.total != null ? sl.total / need : 0, COL.violet, 78, 8, `<div class="rv2">${hm(sl.total).replace(" ", "")}</div>`)}<div class="rlab">Sleep</div><div class="rsub">${sl.total != null ? f0((sl.total / need) * 100) + "% of need" : "–"}</div></div>
    <div class="rcard tap" data-go="m/bb">${ring((bbNow ?? 0) / 100, COL.green, 78, 8, `<div class="rv2">${f0(bbNow)}</div>`)}<div class="rlab">Body Battery</div><div class="rsub">peak ${f0(d.bbHigh)}</div></div>
    <div class="rcard tap" data-go="m/steps">${ring((d.steps ?? 0) / stepGoal, COL.teal, 78, 8, `<div class="rv2">${d.steps >= 10000 ? f1(d.steps / 1000) + "k" : f0(d.steps)}</div>`)}<div class="rlab">Steps</div><div class="rsub">of ${f0(stepGoal)}</div></div>
    <div class="rcard tap" data-go="training">${ring(ratio == null ? 0 : ratio / 2, loadCol, 78, 8, `<div class="rv2">${f2(ratio)}×</div>`)}<div class="rlab">Load</div><div class="rsub">vs normal</div></div>
  </section>
  <section class="tiles">
    ${tile("m/hrv", "HRV", `${f0(d.hrv ?? y.hrv)}<small> ms</small>`, `7d ${f0(d.hrv7)}${d.hrvBand ? ` · base ${f0(d.hrvBand[0])}–${f0(d.hrvBand[1])}` : ""}`, spark(M.days.slice(-14).map((q) => q.hrv), COL.blue, { band: d.hrvBand }), ST_COL[R.hrv])}
    ${tile("m/rhr", "Resting HR", `${f0(d.rhr ?? y.rhr)}<small> bpm</small>`, `7d ${f1(d.rhr7)} · base ${f1(d.rhrBase)}`, spark(M.days.slice(-14).map((q) => q.rhr), COL.red, { band: d.rhrBand }), ST_COL[R.rhr])}
    ${tile("m/stress", "Stress", f0(d.stress ?? y.stress), "all-day avg · 14 days", spark(M.days.slice(-14).map((q) => q.stress), COL.amber, { bars: true }), COL.amber)}
    ${tile("m/sri", "Sleep regularity", f0(d.sri), `bed ${clock(sl.onset)} · wake ${clock(sl.wake)}`, spark(M.days.slice(-14).map((q) => q.sri), COL.teal), COL.teal)}
  </section>
  <section class="duo">
    <div class="card tap" data-go="healthspan"><div class="tl">Healthspan age</div><div class="big num">${f1(H.hsAge)}</div><div class="small ${H.hsAge <= H.age ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} yrs ${H.hsAge <= H.age ? "younger" : "older"}</div>
      <div class="pace mini"><span class="m" style="left:${((H.pace + 1) / 4) * 100}%"></span></div><div class="tsub">pace ${f2(H.pace)}× · ${paceBand(H.pace)}</div></div>
    <div class="card tap" data-go="sleep"><div class="tl">Tonight</div><div class="big num">${clock(P.bedtime)}</div><div class="small muted">bed, for ${clock(P.wakeTarget)} wake</div><div class="tsub">need ${hm(P.need)}${P.garminNeed ? ` · Garmin ${hm(P.garminNeed)}` : ""}</div></div>
  </section>
  <h2>Last 7 days</h2><div class="card tap" data-go="training">${slot("wk")}${legend([[COL.green, "training load"], [COL.blue, "readiness"]])}</div>`;
  if (!ciDone || un.length) html += `<h2>Quick inputs <span class="muted small">optional</span></h2>`;
  if (!ciDone) html += CheckinCard();
  html += un.map((a) => `<div class="card"><div>${ICON[a.cat]} <b>${esc(a.name || CATS[a.cat])}</b> <span class="muted small">${dlabel(a.date)} · ${Math.round(a.dur)} min</span></div>
    <div class="small muted">Wrist HR under-reads lifting. How hard was it? (1–10)</div><div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}">${v}</button>`).join("")}</div></div>`).join("");
  html += `<h2>Recent sessions</h2><div class="card">${M.acts.slice(-3).reverse().map(actRow).join("") || '<div class="muted small">No sessions yet.</div>'}</div>`;
  if (d.flags.length) html += `<h2>Flags</h2>` + d.flags.map((fl) => `<div class="flag ${fl.kind}">${fl.kind === "outlier" ? `${fl.label} unusual today (${sgn(fl.z)} SD)` : fl.kind === "drift" ? `${fl.label} drifting ${fl.z > 0 ? "up" : "down"} 3 days` : fl.label} <span class="small muted">${W("FLAG-1", "rule")}</span></div>`).join("");
  view.innerHTML = html + Footer();
  charts.wk = chart({ x: last.map((q) => q.date), xfmt: (s, full) => (full ? dlabel(s) : wday(s)), h: 130, y2: { min: 0, max: 100, fmt: f0 },
    series: [{ v: last.map((q) => q.load), c: COL.green, label: "Load", bars: true, fmt: f0 }, { v: last.map((q) => q.ready.score), c: COL.blue, label: "Readiness", axis2: true, dots: true, fmt: f0 }], fmt: f0 });
  mount(); bindCheckin(); bindRpe();
}
const actRow = (a) => `<div class="act" data-go="act/${a.id}"><div class="ic" style="background:${CAT_COL[a.cat]}26">${ICON[a.cat]}</div><div class="grow"><div><b>${esc(a.name || CATS[a.cat])}</b>${a.pr ? " 🏅" : ""}</div>
  <div class="small muted">${dlabel(a.date)} · ${Math.round(a.dur)} min${a.dist ? ` · ${a.dist.toFixed(1)} km` : ""}${a.avgHR ? ` · ${f0(a.avgHR)} bpm` : ""}</div></div>
  <div class="small num" style="text-align:right"><b>${f0(a.load)}</b><br><span class="muted">${a.needsRpe ? "rate it" : "load"}</span></div></div>`;

// ---------- check-in: optional, 2 items + 3 more ----------
const CI = [["energy", "Energy", "1 drained · 5 fresh"], ["soreness", "Soreness", "1 very sore · 5 none"]];
const CI_MORE = [["motivation", "Motivation", "1 none · 5 keen"], ["stress", "Stress", "1 high · 5 relaxed"], ["wellbeing", "Wellbeing", "1 low · 5 great"]];
let ciDraft = {}, ciMore = false;
function CheckinCard() {
  const row = ([k, l, hint]) => `<div class="ci-item"><div class="row sp small"><span>${l}</span><span class="muted">${hint}</span></div><div class="ci-scale" data-ci="${k}">${[1, 2, 3, 4, 5].map((v) => `<button data-v="${v}" class="${ciDraft[k] === v ? "on" : ""}">${v}</button>`).join("")}</div></div>`;
  return `<div class="card" id="ci"><div class="row sp"><b>Morning check-in</b><span class="small muted">2 taps</span></div>${CI.map(row).join("")}${ciMore ? CI_MORE.map(row).join("") : `<button class="link" id="ciMore">+ 3 more (optional)</button>`}
    <button class="btn" id="ciSave" style="width:100%;margin-top:8px">Save</button></div>`;
}
function bindCheckin() {
  view.querySelectorAll("[data-ci]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; ciDraft[g.dataset.ci] = +b.dataset.v; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
  const m = $("#ciMore"); if (m) m.onclick = () => { ciMore = true; render(); };
  const s = $("#ciSave"); if (s) s.onclick = () => { if (!ciDraft.energy || !ciDraft.soreness) { s.textContent = "Tap energy and soreness first"; return; }
    overrides.checkin[M.today.date] = { ...ciDraft }; store.set("checkin", overrides.checkin); ciDraft = {}; ciMore = false; rebuild(); render(); };
}
function bindRpe() {
  view.querySelectorAll("[data-rpe]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return;
    overrides.rpe[g.dataset.rpe] = +b.dataset.v; store.set("rpe", overrides.rpe); b.classList.add("on"); setTimeout(() => { rebuild(); render(); }, 250); }));
}

// ---------- metric page with timeframe picker ----------
function Metric(key) {
  const m = METRICS[key]; if (!m) { location.hash = ""; return; }
  const nDays = RANGES.find((r) => r[0] === range)[1], ds = M.days.slice(-nDays), weekly = nDays > 31;
  let x, v, band = null;
  if (!weekly) { x = ds.map((d) => d.date); v = ds.map(m.fn); if (m.band) band = [ds.map((d) => (m.band(d) ? m.band(d)[0] : null)), ds.map((d) => (m.band(d) ? m.band(d)[1] : null))]; }
  else { const wk = weeksOf(ds); x = wk.map((w) => w[0].date);
    v = wk.map((w) => (m.sum ? w.reduce((s, d) => s + (m.fn(d) || 0), 0) : mean(w.map(m.fn))));
    if (!m.sum) { const mm = (w, f) => { const a = w.map(m.fn).filter((q) => q != null); return a.length ? f(...a) : null; }; band = [wk.map((w) => mm(w, Math.min)), wk.map((w) => mm(w, Math.max))]; } }
  const ser = [];
  if (m.bars && (!weekly || m.sum)) ser.push({ v, c: m.c, label: weekly ? "Week" : "Day", bars: true, fmt: m.fmt, colorFn: key === "sleep" ? (q) => (q >= 7 ? COL.violet : "#7b62b8") : null });
  else ser.push({ v, c: m.c, label: weekly ? "Weekly avg" : "Day", area: true, dots: nDays <= 14 || weekly, fmt: m.fmt });
  if (m.line7 && !weekly) ser.push({ v: ds.map(m.line7), c: "#e8ecf1", label: "7-day", w: 1.5, dash: true, fmt: m.fmt });
  charts.main = chart({ x, series: ser, band, refs: m.ref ? [{ ...m.ref, c: COL.amber }] : [], fmt: m.fmt, yMin: m.yMin, yMax: m.yMax, h: 210, xfmt: (s, full) => (full ? (weekly ? "w/c " + short(s) : dlabel(s)) : nDays <= 7 ? wday(s) : short(s)) });
  const cur = ds.map(m.fn).filter((q) => q != null), prev = M.days.slice(-2 * nDays, -nDays).map(m.fn);
  const avg = mean(cur), pavg = mean(prev), chg = avg != null && pavg ? ((avg - pavg) / pavg) * 100 : null;
  const st = (l, val) => `<div class="stat"><div class="l">${l}</div><div class="v">${val}</div></div>`;
  view.innerHTML = `<div class="row sp" style="margin-top:4px"><button class="btn ghost sm" data-back>‹ Back</button>${badge(m.ev)}</div>
  <h1 class="ptitle">${m.name}</h1><div style="margin-bottom:10px">${rangePicker()}</div>
  <div class="card">${slot("main")}<div class="small muted" style="margin-top:4px">${weekly ? (m.sum ? "Weekly totals." : "Weekly average; shaded = that week's range.") : "Daily values" + (m.band ? "; shaded = your baseline." : ".")} Drag to read values.</div></div>
  <div class="grid3">${st(m.sum ? "Daily avg" : "Average", m.fmt(avg) + (m.unit ? ` <small>${m.unit}</small>` : ""))}${st("Low – high", cur.length ? `${m.fmt(Math.min(...cur))}–${m.fmt(Math.max(...cur))}` : "–")}${st(`vs prior ${range}`, chg == null ? "–" : `<span class="${chg > 0 ? "c-amber" : "c-blue"}">${sgn(chg, 0)}%</span>`)}</div>
  <div class="card small muted" style="margin-top:10px">${m.note}${m.fid ? ` ${W(m.fid, "Workings")}` : ""}</div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-range]").forEach((b) => (b.onclick = () => { range = b.dataset.range; store.set("range", range); render(); }));
}

// ---------- SLEEP ----------
const plannerInputs = (P) => ({ "Habitual (median 28n)": hm(P.habitual), "Baseline need B": hm(P.B), "7-day shortfall": hm(P.shortfall), "Debt term": f0(P.debt) + " min", Need: hm(P.need), "Sleep efficiency": f2(P.SE), "Wake target": clock(P.wakeTarget), "Usual bedtime": clock(P.usualRel), Unclamped: clock(P.raw) });
const miniTile = (go, l, v, c, vals) => `<div class="tile tap" data-go="${go}"><div class="row sp"><span class="tl">${l}</span><span class="tv" style="color:${c}">${v}</span></div>${spark(vals, c)}<div class="tsub">30 days ›</div></div>`;
function Sleep() {
  const P = planner(M), d = M.today.total != null ? M.today : M.days[M.days.length - 2], ds = M.days.slice(-14);
  const hrs = (k) => ds.map((q) => (q[k] == null ? null : q[k] / 60));
  charts.dur = chart({ x: ds.map((q) => q.date), xfmt: (s, f) => (f ? dlabel(s) : wday(s)), h: 150, fmt: (v) => v.toFixed(0) + "h",
    series: [{ v: hrs("deep"), c: "#4b63ff", label: "Deep", bars: true, stack: true, fmt: (v) => hm(v * 60) }, { v: hrs("light"), c: "#8a97ff", label: "Light", bars: true, stack: true, fmt: (v) => hm(v * 60) }, { v: hrs("rem"), c: COL.violet, label: "REM", bars: true, stack: true, fmt: (v) => hm(v * 60) }],
    refs: [{ y: 7, label: "7 h", c: COL.amber }] });
  const on = ds.map((q) => q.onset).filter((q) => q != null), wk = ds.map((q) => q.wake).filter((q) => q != null);
  const lo = Math.floor((Math.min(...on) - 30) / 60) * 60, hi = Math.ceil((Math.max(...wk) + 30) / 60) * 60;
  const win = `<div class="win">${ds.map((q) => `<div class="wrow"><span class="wl">${wday(q.date)}</span><div class="wtrack">${q.onset == null ? "" : `<i style="left:${((q.onset - lo) / (hi - lo)) * 100}%;width:${((q.wake - q.onset) / (hi - lo)) * 100}%"></i>`}</div></div>`).join("")}
    <div class="scalelbl" style="margin-left:26px"><span>${clock(lo)}</span><span>${clock((lo + hi) / 2)}</span><span>${clock(hi)}</span></div></div>`;
  const stg = d.total ? [["Deep", d.deep, "#4b63ff"], ["Light", d.light, "#8a97ff"], ["REM", d.rem, COL.violet], ["Awake", d.awake, "#5a6373"]] : [];
  const stTot = stg.reduce((s, q) => s + (q[1] || 0), 0) || 1;
  view.innerHTML = `<h1 class="ptitle">Sleep</h1>
  <div class="card"><div class="row" style="gap:14px">${ring(d.total / (d.sleepNeedG || P.need), COL.violet, 104, 10, `<div class="rv" style="font-size:20px">${hm(d.total).replace(" ", "")}</div><div class="rl">last night</div>`)}
    <div style="flex:1;min-width:0"><div class="small muted">${clock(d.onset)} → ${clock(d.wake)}${d.garminScore ? ` · Garmin score ${d.garminScore}` : ""}</div>
    <div class="stagebar">${stg.map(([l, v, c]) => `<i style="width:${((v || 0) / stTot) * 100}%;background:${c}"></i>`).join("")}</div>
    <div class="legend">${stg.map(([l, v, c]) => `<span><i style="background:${c}"></i>${l} ${hm(v)}</span>`).join("")}</div></div></div></div>
  <div class="card"><div class="row sp"><div><div class="tl">Tonight</div><div class="big">Bed at ${W("SLP-4", clock(P.bedtime), plannerInputs(P))}</div><div class="small muted">wake ${clock(P.wakeTarget)} · need ${hm(P.need)}${P.garminNeed ? ` (Garmin: ${hm(P.garminNeed)})` : ""}</div></div><span style="font-size:30px">🌙</span></div>
    <table class="kv" style="margin-top:8px"><tr><td>Baseline need <span class="muted small">habitual ${hm(P.habitual)} + 30, min 7 h</span></td><td>${hm(P.B)}</td></tr><tr><td>Debt repayment <span class="muted small">25% of ${hm(P.shortfall)}, cap 45</span></td><td>+${f0(P.debt)} min</td></tr><tr><td>÷ sleep efficiency</td><td>${f2(P.SE)}</td></tr><tr><td>Consistency clamp</td><td>${P.clamped ? `from ${clock(P.raw)}` : "none"}</td></tr></table></div>
  <h2>Last 14 nights</h2>
  <div class="card tap" data-go="m/sleep"><div class="row sp"><b>Duration and stages</b><span class="small muted">7-night avg ${hm(d.sleep7)} ›</span></div>${slot("dur")}${legend([["#4b63ff", "Deep"], ["#8a97ff", "Light"], [COL.violet, "REM"]])}</div>
  <div class="card"><div class="row sp"><b>Bed and wake times</b><span class="small muted">SD ${f0(d.onsetSD7)} / ${f0(d.wakeSD7)} min</span></div>${win}</div>
  <div class="grid2">${miniTile("m/sri", "Regularity", f0(d.sri), COL.teal, M.days.slice(-30).map((q) => q.sri))}${miniTile("m/resp", "Respiration", f1(d.resp), COL.teal, M.days.slice(-30).map((q) => q.resp))}</div>${Footer()}`;
  mount();
}

// ---------- TRAINING ----------
let actFilter = "all";
function Training() {
  const d = M.today, l90 = M.days.slice(-90);
  charts.ac = chart({ x: l90.map((q) => q.date), h: 150, series: [{ v: l90.map((q) => q.chronic), c: COL.violet, label: "Chronic 28d", area: true, fmt: f0 }, { v: l90.map((q) => q.acute), c: COL.blue, label: "Acute 7d", fmt: f0 }], fmt: f0 });
  const weeks = weeksOf(M.days.slice(-84));
  const cats = Object.keys(CATS).filter((c) => M.acts.some((a) => a.cat === c));
  charts.wk = chart({ x: weeks.map((w) => w[0].date), h: 160, series: cats.map((c) => ({ v: weeks.map((w) => w.flatMap((q) => q.acts).filter((a) => a.cat === c).reduce((s, a) => s + a.load, 0)), c: CAT_COL[c], label: CATS[c], bars: true, stack: true, fmt: f0 })), fmt: f0, xfmt: (s, f) => (f ? "w/c " + short(s) : short(s)) });
  const z = [0, 0, 0, 0, 0]; M.days.slice(-28).flatMap((q) => q.acts).forEach((a) => a.zones.forEach((s, k) => (z[k] += s / 60)));
  const zt = z.reduce((s, q) => s + q, 0) || 1, zc = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const list = M.acts.slice().reverse().filter((a) => actFilter === "all" || a.cat === actFilter).slice(0, 30);
  const rcol = d.ratio > 1.5 ? COL.amber : d.ratio < 0.8 ? COL.blue : COL.green;
  view.innerHTML = `<h1 class="ptitle">Training</h1>
  <div class="card"><div class="row" style="gap:14px">${ring(d.ratio == null ? 0 : d.ratio / 2, rcol, 100, 10, `<div class="rv">${f2(d.ratio)}×</div><div class="rl">vs normal</div>`)}
    <div style="flex:1;min-width:0"><div class="tl">Load against your normal ${badge("Adapted")}</div><div class="small muted">Acute ${f0(d.acute)} vs chronic ${f0(d.chronic)} TRIMP/day. Descriptive only, never injury risk. ${W("LOAD-4", "Formula")}</div></div></div>
    ${slot("ac")}${legend([[COL.blue, "Acute 7d"], [COL.violet, "Chronic 28d"]])}</div>
  <div class="card tap" data-go="m/load"><div class="row sp"><b>Weekly load by sport</b><span class="small muted">12 weeks ›</span></div>${slot("wk")}${legend(cats.map((c) => [CAT_COL[c], CATS[c]]))}</div>
  <div class="card"><div class="row sp"><b>Time in zones · 28 days</b><span class="small muted">${f0(zt)} min</span></div><div class="zstack">${z.map((q, k) => `<i style="width:${(q / zt) * 100}%;background:${zc[k]}"></i>`).join("")}</div>
    <div class="legend">${z.map((q, k) => `<span><i style="background:${zc[k]}"></i>Z${k + 1} ${f0(q)}′</span>`).join("")}</div><div class="small muted">Garmin zones${M.Z.method === "LACTATE_THRESHOLD" ? " (lactate threshold)" : ""}: ${M.Z.floors.join(" / ")} bpm.</div></div>
  <h2>Sessions</h2><div class="seg" id="af" style="margin-bottom:8px;flex-wrap:wrap">${["all", ...cats].map((c) => `<button data-c="${c}" class="${actFilter === c ? "on" : ""}">${c === "all" ? "All" : CATS[c]}</button>`).join("")}</div>
  <div class="card">${list.map(actRow).join("")}</div>
  <h2>Records${actFilter !== "all" ? " · " + CATS[actFilter] : ""}</h2>${Records(actFilter === "all" ? (cats.includes("padel") ? "padel" : cats[0]) : actFilter)}${Footer()}`;
  mount();
  $("#af").onclick = (e) => { const b = e.target.closest("button"); if (b) { actFilter = b.dataset.c; render(); } };
}
const REC = [["Longest", (a) => a.dur, (v) => Math.round(v) + " min"], ["Longest distance", (a) => a.dist, (v) => v.toFixed(2) + " km"], ["Highest load", (a) => a.load, f0], ["Highest avg HR", (a) => a.avgHR, (v) => f0(v) + " bpm"], ["Most zone 4–5", (a) => a.z45, (v) => f1(v) + " min"]];
function recordsFor(cat) { const as = M.acts.filter((a) => a.cat === cat); return REC.map(([l, fn, fmt]) => { let best = null; for (const a of as) { const v = fn(a); if (v != null && (!best || v > best.v)) best = { a, v }; } return best && { l, fmt, ...best }; }).filter(Boolean); }
function Records(cat) { if (!cat) return ""; return `<div class="card"><div class="small muted" style="margin-bottom:4px">${ICON[cat]} ${CATS[cat]} · last ${M.days.length} days</div><table class="kv">${recordsFor(cat).map((r) => `<tr><td>${r.l}</td><td><span class="w" data-go="act/${r.a.id}">${r.fmt(r.v)}</span> <span class="muted small">${short(r.a.date)}</span></td></tr>`).join("")}</table></div>`; }

let cmpN = 5;
function Activity(id) {
  const a = M.acts.find((q) => q.id === id); if (!a) { location.hash = "training"; return; }
  const prev = M.acts.filter((q) => q.cat === a.cat && q.n < a.n).slice(-cmpN);
  const met = [["Duration", (q) => q.dur, (v) => Math.round(v) + " min"], ["Load (TRIMP)", (q) => q.load, f0], ["Garmin load", (q) => q.gLoad, f0], ["Avg HR", (q) => q.avgHR, f0], ["Max HR", (q) => q.maxHR, f0], ["Zone 4–5", (q) => q.z45, (v) => f1(v) + " min"], ["Calories", (q) => q.kcal, f0]];
  if (a.dist) met.splice(1, 0, ["Distance", (q) => q.dist, (v) => v.toFixed(2) + " km"], ["Pace", (q) => (q.speed ? 1000 / q.speed / 60 : null), (v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}/km`]);
  const ord = (k) => k + (k % 10 === 1 && k !== 11 ? "st" : k % 10 === 2 && k !== 12 ? "nd" : k % 10 === 3 && k !== 13 ? "rd" : "th");
  const rows = met.map(([l, fn, fmt]) => { const v = fn(a), pv = prev.map(fn).filter((q) => q != null); if (v == null) return ""; const m = mean(pv), rank = pv.filter((q) => q > v).length + 1, all = pv.concat(v);
    const pos = (v - Math.min(...all)) / ((Math.max(...all) - Math.min(...all)) || 1);
    return `<tr><td>${l}<div class="cmpbar"><i style="left:${pos * 100}%"></i></div></td><td><b>${fmt(v)}</b><br><span class="small muted">avg ${m == null ? "–" : fmt(m)}${pv.length ? ` · ${ord(rank)} of ${pv.length + 1}` : ""}</span></td></tr>`; }).join("");
  const zt = a.zones.reduce((s, q) => s + q, 0) || 1, typZ = [0, 1, 2, 3, 4].map((k) => mean(prev.map((q) => q.zones[k] / (q.zones.reduce((s, z) => s + z, 0) || 1)))), zc = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const pm = mean(prev.map((q) => q.dur)), ph = mean(prev.map((q) => q.avgHR));
  const summary = prev.length ? `${a.dur > pm * 1.1 ? "Longer than usual" : a.dur < pm * 0.9 ? "Shorter than usual" : "About your usual length"}${a.avgHR && ph ? `; average HR ${f0(a.avgHR)} against your usual ${f0(ph)}` : ""}.` : "First session of this type in the window.";
  const te = (v, l) => (v == null ? "" : `<div class="tecell">${ring(v / 5, v >= 4 ? COL.orange : v >= 3 ? COL.green : COL.blue, 64, 7, `<div class="rv2">${v.toFixed(1)}</div>`)}<div class="rsub">${l}</div></div>`);
  if (a.hr) { const rs = (hr) => Array.from({ length: 100 }, (_, i) => hr[Math.floor((i / 100) * hr.length)]); charts.hr = chart({ x: Array.from({ length: 100 }, (_, i) => Math.round((i / 99) * a.dur)), xfmt: (m) => m + "′", series: [{ v: rs(a.hr), c: COL.red, label: "HR", area: true, fmt: f0 }], fmt: f0 }); }
  view.innerHTML = `<div class="row" style="margin-top:4px"><button class="btn ghost sm" data-back>‹ Back</button></div>
  <div class="card" style="margin-top:10px"><div class="mid">${ICON[a.cat]} ${esc(a.name || CATS[a.cat])}</div><div class="small muted">${dlabel(a.date)} · ${clock(a.start)} · ${Math.round(a.dur)} min${a.teLabel ? " · " + a.teLabel.toLowerCase().replace(/_/g, " ") : ""}</div>
    <div class="row" style="gap:6px;margin-top:12px;justify-content:space-around">
      <div class="tecell">${ring(Math.min(1, a.load / 200), COL.green, 64, 7, `<div class="rv2">${f0(a.load)}</div>`)}<div class="rsub">${W(a.loadFromRpe ? "LOAD-3" : "LOAD-2", "load")}</div></div>
      ${te(a.aeTE, "aerobic TE")}${te(a.anTE, "anaerobic TE")}
      ${a.bbImpact != null ? `<div class="tecell"><div class="bbimp ${a.bbImpact < 0 ? "c-amber" : "c-green"}">${a.bbImpact > 0 ? "+" : ""}${a.bbImpact}</div><div class="rsub">Body Battery</div></div>` : ""}</div>
    <p class="small">${summary}</p>
    <div class="small muted">${a.hrWeak ? (a.rpe == null ? "Wrist HR under-reads this kind of session. Rate it to correct the load (1–10):" : `You rated it ${a.rpe}. Load uses the higher of TRIMP and RPE × min × ${STRENGTH_K}.`) : "Load comes from your HR zones. Rating is optional:"}</div>
    <div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}" class="${a.rpe === v ? "on" : ""}">${v}</button>`).join("")}</div></div>
  ${a.hr ? `<div class="card"><b>Heart rate</b>${slot("hr")}</div>` : ""}
  <div class="card"><b>Time in zones</b> <span class="small muted">white tick = your typical</span>${a.zones.map((z, k) => `<div class="row small" style="margin-top:7px"><span style="width:24px">Z${k + 1}</span><div class="bar" style="flex:1;position:relative"><i style="width:${(z / zt) * 100}%;background:${zc[k]}"></i>${typZ[k] != null ? `<span class="typ" style="left:${typZ[k] * 100}%"></span>` : ""}</div><span class="num" style="width:78px;text-align:right">${f1(z / 60)}′ · ${f0((z / zt) * 100)}%</span></div>`).join("")}</div>
  <div class="card"><div class="row sp"><b>Against your last ${cmpN}</b><div class="seg" id="cmp">${[5, 10].map((k) => `<button data-n="${k}" class="${cmpN === k ? "on" : ""}">${k}</button>`).join("")}</div></div><table class="kv" style="margin-top:6px">${rows}</table></div>${Footer()}`;
  mount(); bindRpe();
  $("#cmp").onclick = (e) => { const b = e.target.closest("button"); if (b) { cmpN = +b.dataset.n; render(); } };
}

// ---------- HEALTHSPAN ----------
function Healthspan() {
  const H = healthspan(M), lever = biggestLever(M), avail = M.days.length;
  const pts = []; for (let w = 25; w >= 0; w--) { const idx = M.days.length - 1 - w * 7; if (idx < 60) continue; const h = healthspan(M, idx); pts.push({ date: M.days[idx].date, hs: h.hsAge, age: h.age }); }
  charts.hsl = chart({ x: pts.map((p) => p.date), h: 150, series: [{ v: pts.map((p) => p.hs), c: COL.green, label: "Healthspan age", area: true, fmt: f1 }, { v: pts.map((p) => p.age), c: "#8b95a3", label: "Actual age", dash: true, fmt: f1 }], fmt: f1 });
  const fac = (f) => {
    const p6 = H.s6.parts[f.id], p30 = H.s30.parts[f.id], [a, b] = f.scale, pos = (v) => (v == null ? null : Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100))), push = p30.adjDt - p6.adjDt;
    return `<div class="fac tap" data-factor="${f.id}"><div class="row sp"><span>${f.name}</span><span class="num ${p6.adjDt < -0.05 ? "c-green" : p6.adjDt > 0.05 ? "c-amber" : "muted"}">${p6.v == null ? "no entry" : sgn(p6.adjDt) + " yr"} ${p6.v == null ? "" : Math.abs(push) < 0.05 ? "→" : push < 0 ? "↘" : "↗"}</span></div>
      ${p6.v == null ? `<div class="small muted">Add it under ⚙︎ to count it. No entry, no effect.</div>` : `<div class="hsbar"><span class="m" style="left:${pos(p6.v)}%">▼</span>${p30.v != null ? `<span class="m b" style="left:${pos(p30.v)}%">▲</span>` : ""}</div><div class="row sp small muted"><span>${f.fmt(p6.v)} · 30d ${f.fmt(p30.v)}</span><span>target ${f.id === "vo2" ? "≥ " + f0(vo2Target(H.age, M.cfg.sex)) : f.target}</span></div>`}</div>`;
  };
  const younger = H.hsAge <= H.age;
  view.innerHTML = `<h1 class="ptitle">Healthspan ${badge("Adapted")}</h1>
  <div class="card"><div class="row" style="gap:16px">${ring(Math.max(0.04, Math.min(1, 0.5 + (H.age - H.hsAge) / 20)), younger ? COL.green : COL.amber, 120, 11, `<div class="rv">${f1(H.hsAge)}</div><div class="rl">years</div>`)}
    <div style="min-width:0"><div class="mid ${younger ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} years ${younger ? "younger" : "older"}</div><div class="small muted">than your age, ${f0(H.age)}. ${W("HS-2", "Workings", { "Adjusted sum": sgn(H.s6.adj, 2) + " yr", "Unadjusted sum": sgn(H.s6.raw, 2) + " yr" })}</div></div></div>
    <div class="tl" style="margin-top:14px">Pace of ageing: ${W("HS-3", f2(H.pace) + "×", { "Δt 30d": sgn(H.s30.adj, 2), "Δt 6m": sgn(H.s6.adj, 2) })} · ${paceBand(H.pace)}</div>
    <div class="pace"><span class="m" style="left:${((H.pace + 1) / 4) * 100}%"></span></div><div class="scalelbl"><span>−1×</span><span>0</span><span>1×</span><span>2×</span><span>3×</span></div>
    ${avail < 182 ? `<div class="small c-amber">Only ${avail} days of data; the score wants 6 months.</div>` : ""}</div>
  <div class="card"><b>Trend</b>${slot("hsl")}${legend([[COL.green, "Healthspan age"], ["#8b95a3", "Actual age"]])}</div>
  ${lever ? `<div class="card lever"><div class="tl">Biggest lever ${badge("Heuristic")}</div><div class="mid">${lever.f.leverTxt}</div><div class="small muted">${lever.f.name}: ${sgn(lever.gain, 2)} years, read off the curve.</div></div>` : ""}
  ${["Sleep", "Activity", "Fitness"].map((g) => `<h2>${g}</h2><div class="card">` + HS_FACTORS.filter((f) => f.group === g).map(fac).join("") + "</div>").join("")}
  <div class="card small muted">An effective age: a guideline-meeting person with the same all-cause mortality risk. Not biological age or life expectancy. Rebuilt from the cited studies, so values differ from WHOOP's. Zone time uses your Garmin zones 1–3 and 4–5. ▼ 6-month · ▲ 30-day.</div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-factor]").forEach((el) => (el.onclick = () => factorSheet(el.dataset.factor, H)));
}
function factorSheet(id, H) {
  const f = HS_FACTORS.find((q) => q.id === id), p = H.s6.parts[id], [a, b] = f.scale, lo = Math.min(a, b), hi = Math.max(a, b);
  const xs = Array.from({ length: 60 }, (_, i) => lo + ((hi - lo) * i) / 59), ys = xs.map((x) => factorHR(f, x, H.age, M.cfg.sex));
  const near = p.v == null ? -1 : xs.reduce((bi, x, i) => (Math.abs(x - p.v) < Math.abs(xs[bi] - p.v) ? i : bi), 0);
  sheet(`<h3>${f.name} ${badge(f.ev)}</h3><div class="small muted">Hazard ratio vs someone meeting the target (1.00). Source: ${f.src}.</div><div id="fc"></div>
    <table class="kv"><tr><td>Your 6-month value</td><td>${p.v == null ? "no entry" : f.fmt(p.v)}</td></tr><tr><td>Hazard ratio</td><td>${f2(p.hr)}</td></tr><tr><td>Contribution</td><td>${sgn(p.adjDt, 2)} yr</td></tr></table>`);
  $("#fc").appendChild(chart({ x: xs, xfmt: (v) => (hi > 1000 ? Math.round(v / 1000) + "k" : f0(v)), h: 150, series: [{ v: ys, c: COL.blue, label: "HR", fmt: f2 }, { v: ys.map((q, i) => (i === near ? q : null)), c: COL.green, label: "You", dots: true, r: 6, hideTip: true }], refs: [{ y: 1, label: "1.00" }], fmt: f2 }));
}

// ---------- settings ----------
function Inputs() {
  const k = store.get("k", null);
  sheet(`<h3>Settings</h3>
  <div class="${isSample() ? "notice" : "notice ok"}">${isSample() ? `Showing <b>sample data</b>.${loadState.msg ? " " + esc(loadState.msg) + "." : ""} Open your private link once on this phone to load your Garmin data.` : `Live Garmin data: ${M.days.length} days, ${M.acts.length} activities. Your inputs stay on this phone.`}</div>
  <label class="f"><span>Birth year <span class="muted small">${SRC.age ? `(Garmin age ${SRC.age})` : ""}</span></span><input type="number" id="i-by" value="${cfg.birthYear ?? ""}" placeholder="auto"></label>
  <label class="f">Sex <select id="i-sex"><option ${cfg.sex !== "female" ? "selected" : ""}>male</option><option ${cfg.sex === "female" ? "selected" : ""}>female</option></select></label>
  <label class="f"><span>VO₂ max <span class="muted small">(not in Garmin API)</span></span><input type="number" id="i-vo2" value="${cfg.vo2 ?? ""}" placeholder="none"></label>
  <label class="f"><span>Body fat % <span class="muted small">${SRC.bodyFat ? `(scale ${SRC.bodyFat}%, ${SRC.bodyFatDate})` : ""}</span></span><input type="number" id="i-bf" value="${cfg.bodyFat ?? ""}" placeholder="${SRC.bodyFat ?? "none"}"></label>
  <label class="f">Bedtime load term (+15 min) <input type="checkbox" id="i-lt" ${cfg.loadTerm ? "checked" : ""}></label>
  <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn" id="i-save">Save</button>${k ? `<button class="btn ghost" id="i-sync">Sync now</button>` : ""}<button class="btn ghost" data-go="formulas">Formula log</button><button class="btn ghost" id="i-reset">Clear my entries</button></div>`);
  $("#i-save").onclick = () => { const n = (id) => { const v = $(id).value; return v === "" ? null : +v; }; cfg = { ...cfg, birthYear: n("#i-by"), sex: $("#i-sex").value, vo2: n("#i-vo2"), bodyFat: n("#i-bf"), loadTerm: $("#i-lt").checked }; store.set("cfg", cfg); rebuild(); closeSheet(); render(); };
  $("#i-reset").onclick = () => { overrides = { rpe: {}, checkin: {} }; store.set("rpe", {}); store.set("checkin", {}); cfg = { ...DEFAULT_CONFIG }; store.set("cfg", {}); rebuild(); closeSheet(); render(); };
  const sy = $("#i-sync"); if (sy) sy.onclick = () => { sy.textContent = "Syncing…"; loadData(true); };
}
$("#inputsBtn").onclick = () => { if (M) Inputs(); };
function Formulas() { view.innerHTML = `<div class="row" style="margin-top:4px"><button class="btn ghost sm" data-back>‹ Back</button></div><h1 class="ptitle">Formula log</h1><p class="small muted">Established: published method as published · Adapted: our inputs or thresholds · My heuristic: no published basis.</p>` + Object.entries(F).map(([id, f]) => `<div class="card"><div class="row sp"><b>${f.name}</b>${badge(f.ev)}</div><div class="small muted">${id} · ${f.v}</div><div class="formula">${esc(f.tex)}</div><div class="small muted">${esc(f.src)}</div></div>`).join("") + Footer(); }
const Footer = () => `<div class="build">${BUILD} · ${isSample() ? "sample data" : "Garmin data"} · <span class="w" data-go="formulas">formula log</span></div>`;

// ---------- router ----------
const TABS = [["", "◉", "Today"], ["sleep", "☾", "Sleep"], ["training", "⚡", "Training"], ["healthspan", "⌛", "Healthspan"]];
$("#tabs").innerHTML = TABS.map(([k, i, l]) => `<button data-go="${k}"><b>${i}</b>${l}</button>`).join("");
function render() {
  $("#srcChip").innerHTML = statusChip();
  if (!M) { view.innerHTML = `<div class="loading">${ring(0.3, COL.green, 80, 8)}<div class="muted">Loading your data…</div></div>`; return; }
  closeSheet(); workings.clear(); for (const k in charts) delete charts[k];
  const [r, arg] = location.hash.slice(1).split("/");
  const tab = r === "act" ? "training" : ["m", "formulas"].includes(r) ? "" : r || "";
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.go === tab));
  ({ "": Home, sleep: Sleep, training: Training, act: () => Activity(arg), healthspan: Healthspan, m: () => Metric(arg), formulas: Formulas }[r || ""] || Home)();
}
document.addEventListener("click", (e) => {
  const w = e.target.closest("[data-w]"); if (w) { e.stopPropagation(); e.preventDefault(); openWorkings(w.dataset.w); return; }
  if (e.target.closest("[data-back]")) { if (history.length > 1) history.back(); else location.hash = ""; return; }
  if (e.target.closest(".rpe,.ci-scale,#ci,.seg,button.btn:not([data-go])")) return;
  const g = e.target.closest("[data-go]"); if (g) { closeSheet(); const to = g.dataset.go; if (location.hash.slice(1) === to) render(); else location.hash = to; scrollTo(0, 0); }
}, true);
addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
render(); loadData();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
