import { fromGarmin, sampleData, sampleIntraday, buildModel, planner, healthspan, biggestLever, factorInputs, HS_FACTORS, factorHR, vo2Target, DEFAULT_CONFIG, CATS, MODEL, STRENGTH_K, mean, median, sd, circMean, circSD, dayNum } from "./model.js";

const BUILD = "v3.0 · build 2026-11-16";
const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");

// ---------- persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("hd." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hd." + k, JSON.stringify(v)); } catch {} },
};
let cfg = { ...DEFAULT_CONFIG, ...store.get("cfg", {}) };
let overrides = { rpe: store.get("rpe", {}), checkin: store.get("checkin", {}) };
let SRC = null, M = null, loadState = { status: "loading", msg: "" };
const rebuild = () => { M = buildModel(SRC, cfg, overrides); };
(() => { const u = new URL(location.href), k = u.searchParams.get("k"); if (k) { store.set("k", k); u.searchParams.delete("k"); history.replaceState(null, "", u.pathname + u.hash); } })();
const token = () => store.get("k", null);

async function loadData() {
  const k = token();
  if (!k) { SRC = sampleData(dayNum(new Date())); loadState = { status: "sample" }; rebuild(); render(); return; }
  const cached = store.get("raw", null);
  if (cached && !SRC) { try { SRC = fromGarmin(cached); loadState = { status: "garmin", msg: "cached" }; rebuild(); render(); } catch {} }
  try {
    const r = await fetch("/api/data", { headers: { "x-view-token": k } });
    if (!r.ok) throw new Error(r.status === 401 ? "link token not accepted" : "data fetch failed (" + r.status + ")");
    const raw = await r.json(); store.set("raw", raw); SRC = fromGarmin(raw); loadState = { status: "garmin", msg: "" };
  } catch (e) {
    if (!SRC) { SRC = sampleData(dayNum(new Date())); loadState = { status: "sample", msg: String(e.message) }; } else loadState = { status: "garmin", msg: "offline" };
  }
  rebuild(); render();
}
async function syncNow(btn) {
  if (!token()) return; if (btn) btn.textContent = "Syncing…";
  try { await fetch("/api/sync", { method: "POST", headers: { "x-view-token": token() } }); } catch {}
  await loadData();
}
async function saveInput(kind, key, value) {
  overrides[kind][key] = value; store.set(kind, overrides[kind]);
  if (SRC && SRC.inputs) SRC.inputs[kind][key] = value;
  if (token() && !isSample()) fetch("/api/input", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ kind, key, value }) }).catch(() => {});
}
const dayCache = {};
async function intraday(date) {
  if (isSample()) return sampleIntraday(M.byDate[date] || M.today);
  if (dayCache[date]) return dayCache[date];
  try { const r = await fetch("/api/day?date=" + date, { headers: { "x-view-token": token() } }); if (r.ok) return (dayCache[date] = await r.json()); } catch {}
  return { hr: [] };
}

// ---------- formatting ----------
const hm = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = Math.round(min); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const hmL = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = Math.round(min); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
const clock = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const f0 = (x) => (x == null || Number.isNaN(x) ? "–" : Math.round(x).toLocaleString("en-GB"));
const f1 = (x) => (x == null || Number.isNaN(x) ? "–" : x.toFixed(1));
const f2 = (x) => (x == null || Number.isNaN(x) ? "–" : x.toFixed(2));
const sgn = (x, d = 1) => (x == null || Number.isNaN(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(d));
const D = (s) => new Date(s + "T12:00:00Z");
const dlabel = (s) => D(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dlong = (s) => D(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const short = (s) => D(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const monthY = (s) => D(s).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
const wday = (s) => D(s).toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2);
const addDays = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isSample = () => SRC && SRC.source === "sample";
const qual = (q) => (q ? q.toLowerCase().replace(/_/g, " ") : "–");

// ---------- palette ----------
const COL = { green: "#45c48f", amber: "#e3a93b", red: "#e8685a", blue: "#6ea4f0", violet: "#9a8cf0", teal: "#4dbfc4", grey: "#3b414b", orange: "#e9874a", ink: "#e7e9ec", muted: "#868e99" };
const ST_COL = { green: COL.green, amber: COL.amber, red: COL.red, high: COL.blue, none: COL.grey, insufficient: COL.grey };
const CAT_COL = { strength: "#9a8cf0", padel: "#4dbfc4", run: "#45c48f", ride: "#e3a93b", walk: "#868e99", other: "#5b636e" };
const CAT_AB = { strength: "STR", padel: "PDL", run: "RUN", ride: "RDE", walk: "WLK", other: "ACT" };
const STG = { deep: "#4a5fd6", light: "#7f8ff0", rem: "#a98cf0", awake: "#545b66" };
const badge = (ev) => `<span class="badge b-${ev}">${ev === "Heuristic" ? "Heuristic" : ev}</span>`;

// ---------- formula log ----------
const F = {
  "LOAD-2": { name: "Session load (zone TRIMP)", v: MODEL.load, ev: "Adapted", tex: "TRIMP = Σ_zones (t_z / 60) · x · 0.64 e^(1.92 x)\nx = (HR_mid(z) − HR_rest) / (HR_max − HR_rest)\nzone mids from your Garmin zone floors", src: "Banister 1991, binned by Garmin time-in-zone" },
  "LOAD-3": { name: "Strength top-up from RPE", v: MODEL.load, ev: "Heuristic", tex: `strength load = max(TRIMP, RPE × minutes × ${STRENGTH_K})`, src: "Wrist HR misses short sets" },
  "LOAD-4": { name: "Load against your normal", v: MODEL.load, ev: "Adapted", tex: "EWMA acute (λ = 2/8) ÷ chronic (λ = 2/29)", src: "Williams 2017. Injury value disputed (Impellizzeri 2020): descriptive only" },
  "STRAIN-1": { name: "Day strain", v: "strain v1", ev: "Heuristic", tex: "T = Σ Δt · x · 0.64 e^(1.92 x) over 2-min HR samples with x ≥ 0.30\nx = (HR − RHR_day) / (HR_max − RHR_day)\nstrain = 21 · (1 − e^(−T / 120))  (0–21 scale)\ntypical = median of the last 28 days' running totals by hour", src: "Banister TRIMP applied to the whole day (spec: day strain). The 30% floor, the 0–21 mapping and k = 120 are my choices; WHOOP's formula is not published" },
  "RDY-1": { name: "HRV signal", v: MODEL.readiness, ev: "Adapted", tex: "z = (mean₇ ln HRV − mean₆₀ ln HRV) / SD₆₀\namber < −0.5, red < −1.0", src: "Vesterinen 2016; Plews 2013/2014" },
  "RDY-2": { name: "Resting HR signal", v: MODEL.readiness, ev: "Adapted", tex: "z = (mean₇ RHR − mean₆₀ RHR) / SD₆₀\namber > +0.5, red > +1", src: "Radin 2020" },
  "RDY-4": { name: "Readiness", v: MODEL.readiness, ev: "Heuristic", tex: "status: red if any signal red or two amber; amber if one amber\nsignals: HRV, resting HR, check-in (optional)\nscore = mean(z_HRV, −z_RHR, z_check-in) mapped −2…+1 → 0…100", src: "No validated composite exists; the 0–100 mapping is presentation only" },
  "SLP-2": { name: "Sleep consistency", v: MODEL.sleep, ev: "Established", tex: "midpoint = (sleep start + wake) / 2\naverages and SD on circular clock time", src: "Circular statistics; Garmin's sleep alignment shown alongside" },
  "SLP-3": { name: "Sleep Regularity Index", v: MODEL.sleep, ev: "Adapted", tex: "SRI = −100 + 200 · P(same state 24 h apart), 7 days", src: "Phillips 2017; Windred 2024" },
  "SLP-4": { name: "Bedtime planner", v: MODEL.sleep, ev: "Adapted", tex: "need = B + min(0.25 × 7-day shortfall, 45) − naps\nbedtime = wake target − need / SE, clamped usual −30/+15", src: "Klerman & Dijk 2005; Kitamura 2016" },
  "HS-2": { name: "Healthspan age", v: MODEL.healthspan, ev: "Adapted", tex: "age + Σ a_i · 10 ln HR_i (6-month means)", src: "WHOOP white-paper method; curves rebuilt from cited studies" },
  "HS-3": { name: "Pace of ageing", v: MODEL.healthspan, ev: "Adapted", tex: "pace = (0.5 + (Δt₃₀ − Δt₆ₘ)) / 0.5, clamped [−1, 3]", src: "WHOOP definition" },
  "FLAG-1": { name: "Outlier and drift flags", v: "trends v1", ev: "Heuristic", tex: "|z| ≥ 2 vs 60-day baseline; drift = 3 days ≥ 1 SD same way", src: "Heuristic" },
};
const workings = new Map(); let wid = 0;
const W = (fid, text, inputs = {}) => { const k = "w" + ++wid; workings.set(k, { fid, inputs }); return `<span class="w" data-w="${k}">${text}</span>`; };
function openWorkings(k) {
  const { fid, inputs } = workings.get(k), f = F[fid];
  sheet(`<div class="sh-h"><h3>${f.name}</h3>${badge(f.ev)}</div><div class="eyebrow">${fid} · ${f.v}</div><pre class="formula">${esc(f.tex)}</pre>
    ${Object.keys(inputs).length ? `<table class="kv">${Object.entries(inputs).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>` : ""}<p class="note">Source: ${esc(f.src)}</p>`);
}
function sheet(html) { const s = $("#sheet"); s.innerHTML = `<div class="grab"></div>${html}`; s.hidden = false; $("#sheetBg").hidden = false; s.scrollTop = 0; }
function closeSheet() { $("#sheet").hidden = true; $("#sheetBg").hidden = true; }
$("#sheetBg").onclick = closeSheet;

// ---------- primitives ----------
function ring(pct, color, size = 92, stroke = 7, inner = "") {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0));
  const ticks = Array.from({ length: 4 }, (_, i) => { const a = (i / 4) * 2 * Math.PI - Math.PI / 2; return `<line x1="${size / 2 + Math.cos(a) * (r - stroke / 2 - 3)}" y1="${size / 2 + Math.sin(a) * (r - stroke / 2 - 3)}" x2="${size / 2 + Math.cos(a) * (r - stroke / 2 - 6)}" y2="${size / 2 + Math.sin(a) * (r - stroke / 2 - 6)}" stroke="#2c323b" stroke-width="1"/>`; }).join("");
  return `<div class="ringwrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#1e232a" stroke-width="${stroke}"/>${ticks}
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="ring-in">${inner}</div></div>`;
}
function spark(vals, color, { w = 140, h = 30, band, bars = false } = {}) {
  const v = vals.map((x) => (x == null || Number.isNaN(x) ? null : x)), okv = v.filter((x) => x != null);
  if (okv.length < 2) return `<svg width="100%" height="${h}"></svg>`;
  let lo = Math.min(...okv, ...(band || [])), hi = Math.max(...okv, ...(band || [])); if (hi === lo) hi = lo + 1; if (bars) lo = Math.min(0, lo);
  const X = (i) => (bars ? ((i + 0.5) / v.length) * w : (i / (v.length - 1)) * (w - 4) + 2), Y = (x) => h - 2 - ((x - lo) / (hi - lo)) * (h - 4);
  let s = `<svg class="spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`;
  if (band) s += `<rect x="0" width="${w}" y="${Y(band[1])}" height="${Math.max(1, Y(band[0]) - Y(band[1]))}" fill="${color}" opacity=".13"/>`;
  if (bars) { const bw = (w / v.length) * 0.55; v.forEach((x, i) => { if (x != null) s += `<rect x="${X(i) - bw / 2}" y="${Y(x)}" width="${bw}" height="${Math.max(1, Y(lo) - Y(x))}" fill="${color}" opacity="${i === v.length - 1 ? 1 : 0.45}"/>`; }); }
  else { let p = ""; v.forEach((x, i) => { if (x != null) p += `${p ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`; }); const last = v.length - 1 - [...v].reverse().findIndex((x) => x != null);
    s += `<path d="${p}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><rect x="${X(last) - 2}" y="${Y(v[last]) - 2}" width="4" height="4" fill="${color}"/>`; }
  return s + "</svg>";
}

// Full chart: scrubbable; bars (stackable) or lines; baseline band; x-range shading; trend; tap-to-pick
const tip = $("#tip");
function chart({ x, series, h = 180, yMin, yMax, band, refs = [], fmt = f1, xfmt = short, y2, shade = [], onPick, ticks: tk, w }) {
  const W0 = Math.max(260, Math.round(w || 360)), pad = { l: 34, r: y2 ? 30 : 6, t: 8, b: 20 }, iw = W0 - pad.l - pad.r, ih = h - pad.t - pad.b, n = x.length;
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
  let s = `<svg viewBox="0 0 ${W0} ${h}" width="100%" height="${h}" preserveAspectRatio="none">`;
  shade.forEach(([i0, i1, c]) => (s += `<rect x="${X(i0)}" y="${pad.t}" width="${Math.max(1, X(i1) - X(i0))}" height="${ih}" fill="${c}"/>`));
  for (let k = 0; k <= 3; k++) { const v = lo + ((hi - lo) * k) / 3; s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${k === 0 ? "#2a2f37" : "#1b1f25"}"/><text class="ax" x="${pad.l - 5}" y="${Y(v) + 3}" text-anchor="end">${fmt(v)}</text>`; }
  if (y2) for (let k = 0; k <= 2; k++) { const v = y2.a + ((y2.b - y2.a) * k) / 2; s += `<text class="ax" x="${W0 - pad.r + 4}" y="${Y2(v) + 3}">${(y2.fmt || f1)(v)}</text>`; }
  const nt = tk ?? Math.min(n <= 7 ? n - 1 : n <= 14 ? 6 : 4, n - 1);
  for (let k = 0; k <= nt; k++) { const i = Math.round((k / Math.max(1, nt)) * (n - 1)); s += `<line x1="${X(i)}" x2="${X(i)}" y1="${pad.t + ih}" y2="${pad.t + ih + 3}" stroke="#2a2f37"/><text class="ax" x="${X(i)}" y="${h - 5}" text-anchor="${k === 0 && !hasBars ? "start" : k === nt && !hasBars ? "end" : "middle"}">${xfmt(x[i])}</text>`; }
  if (band) { let p = ""; for (let i = 0; i < n; i++) if (band[1][i] != null) p += `${p ? "L" : "M"}${X(i)},${Y(band[1][i])}`; for (let i = n - 1; i >= 0; i--) if (band[0][i] != null) p += `L${X(i)},${Y(band[0][i])}`; if (p) s += `<path d="${p}Z" fill="#6ea4f01c"/>`; }
  refs.forEach((r) => (s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="${r.c || COL.muted}" stroke-dasharray="3 3" opacity=".9"/><text class="ax" x="${W0 - pad.r - 2}" y="${Y(r.y) - 4}" text-anchor="end" style="fill:${r.c || COL.muted}">${r.label || ""}</text>`));
  const bw = Math.max(1.5, (iw / n) * 0.62), base = x.map(() => 0);
  series.forEach((se) => {
    const YY = se.axis2 ? Y2 : Y;
    if (se.bars) se.v.forEach((v, i) => { if (v == null || v === 0) return; const b0 = se.stack ? base[i] : Math.max(lo, 0), top = se.stack ? b0 + v : v, col = se.colorFn ? se.colorFn(v, i) : se.c;
      s += `<rect x="${X(i) - bw / 2}" y="${YY(top)}" width="${bw}" height="${Math.max(1, YY(b0) - YY(top))}" fill="${col}"${se.stack ? ' stroke="#111418" stroke-width=".6"' : ""}/>`; if (se.stack) base[i] += v; });
    else { const pts = se.v.map((v, i) => (v == null ? null : [X(i), YY(v)])); const segs = []; let cur = [];
      pts.forEach((p) => { if (!p) { if (!se.connect && cur.length) { segs.push(cur); cur = []; } return; } cur.push(p); }); if (cur.length) segs.push(cur);
      segs.forEach((sg) => { const d = sg.map((p, j) => `${j ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
        if (se.area) s += `<path d="${d}L${sg[sg.length - 1][0]},${pad.t + ih}L${sg[0][0]},${pad.t + ih}Z" fill="${se.c}" opacity=".1"/>`;
        if (se.step) { const st = sg.map((p, j) => (j ? `H${p[0].toFixed(1)}V${p[1].toFixed(1)}` : `M${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join(""); s += `<path d="${st}" fill="none" stroke="${se.c}" stroke-width="${se.w || 1.8}"/>`; }
        else s += `<path d="${d}" fill="none" stroke="${se.c}" stroke-width="${se.w || 1.8}" stroke-linejoin="round" ${se.dash ? 'stroke-dasharray="4 3"' : ""} ${se.op ? `opacity="${se.op}"` : ""}/>`; });
      if (se.dots) pts.forEach((p) => { if (p) s += `<rect x="${p[0] - (se.r || 2.4)}" y="${p[1] - (se.r || 2.4)}" width="${(se.r || 2.4) * 2}" height="${(se.r || 2.4) * 2}" fill="${se.c}"/>`; }); }
  });
  s += `<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" stroke="${COL.ink}" stroke-width=".8" visibility="hidden"/></svg>`;
  const el = document.createElement("div"); el.className = "chart" + (onPick ? " pickable" : ""); el.innerHTML = s;
  const svg = el.firstChild, cross = svg.querySelector(".cross");
  const idx = (e) => { const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W0; return Math.max(0, Math.min(n - 1, hasBars ? Math.floor(((px - pad.l) / iw) * n) : Math.round(((px - pad.l) / iw) * (n - 1)))); };
  let downAt = null, lastI = 0;
  const move = (e) => {
    const r = svg.getBoundingClientRect(), i = (lastI = idx(e));
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    tip.hidden = false; tip.style.left = Math.min(innerWidth - 90, Math.max(90, r.left + (X(i) / W0) * r.width)) + "px"; tip.style.top = r.top + "px";
    tip.innerHTML = `<b>${xfmt(x[i], true)}</b> ` + series.filter((se) => !se.hideTip).map((se) => `<span style="color:${se.c}">${se.label}: ${se.v[i] == null ? "–" : (se.fmt || fmt)(se.v[i])}</span>`).join(" · ") + (onPick ? ` <span class="tiphint">tap to open</span>` : "");
  };
  const end = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); downAt = [e.clientX, Date.now()]; move(e); });
  svg.addEventListener("pointermove", (e) => { if (e.pressure > 0 || e.pointerType === "mouse") move(e); });
  svg.addEventListener("pointerup", (e) => { end(); if (onPick && downAt && Math.abs(e.clientX - downAt[0]) < 8 && Date.now() - downAt[1] < 500) onPick(lastI); downAt = null; });
  ["pointercancel", "pointerleave"].forEach((t) => svg.addEventListener(t, end));
  return el;
}
const legend = (items) => `<div class="legend">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div>`;
const charts = {}; const slot = (id) => `<div data-chart="${id}"></div>`;
// Charts are built at the width they will be shown at, so text stays crisp and the same size on phone and tablet
const mount = () => { for (const [id, make] of Object.entries(charts)) { const s = view.querySelector(`[data-chart="${id}"]`); if (!s) continue; const p = s.parentElement, cs = getComputedStyle(p); s.replaceWith(make(p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))); } };
const sec = (t, right = "") => `<div class="sec"><span>${t}</span><i></i>${right}</div>`;
const statusChip = () => loadState.status === "loading" ? `<span class="src">loading</span>` : isSample() ? `<span class="src sample">Sample data</span>`
  : `<span class="src live">Garmin · ${SRC.generated ? new Date(SRC.generated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "–"}${loadState.msg ? " · " + loadState.msg : ""}</span>`;
const linreg = (ys) => { const p = ys.map((y, i) => [i, y]).filter(([, y]) => y != null); if (p.length < 3) return null; const mx = mean(p.map((q) => q[0])), my = mean(p.map((q) => q[1])); const b = p.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / p.reduce((s, [x]) => s + (x - mx) ** 2, 0); return { a: my - b * mx, b }; };

// ---------- TODAY ----------
const stateTxt = { green: "Ready", amber: "Take care", red: "Back off", none: "No data", high: "Unusually high", insufficient: "Building baseline" };
const paceBand = (p) => (p < 0 ? "reversing" : p < 1 ? "slowing" : Math.abs(p - 1) < 0.05 ? "steady" : "accelerating");
const typicalCurve = (date, n = 28) => { const ds = M.days.filter((d) => d.date < date && d.strainCurve).slice(-n); return ds.length >= 5 ? Array.from({ length: 24 }, (_, h) => median(ds.map((d) => d.strainCurve[h]))) : null; };
const strain21 = (T) => (T == null ? null : 21 * (1 - Math.exp(-T / 120)));
function Home() {
  const d = M.today, R = d.ready, P = planner(M), H = healthspan(M), y = M.days[M.days.length - 2];
  const sl = d.total != null ? d : y, need = sl.sleepNeedG || P.need, bbNow = d.bbLatest ?? d.bbHigh;
  const typ = typicalCurve(d.date), hr = new Date().getHours(), typNow = typ ? typ[Math.min(23, hr)] : null;
  const un = M.days.slice(-3).flatMap((q) => q.acts).filter((a) => a.needsRpe), ciDone = !!d.checkin;
  const kpi = (go, l, v, sub, c = "") => `<a class="kpi tap" data-go="${go}"><span class="kl">${l}</span><span class="kv" ${c ? `style="color:${c}"` : ""}>${v}</span><span class="ks">${sub}</span></a>`;
  const tile = (go, label, value, sub, sp) => `<a class="tile tap" data-go="${go}"><div class="row sp"><span class="kl">${label}</span><span class="tv">${value}</span></div>${sp}<div class="ks">${sub}</div></a>`;
  const sig = (l, st, z) => `<span class="sig"><i style="background:${ST_COL[st]}"></i>${l}<b>${z == null ? "—" : sgn(z)}</b></span>`;
  const big = (go, pct, col, val, lab, sub) => `<a class="big3 tap" data-go="${go}">${ring(pct, col, 104, 7, `<div class="rv">${val}</div>`)}<div class="bl">${lab}</div><div class="ks">${sub}</div></a>`;
  let html = `<div class="dash">
  <section class="panel hero">
    <div class="hero-top"><div><div class="eyebrow">${dlong(d.date)}</div><div class="status" style="color:${ST_COL[R.status]}">${stateTxt[R.status]}</div></div>
      <div class="sigs">${sig("HRV", R.hrv, d.hrvZ)}${sig("RHR", R.rhr, d.rhrZ)}${sig("Check-in", R.checkin, null)}</div></div>
    <div class="three">
      ${big("m/readiness", R.score == null ? 0 : R.score / 100, ST_COL[R.status], R.score ?? "–", "Readiness", W("RDY-4", "workings"))}
      ${big("day/" + d.date, (d.strain ?? 0) / 21, COL.orange, f1(d.strain), "Day strain", typNow != null ? `typical by now ${f1(strain21(typNow))}` : "0–21")}
      ${big("sleep", sl.total != null ? sl.total / need : 0, COL.violet, hm(sl.total), "Sleep", sl.total != null ? `${f0((sl.total / need) * 100)}% of need` : "–")}
    </div>
    <div class="kpis">${kpi("m/bb", "Body Battery", f0(bbNow), `peak ${f0(d.bbHigh)}`)}${kpi("m/steps", "Steps", f0(d.steps), `goal ${f0(d.stepGoal || 8000)}`)}${kpi("training", "Load", f2(d.ratio) + "×", "vs normal")}${kpi("m/stress", "Stress", f0(d.stress ?? y.stress), "avg today")}</div>
  </section>
  <section class="tiles">
    ${tile("m/hrv", "HRV", `${f0(d.hrv ?? y.hrv)}<small>ms</small>`, `7d ${f0(d.hrv7)}${d.hrvBand ? ` · base ${f0(d.hrvBand[0])}–${f0(d.hrvBand[1])}` : ""}`, spark(M.days.slice(-14).map((q) => q.hrv), COL.blue, { band: d.hrvBand }))}
    ${tile("m/rhr", "Resting HR", `${f0(d.rhr ?? y.rhr)}<small>bpm</small>`, `7d ${f1(d.rhr7)} · base ${f1(d.rhrBase)}`, spark(M.days.slice(-14).map((q) => q.rhr), COL.red, { band: d.rhrBand }))}
    ${tile("consistency", "Sleep timing", clock(sl.mid), `midpoint · SRI ${f0(d.sri)}`, spark(M.days.slice(-14).map((q) => (q.mid == null ? null : q.mid)), COL.teal))}
    ${tile("m/strain", "Strain", f1(d.strain ?? y.strain), "last 14 days", spark(M.days.slice(-14).map((q) => q.strain), COL.orange, { bars: true }))}
  </section>
  <section class="panel today-curve tap" data-go="day/${d.date}">${sec("Today so far", `<span class="more">day view ›</span>`)}${slot("tc")}${legend([[COL.orange, "strain, running total"], [COL.muted, "your typical day"]])}</section>
  <section class="duo">
    <a class="panel tap" data-go="healthspan"><div class="kl">Healthspan age</div><div class="huge">${f1(H.hsAge)}</div><div class="ks ${H.hsAge <= H.age ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} yrs ${H.hsAge <= H.age ? "younger" : "older"} than ${f0(H.age)}</div>
      <div class="pace mini"><span class="m" style="left:${((H.pace + 1) / 4) * 100}%"></span></div><div class="ks">pace ${f2(H.pace)}× · ${paceBand(H.pace)}</div></a>
    <a class="panel tap" data-go="sleep"><div class="kl">Tonight</div><div class="huge">${clock(P.bedtime)}</div><div class="ks">to bed, for ${clock(P.wakeTarget)}</div><div class="ks">need ${hmL(P.need)}${P.garminNeed ? ` · Garmin ${hmL(P.garminNeed)}` : ""}</div></a>
  </section>
  <section class="panel week tap" data-go="training">${sec("Last 7 days")}${slot("wk")}${legend([[COL.green, "training load"], [COL.blue, "readiness"]])}</section>
  <section class="side">`;
  if (!ciDone || un.length) html += sec("Inputs", `<span class="more">optional</span>`);
  if (!ciDone) html += CheckinCard();
  html += un.map((a) => `<div class="panel"><div class="act-h"><span class="cat" style="--c:${CAT_COL[a.cat]}">${CAT_AB[a.cat]}</span><b>${esc(a.name || CATS[a.cat])}</b><span class="ks">${dlabel(a.date)} · ${Math.round(a.dur)} min</span></div>
    <div class="ks" style="margin:6px 0">Wrist HR under-reads lifting. How hard was it?</div><div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}">${v}</button>`).join("")}</div></div>`).join("");
  html += sec("Recent sessions") + `<div class="panel list">${M.acts.slice(-4).reverse().map(actRow).join("") || '<div class="ks">No sessions yet.</div>'}</div>`;
  if (d.flags.length) html += sec("Flags") + d.flags.map((fl) => `<div class="flag ${fl.kind}">${fl.kind === "outlier" ? `${fl.label} unusual today (${sgn(fl.z)} SD)` : fl.kind === "drift" ? `${fl.label} drifting ${fl.z > 0 ? "up" : "down"} 3 days` : fl.label} ${W("FLAG-1", "rule")}</div>`).join("");
  html += `</section></div>` + Footer();
  view.innerHTML = html;
  const hrs = Array.from({ length: 24 }, (_, h) => h);
  charts.tc = (w) => chart({ w,  x: hrs, h: 120, xfmt: (h, f) => (f ? `${h}:00–${h + 1}:00` : String(h).padStart(2, "0")), ticks: 4, fmt: f1, yMin: 0,
    series: [{ v: typ ? typ.map(strain21) : hrs.map(() => null), c: COL.muted, label: "Typical", dash: true, fmt: f1 }, { v: (d.strainCurve || []).map((t, h) => (h <= hr ? strain21(t) : null)), c: COL.orange, label: "Today", area: true, fmt: f1 }] });
  const last = M.days.slice(-7);
  charts.wk = (w) => chart({ w,  x: last.map((q) => q.date), xfmt: (s, full) => (full ? dlabel(s) : wday(s)), h: 120, y2: { min: 0, max: 100, fmt: f0 },
    series: [{ v: last.map((q) => q.load), c: COL.green, label: "Load", bars: true, fmt: f0 }, { v: last.map((q) => q.ready.score), c: COL.blue, label: "Readiness", axis2: true, dots: true, fmt: f0 }], fmt: f0 });
  mount(); bindCheckin(); bindRpe();
}
const actRow = (a) => `<a class="act tap" data-go="act/${a.id}"><span class="cat" style="--c:${CAT_COL[a.cat]}">${CAT_AB[a.cat]}</span><div class="grow"><div class="an">${esc(a.name || CATS[a.cat])}${a.pr ? ' <span class="pr">PR</span>' : ""}</div>
  <div class="ks">${dlabel(a.date)} · ${Math.round(a.dur)} min${a.dist ? ` · ${a.dist.toFixed(1)} km` : ""}${a.avgHR ? ` · ${f0(a.avgHR)} bpm` : ""}</div></div><div class="num r"><b>${f0(a.load)}</b><div class="ks">${a.needsRpe ? "rate it" : "load"}</div></div></a>`;

// ---------- check-in ----------
const CI = [["energy", "Energy", "drained → fresh"], ["soreness", "Soreness", "very sore → none"]];
const CI_MORE = [["motivation", "Motivation", "none → keen"], ["stress", "Stress", "high → relaxed"], ["wellbeing", "Wellbeing", "low → great"]];
let ciDraft = {}, ciMore = false;
function CheckinCard() {
  const row = ([k, l, hint]) => `<div class="ci-item"><div class="row sp"><span>${l}</span><span class="ks">${hint}</span></div><div class="ci-scale" data-ci="${k}">${[1, 2, 3, 4, 5].map((v) => `<button data-v="${v}" class="${ciDraft[k] === v ? "on" : ""}">${v}</button>`).join("")}</div></div>`;
  return `<div class="panel" id="ci"><div class="row sp"><b>Morning check-in</b><span class="ks">feeds readiness</span></div>${CI.map(row).join("")}${ciMore ? CI_MORE.map(row).join("") : `<button class="link" id="ciMore">+ 3 more</button>`}<button class="btn" id="ciSave">Save</button></div>`;
}
function bindCheckin() {
  view.querySelectorAll("[data-ci]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; ciDraft[g.dataset.ci] = +b.dataset.v; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
  const m = $("#ciMore"); if (m) m.onclick = () => { ciMore = true; render(); };
  const s = $("#ciSave"); if (s) s.onclick = () => { if (!ciDraft.energy || !ciDraft.soreness) { s.textContent = "Tap energy and soreness first"; return; } saveInput("checkin", M.today.date, { ...ciDraft }); ciDraft = {}; ciMore = false; rebuild(); render(); };
}
function bindRpe() {
  view.querySelectorAll("[data-rpe]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; saveInput("rpe", g.dataset.rpe, +b.dataset.v); b.classList.add("on"); setTimeout(() => { rebuild(); render(); }, 200); }));
}

// ---------- DAY VIEW (granular, with time window) ----------
let dayWin = store.get("dayWin", 24), dayPan = null;
async function DayView(date) {
  const d = M.byDate[date]; if (!d) { location.hash = "day/" + M.today.date; return; }
  view.innerHTML = `<div class="loading">Loading ${dlabel(date)}…</div>`;
  const I = await intraday(date); if (location.hash.slice(1) !== "day/" + date) return;
  const idx = M.days.indexOf(d), prev = M.days[idx - 1], next = M.days[idx + 1];
  const len = dayWin * 60, maxStart = 1440 - len; if (dayPan == null || dayPan > maxStart) dayPan = dayWin === 24 ? 0 : Math.max(0, Math.min(maxStart, (date === M.today.date ? new Date().getHours() * 60 : 12 * 60) - len / 2));
  const pts = (I.hr || []).filter(([m]) => m >= dayPan && m <= dayPan + len);
  const xs = pts.map((p) => p[0]), shade = [];
  const at = (m) => { let i = xs.findIndex((x) => x >= m); return i < 0 ? xs.length - 1 : i; };
  if (xs.length) {
    if (d.wake != null) { const a = Math.max(dayPan, 0), b = Math.min(dayPan + len, d.wake); if (b > a) shade.push([at(a), at(b), "#9a8cf01f"]); }
    if (next && next.onset != null) { const a = Math.max(dayPan, 1440 + next.onset), b = dayPan + len; if (b > a) shade.push([at(a), xs.length - 1, "#9a8cf01f"]); }
    d.acts.forEach((a) => { const s0 = Math.max(dayPan, a.start), e0 = Math.min(dayPan + len, a.start + a.dur); if (e0 > s0) shade.push([at(s0), at(e0), CAT_COL[a.cat] + "33"]); });
  }
  const typ = typicalCurve(date);
  const hrVals = pts.map((p) => p[1]), hrAvg = mean(hrVals);
  const mix = [["Rest", d.restMin, "#3d5a80"], ["Low", d.stressLowMin, "#6ea4f0"], ["Medium", d.stressMedMin, COL.amber], ["High", d.stressHighMin, COL.orange], ["Activity", d.activityStressMin, "#545b66"]].filter((q) => q[1] != null);
  const mixT = mix.reduce((s, q) => s + q[1], 0) || 1;
  const prevMix = M.days.slice(Math.max(0, idx - 28), idx).filter((q) => q.dow === d.dow);
  const ev = (d.bbEv || []).map((e) => { const t = Date.parse(e.start + "Z") + e.offMin * 6e4; const m = Math.round((t - Date.parse(date + "T00:00:00Z")) / 6e4); return { ...e, m }; });
  const sleepNight = d;
  view.innerHTML = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button><div class="datenav"><button class="btn ghost sm" ${prev ? `data-go="day/${prev.date}"` : "disabled"}>‹</button><label class="datepick">${dlabel(date)}<input type="date" id="dpick" value="${date}" min="${M.days[0].date}" max="${M.today.date}"></label><button class="btn ghost sm" ${next ? `data-go="day/${next.date}"` : "disabled"}>›</button></div></div>
  <h1 class="ptitle">Day detail</h1>
  <div class="cols">
  <section class="panel wide">${sec("Heart rate", `<span class="more">${hrVals.length ? `${f0(Math.min(...hrVals))}–${f0(Math.max(...hrVals))} bpm · avg ${f0(hrAvg)}` : "no data"}</span>`)}
    <div class="seg win">${[24, 12, 6, 3, 1].map((h) => `<button data-win="${h}" class="${dayWin === h ? "on" : ""}">${h}h</button>`).join("")}</div>
    ${dayWin < 24 ? `<div class="pan"><button class="btn ghost sm" id="panL">‹</button><input type="range" id="pan" min="0" max="${maxStart}" step="15" value="${dayPan}"><button class="btn ghost sm" id="panR">›</button><span class="ks">${clock(dayPan)}–${clock(dayPan + len)}</span></div>` : ""}
    ${slot("hr")}${legend([["#9a8cf055", "sleep"], ...[...new Set(d.acts.map((a) => a.cat))].map((c) => [CAT_COL[c] + "88", CATS[c]])])}
    <div class="ks">Garmin records HR every 2 minutes outside workouts. Drag to read; pick a window above to zoom.</div></section>
  <section class="panel">${sec("Strain", `<span class="more">${W("STRAIN-1", "how it's worked out", { "Active TRIMP": f1(d.strainT), "Resting HR used": f0(I.rest || d.rhr), "Max HR used": f0(I.max || M.Z.max) })}</span>`)}
    <div class="row" style="gap:14px">${ring((d.strain ?? 0) / 21, COL.orange, 88, 7, `<div class="rv">${f1(d.strain)}</div>`)}<div><div class="ks">of 21 · ${typ ? `typical full day ${f1(strain21(typ[23]))}` : "building typical"}</div><div class="ks">Built from your heart rate all day, not just workouts: what Body Battery drains, as a number you can compare day to day.</div></div></div>${slot("st")}</section>
  <section class="panel">${sec("Body Battery", `<span class="more">+${f0(d.bbCharged)} / −${f0(d.bbDrained)}</span>`)}
    <div class="bbsplit"><div><span class="kl">charged</span><div class="bbbar"><i style="width:${Math.min(100, d.bbCharged || 0)}%;background:${COL.green}"></i></div></div><div><span class="kl">drained</span><div class="bbbar"><i style="width:${Math.min(100, d.bbDrained || 0)}%;background:${COL.orange}"></i></div></div></div>
    ${slot("bb")}<table class="kv">${ev.map((e) => `<tr><td>${clock(e.m)} ${qual(e.type)}${e.fb && e.fb !== "NONE" ? ` <span class="ks">${qual(e.fb)}</span>` : ""}</td><td class="${e.impact >= 0 ? "c-green" : "c-amber"}">${e.impact > 0 ? "+" : ""}${e.impact}</td></tr>`).join("") || `<tr><td class="ks">No events</td><td></td></tr>`}</table></section>
  <section class="panel">${sec("Stress", `<span class="more">avg ${f0(d.stress)} · peak ${f0(d.stressMax)}</span>`)}
    <div class="stack">${mix.map(([l, v, c]) => `<i style="width:${(v / mixT) * 100}%;background:${c}"></i>`).join("")}</div>
    <table class="kv">${mix.map(([l, v, c]) => { const k = { Rest: "restMin", Low: "stressLowMin", Medium: "stressMedMin", High: "stressHighMin", Activity: "activityStressMin" }[l]; const t = mean(prevMix.map((q) => q[k])); return `<tr><td><i class="sw" style="background:${c}"></i>${l}</td><td>${hmL(v)} <span class="ks">${t ? sgn(((v - t) / t) * 100, 0) + "% vs typical " + D(date).toLocaleDateString("en-GB", { weekday: "short" }) : ""}</span></td></tr>`; }).join("")}</table>
    <div class="ks">Garmin's API gives the day's stress mix, not the minute-by-minute line, so this is the breakdown rather than a timeline.</div></section>
  <section class="panel">${sec("Sleep ending this morning", `<span class="more">score ${f0(sleepNight.garminScore)}</span>`)}${sleepBlock(sleepNight)}</section>
  <section class="panel">${sec("Sessions")}${d.acts.map(actRow).join("") || '<div class="ks">No sessions.</div>'}</section>
  </div>${Footer()}`;
  if (xs.length) charts.hr = (w) => chart({ w,  x: xs, h: 190, xfmt: (m) => clock(m), ticks: dayWin <= 1 ? 4 : 6, fmt: f0, shade, series: [{ v: hrVals, c: COL.red, label: "HR", fmt: (v) => f0(v) + " bpm", w: 1.4 }], refs: d.rhr ? [{ y: d.rhr, label: "resting " + d.rhr, c: COL.muted }] : [] });
  const hrs = Array.from({ length: 24 }, (_, h) => h);
  charts.st = (w) => chart({ w,  x: hrs, h: 110, xfmt: (h) => String(h).padStart(2, "0"), ticks: 4, yMin: 0, fmt: f1, series: [{ v: typ ? typ.map(strain21) : hrs.map(() => null), c: COL.muted, label: "Typical", dash: true }, { v: (d.strainCurve || []).map(strain21), c: COL.orange, label: "This day", area: true }] });
  const bb = (d.bbPts || []).map(([t, v]) => [Math.round((t - Date.parse(date + "T00:00:00Z")) / 6e4), v]).filter(([m]) => m >= 0 && m <= 1440);
  if (bb.length > 1) charts.bb = (w) => chart({ w,  x: bb.map((p) => p[0]), h: 100, xfmt: clock, ticks: 3, yMin: 0, yMax: 100, fmt: f0, series: [{ v: bb.map((p) => p[1]), c: COL.green, label: "Body Battery", dots: true, connect: true }] });
  mount();
  view.querySelectorAll("[data-win]").forEach((b) => (b.onclick = () => { dayWin = +b.dataset.win; store.set("dayWin", dayWin); dayPan = null; render(); }));
  const pan = $("#pan"); if (pan) { pan.onchange = () => { dayPan = +pan.value; render(); }; $("#panL").onclick = () => { dayPan = Math.max(0, dayPan - len / 2); render(); }; $("#panR").onclick = () => { dayPan = Math.min(maxStart, dayPan + len / 2); render(); }; }
  $("#dpick").onchange = (e) => { if (e.target.value) location.hash = "day/" + e.target.value; };
}
function sleepBlock(d) {
  if (d.total == null) return `<div class="ks">No sleep recorded.</div>`;
  const stg = [["Deep", d.deep, STG.deep], ["Light", d.light, STG.light], ["REM", d.rem, STG.rem], ["Awake", d.awake, STG.awake]], t = stg.reduce((s, q) => s + (q[1] || 0), 0) || 1;
  const q = d.sQ || {};
  return `<div class="row sp"><span class="huge">${hmL(d.total)}</span><span class="ks">${clock(d.onset)} → ${clock(d.wake)}</span></div>
    <div class="stack">${stg.map(([l, v, c]) => `<i style="width:${((v || 0) / t) * 100}%;background:${c}"></i>`).join("")}</div>
    <div class="legend">${stg.map(([l, v, c]) => `<span><i style="background:${c}"></i>${l} ${hmL(v)} · ${f0(((v || 0) / t) * 100)}%</span>`).join("")}</div>
    <div class="grid4">${[["Duration", q.duration], ["Stress", q.stress], ["Awakenings", q.awake], ["Restlessness", q.restless]].map(([l, v]) => `<div class="mini"><span class="kl">${l}</span><span class="q q-${(v || "").toLowerCase()}">${qual(v)}</span></div>`).join("")}</div>
    <table class="kv"><tr><td>Sleeping HR</td><td>${f0(d.sHR)} bpm</td></tr><tr><td>Breathing</td><td>${f0(d.sRespLo)}–${f0(d.sRespHi)} · avg ${f1(d.resp)}</td></tr><tr><td>Sleep stress</td><td>${f0(d.sStress)}</td></tr><tr><td>Times awake</td><td>${f0(d.sAwakeCount)}</td></tr>${d.hrv ? `<tr><td>Overnight HRV</td><td>${f0(d.hrv)} ms${d.hrv5mHigh ? ` · 5-min high ${d.hrv5mHigh}` : ""}</td></tr>` : ""}</table>`;
}

// ---------- METRIC PAGES: ranges + calendar navigation + trend ----------
const RANGES = [["7d", 7], ["14d", 14], ["1M", 30], ["3M", 91], ["6M", 182], ["1Y", 365], ["All", 9999]];
let range = store.get("range", "1M"), anchor = null;
const weightAt = (key) => { const map = Object.fromEntries((SRC.weight || []).map((w) => [w.date, w[key]])); return (d) => map[d.date] ?? null; };
const METRICS = {
  readiness: { name: "Readiness", c: COL.green, fn: (d) => d.ready.score, fmt: f0, yMin: 0, yMax: 100, ev: "Heuristic", note: "Mean of your HRV, resting HR and check-in z-scores, mapped to 0–100.", fid: "RDY-4" },
  hrv: { name: "HRV, overnight", unit: "ms", c: COL.blue, fn: (d) => d.hrv, fmt: f0, band: (d) => d.hrvBand, ev: "Adapted", note: "Band: your 60-day baseline ±0.5 SD. The 7-day mean (dashed) drives readiness.", fid: "RDY-1", line7: (d) => d.hrv7, good: "up" },
  rhr: { name: "Resting heart rate", unit: "bpm", c: COL.red, fn: (d) => d.rhr, fmt: f0, band: (d) => d.rhrBand, ev: "Adapted", note: "Band: 60-day baseline ±0.5 SD. Falling over months usually means fitness is improving.", fid: "RDY-2", line7: (d) => d.rhr7, good: "down" },
  sleep: { name: "Sleep duration", c: COL.violet, fn: (d) => (d.total == null ? null : d.total / 60), fmt: (v) => hm(v * 60), bars: true, ref: { y: 7, label: "7 h" }, ev: "Established", note: "Garmin total sleep time, awake excluded.", good: "up" },
  mid: { name: "Sleep midpoint", c: COL.teal, fn: (d) => d.mid, fmt: clock, ev: "Established", note: "Halfway between falling asleep and waking. A steady midpoint is the core of sleep consistency.", fid: "SLP-2" },
  sri: { name: "Sleep regularity (SRI)", c: COL.teal, fn: (d) => d.sri, fmt: f0, ref: { y: 71.6, label: "target" }, ev: "Adapted", note: "Chance you're in the same state at the same minute 24 h apart, over 7 days.", fid: "SLP-3", good: "up" },
  strain: { name: "Day strain", c: COL.orange, fn: (d) => d.strain, fmt: f1, bars: true, yMin: 0, ev: "Heuristic", note: "0–21 from your all-day heart rate. Tap a day to open its detail.", fid: "STRAIN-1", pickDay: true },
  bb: { name: "Body Battery peak", c: COL.green, fn: (d) => d.bbHigh, fmt: f0, yMin: 0, yMax: 100, bars: true, ev: "Presentation", note: "Garmin's score, the day's high. Never an input to readiness.", pickDay: true },
  steps: { name: "Steps", c: COL.teal, fn: (d) => d.steps, fmt: f0, bars: true, ref: { y: 8000, label: "8k" }, ev: "Established", note: "Daily steps.", good: "up", pickDay: true },
  stress: { name: "Stress, all-day average", c: COL.amber, fn: (d) => d.stress, fmt: f0, bars: true, ev: "Presentation", note: "Garmin all-day stress (0–100), derived from HRV.", good: "down", pickDay: true },
  load: { name: "Training load", unit: "TRIMP", c: COL.green, fn: (d) => d.load, fmt: f0, bars: true, sum: true, ev: "Adapted", note: "Daily session TRIMP from Garmin time-in-zone; weekly views show weekly totals.", fid: "LOAD-2", pickDay: true },
  resp: { name: "Breathing rate, sleep", unit: "br/min", c: COL.teal, fn: (d) => d.resp, fmt: f1, ev: "Presentation", note: "A jump of 1–2 above normal often comes before illness." },
  weight: { name: "Weight", unit: "kg", c: COL.ink, fnD: () => weightAt("kg"), fmt: f1, connect: true, ev: "Presentation", note: "From your Index scale. Sparse: only days you weighed in.", good: "down" },
  bf: { name: "Body fat", unit: "%", c: COL.amber, fnD: () => weightAt("bf"), fmt: f1, connect: true, ev: "Presentation", note: "From your Index scale. Feeds the lean-mass healthspan factor.", good: "down" },
  muscle: { name: "Muscle mass", unit: "kg", c: COL.green, fnD: () => weightAt("muscleKg"), fmt: f1, connect: true, ev: "Presentation", note: "From your Index scale (bioimpedance; trend matters more than the number).", good: "up" },
};
function Metric(key) {
  const m = METRICS[key]; if (!m) { location.hash = ""; return; }
  const fn = m.fnD ? m.fnD() : m.fn;
  const nDays = RANGES.find((r) => r[0] === range)[1];
  const endIdx = anchor ? Math.max(0, M.days.findIndex((d) => d.date >= anchor)) : M.days.length - 1;
  const ei = endIdx < 0 ? M.days.length - 1 : endIdx, si = Math.max(0, ei - Math.min(nDays, M.days.length) + 1);
  const ds = M.days.slice(si, ei + 1), weekly = ds.length > 100;
  let x, v, band = null, groups = null;
  if (!weekly) { x = ds.map((d) => d.date); v = ds.map(fn); if (m.band) band = [ds.map((d) => (m.band(d) ? m.band(d)[0] : null)), ds.map((d) => (m.band(d) ? m.band(d)[1] : null))]; }
  else { groups = []; for (let i = ds.length; i > 0; i -= 7) groups.unshift(ds.slice(Math.max(0, i - 7), i)); x = groups.map((w) => w[0].date);
    v = groups.map((w) => (m.sum ? w.reduce((s, d) => s + (fn(d) || 0), 0) : mean(w.map(fn))));
    if (!m.sum && !m.connect) { const mm = (w, f) => { const a = w.map(fn).filter((q) => q != null); return a.length ? f(...a) : null; }; band = [groups.map((w) => mm(w, Math.min)), groups.map((w) => mm(w, Math.max))]; } }
  const ser = [];
  if (m.bars && (!weekly || m.sum)) ser.push({ v, c: m.c, label: weekly ? "Week" : "Day", bars: true, fmt: m.fmt });
  else ser.push({ v, c: m.c, label: weekly ? "Weekly avg" : "Day", dots: ds.length <= 31 || weekly || m.connect, connect: m.connect, fmt: m.fmt, r: weekly ? 1.8 : 2.4 });
  if (m.line7 && !weekly) ser.push({ v: ds.map(m.line7), c: COL.ink, label: "7-day", w: 1, dash: true, fmt: m.fmt, op: 0.7 });
  const daily = ds.map(fn), reg = m.sum ? null : linreg(daily);
  if (reg && ds.length >= 28) { const tl = weekly ? groups.map((g, gi) => reg.a + reg.b * (groups.slice(0, gi).reduce((s, q) => s + q.length, 0) + g.length / 2)) : daily.map((_, i) => reg.a + reg.b * i); ser.push({ v: tl, c: COL.amber, label: "Trend", w: 1.2, dash: true, fmt: m.fmt, hideTip: true }); }
  const pick = (i) => { if (weekly) { anchor = addDays(groups[i][0].date, 6) > M.today.date ? M.today.date : addDays(groups[i][0].date, 6); range = "7d"; store.set("range", range); render(); } else if (m.pickDay) location.hash = "day/" + x[i]; };
  charts.main = (w) => chart({ w,  x, series: ser, band, refs: m.ref ? [{ ...m.ref, c: COL.amber }] : [], fmt: m.fmt, yMin: m.yMin, yMax: m.yMax, h: 230, onPick: weekly || m.pickDay ? pick : null,
    xfmt: (s, full) => (full ? (weekly ? "Week of " + short(s) : dlabel(s)) : ds.length <= 7 ? wday(s) : ds.length > 200 ? monthY(s) : short(s)) });
  const cur = daily.filter((q) => q != null), prevDs = M.days.slice(Math.max(0, si - ds.length), si).map(fn);
  const avg = mean(cur), pavg = mean(prevDs), chg = avg != null && pavg ? ((avg - pavg) / pavg) * 100 : null;
  const tchg = reg && ds.length >= 28 ? reg.b * (daily.length - 1) : null;
  const goodDir = (dv) => (m.good == null || dv == null || Math.abs(dv) < 1e-9 ? "" : (m.good === "up") === dv > 0 ? "c-green" : "c-amber");
  const unit = m.unit ? `<small>${m.unit}</small>` : "";
  const shift = (k) => { const n2 = Math.min(nDays, M.days.length); let e = addDays(ds[ds.length - 1].date, k * n2); if (e > M.today.date) e = M.today.date; if (e < M.days[0].date) e = M.days[0].date; anchor = e === M.today.date ? null : e; render(); };
  view.innerHTML = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button>${badge(m.ev)}</div>
  <h1 class="ptitle">${m.name}</h1>
  <div class="ctrl"><div class="seg range">${RANGES.map(([k]) => `<button data-range="${k}" class="${range === k ? "on" : ""}">${k}</button>`).join("")}</div>
    <div class="datenav"><button class="btn ghost sm" id="prevP" ${si === 0 ? "disabled" : ""}>‹</button><label class="datepick">${short(ds[0].date)} – ${short(ds[ds.length - 1].date)} ${D(ds[ds.length - 1].date).getUTCFullYear()}<input type="date" id="mpick" value="${ds[ds.length - 1].date}" min="${M.days[0].date}" max="${M.today.date}"></label><button class="btn ghost sm" id="nextP" ${anchor ? "" : "disabled"}>›</button>${anchor ? `<button class="btn ghost sm" id="todayP">Today</button>` : ""}</div></div>
  <div class="cols"><section class="panel wide">${slot("main")}<div class="ks">${weekly ? (m.sum ? "Weekly totals." : "Weekly averages; band = that week's range.") + " Tap a week to open it day by day." : (m.band ? "Band = your baseline. " : "") + (m.pickDay ? "Tap a day to open its detail." : "Drag to read values.")}</div></section>
  <section class="statgrid">
    <div class="stat"><span class="kl">${m.sum ? "Daily average" : "Average"}</span><span class="kv">${m.fmt(avg)}${unit}</span></div>
    <div class="stat"><span class="kl">Low – high</span><span class="kv">${cur.length ? `${m.fmt(Math.min(...cur))}–${m.fmt(Math.max(...cur))}` : "–"}</span></div>
    <div class="stat"><span class="kl">vs previous ${range}</span><span class="kv ${goodDir(chg)}">${chg == null ? "–" : sgn(chg, 1) + "%"}</span></div>
    <div class="stat"><span class="kl">Trend over period</span><span class="kv ${goodDir(tchg)}">${tchg == null ? "–" : (m.fmt === clock ? sgn(tchg, 0) + " min" : sgn(tchg, Math.abs(tchg) < 10 ? 1 : 0))}${tchg == null || m.fmt === clock ? "" : unit}</span></div>
  </section>
  <section class="panel note-p"><p>${m.note}${m.fid ? ` ${W(m.fid, "Workings")}` : ""}</p></section></div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-range]").forEach((b) => (b.onclick = () => { range = b.dataset.range; store.set("range", range); render(); }));
  $("#prevP").onclick = () => shift(-1); const np = $("#nextP"); if (np) np.onclick = () => shift(1); const tp = $("#todayP"); if (tp) tp.onclick = () => { anchor = null; render(); };
  $("#mpick").onchange = (e) => { if (e.target.value) { anchor = e.target.value >= M.today.date ? null : e.target.value; render(); } };
}

// ---------- SLEEP + CONSISTENCY ----------
let conN = store.get("conN", 14);
function Sleep() {
  const P = planner(M), d = M.today.total != null ? M.today : M.days[M.days.length - 2], ds = M.days.slice(-14);
  const hrs = (k) => ds.map((q) => (q[k] == null ? null : q[k] / 60));
  charts.dur = (w) => chart({ w,  x: ds.map((q) => q.date), xfmt: (s, f) => (f ? dlabel(s) : wday(s)), h: 150, fmt: (v) => v.toFixed(0) + "h",
    series: [{ v: hrs("deep"), c: STG.deep, label: "Deep", bars: true, stack: true, fmt: (v) => hm(v * 60) }, { v: hrs("light"), c: STG.light, label: "Light", bars: true, stack: true, fmt: (v) => hm(v * 60) }, { v: hrs("rem"), c: STG.rem, label: "REM", bars: true, stack: true, fmt: (v) => hm(v * 60) }],
    refs: [{ y: 7, label: "7 h", c: COL.amber }], onPick: (i) => (location.hash = "day/" + ds[i].date) });
  view.innerHTML = `<h1 class="ptitle">Sleep</h1><div class="cols">
  <section class="panel">${sec("Last night", `<span class="more">${d.garminScore ? "Garmin score " + d.garminScore : ""}</span>`)}${sleepBlock(d)}</section>
  <section class="panel">${sec("Tonight")}<div class="row sp"><div><div class="huge">${W("SLP-4", clock(P.bedtime), { "Baseline need": hmL(P.B), "Debt": f0(P.debt) + " min", Need: hmL(P.need), "Sleep efficiency": f2(P.SE), "Wake target": clock(P.wakeTarget), "Usual bedtime": clock(P.usualRel), Unclamped: clock(P.raw) })}</div><div class="ks">to bed, to wake at ${clock(P.wakeTarget)}</div></div>
    <div class="r"><div class="kl">need</div><div class="kv">${hmL(P.need)}</div>${P.garminNeed ? `<div class="ks">Garmin ${hmL(P.garminNeed)}</div>` : ""}</div></div>
    <table class="kv"><tr><td>Baseline need <span class="ks">habitual ${hmL(P.habitual)} + 30, min 7 h</span></td><td>${hmL(P.B)}</td></tr><tr><td>Debt repayment <span class="ks">25% of ${hmL(P.shortfall)}, cap 45</span></td><td>+${f0(P.debt)} min</td></tr><tr><td>÷ sleep efficiency</td><td>${f2(P.SE)}</td></tr><tr><td>Consistency clamp</td><td>${P.clamped ? `from ${clock(P.raw)}` : "none"}</td></tr></table></section>
  <section class="panel wide tap" data-go="consistency">${sec("Consistency", `<span class="more">full view ›</span>`)}${consistencyBlock(14, true)}</section>
  <section class="panel wide">${sec("Duration and stages · 14 nights", `<span class="more">7-night avg ${hmL(d.sleep7)}</span>`)}${slot("dur")}${legend([[STG.deep, "Deep"], [STG.light, "Light"], [STG.rem, "REM"]])}<div class="ks">Tap a night for its day detail.</div></section>
  <section class="statgrid">${[["m/sleep", "Duration trend", hmL(d.sleep7), "7-night avg"], ["m/sri", "Regularity", f0(d.sri), "SRI, 7 days"], ["m/mid", "Midpoint", clock(d.mid), "last night"], ["m/resp", "Breathing", f1(d.resp), "br/min"]].map(([g, l, v, s]) => `<a class="stat tap" data-go="${g}"><span class="kl">${l}</span><span class="kv">${v}</span><span class="ks">${s} ›</span></a>`).join("")}</section>
  </div>${Footer()}`;
  mount();
}
// Garmin-style window chart: one row per night on an evening→morning axis; average window shaded; midpoints marked
function consistencyBlock(n, compact = false) {
  const ds = M.days.slice(-n).filter((q) => q.onset != null && q.wake != null);
  if (!ds.length) return `<div class="ks">No sleep data.</div>`;
  const on = ds.map((q) => q.onset), wk = ds.map((q) => q.wake), mids = ds.map((q) => q.mid);
  const rel = (m) => (m > 720 ? m - 1440 : m);
  const avgOn = rel(circMean(on.map((m) => (m + 1440) % 1440))), avgWk = rel(circMean(wk)), avgMid = rel(circMean(mids.map((m) => (m + 1440) % 1440)));
  const sdMid = circSD(mids.map((m) => (m + 1440) % 1440)), sdOn = circSD(on.map((m) => (m + 1440) % 1440)), sdWk = circSD(wk);
  const lo = Math.floor((Math.min(...on, avgOn) - 45) / 60) * 60, hi = Math.ceil((Math.max(...wk, avgWk) + 45) / 60) * 60, X = (m) => ((m - lo) / (hi - lo)) * 100;
  const al = M.today.align || ds[ds.length - 1].align;
  const rows = ds.map((q) => `<div class="crow"><span class="cl">${compact ? wday(q.date) : short(q.date)}</span><div class="ctrack"><i class="cbar" style="left:${X(q.onset)}%;width:${X(q.wake) - X(q.onset)}%"></i><i class="cmid" style="left:${X(q.mid)}%"></i></div></div>`).join("");
  const grid = []; for (let m = lo; m <= hi; m += 120) grid.push(m);
  return `<div class="cons"><div class="cplot"><div class="cover"><div class="cavg" style="left:${X(avgOn)}%;width:${X(avgWk) - X(avgOn)}%"></div><div class="cmidline" style="left:${X(avgMid)}%"></div>
      ${al && al.optStart != null ? `<div class="copt" style="left:${X(al.optStart)}%;width:${X(al.optEnd) - X(al.optStart)}%"></div>` : ""}</div>${rows}</div>
    <div class="caxis">${grid.map((m) => `<span style="left:${X(m)}%">${clock(m)}</span>`).join("")}</div>
    <div class="legend"><span><i style="background:#9a8cf0"></i>sleep</span><span><i style="background:#e7e9ec"></i>midpoint</span><span><i class="lg-avg"></i>your average window</span>${al && al.optStart != null ? `<span><i class="lg-opt"></i>Garmin's suggested window</span>` : ""}</div>
    <div class="statgrid tight">
      <div class="stat"><span class="kl">Avg bedtime</span><span class="kv">${clock(avgOn)}</span><span class="ks">± ${f0(sdOn)} min</span></div>
      <div class="stat"><span class="kl">Avg wake</span><span class="kv">${clock(avgWk)}</span><span class="ks">± ${f0(sdWk)} min</span></div>
      <div class="stat"><span class="kl">Avg midpoint</span><span class="kv">${clock(avgMid)}</span><span class="ks">± ${f0(sdMid)} min</span></div>
      <div class="stat"><span class="kl">${al && al.status ? "Garmin alignment" : "Regularity"}</span><span class="kv">${al && al.status ? qual(al.status) : f0(M.today.sri)}</span><span class="ks">${al && al.lastMid != null ? `midpoint ${sgn((al.lastMid - al.optMid), 0)} min vs ideal` : "SRI, 7 days"}</span></div>
    </div></div>`;
}
function Consistency() {
  view.innerHTML = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button>${badge("Established")}</div><h1 class="ptitle">Sleep consistency</h1>
  <div class="seg range" style="margin-bottom:12px">${[7, 14, 28, 60].map((k) => `<button data-n="${k}" class="${conN === k ? "on" : ""}">${k} nights</button>`).join("")}</div>
  <div class="cols"><section class="panel wide">${consistencyBlock(conN)}</section>
  <section class="panel note-p"><p>Each row is one night, from falling asleep to waking. The white tick is the midpoint. The shaded column is your average window over these nights; the line is your average midpoint. The tighter the ticks cluster around that line, the more regular your sleep. ${W("SLP-2", "Workings")}</p>
  <p>Garmin's suggested window (dashed) comes from its own sleep-alignment feature, shown for reference.</p></section></div>${Footer()}`;
  view.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { conN = +b.dataset.n; store.set("conN", conN); render(); }));
}

// ---------- TRAINING ----------
let actFilter = "all";
function Training() {
  const d = M.today, l90 = M.days.slice(-90);
  charts.ac = (w) => chart({ w,  x: l90.map((q) => q.date), h: 150, series: [{ v: l90.map((q) => q.chronic), c: COL.violet, label: "Chronic 28d", area: true, fmt: f0 }, { v: l90.map((q) => q.acute), c: COL.blue, label: "Acute 7d", fmt: f0 }], fmt: f0 });
  const weeks = []; const w84 = M.days.slice(-84); for (let i = w84.length; i > 0; i -= 7) weeks.unshift(w84.slice(Math.max(0, i - 7), i));
  const cats = Object.keys(CATS).filter((c) => M.acts.some((a) => a.cat === c));
  charts.wk = (w) => chart({ w,  x: weeks.map((w) => w[0].date), h: 160, series: cats.map((c) => ({ v: weeks.map((w) => w.flatMap((q) => q.acts).filter((a) => a.cat === c).reduce((s, a) => s + a.load, 0)), c: CAT_COL[c], label: CATS[c], bars: true, stack: true, fmt: f0 })), fmt: f0, xfmt: (s, f) => (f ? "Week of " + short(s) : short(s)) });
  const z = [0, 0, 0, 0, 0]; M.days.slice(-28).flatMap((q) => q.acts).forEach((a) => a.zones.forEach((s, k) => (z[k] += s / 60)));
  const zt = z.reduce((s, q) => s + q, 0) || 1, zc = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const list = M.acts.slice().reverse().filter((a) => actFilter === "all" || a.cat === actFilter).slice(0, 40);
  view.innerHTML = `<h1 class="ptitle">Training</h1><div class="cols">
  <section class="panel">${sec("Load against your normal", badge("Adapted"))}<div class="row" style="gap:14px">${ring(d.ratio == null ? 0 : d.ratio / 2, d.ratio > 1.5 ? COL.amber : d.ratio < 0.8 ? COL.blue : COL.green, 88, 7, `<div class="rv">${f2(d.ratio)}</div>`)}
    <div><div class="ks">Acute ${f0(d.acute)} vs chronic ${f0(d.chronic)} TRIMP a day. Descriptive only, never injury risk. ${W("LOAD-4", "Formula")}</div></div></div>${slot("ac")}${legend([[COL.blue, "Acute 7d"], [COL.violet, "Chronic 28d"]])}</section>
  <section class="panel tap" data-go="m/load">${sec("Weekly load by sport", `<span class="more">12 weeks ›</span>`)}${slot("wk")}${legend(cats.map((c) => [CAT_COL[c], CATS[c]]))}</section>
  <section class="panel">${sec("Time in zones · 28 days", `<span class="more">${f0(zt)} min</span>`)}<div class="stack">${z.map((q, k) => `<i style="width:${(q / zt) * 100}%;background:${zc[k]}"></i>`).join("")}</div>
    <div class="legend">${z.map((q, k) => `<span><i style="background:${zc[k]}"></i>Z${k + 1} ${f0(q)}′</span>`).join("")}</div><div class="ks">Garmin zones${M.Z.method === "LACTATE_THRESHOLD" ? " (lactate threshold)" : ""}: ${M.Z.floors.join(" / ")} bpm.</div></section>
  <section class="panel">${sec("Records" + (actFilter !== "all" ? " · " + CATS[actFilter] : ""))}${Records(actFilter === "all" ? (cats.includes("padel") ? "padel" : cats[0]) : actFilter)}</section>
  <section class="panel wide">${sec("Sessions")}<div class="seg chips" id="af">${["all", ...cats].map((c) => `<button data-c="${c}" class="${actFilter === c ? "on" : ""}">${c === "all" ? "All" : CATS[c]}</button>`).join("")}</div><div class="list">${list.map(actRow).join("")}</div></section>
  </div>${Footer()}`;
  mount();
  $("#af").onclick = (e) => { const b = e.target.closest("button"); if (b) { actFilter = b.dataset.c; render(); } };
}
const REC = [["Longest", (a) => a.dur, (v) => Math.round(v) + " min"], ["Longest distance", (a) => a.dist, (v) => v.toFixed(2) + " km"], ["Highest load", (a) => a.load, f0], ["Highest avg HR", (a) => a.avgHR, (v) => f0(v) + " bpm"], ["Most zone 4–5", (a) => a.z45, (v) => f1(v) + " min"]];
function Records(cat) {
  if (!cat) return ""; const as = M.acts.filter((a) => a.cat === cat);
  const rs = REC.map(([l, fn, fmt]) => { let best = null; for (const a of as) { const v = fn(a); if (v != null && (!best || v > best.v)) best = { a, v }; } return best && { l, fmt, ...best }; }).filter(Boolean);
  return `<table class="kv">${rs.map((r) => `<tr><td>${r.l}</td><td><span class="w" data-go="act/${r.a.id}">${r.fmt(r.v)}</span> <span class="ks">${short(r.a.date)}</span></td></tr>`).join("")}</table><div class="ks">${CATS[cat]} · since ${short(M.days[0].date)} ${D(M.days[0].date).getUTCFullYear()}</div>`;
}
let cmpN = 5;
function Activity(id) {
  const a = M.acts.find((q) => q.id === id); if (!a) { location.hash = "training"; return; }
  const prev = M.acts.filter((q) => q.cat === a.cat && q.n < a.n).slice(-cmpN);
  const met = [["Duration", (q) => q.dur, (v) => Math.round(v) + " min"], ["Load (TRIMP)", (q) => q.load, f0], ["Garmin load", (q) => q.gLoad, f0], ["Avg HR", (q) => q.avgHR, f0], ["Max HR", (q) => q.maxHR, f0], ["Zone 4–5", (q) => q.z45, (v) => f1(v) + " min"], ["Calories", (q) => q.kcal, f0]];
  if (a.dist) met.splice(1, 0, ["Distance", (q) => q.dist, (v) => v.toFixed(2) + " km"], ["Pace", (q) => (q.speed ? 1000 / q.speed / 60 : null), (v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}/km`]);
  const ord = (k) => k + (k % 10 === 1 && k !== 11 ? "st" : k % 10 === 2 && k !== 12 ? "nd" : k % 10 === 3 && k !== 13 ? "rd" : "th");
  const rows = met.map(([l, fn, fmt]) => { const v = fn(a), pv = prev.map(fn).filter((q) => q != null); if (v == null) return ""; const m = mean(pv), rank = pv.filter((q) => q > v).length + 1, all = pv.concat(v);
    const pos = (v - Math.min(...all)) / ((Math.max(...all) - Math.min(...all)) || 1);
    return `<tr><td>${l}<div class="cmpbar">${pv.map((p) => `<i class="o" style="left:${((p - Math.min(...all)) / ((Math.max(...all) - Math.min(...all)) || 1)) * 100}%"></i>`).join("")}<i style="left:${pos * 100}%"></i></div></td><td><b>${fmt(v)}</b><div class="ks">avg ${m == null ? "–" : fmt(m)}${pv.length ? ` · ${ord(rank)} of ${pv.length + 1}` : ""}</div></td></tr>`; }).join("");
  const zt = a.zones.reduce((s, q) => s + q, 0) || 1, typZ = [0, 1, 2, 3, 4].map((k) => mean(prev.map((q) => q.zones[k] / (q.zones.reduce((s, z) => s + z, 0) || 1)))), zc = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const pm = mean(prev.map((q) => q.dur)), ph = mean(prev.map((q) => q.avgHR));
  const summary = prev.length ? `${a.dur > pm * 1.1 ? "Longer than usual" : a.dur < pm * 0.9 ? "Shorter than usual" : "About your usual length"}${a.avgHR && ph ? `; average HR ${f0(a.avgHR)} against your usual ${f0(ph)}` : ""}.` : "First session of this type in the window.";
  const fig = (v, l, c) => `<div class="fig"><span class="kv" style="color:${c || COL.ink}">${v}</span><span class="kl">${l}</span></div>`;
  view.innerHTML = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button><a class="btn ghost sm" data-go="day/${a.date}">Day detail ›</a></div>
  <h1 class="ptitle"><span class="cat" style="--c:${CAT_COL[a.cat]}">${CAT_AB[a.cat]}</span> ${esc(a.name || CATS[a.cat])}</h1><div class="ks" style="margin:-6px 0 12px">${dlong(a.date)} · ${clock(a.start)} · ${Math.round(a.dur)} min${a.teLabel ? " · " + qual(a.teLabel) : ""}</div>
  <div class="cols"><section class="panel"><div class="figs">${fig(W(a.loadFromRpe ? "LOAD-3" : "LOAD-2", f0(a.load)), "load", COL.green)}${a.aeTE != null ? fig(a.aeTE.toFixed(1), "aerobic TE") : ""}${a.anTE != null ? fig(a.anTE.toFixed(1), "anaerobic TE") : ""}${a.bbImpact != null ? fig((a.bbImpact > 0 ? "+" : "") + a.bbImpact, "Body Battery", a.bbImpact < 0 ? COL.amber : COL.green) : ""}</div>
    <p>${summary}</p><div class="ks">${a.hrWeak ? (a.rpe == null ? "Wrist HR under-reads this kind of session. Rate it to correct the load:" : `You rated it ${a.rpe}; load uses the higher of TRIMP and RPE × min × ${STRENGTH_K}.`) : "Load comes from your HR zones. Rating is optional:"}</div>
    <div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}" class="${a.rpe === v ? "on" : ""}">${v}</button>`).join("")}</div></section>
  <section class="panel">${sec("Time in zones", `<span class="more">tick = your typical</span>`)}${a.zones.map((z, k) => `<div class="zrow"><span>Z${k + 1}</span><div class="bar"><i style="width:${(z / zt) * 100}%;background:${zc[k]}"></i>${typZ[k] != null ? `<b style="left:${typZ[k] * 100}%"></b>` : ""}</div><span class="num">${f1(z / 60)}′ ${f0((z / zt) * 100)}%</span></div>`).join("")}</section>
  <section class="panel wide">${sec(`Against your last ${cmpN}`, `<div class="seg" id="cmp">${[5, 10].map((k) => `<button data-n="${k}" class="${cmpN === k ? "on" : ""}">${k}</button>`).join("")}</div>`)}<table class="kv cmp">${rows}</table></section></div>${Footer()}`;
  mount(); bindRpe();
  $("#cmp").onclick = (e) => { const b = e.target.closest("button"); if (b) { cmpN = +b.dataset.n; render(); } };
}

// ---------- HEALTHSPAN ----------
const TGT = { sleepDur: 7, sri: 71.6, steps: 8000, z13: 75, z45: 10, strength: 40, rhr: 60, lean: 80 };
const tgtOf = (f, H) => (f.id === "vo2" ? vo2Target(H.age, M.cfg.sex) : TGT[f.id]);
function Healthspan() {
  const H = healthspan(M), lever = biggestLever(M), avail = M.days.length, younger = H.hsAge <= H.age;
  const pts = []; for (let w = 51; w >= 0; w--) { const idx = M.days.length - 1 - w * 7; if (idx < 60) continue; const h = healthspan(M, idx); pts.push({ date: M.days[idx].date, hs: h.hsAge, age: h.age }); }
  charts.hsl = (w) => chart({ w,  x: pts.map((p) => p.date), h: 150, xfmt: (s, f) => (f ? "Week of " + short(s) : monthY(s)), series: [{ v: pts.map((p) => p.hs), c: COL.green, label: "Healthspan age", area: true, fmt: f1 }, { v: pts.map((p) => p.age), c: COL.muted, label: "Actual age", dash: true, fmt: f1 }], fmt: f1 });
  const fac = (f) => {
    const p6 = H.s6.parts[f.id], p30 = H.s30.parts[f.id], [a, b] = f.scale, pos = (v) => (v == null ? null : Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100))), t = tgtOf(f, H);
    return `<a class="fac tap" data-factor="${f.id}"><div class="row sp"><span>${f.name}</span><span class="num ${p6.adjDt < -0.05 ? "c-green" : p6.adjDt > 0.05 ? "c-amber" : "ks"}">${p6.v == null ? "no entry" : sgn(p6.adjDt) + " yr"}</span></div>
      ${p6.v == null ? `<div class="ks">Add it under Settings to count it.</div>` : `<div class="scale"><i class="tz" style="left:${pos(t)}%"></i><span class="m6" style="left:${pos(p6.v)}%"></span>${p30.v != null ? `<span class="m30" style="left:${pos(p30.v)}%"></span>` : ""}</div><div class="row sp ks"><span>${f.fmt(p6.v)} · 30d ${f.fmt(p30.v)}</span><span>target ${f.fmt(t)}</span></div>`}</a>`;
  };
  const fa = SRC.fitage, wl = (SRC.weight || []).slice(-1)[0];
  view.innerHTML = `<h1 class="ptitle">Healthspan ${badge("Adapted")}</h1><div class="cols">
  <section class="panel"><div class="row" style="gap:18px">${ring(Math.max(0.04, Math.min(1, 0.5 + (H.age - H.hsAge) / 20)), younger ? COL.green : COL.amber, 116, 8, `<div class="rv">${f1(H.hsAge)}</div><div class="rl">years</div>`)}
    <div><div class="kl">Healthspan age</div><div class="huge ${younger ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} yrs ${younger ? "younger" : "older"}</div><div class="ks">than your age, ${f0(H.age)}. ${W("HS-2", "Workings", { "Adjusted sum": sgn(H.s6.adj, 2) + " yr", "Unadjusted sum": sgn(H.s6.raw, 2) + " yr" })}</div></div></div>
    <div class="kl" style="margin-top:16px">Pace of ageing · ${W("HS-3", f2(H.pace) + "×", { "Δt 30 days": sgn(H.s30.adj, 2), "Δt 6 months": sgn(H.s6.adj, 2) })} · ${paceBand(H.pace)}</div>
    <div class="pace"><span class="m" style="left:${((H.pace + 1) / 4) * 100}%"></span></div><div class="scalelbl"><span>−1×</span><span>0</span><span>1×</span><span>2×</span><span>3×</span></div>
    ${avail < 182 ? `<div class="ks c-amber">Only ${avail} days of data; the score wants 6 months.</div>` : ""}</section>
  <section class="panel">${sec("12-month trend")}${slot("hsl")}${legend([[COL.green, "Healthspan age"], [COL.muted, "Actual age"]])}</section>
  ${lever ? `<section class="panel lever"><div class="kl">Biggest lever ${badge("Heuristic")}</div><div class="huge">${lever.f.leverTxt}</div><div class="ks">${lever.f.name}: ${sgn(lever.gain, 2)} years, read off the curve.</div></section>` : ""}
  ${fa ? `<section class="panel">${sec("Garmin fitness age", `<span class="more">for comparison</span>`)}
    <div class="figs">${`<div class="fig"><span class="kv">${f1(fa.fitnessAge)}</span><span class="kl">Garmin fitness age</span></div><div class="fig"><span class="kv">${f1(fa.achievable)}</span><span class="kl">achievable</span></div><div class="fig"><span class="kv">${f1(H.hsAge)}</span><span class="kl">our healthspan age</span></div>`}</div>
    <table class="kv">${Object.entries(fa.comps || {}).map(([k, c]) => `<tr><td>${{ rhr: "Resting HR", vigorousDaysAvg: "Vigorous days / week", vigorousMinutesAvg: "Vigorous minutes / week", bodyFat: "Body fat %", bmi: "BMI" }[k] || k}</td><td>${f1(c.value)}${c.target != null ? ` <span class="ks">target ${f1(c.target)}</span>` : ""}</td></tr>`).join("")}</table>
    <p class="ks">Garmin's fitness age uses four inputs (resting HR, vigorous activity, body fat or BMI, plus VO₂ max internally). Ours uses nine, adds sleep and steps, and converts each through a published mortality curve. They overlap on resting HR, body fat and hard exercise, so I show Garmin's beside ours rather than blending it in: two independent reads that agree are more convincing than one blended number.</p></section>` : ""}
  ${(SRC.weight || []).length ? `<section class="panel">${sec("Body composition", `<span class="more">${wl ? "last weigh-in " + short(wl.date) : ""}</span>`)}<div class="figs"><a class="fig tap" data-go="m/weight"><span class="kv">${f1(wl?.kg)}</span><span class="kl">kg ›</span></a><a class="fig tap" data-go="m/bf"><span class="kv">${f1(wl?.bf)}%</span><span class="kl">body fat ›</span></a><a class="fig tap" data-go="m/muscle"><span class="kv">${f1(wl?.muscleKg)}</span><span class="kl">muscle kg ›</span></a></div>${slot("wt")}</section>` : ""}
  ${["Sleep", "Activity", "Fitness"].map((g) => `<section class="panel">${sec(g)}${HS_FACTORS.filter((f) => f.group === g).map(fac).join("")}</section>`).join("")}
  <section class="panel note-p"><p>An effective age: the age of someone who meets the guidelines and has the same all-cause mortality risk. Not biological age or life expectancy. Curves rebuilt from the cited studies, so values differ from WHOOP's. Marker ▼ 6-month, ▲ 30-day, green tick = target. Tap a factor for the full picture.</p></section>
  </div>${Footer()}`;
  const W8 = (SRC.weight || []).slice(-24);
  if (W8.length > 1) charts.wt = (w) => chart({ w,  x: W8.map((w) => w.date), h: 120, xfmt: (s, f) => (f ? dlabel(s) : monthY(s)), series: [{ v: W8.map((w) => w.kg), c: COL.ink, label: "Weight", dots: true, connect: true, fmt: (v) => f1(v) + " kg" }, { v: W8.map((w) => w.bf), c: COL.amber, label: "Body fat", axis2: true, dots: true, connect: true, fmt: (v) => f1(v) + "%" }], y2: { fmt: f0 }, fmt: f0 });
  mount();
  view.querySelectorAll("[data-factor]").forEach((el) => (el.onclick = (e) => { e.preventDefault(); factorSheet(el.dataset.factor, H); }));
}
function factorSheet(id, H) {
  const f = HS_FACTORS.find((q) => q.id === id), p6 = H.s6.parts[id], p30 = H.s30.parts[id], t = tgtOf(f, H);
  const p7v = factorInputs(M.days.slice(-7), M.cfg)[id];
  const [a, b] = f.scale, lo = Math.min(a, b), hi = Math.max(a, b);
  const xs = Array.from({ length: 60 }, (_, i) => lo + ((hi - lo) * i) / 59), ys = xs.map((x) => factorHR(f, x, H.age, M.cfg.sex));
  const near = p6.v == null ? -1 : xs.reduce((bi, x, i) => (Math.abs(x - p6.v) < Math.abs(xs[bi] - p6.v) ? i : bi), 0);
  const atTarget = f.adj * 10 * Math.log(factorHR(f, t, H.age, M.cfg.sex)), gainToTarget = p6.v == null ? null : atTarget - p6.adjDt;
  const months = []; for (let k = 5; k >= 0; k--) { const e = M.days.length - 1 - k * 30, sl = M.days.slice(Math.max(0, e - 29), e + 1); months.push({ date: sl[sl.length - 1].date, v: factorInputs(sl, M.cfg)[id] }); }
  const reverse = b < a, better = (v) => (reverse ? v <= t : v >= t), gap = p6.v == null ? null : t - p6.v;
  const verdict = p6.v == null ? "No value yet: add it under Settings." : better(p6.v) ? `You're at or past target. Going further ${p6.adjDt < -0.01 ? `is already worth ${sgn(p6.adjDt, 1)} years` : "adds little on this curve"}.` : `To reach target: ${gap > 0 ? "+" : "−"}${f.fmt(Math.abs(gap)).replace(/^[+−]/, "")} on your 6-month average. That's worth about ${sgn(-Math.abs(gainToTarget), 1)} years.`;
  sheet(`<div class="sh-h"><h3>${f.name}</h3>${badge(f.ev)}</div>
    <div class="statgrid tight"><div class="stat"><span class="kl">6 months</span><span class="kv">${p6.v == null ? "–" : f.fmt(p6.v)}</span></div><div class="stat"><span class="kl">30 days</span><span class="kv">${p30.v == null ? "–" : f.fmt(p30.v)}</span></div><div class="stat"><span class="kl">7 days</span><span class="kv">${p7v == null ? "–" : f.fmt(p7v)}</span></div><div class="stat"><span class="kl">Target</span><span class="kv c-green">${f.fmt(t)}</span></div></div>
    <p><b>Where you land:</b> ${verdict}</p>
    <table class="kv"><tr><td>Your contribution now</td><td class="${p6.adjDt <= 0 ? "c-green" : "c-amber"}">${sgn(p6.adjDt, 2)} yr</td></tr><tr><td>At exactly target</td><td>${sgn(atTarget, 2)} yr</td></tr><tr><td>Hazard ratio <span class="ks">vs someone at target</span></td><td>${f2(p6.hr)}</td></tr><tr><td>Overlap adjustment</td><td>× ${f.adj}</td></tr></table>
    ${sec("Last 6 months, monthly")}<div id="fh"></div>${sec("The curve", `<span class="more">${f.src}</span>`)}<div id="fc"></div><p class="note">Most source cohorts are 60+, so the curve is an extrapolation for a younger adult. Contribution = 10 × ln(hazard ratio) × overlap factor.</p>`);
  $("#fh").appendChild(chart({ w: $("#sheet").clientWidth - 32, x: months.map((m) => m.date), h: 120, xfmt: (s, full) => (full ? "30 days to " + short(s) : monthY(s)), series: [{ v: months.map((m) => m.v), c: COL.blue, label: f.name, dots: true, connect: true, fmt: f.fmt }], refs: [{ y: t, label: "target", c: COL.green }], fmt: (v) => (Math.abs(v) >= 1000 ? Math.round(v / 1000) + "k" : f0(v)) }));
  $("#fc").appendChild(chart({ w: $("#sheet").clientWidth - 32, x: xs, xfmt: (v) => (hi > 1000 ? Math.round(v / 1000) + "k" : f0(v)), h: 140, series: [{ v: ys, c: COL.ink, label: "Hazard ratio", fmt: f2, w: 1.4 }, { v: ys.map((q, i) => (i === near ? q : null)), c: COL.blue, label: "You", dots: true, r: 4, hideTip: true }], refs: [{ y: 1, label: "1.00 = target", c: COL.green }], fmt: f2 }));
}

// ---------- settings ----------
function Inputs() {
  const k = token(), sy = SRC.sync;
  sheet(`<div class="sh-h"><h3>Settings</h3></div>
  <div class="notice ${isSample() ? "" : "ok"}">${isSample() ? `Showing <b>sample data</b>.${loadState.msg ? " " + esc(loadState.msg) + "." : ""} Open your private link once on this device to load your Garmin data.` : `Live Garmin data: ${M.days.length} days, ${M.acts.length} activities. Background sync runs hourly${sy?.last ? `; last ${new Date(sy.last.at).toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}` : ""}${sy?.bfHr && sy.bfHr > addDays(M.today.date, -400) ? `. Heart-rate history is still filling in (back to ${short(sy.bfHr)}).` : "."}`}</div>
  <label class="f"><span>Birth year <span class="ks">${SRC.age ? `Garmin age ${SRC.age}` : ""}</span></span><input type="number" id="i-by" value="${cfg.birthYear ?? ""}" placeholder="auto"></label>
  <label class="f">Sex <select id="i-sex"><option ${cfg.sex !== "female" ? "selected" : ""}>male</option><option ${cfg.sex === "female" ? "selected" : ""}>female</option></select></label>
  <label class="f"><span>VO₂ max <span class="ks">not in the Garmin API</span></span><input type="number" id="i-vo2" value="${cfg.vo2 ?? ""}" placeholder="none"></label>
  <label class="f"><span>Body fat % <span class="ks">${SRC.bodyFat ? `scale ${SRC.bodyFat}%` : ""}</span></span><input type="number" id="i-bf" value="${cfg.bodyFat ?? ""}" placeholder="${SRC.bodyFat ?? "none"}"></label>
  <label class="f">Bedtime load term (+15 min) <input type="checkbox" id="i-lt" ${cfg.loadTerm ? "checked" : ""}></label>
  <div class="row wrap" style="margin-top:14px;gap:8px"><button class="btn" id="i-save">Save</button>${k ? `<button class="btn ghost" id="i-sync">Sync now</button>` : ""}<button class="btn ghost" data-go="formulas">Formula log</button><button class="btn ghost" id="i-reset">Reset settings</button></div>`);
  $("#i-save").onclick = () => { const n = (id) => { const v = $(id).value; return v === "" ? null : +v; }; cfg = { ...cfg, birthYear: n("#i-by"), sex: $("#i-sex").value, vo2: n("#i-vo2"), bodyFat: n("#i-bf"), loadTerm: $("#i-lt").checked }; store.set("cfg", cfg); rebuild(); closeSheet(); render(); };
  $("#i-reset").onclick = () => { cfg = { ...DEFAULT_CONFIG }; store.set("cfg", {}); rebuild(); closeSheet(); render(); };
  const s = $("#i-sync"); if (s) s.onclick = () => syncNow(s).then(closeSheet);
}
$("#inputsBtn").onclick = () => { if (M) Inputs(); };
function Formulas() { view.innerHTML = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button></div><h1 class="ptitle">Formula log</h1><p class="ks">Established: published method as published · Adapted: our inputs or thresholds · Heuristic: no published basis.</p><div class="cols">` + Object.entries(F).map(([id, f]) => `<section class="panel"><div class="sh-h"><b>${f.name}</b>${badge(f.ev)}</div><div class="eyebrow">${id} · ${f.v}</div><pre class="formula">${esc(f.tex)}</pre><div class="ks">${esc(f.src)}</div></section>`).join("") + `</div>` + Footer(); }
const Footer = () => `<footer class="build">${BUILD} · ${isSample() ? "sample data" : "Garmin data"} · <span class="w" data-go="formulas">formula log</span></footer>`;

// ---------- router ----------
const TABS = [["", "Today"], ["sleep", "Sleep"], ["training", "Training"], ["healthspan", "Healthspan"]];
$("#tabs").innerHTML = TABS.map(([k, l]) => `<button data-go="${k}">${l}</button>`).join("");
function render() {
  $("#srcChip").innerHTML = statusChip();
  if (!M) { view.innerHTML = `<div class="loading">Loading your data…</div>`; return; }
  closeSheet(); workings.clear(); for (const k in charts) delete charts[k];
  const [r, arg] = location.hash.slice(1).split("/");
  const tab = r === "act" ? "training" : r === "consistency" ? "sleep" : ["m", "formulas", "day"].includes(r) ? "" : r || "";
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.go === tab));
  if (r !== "m") anchor = null;
  if (r !== "day") dayPan = null;
  ({ "": Home, sleep: Sleep, consistency: Consistency, training: Training, act: () => Activity(arg), healthspan: Healthspan, m: () => Metric(arg), day: () => DayView(arg || M.today.date), formulas: Formulas }[r || ""] || Home)();
}
document.addEventListener("click", (e) => {
  const w = e.target.closest("[data-w]"); if (w) { e.stopPropagation(); e.preventDefault(); openWorkings(w.dataset.w); return; }
  if (e.target.closest("[data-back]")) { if (history.length > 1) history.back(); else location.hash = ""; return; }
  if (e.target.closest(".rpe,.ci-scale,#ci,.seg,.pan,.datepick,button.btn:not([data-go])")) return;
  const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); closeSheet(); const to = g.dataset.go; if (location.hash.slice(1) === to) render(); else location.hash = to; scrollTo(0, 0); }
}, true);
addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
render(); loadData();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
