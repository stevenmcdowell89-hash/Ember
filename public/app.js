import { buildModel, planner, healthspan, biggestLever, HS_FACTORS, factorHR, vo2Target, DEFAULT_CONFIG, CATS, MODEL, mean, median, sd, iso } from "./model.js";

const BUILD = "v1.0 · build 2026-11-15 23:55 UTC";
const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");

// ---------- persistence (per-device; v1 has no server store) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("hd." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hd." + k, JSON.stringify(v)); } catch {} },
};
let cfg = { ...DEFAULT_CONFIG, ...store.get("cfg", {}) };
let overrides = { rpe: store.get("rpe", {}), checkin: store.get("checkin", {}) };
let M;
const rebuild = () => { M = buildModel(cfg, overrides); };

// ---------- formatting ----------
const hm = (min) => { const m = Math.round(min); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
const clock = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const f0 = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-GB"));
const f1 = (x) => (x == null ? "–" : x.toFixed(1));
const f2 = (x) => (x == null ? "–" : x.toFixed(2));
const sgn = (x, d = 1) => (x == null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(d));
const dlabel = (dateStr) => new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const short = (dateStr) => new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const ICON = { strength: "🏋️", padel: "🎾", run: "🏃", walk: "🚶" };
const CAT_COL = { strength: "#b18cff", padel: "#3fd0d4", run: "#3ddc97", walk: "#8b95a3" };
const badge = (ev) => `<span class="badge b-${ev}">${ev === "Heuristic" ? "My heuristic" : ev}</span>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------- formula log ----------
const F = {
  "LOAD-1": { name: "Session RPE load", v: MODEL.load, ev: "Established", tex: "sRPE load = RPE(CR-10) × duration (min)", src: "Foster et al. 2001; rating 15–30 min after (Scott 2016)" },
  "LOAD-2": { name: "Banister TRIMP", v: MODEL.load, ev: "Established", tex: "TRIMP = Σ Δt/60 · HRr · 0.64 e^(1.92 HRr)\nHRr = (HR − HRrest) / (HRmax − HRrest)\nHRrest = 60-day baseline RHR; HRmax from config\nUnavailable when HR coverage < 80%", src: "Banister 1991 (male coefficients)" },
  "LOAD-3": { name: "Missing RPE estimate", v: MODEL.load, ev: "Heuristic", tex: "RPE ≈ a + b · (TRIMP / min), per-category least squares\nonce the category has ≥ 10 rated sessions; drawn hatched", src: "My approximation" },
  "LOAD-4": { name: "Acute against chronic load", v: MODEL.load, ev: "Adapted", tex: "L_t = λ x_t + (1 − λ) L_{t−1}\nλ_acute = 2/(7+1), λ_chronic = 2/(28+1)\nratio = acute / chronic (\"load against your normal\")", src: "Williams et al. 2017 (EWMA). Injury value disputed: Impellizzeri 2020; shown descriptively only" },
  "RDY-1": { name: "HRV signal", v: MODEL.readiness, ev: "Adapted", tex: "z = (mean₇ ln HRV − mean₆₀ ln HRV) / SD₆₀(ln HRV)\namber < −0.5, red < −1.0, > +1 = \"unusually high\" (neutral)\nneeds 28 days and 3 nights this week", src: "Vesterinen 2016; Javaloyes 2019; Plews 2013/2014. Red threshold heuristic" },
  "RDY-2": { name: "Resting HR signal", v: MODEL.readiness, ev: "Adapted", tex: "z = (mean₇ RHR − mean₆₀ RHR) / SD₆₀\namber > +0.5, red > +1", src: "Radin 2020" },
  "RDY-3": { name: "Morning check-in", v: MODEL.readiness, ev: "Adapted", tex: "5 items 1–5; flag an item at ≤ 2 or 1 SD below its 28-day mean\n1 flag = amber, ≥ 2 = red (my rule). Never summed", src: "Saw 2016; Gastin 2013" },
  "RDY-4": { name: "Readiness status rule", v: MODEL.readiness, ev: "Heuristic", tex: "red if any core signal red or two amber\namber if one amber, else green\nglance number = mean(z_HRV, −z_RHR, z_check-in)", src: "Heuristic v1; no validated composite exists" },
  "RDY-5": { name: "Illness flag", v: MODEL.readiness, ev: "Adapted", tex: "daily RHR > +2 SD on two consecutive nights", src: "Mishra 2020; Radin 2020" },
  "SLP-1": { name: "Sleep duration", v: MODEL.sleep, ev: "Established", tex: "Garmin total sleep time (awake excluded); 7-night mean against 7 h", src: "Garmin; AASM/SRS 7 h line" },
  "SLP-2": { name: "Timing variability", v: MODEL.sleep, ev: "Established", tex: "circular SD of onset and wake, 7 and 28 nights\nSD = √(−2 ln R) · 1440/2π", src: "Circular statistics" },
  "SLP-3": { name: "Sleep Regularity Index", v: MODEL.sleep, ev: "Established", tex: "SRI = −100 + 200 · P(same state at t and t + 24 h)\nover 7 days, 1-minute grid; wake bouts and naps included", src: "Phillips et al. 2017; Windred 2024" },
  "SLP-4": { name: "Bedtime planner", v: MODEL.sleep, ev: "Adapted", tex: "need = B + min(0.25 × 7-day shortfall, 45) − naps [+15 if load term on]\nB = max(7 h, habitual + 30 min)\nbedtime = wake target − need / SE, SE = median₂₈ capped 0.90\nclamped to usual bedtime −30 / +15 min", src: "Klerman & Dijk 2005; Kitamura 2016; Schyvens 2025; Windred 2024. 25%, 45 min and clamp are heuristics" },
  "HS-1": { name: "Effective-age contribution", v: MODEL.healthspan, ev: "Adapted", tex: "Δt_i = 10 ln HR_i (Gompertz ≈ 10%/yr)\nHR_i piecewise-linear in ln HR between knots, flat beyond", src: "WHOOP Healthspan white paper pp. 12–29; curves rebuilt from cited studies" },
  "HS-2": { name: "Healthspan age", v: MODEL.healthspan, ev: "Adapted", tex: "age + Σ a_i · 10 ln HR_i (6-month means)\noverlap a: sleep dur 0.65, SRI 0.85, RHR 0.8, steps 0.65, others 1", src: "Spiegelhalter 2016 method; Windred 2024; Jensen 2013. Steps factor heuristic" },
  "HS-3": { name: "Pace of ageing", v: MODEL.healthspan, ev: "Adapted", tex: "pace = (0.5 + (Δt₃₀ − Δt₆ₘ)) / 0.5, clamped [−1, 3]\n< 0 reversing · 0–1 slowing · 1 steady · > 1 accelerating", src: "WHOOP definition" },
  "FLAG-1": { name: "Outlier and drift flags", v: "trends v1", ev: "Heuristic", tex: "outlier: |z| ≥ 2 vs 60-day baseline (HRV, RHR, sleep, onset, respiration)\ndrift: 3 consecutive days ≥ 1 SD same direction", src: "My heuristics" },
};
const workings = new Map(); let wid = 0;
const W = (fid, text, inputs = {}) => { const k = "w" + ++wid; workings.set(k, { fid, inputs }); return `<span class="w" data-w="${k}">${text}</span>`; };
function openWorkings(k) {
  const { fid, inputs } = workings.get(k), f = F[fid];
  sheet(`<h3>${f.name} ${badge(f.ev)}</h3><div class="muted small">${fid} · ${f.v}</div>
    <div class="formula">${esc(f.tex)}</div>
    ${Object.keys(inputs).length ? `<table class="kv">${Object.entries(inputs).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>` : ""}
    <p class="small muted">Source: ${esc(f.src)}</p><p class="small muted">Inputs are sample data.</p>`);
}

// ---------- sheet ----------
function sheet(html) { const s = $("#sheet"); s.innerHTML = `<div class="grab"></div>${html}`; s.hidden = false; $("#sheetBg").hidden = false; s.scrollTop = 0; }
function closeSheet() { $("#sheet").hidden = true; $("#sheetBg").hidden = true; }
$("#sheetBg").onclick = closeSheet;

// ---------- charts (SVG, scrubbable) ----------
const tip = $("#tip");
function chart({ x, series, h = 150, yMin, yMax, band, refs = [], bars = false, stacked = false, fmt = f1, xfmt = short, y2 }) {
  const W0 = 360, pad = { l: 30, r: y2 ? 30 : 8, t: 8, b: 18 }, iw = W0 - pad.l - pad.r, ih = h - pad.t - pad.b, n = x.length;
  const vals = series.filter((s) => !s.axis2).flatMap((s) => s.v).filter((v) => v != null);
  let tot = stacked ? x.map((_, i) => series.reduce((s, se) => s + (se.v[i] || 0), 0)) : null;
  let lo = yMin ?? Math.min(...vals, ...(band ? band[0].filter((v) => v != null) : []), ...refs.map((r) => r.y));
  let hi = yMax ?? Math.max(...(stacked ? tot : vals), ...(band ? band[1].filter((v) => v != null) : []), ...refs.map((r) => r.y));
  if (hi === lo) hi = lo + 1; const padv = (hi - lo) * 0.06; if (yMin == null) lo = (bars || stacked) && lo >= 0 ? 0 : lo - padv; if (yMax == null) hi += padv;
  const X = (i) => pad.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw), Y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  let y2lo, y2hi, Y2;
  if (y2) { const v2 = series.filter((s) => s.axis2).flatMap((s) => s.v).filter((v) => v != null); y2lo = y2.min ?? Math.min(...v2); y2hi = y2.max ?? Math.max(...v2); Y2 = (v) => pad.t + ih - ((v - y2lo) / (y2hi - y2lo || 1)) * ih; }
  let s = `<svg viewBox="0 0 ${W0} ${h}" preserveAspectRatio="none">`;
  for (let k = 0; k <= 3; k++) { const v = lo + ((hi - lo) * k) / 3; s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#2a313c" stroke-width="1"/><text class="ax" x="${pad.l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmt(v)}</text>`; }
  if (y2) for (let k = 0; k <= 3; k++) { const v = y2lo + ((y2hi - y2lo) * k) / 3; s += `<text class="ax" x="${W0 - pad.r + 4}" y="${Y2(v) + 3}">${(y2.fmt || f1)(v)}</text>`; }
  const ticks = Math.min(4, n - 1); for (let k = 0; k <= ticks; k++) { const i = Math.round((k / Math.max(1, ticks)) * (n - 1)); s += `<text class="ax" x="${X(i)}" y="${h - 4}" text-anchor="${k === 0 ? "start" : k === ticks ? "end" : "middle"}">${xfmt(x[i])}</text>`; }
  if (band) { let p = ""; for (let i = 0; i < n; i++) if (band[1][i] != null) p += `${p ? "L" : "M"}${X(i)},${Y(band[1][i])}`; for (let i = n - 1; i >= 0; i--) if (band[0][i] != null) p += `L${X(i)},${Y(band[0][i])}`; s += `<path d="${p}Z" fill="#5aa9ff22"/>`; }
  refs.forEach((r) => (s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="${r.c || "#8b95a3"}" stroke-dasharray="4 3"/><text class="ax" x="${W0 - pad.r}" y="${Y(r.y) - 3}" text-anchor="end">${r.label || ""}</text>`));
  const bw = Math.max(1.5, (iw / n) * 0.7);
  const base = x.map(() => 0);
  series.forEach((se) => {
    const YY = se.axis2 ? Y2 : Y;
    if (se.bars || (bars && !se.line)) {
      se.v.forEach((v, i) => { if (!v) return; const b0 = stacked ? base[i] : Math.max(0, lo), top = stacked ? b0 + v : v; s += `<rect x="${X(i) - bw / 2}" y="${YY(top)}" width="${bw}" height="${Math.max(0.5, YY(b0) - YY(top))}" rx="1.5" fill="${se.c}" ${se.est && se.est[i] ? `fill-opacity=".45" stroke="${se.c}" stroke-dasharray="2 2"` : ""}/>`; if (stacked) base[i] += v; });
    } else {
      let p = ""; se.v.forEach((v, i) => { if (v == null) { p += " "; return; } p += `${p && !p.endsWith(" ") ? "L" : "M"}${X(i)},${YY(v)}`; });
      s += `<path d="${p}" fill="none" stroke="${se.c}" stroke-width="${se.w || 2}" stroke-linejoin="round" ${se.dash ? 'stroke-dasharray="4 3"' : ""}/>`;
    }
  });
  s += `<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" stroke="#e8ecf1" stroke-width="1" visibility="hidden"/></svg>`;
  const el = document.createElement("div"); el.className = "chart"; el.innerHTML = s;
  const svg = el.firstChild, cross = svg.querySelector(".cross");
  const move = (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W0;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / iw) * (n - 1))));
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    tip.hidden = false; tip.style.left = Math.min(innerWidth - 70, Math.max(70, r.left + (X(i) / W0) * r.width)) + "px"; tip.style.top = r.top + "px";
    tip.innerHTML = `<b>${xfmt(x[i])}</b> ` + series.filter((se) => !se.hideTip).map((se) => `<span style="color:${se.c}">${se.label}: ${se.v[i] == null ? "–" : (se.fmt || fmt)(se.v[i])}</span>`).join(" · ");
  };
  const end = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); move(e); });
  svg.addEventListener("pointermove", (e) => { if (e.pressure > 0 || e.pointerType === "mouse") move(e); });
  svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end); svg.addEventListener("pointerleave", end);
  return el;
}
const legend = (items) => `<div class="legend">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div>`;
const slot = (id) => `<div data-chart="${id}"></div>`;
const charts = {};
const mount = () => { for (const [id, el] of Object.entries(charts)) { const s = view.querySelector(`[data-chart="${id}"]`); if (s) s.replaceWith(el); } };

// ---------- helpers on the model ----------
const lastN = (n) => M.days.slice(-n);
const stateTxt = { green: "Green", amber: "Amber", red: "Red", none: "No data", high: "Unusually high", insufficient: "Insufficient data" };
function unrated() { return M.days.slice(-3).flatMap((d) => d.acts).filter((a) => a.rpe == null); }

// ---------- screens ----------
function Today() {
  const d = M.today, R = d.ready, yest = M.days[M.days.length - 2], P = planner(M), H = healthspan(M);
  const lights = [["HRV", R.hrv, d.hrvZ, "RDY-1", { "7-day mean HRV": f1(d.hrv7) + " ms", "Last night": f1(d.hrv) + " ms (not scored)", z: f2(d.hrvZ) }],
    ["Resting HR", R.rhr, d.rhrZ, "RDY-2", { "7-day mean": f1(d.rhr7) + " bpm", "60-day baseline": f1(d.rhrBase) + " bpm", z: f2(d.rhrZ) }],
    ["Check-in", R.checkin, null, "RDY-3", d.checkin ? Object.fromEntries(Object.entries(d.checkin).filter(([k]) => k !== "sample").map(([k, v]) => [k, v + (R.ciFlags.includes(k) ? " ⚑" : "")])) : { Today: "not done yet" }]];
  const statusTxt = R.status === "insufficient" ? "Insufficient data" : R.status;
  const acts = d.acts.concat(yest.acts.map((a) => ({ ...a, yest: true })));
  const un = unrated();
  const hour = new Date().getHours();
  const flags = d.flags;
  const ratioPct = Math.min(100, ((d.ratio || 0) / 2) * 100);
  let html = `
  <div class="card tap" data-go="readiness">
    <div class="row sp"><div><div class="muted small">Readiness · ${dlabel(d.date)}</div>
      <div class="status c-${R.status}">${W("RDY-4", statusTxt, { HRV: stateTxt[R.hrv], "Resting HR": stateTxt[R.rhr], "Check-in": stateTxt[R.checkin], "Glance number (z)": f2(R.glance) })}</div></div>
      <span class="dot s-${R.status}" style="width:28px;height:28px"></span></div>
    ${R.partial && R.checkin === "none" ? `<div class="small muted">Status uses 2 of 3 signals until today's check-in is done.</div>` : ""}
    <div class="lights">${lights.map(([l, st, z, fid, inp]) => `<div class="light"><div class="row"><span class="dot s-${st}"></span>${W(fid, l, inp)}</div>
      <div class="small muted">${st === "none" ? "—" : z == null ? stateTxt[st] : (z > 0 ? "▲ " : "▼ ") + sgn(z) + " SD"}</div></div>`).join("")}</div>
    <div class="row small muted" style="margin-top:8px;gap:14px"><span>Sleep ${hm(d.total)} vs need ${hm(P.need)}</span><span>Load ${f2(d.ratio)}× normal</span></div>
  </div>`;
  if (!d.checkin || !overrides.checkin[d.date]) html += CheckinCard();
  if (un.length) html += `<h2>Rate your sessions</h2>` + un.map((a) => `<div class="card"><div class="row sp"><div>${ICON[a.cat]} <b>${CATS[a.cat]}</b> <span class="muted small">${a.date === d.date ? "today" : dlabel(a.date)} · ${Math.round(a.dur)} min</span></div></div>
    <div class="small muted">How hard was the whole session? (CR-10, rate 15–30 min after)</div>
    <div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}">${v}</button>`).join("")}</div></div>`).join("");
  html += `<div class="grid2" style="margin-top:10px">
    <div class="card"><div class="muted small">Body Battery</div><div class="big num">${d.bbWake}</div><div class="small muted">wake · high ${d.bbHigh} · low ${d.bbLow}</div><div class="small muted">Garmin's view, not an input</div></div>
    <div class="card tap" data-go="sleep"><div class="muted small">Last night</div><div class="big num">${W("SLP-1", hm(d.total), { Total: hm(d.total), Deep: hm(d.deep), REM: hm(d.rem), Light: hm(d.light), Awake: hm(d.awake), "Garmin score (display only)": d.garminScore })}</div>
      <div class="small muted">${clock(d.onset)} → ${clock(d.wake)}</div><div class="small muted">SRI 7-night ${W("SLP-3", f0(d.sri), { "SRI (7 days)": f1(d.sri) })}</div></div></div>`;
  if (hour >= 18 || true) html += `<div class="card tap" data-go="sleep"><div class="row sp"><div><div class="muted small">Tonight ${hour < 18 ? "(shows from 18:00; preview)" : ""}</div>
    <div class="mid">Go to bed at ${W("SLP-4", clock(P.bedtime), plannerInputs(P))}</div><div class="small muted">wake ${clock(P.wakeTarget)} · need ${hm(P.need)}${P.lateHard ? " · ⚠ late hard session" : ""}</div></div><span style="font-size:26px">🌙</span></div></div>`;
  html += `<h2>Load</h2><div class="card tap" data-go="load">${acts.length ? acts.map((a) => `<div class="row sp small" style="padding:4px 0"><span>${ICON[a.cat]} ${CATS[a.cat]} ${a.yest ? '<span class="muted">yesterday</span>' : ""}</span>
    <span class="num">${W("LOAD-1", "sRPE " + f0(a.srpe) + (a.rpeEstimated ? "*" : ""), { RPE: a.rpeUsed == null ? "not rated" : a.rpeUsed + (a.rpeEstimated ? " (estimated)" : ""), "Duration (min)": f0(a.dur) })} · ${W("LOAD-2", "TRIMP " + (a.trimp == null ? "n/a" : f0(a.trimp)), { "HR coverage": f0(a.coverage * 100) + "%", "HR rest": f1(M.byDate[a.date].rhrBase), "HR max": cfg.maxHR })}</span></div>`).join("") : `<div class="muted small">No sessions today or yesterday.</div>`}
    <div class="row sp small" style="margin-top:8px"><span class="muted">Load against your normal</span><span class="num">${W("LOAD-4", f2(d.ratio) + "×", { "Acute (7d EWMA)": f0(d.acute), "Chronic (28d EWMA)": f0(d.chronic) })}</span></div>
    <div class="bar"><i style="width:${ratioPct}%;background:var(--blue)"></i></div></div>`;
  if (flags.length) html += `<h2>Flags</h2>` + flags.map((fl) => `<div class="flag ${fl.kind}">${fl.kind === "outlier" ? `${fl.label} outlier (${sgn(fl.z)} SD)` : fl.kind === "drift" ? `${fl.label} drifting ${fl.z > 0 ? "up" : "down"} 3 days` : fl.label}
    <div class="small muted">Context: yesterday's load ${f0(yest.srpe)}, bedtime ${clock(d.onset)}. Shown alongside, not claimed as the cause. ${W("FLAG-1", "rule")}</div></div>`).join("");
  html += `<h2>Healthspan</h2><div class="card tap" data-go="healthspan"><div class="row sp"><div><div class="big num">${W("HS-2", f1(H.hsAge), { "Actual age": f1(H.age), "Sum of contributions": sgn(H.s6.adj, 2) + " yr" })}</div>
    <div class="small ${H.hsAge < H.age ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} years ${H.hsAge < H.age ? "younger" : "older"} than ${f1(H.age)}</div></div>
    <div style="text-align:right"><div class="muted small">Pace of ageing</div><div class="mid num">${W("HS-3", f2(H.pace) + "×", { "Δt 30 days": sgn(H.s30.adj, 2), "Δt 6 months": sgn(H.s6.adj, 2) })}</div><div class="small muted">${paceBand(H.pace)}</div></div></div></div>`;
  html += Footer();
  view.innerHTML = html;
  bindCheckin(); bindRpe();
}
const paceBand = (p) => (p < 0 ? "reversing" : p < 1 ? "slowing" : p === 1 ? "steady" : "accelerating");
const plannerInputs = (P) => ({ "Habitual sleep (median 28n)": hm(P.habitual), "Baseline need B": hm(P.B), "7-day shortfall": hm(P.shortfall), "Naps last night": P.naps + " min", "Debt term": P.debt.toFixed(0) + " min", "Load term": P.loadOn ? "+15 min" : cfg.loadTerm ? "on, not triggered" : "off (default)", Need: hm(P.need), "Sleep efficiency SE": f2(P.SE), "Wake target": clock(P.wakeTarget), "Unclamped bedtime": clock(P.raw), "Usual bedtime": clock(P.usualRel), Clamp: P.clamped ? "applied (−30/+15 min)" : "not needed" });

const CI = [["fatigue", "Fatigue", "1 exhausted · 5 fresh"], ["soreness", "Soreness", "1 very sore · 5 none"], ["motivation", "Motivation", "1 none · 5 keen"], ["stress", "Stress", "1 very stressed · 5 relaxed"], ["wellbeing", "Wellbeing", "1 low · 5 great"]];
let ciDraft = {};
function CheckinCard() {
  return `<div class="card" id="ci"><div class="row sp"><b>Morning check-in</b><span class="small muted">30 seconds</span></div>
  ${CI.map(([k, l, hint]) => `<div class="ci-item"><div class="row sp small"><span>${l}</span><span class="muted">${hint}</span></div>
    <div class="ci-scale" data-ci="${k}">${[1, 2, 3, 4, 5].map((v) => `<button data-v="${v}" class="${ciDraft[k] === v ? "on" : ""}">${v}</button>`).join("")}</div></div>`).join("")}
  <button class="btn" id="ciSave" style="width:100%;margin-top:6px">Save check-in</button></div>`;
}
function bindCheckin() {
  view.querySelectorAll("[data-ci]").forEach((g) => g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; ciDraft[g.dataset.ci] = +b.dataset.v; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); });
  const s = $("#ciSave"); if (s) s.onclick = () => {
    if (CI.some(([k]) => !ciDraft[k])) { s.textContent = "Answer all five first"; return; }
    overrides.checkin[M.today.date] = { ...ciDraft }; store.set("checkin", overrides.checkin); ciDraft = {}; rebuild(); render();
  };
}
function bindRpe() {
  view.querySelectorAll("[data-rpe]").forEach((g) => g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return;
    overrides.rpe[g.dataset.rpe] = +b.dataset.v; store.set("rpe", overrides.rpe); b.classList.add("on"); setTimeout(() => { rebuild(); render(); }, 250); });
}

function Readiness() {
  const ds = lastN(90), x = ds.map((d) => d.date), d = M.today;
  const band = [ds.map((dd, i) => { const pr = M.days.slice(M.days.length - 90 + i - 60, M.days.length - 90 + i).map((q) => Math.log(q.hrv)); return Math.exp(mean(pr) - 0.5 * sd(pr)); }),
    ds.map((dd, i) => { const pr = M.days.slice(M.days.length - 90 + i - 60, M.days.length - 90 + i).map((q) => Math.log(q.hrv)); return Math.exp(mean(pr) + 0.5 * sd(pr)); })];
  charts.hrv = chart({ x, series: [{ v: ds.map((q) => q.hrv), c: "#5aa9ff55", w: 1, label: "Night" }, { v: ds.map((q) => q.hrv7), c: "#5aa9ff", label: "7-day" }], band, fmt: f0 });
  charts.cv = chart({ x, h: 90, series: [{ v: ds.map((q) => q.hrvCV * 100), c: "#8b95a3", label: "CV %" }], fmt: f1 });
  const rb = [ds.map((dd) => dd.rhrBase - 0.5 * sd(M.days.slice(-150).map((q) => q.rhr))), ds.map((dd) => dd.rhrBase + 0.5 * sd(M.days.slice(-150).map((q) => q.rhr)))];
  charts.rhr = chart({ x, series: [{ v: ds.map((q) => q.rhr), c: "#ff6b6b55", w: 1, label: "Day" }, { v: ds.map((q) => q.rhr7), c: "#ff6b6b", label: "7-day" }], band: rb, fmt: f0 });
  const cis = lastN(28);
  charts.ci = chart({ x: cis.map((q) => q.date), h: 120, yMin: 1, yMax: 5, series: CI.map(([k, l], j) => ({ v: cis.map((q) => q.checkin ? q.checkin[k] : null), c: ["#ff6b6b", "#f5b942", "#3ddc97", "#5aa9ff", "#b18cff"][j], label: l, w: 1.5 })), fmt: f0 });
  view.innerHTML = `<h2>Readiness workings</h2>
  <div class="card"><div class="row sp"><span>Status ${badge("Heuristic")}</span><span class="status c-${d.ready.status}" style="font-size:20px">${stateTxt[d.ready.status] || d.ready.status}</span></div>
  <div class="small muted">Rule: red if any core signal is red or two are amber; amber if one is amber; otherwise green. ${W("RDY-4", "Workings")}</div></div>
  <div class="card"><div class="row sp"><b>HRV</b>${badge("Adapted")}</div><div class="small muted">Nightly (faint), 7-day mean (bold), ±0.5 SD band of the prior 60 days. A single night is shown but never scored.</div>${slot("hrv")}
  <div class="small muted" style="margin-top:6px">7-day coefficient of variation ${badge("Heuristic")}</div>${slot("cv")}</div>
  <div class="card"><div class="row sp"><b>Resting HR</b>${badge("Adapted")}</div><div class="small muted">Day value (faint), 7-day mean (bold), baseline ±0.5 SD.</div>${slot("rhr")}
  ${d.illness ? `<div class="flag illness">Illness flag: RHR above +2 SD two nights running.</div>` : `<div class="small muted">Illness flag: not triggered. ${W("RDY-5", "rule")}</div>`}</div>
  <div class="card"><div class="row sp"><b>Check-in, 28 days</b>${badge("Adapted")}</div><div class="small muted">Items shown separately, never summed.</div>${slot("ci")}${legend(CI.map(([, l], j) => [["#ff6b6b", "#f5b942", "#3ddc97", "#5aa9ff", "#b18cff"][j], l]))}</div>
  <div class="card small muted">Body Battery sits beside readiness as Garmin's own view, not as an input, since it already draws on HRV and stress.</div>${Footer()}`;
  mount();
}

function Sleep() {
  const ds = lastN(28), x = ds.map((d) => d.date), P = planner(M), d = M.today;
  charts.dur = chart({ x, bars: true, series: [{ v: ds.map((q) => q.total / 60), c: "#b18cff", label: "Sleep", fmt: (v) => hm(v * 60) }], refs: [{ y: 7, label: "7 h", c: "#f5b942" }], yMin: 4, fmt: (v) => v.toFixed(0) + "h" });
  // bedtime → wake bars as floating range
  charts.win = chart({ x, h: 160, series: [{ v: ds.map((q) => q.onset / 60), c: "#5aa9ff", label: "Bed", fmt: (v) => clock(v * 60) }, { v: ds.map((q) => q.wake / 60), c: "#3ddc97", label: "Wake", fmt: (v) => clock(v * 60) }], fmt: (v) => clock(v * 60) });
  const s90 = lastN(90);
  charts.sri = chart({ x: s90.map((q) => q.date), series: [{ v: s90.map((q) => q.sri), c: "#3fd0d4", label: "SRI" }], refs: [{ y: 71.6, label: "target 71.6", c: "#f5b942" }], fmt: f0 });
  const timeInBed = P.need / P.SE;
  view.innerHTML = `<h2>Bedtime planner</h2>
  <div class="card"><div class="big">Go to bed at ${W("SLP-4", clock(P.bedtime), plannerInputs(P))}</div>
    <div class="small muted">to wake at ${clock(P.wakeTarget)} (fixed). ${badge("Adapted")}</div>
    <div class="bar" style="margin:12px 0 4px;height:12px"><i style="margin-left:${((P.bedtime + 180) / 720) * 100}%;width:${(timeInBed / 720) * 100}%;background:var(--violet)"></i></div>
    <div class="scalelbl"><span>21:00</span><span>03:00</span><span>09:00</span></div>
    <table class="kv" style="margin-top:10px">
      <tr><td>Baseline need B <span class="muted small">max(7 h, habitual ${hm(P.habitual)} + 30)</span></td><td>${hm(P.B)}</td></tr>
      <tr><td>Debt repayment <span class="muted small">25% of ${hm(P.shortfall)}, cap 45${P.naps ? `, −${P.naps} min nap` : ""}</span></td><td>+${P.debt.toFixed(0)} min</td></tr>
      <tr><td>Load term ${badge("Heuristic")} <span class="muted small">${cfg.loadTerm ? "on" : "off by default"}</span></td><td>${P.loadOn ? "+15 min" : "0"}</td></tr>
      <tr><td><b>Need</b></td><td><b>${hm(P.need)}</b></td></tr>
      <tr><td>÷ sleep efficiency <span class="muted small">median 28 n, cap 0.90</span></td><td>${f2(P.SE)}</td></tr>
      <tr><td>Time in bed</td><td>${hm(timeInBed)}</td></tr>
      <tr><td>Consistency clamp <span class="muted small">usual ${clock(P.usualRel)} −30/+15</span></td><td>${P.clamped ? `moved from ${clock(P.raw)}` : "none"}</td></tr>
      <tr><td>Typical awake time <span class="muted small">28-night median</span></td><td>${f0(P.awake28)} min</td></tr>
    </table>${P.lateHard ? `<div class="flag">Hard session ended within 1 h of bedtime.</div>` : ""}</div>
  <h2>Last 28 nights</h2>
  <div class="card"><div class="row sp"><b>Duration</b><span class="small muted">7-night mean ${hm(d.sleep7)}</span></div>${slot("dur")}</div>
  <div class="card"><div class="row sp"><b>Bedtime and wake</b><span class="small muted">circular SD</span></div>${slot("win")}
    <div class="grid2" style="margin-top:8px"><div class="stat"><div class="l">Onset SD 7 / 28 n</div><div class="v">${W("SLP-2", f0(d.onsetSD7) + " / " + f0(d.onsetSD28) + " min")}</div></div>
    <div class="stat"><div class="l">Wake SD 7 / 28 n</div><div class="v">${f0(d.wakeSD7)} / ${f0(d.wakeSD28)} min</div></div></div></div>
  <div class="card"><div class="row sp"><b>Sleep Regularity Index, 90 days</b>${badge("Established")}</div>${slot("sri")}<div class="small muted">Garmin-derived SRI may be offset from actigraphy. Garmin sleep score (${d.garminScore}) is displayed only, never used.</div></div>${Footer()}`;
  mount();
}

function Load() {
  const ds = lastN(42), x = ds.map((d) => d.date);
  const est = ds.map((d) => d.acts.some((a) => a.rpeEstimated));
  charts.daily = chart({ x, bars: true, series: [{ v: ds.map((q) => q.srpe), c: "#3ddc97", label: "sRPE", est, fmt: f0 }, { v: ds.map((q) => q.trimp), c: "#f5b942", label: "TRIMP", line: true, axis2: true, fmt: f0 }], fmt: f0, y2: { min: 0, fmt: f0 } });
  const l90 = lastN(90);
  charts.ac = chart({ x: l90.map((q) => q.date), series: [{ v: l90.map((q) => q.acute), c: "#5aa9ff", label: "Acute" }, { v: l90.map((q) => q.chronic), c: "#b18cff", label: "Chronic" }, { v: l90.map((q) => q.ratio), c: "#8b95a3", label: "Ratio", axis2: true, dash: true, fmt: f2 }], fmt: f0, y2: { min: 0, max: 2, fmt: f1 } });
  // weekly stacked by category, 12 weeks
  const weeks = []; const all = M.days; for (let w = 11; w >= 0; w--) { const sl = all.slice(all.length - 7 * (w + 1), all.length - 7 * w); weeks.push({ date: sl[0].date, sl }); }
  charts.wk = chart({ x: weeks.map((w) => w.date), stacked: true, bars: true, yMin: 0, series: Object.keys(CATS).map((c) => ({ v: weeks.map((w) => w.sl.flatMap((d) => d.acts).filter((a) => a.cat === c).reduce((s, a) => s + (a.srpe || 0), 0)), c: CAT_COL[c], label: CATS[c], fmt: f0 })), fmt: f0 });
  const l7 = lastN(7);
  charts.week = chart({ x: l7.map((q) => q.date), xfmt: (s) => dlabel(s).slice(0, 3), bars: true, series: [{ v: l7.map((q) => q.srpe), c: "#3ddc97", label: "Load", fmt: f0 }, { v: l7.map((q) => q.ready.glance), c: "#5aa9ff", label: "Readiness z", line: true, axis2: true, fmt: f2 }], fmt: f0, y2: { min: -2, max: 2, fmt: f1 } });
  const fitTxt = Object.entries(M.fits).map(([c, f]) => `${CATS[c]}: n=${f.n}`).join(" · ");
  view.innerHTML = `<h2>Load</h2>
  <div class="card"><div class="row sp"><b>Week view</b><span class="small muted">load and readiness (Heuristic v1 glance)</span></div>${slot("week")}${legend([["#3ddc97", "sRPE load"], ["#5aa9ff", "Readiness z (right)"]])}</div>
  <div class="card"><div class="row sp"><b>Daily load, 6 weeks</b>${badge("Established")}</div>${slot("daily")}${legend([["#3ddc97", "sRPE (bars; dashed = RPE estimated)"], ["#f5b942", "TRIMP (line, right)"]])}
  <div class="small muted">TRIMP under-reads lifting: short sets, long rests and wrist HR in grip-heavy work. Missing RPE is estimated from TRIMP ${W("LOAD-3", "once a category has 10 rated sessions")} (${fitTxt}).</div></div>
  <div class="card"><div class="row sp"><b>Load against your normal</b>${badge("Adapted")}</div>${slot("ac")}${legend([["#5aa9ff", "Acute 7d"], ["#b18cff", "Chronic 28d"], ["#8b95a3", "Ratio (right)"]])}
  <div class="small muted">Descriptive only. Its value for predicting injury is disputed, so it is never called injury risk. ${W("LOAD-4", "Formula")}</div></div>
  <div class="card"><div class="row sp"><b>Weekly sRPE by category</b><span class="small muted">12 weeks</span></div>${slot("wk")}${legend(Object.keys(CATS).map((c) => [CAT_COL[c], CATS[c]]))}</div>${Footer()}`;
  mount();
}

let actFilter = "all";
function Activities() {
  const list = M.acts.slice().reverse().filter((a) => actFilter === "all" || a.cat === actFilter).slice(0, 40);
  view.innerHTML = `<h2>Activities</h2>
  <div class="seg" id="af" style="margin-bottom:10px;flex-wrap:wrap">${["all", ...Object.keys(CATS)].map((c) => `<button data-c="${c}" class="${actFilter === c ? "on" : ""}">${c === "all" ? "All" : CATS[c]}</button>`).join("")}</div>
  <div class="card">${list.map((a) => `<div class="act" data-go="act/${a.id}"><div class="ic">${ICON[a.cat]}</div><div class="grow"><div><b>${CATS[a.cat]}</b>${a.tag ? ` <span class="chip">${a.tag}</span>` : ""} ${recordBadges(a).length ? "🏅" : ""}</div>
    <div class="small muted">${dlabel(a.date)} · ${Math.round(a.dur)} min${a.dist ? ` · ${a.dist.toFixed(1)} km` : ""}</div></div>
    <div class="small num" style="text-align:right">sRPE ${f0(a.srpe)}${a.rpeEstimated ? "*" : ""}<br><span class="muted">TRIMP ${a.trimp == null ? "n/a" : f0(a.trimp)}</span></div></div>`).join("")}</div>
  <div class="small muted">* RPE estimated from TRIMP. Records cover all ${M.days.length} days of sample history.</div>
  <h2>Records${actFilter !== "all" ? " · " + CATS[actFilter] : ""}</h2>${Records(actFilter === "all" ? "padel" : actFilter)}${Footer()}`;
  $("#af").onclick = (e) => { const b = e.target.closest("button"); if (b) { actFilter = b.dataset.c; render(); } };
}
const REC = [["dur", "Longest duration", (a) => a.dur, (v) => Math.round(v) + " min"], ["dist", "Longest distance", (a) => a.dist, (v) => v.toFixed(2) + " km"], ["srpe", "Highest sRPE load", (a) => a.srpe, f0], ["trimp", "Highest TRIMP", (a) => a.trimp, f0], ["avgHR", "Highest average HR", (a) => a.avgHR, (v) => f0(v) + " bpm"], ["z45", "Most zone 4–5 time", (a) => (a.zones[3] + a.zones[4]) / 60, (v) => f1(v) + " min"]];
function recordsFor(cat) { const as = M.acts.filter((a) => a.cat === cat); return REC.map(([k, l, fn, fmt]) => { let best = null; for (const a of as) { const v = fn(a); if (v != null && (!best || v > best.v)) best = { a, v }; } return best && { k, l, fmt, ...best }; }).filter(Boolean); }
function recordBadges(a) { return recordsFor(a.cat).filter((r) => r.a.id === a.id); }
function Records(cat) {
  return `<div class="card"><div class="small muted" style="margin-bottom:4px">${ICON[cat]} ${CATS[cat]}${cat === "padel" ? " (pick a type above)" : ""}</div><table class="kv">${recordsFor(cat).map((r) => `<tr><td>${r.l}</td><td><span class="w" data-go="act/${r.a.id}">${r.fmt(r.v)}</span> <span class="muted small">${short(r.a.date)}</span></td></tr>`).join("")}</table></div>`;
}

let cmpN = 5;
function Activity(id) {
  const a = M.acts.find((q) => q.id === id); if (!a) { location.hash = "activities"; return; }
  let prev = M.acts.filter((q) => q.cat === a.cat && q.n < a.n && (!a.tag || q.tag === a.tag)).slice(-cmpN);
  const met = [["Duration", (q) => q.dur, (v) => Math.round(v) + " min"], ["sRPE load", (q) => q.srpe, f0], ["TRIMP", (q) => q.trimp, f0], ["Avg HR", (q) => q.avgHR, f0], ["Max HR", (q) => q.maxHR, f0], ["Load / min", (q) => (q.srpe ? q.srpe / q.dur : null), f1], ["Zone 4–5 min", (q) => (q.zones[3] + q.zones[4]) / 60, f1]];
  if (a.cat === "run" || a.cat === "walk") met.splice(1, 0, ["Distance", (q) => q.dist, (v) => v.toFixed(2) + " km"], ["Pace", (q) => (q.speed ? 1000 / q.speed / 60 : null), (v) => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")} /km`]);
  if (a.cat === "padel") met.push(["Bursts ≥30 s in Z4+", (q) => q.bursts, f0]);
  const rows = met.map(([l, fn, fmt]) => { const v = fn(a), pv = prev.map(fn).filter((x) => x != null); const m = mean(pv);
    const rank = v == null ? null : pv.filter((x) => x > v).length + 1; const ord = (k) => k + (k % 10 === 1 && k !== 11 ? "st" : k % 10 === 2 && k !== 12 ? "nd" : k % 10 === 3 && k !== 13 ? "rd" : "th");
    return `<tr><td>${l}</td><td><b>${v == null ? "n/a" : fmt(v)}</b><br><span class="small muted">avg ${m == null ? "–" : fmt(m)} · ${pv.length ? fmt(Math.min(...pv)) + "–" + fmt(Math.max(...pv)) : ""}${rank ? ` · ${ord(rank)} of ${pv.length + 1}` : ""}</span></td></tr>`; }).join("");
  // HR trace overlaid on last N average (resampled to 100 points)
  const rs = (hr) => Array.from({ length: 100 }, (_, i) => hr[Math.floor((i / 100) * hr.length)]);
  const avgTrace = prev.length ? Array.from({ length: 100 }, (_, i) => mean(prev.map((q) => rs(q.hr)[i]))) : null;
  const xs = Array.from({ length: 100 }, (_, i) => Math.round((i / 99) * a.dur));
  charts.hr = chart({ x: xs, xfmt: (m) => m + "′", series: [{ v: rs(a.hr), c: "#ff6b6b", label: "HR", fmt: f0 }, ...(avgTrace ? [{ v: avgTrace, c: "#8b95a3", label: `Last ${prev.length} avg`, dash: true, fmt: f0 }] : [])], fmt: f0 });
  const ztot = a.zones.reduce((s, z) => s + z, 0) || 1, typZ = [0, 1, 2, 3, 4].map((k) => mean(prev.map((q) => q.zones[k] / (q.zones.reduce((s, z) => s + z, 0) || 1))));
  const zc = ["#5aa9ff", "#3ddc97", "#f5b942", "#ff9f43", "#ff6b6b"];
  const pm = mean(prev.map((q) => q.dur)), ph = mean(prev.map((q) => q.avgHR));
  const summary = prev.length ? `${a.dur > pm * 1.1 ? "Longer than usual" : a.dur < pm * 0.9 ? "Shorter than usual" : "About your usual length"}; average HR ${f0(a.avgHR)} against your usual ${f0(ph)}. How did that feel compared with your usual?` : "First session of this type.";
  const recs = recordBadges(a);
  view.innerHTML = `<div class="row" style="margin-top:6px"><button class="btn ghost sm" data-go="activities">‹ Activities</button></div>
  <div class="card" style="margin-top:10px"><div class="row sp"><div><div class="mid">${ICON[a.cat]} ${CATS[a.cat]} ${a.tag ? `<span class="chip">${a.tag}</span>` : ""}</div><div class="small muted">${dlabel(a.date)} · ${clock(a.start)} · HR coverage ${f0(a.coverage * 100)}%</div></div></div>
  ${recs.length ? `<div style="margin-top:6px">${recs.map((r) => `<span class="chip">🏅 ${r.l}</span>`).join(" ")}</div>` : ""}
  <div class="grid3" style="margin-top:10px"><div class="stat"><div class="l">sRPE</div><div class="v">${W("LOAD-1", f0(a.srpe), { RPE: a.rpeUsed == null ? "not rated" : a.rpeUsed + (a.rpeEstimated ? " (est.)" : ""), Duration: f0(a.dur) + " min" })}</div>${chipDelta(a.srpe, mean(prev.map((q) => q.srpe)))}</div>
  <div class="stat"><div class="l">TRIMP</div><div class="v">${W("LOAD-2", a.trimp == null ? "n/a" : f0(a.trimp), { "HR coverage": f0(a.coverage * 100) + "%" })}</div>${chipDelta(a.trimp, mean(prev.map((q) => q.trimp)))}</div>
  <div class="stat"><div class="l">Avg HR</div><div class="v">${f0(a.avgHR)}</div>${chipDelta(a.avgHR, ph)}</div></div>
  <p class="small">${summary}</p>
  ${a.rpe == null ? `<div class="small muted">Rate it (CR-10):</div><div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}">${v}</button>`).join("")}</div>` : `<div class="small muted">RPE ${a.rpe}${a.rpeUser ? " (yours)" : " (sample)"}</div>`}</div>
  <div class="card"><div class="row sp"><b>Heart rate</b><span class="small muted">vs last ${prev.length}${a.tag ? " " + a.tag : ""}</span></div>${slot("hr")}</div>
  <div class="card"><b>Time in zones</b> <span class="small muted">(HRR bands; | = your typical)</span>${a.zones.map((z, k) => `<div class="row small" style="margin-top:6px"><span style="width:26px">Z${k + 1}</span><div class="bar" style="flex:1;position:relative"><i style="width:${(z / ztot) * 100}%;background:${zc[k]}"></i>${typZ[k] != null ? `<span style="position:absolute;top:-3px;left:${typZ[k] * 100}%;width:2px;height:14px;background:#e8ecf1"></span>` : ""}</div><span class="num" style="width:78px;text-align:right">${f1(z / 60)}′ · ${f0((z / ztot) * 100)}%</span></div>`).join("")}</div>
  <div class="card"><div class="row sp"><b>Compare</b><div class="seg" id="cmp">${[5, 10].map((k) => `<button data-n="${k}" class="${cmpN === k ? "on" : ""}">Last ${k}</button>`).join("")}</div></div><table class="kv" style="margin-top:6px">${rows}</table></div>
  ${a.cat === "strength" ? `<div class="card small muted">Lift logging (routines, sets, e1RM, lifting load) is planned for the next build; this session's load comes from sRPE and TRIMP.</div>` : ""}${Footer()}`;
  mount(); bindRpe();
  $("#cmp").onclick = (e) => { const b = e.target.closest("button"); if (b) { cmpN = +b.dataset.n; render(); } };
}
const chipDelta = (v, m) => (v == null || m == null ? "" : `<span class="chip ${v > m ? "up" : "down"} small">${v >= m ? "+" : "−"}${f0(Math.abs(((v - m) / m) * 100))}% vs typical</span>`);

function Healthspan() {
  const H = healthspan(M), lever = biggestLever(M);
  // 6-month line of healthspan age and actual age, weekly
  const pts = []; for (let w = 25; w >= 0; w--) { const idx = M.days.length - 1 - w * 7; const h = healthspan(M, idx); pts.push({ date: M.days[idx].date, hs: h.hsAge, age: h.age, pace: h.pace }); }
  charts.hsl = chart({ x: pts.map((p) => p.date), series: [{ v: pts.map((p) => p.hs), c: "#3ddc97", label: "Healthspan age" }, { v: pts.map((p) => p.age), c: "#8b95a3", label: "Actual age", dash: true }], fmt: f1 });
  charts.pace = chart({ x: pts.map((p) => p.date), h: 100, series: [{ v: pts.map((p) => p.pace), c: "#f5b942", label: "Pace", fmt: f2 }], refs: [{ y: 1, label: "steady" }], yMin: -1, yMax: 3, fmt: f1 });
  const groups = ["Sleep", "Activity", "Fitness"];
  const fac = (f) => {
    const p6 = H.s6.parts[f.id], p30 = H.s30.parts[f.id], [a, b] = f.scale;
    const pos = (v) => v == null ? null : Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
    const v6 = f.id === "sleepDur" ? p6.v : p6.v, push = p30.adjDt - p6.adjDt;
    return `<div class="card tap" data-factor="${f.id}"><div class="row sp"><b>${f.name}</b><span class="num ${p6.adjDt < 0 ? "c-green" : p6.adjDt > 0 ? "c-amber" : "muted"}">${p6.v == null ? "no entry · 0" : sgn(p6.adjDt) + " yr"} ${p6.v == null ? "" : Math.abs(push) < 0.05 ? "→" : push < 0 ? "↘" : "↗"}</span></div>
      ${p6.v == null ? `<div class="small muted">Add a value under ⚙︎ Inputs. No entry, no effect.</div>` : `<div class="hsbar"><span class="m" style="left:${pos(p6.v)}%">▼</span>${p30.v != null ? `<span class="m b" style="left:${pos(p30.v)}%">▲</span>` : ""}</div>
      <div class="row sp small muted"><span>6 mo ${f.fmt(p6.v)} · 30 d ${f.fmt(p30.v)}</span><span>target ${f.id === "vo2" ? "≥ " + f0(vo2Target(H.age, cfg.sex)) : f.target}</span></div>`}</div>`;
  };
  const pacePos = ((H.pace + 1) / 4) * 100;
  view.innerHTML = `<h2>Healthspan ${badge("Adapted")}</h2>
  <div class="card"><div class="row sp"><div><div class="muted small">Healthspan age (effective age)</div><div class="big num" style="font-size:40px">${W("HS-2", f1(H.hsAge), { "Actual age": f1(H.age), "Overlap-adjusted sum": sgn(H.s6.adj, 2) + " yr", "Unadjusted sum": sgn(H.s6.raw, 2) + " yr" })}</div>
    <div class="${H.hsAge < H.age ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} years ${H.hsAge < H.age ? "younger" : "older"}</div></div>
    <div style="text-align:right"><div class="muted small">Actual age</div><div class="mid">${f1(H.age)}</div></div></div>
    <div class="muted small" style="margin-top:12px">Pace of ageing, weekly ${W("HS-3", "· workings", { "Δt 30 days": sgn(H.s30.adj, 2), "Δt 6 months": sgn(H.s6.adj, 2), Pace: f2(H.pace) })}</div>
    <div class="pace"><span class="m" style="left:${pacePos}%">▼</span></div><div class="scalelbl"><span>−1×</span><span>0</span><span>1×</span><span>2×</span><span>3×</span></div>
    <div class="row sp" style="margin-top:6px"><span class="mid">${f2(H.pace)}×</span><span class="muted">${paceBand(H.pace)}</span></div>
    <p class="small muted">An effective age: the age of a guideline-meeting person with the same all-cause mortality risk. Not a biological age or life expectancy. An approximation of WHOOP's method rebuilt from the cited studies, not a replica; values will differ from WHOOP's.</p></div>
  <div class="card"><b>6 months</b>${slot("hsl")}${legend([["#3ddc97", "Healthspan age"], ["#8b95a3", "Actual age"]])}<div class="small muted" style="margin-top:8px">Pace of ageing</div>${slot("pace")}</div>
  ${lever ? `<div class="card"><div class="muted small">Biggest lever ${badge("Heuristic")}</div><div class="mid">${lever.f.leverTxt}</div><div class="small muted">${lever.f.name}: ${sgn(lever.gain, 2)} years, read off the curve.</div></div>` : ""}
  ${groups.map((g) => `<h2>${g}</h2>` + HS_FACTORS.filter((f) => f.group === g).map(fac).join("")).join("")}
  <div class="card small muted">▼ 6-month value · ▲ 30-day value · arrow shows which way the 30-day value is pushing. Most source cohorts are aged 60+, so every curve is an extrapolation for a younger adult. Observational associations, not life expectancy.</div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-factor]").forEach((el) => el.onclick = () => factorSheet(el.dataset.factor, H));
}
function factorSheet(id, H) {
  const f = HS_FACTORS.find((q) => q.id === id), p = H.s6.parts[id], [a, b] = f.scale, lo = Math.min(a, b), hi = Math.max(a, b);
  const xs = Array.from({ length: 60 }, (_, i) => lo + ((hi - lo) * i) / 59);
  const ys = xs.map((x) => factorHR(f, x, H.age, cfg.sex));
  const near = p.v == null ? -1 : xs.reduce((bi, x, i) => (Math.abs(x - p.v) < Math.abs(xs[bi] - p.v) ? i : bi), 0);
  sheet(`<h3>${f.name} ${badge(f.ev)}</h3><div class="small muted">Hazard ratio against a person meeting the target (1.00). Source: ${f.src}. healthspan v1.</div><div id="fc"></div>
    <table class="kv"><tr><td>6-month value</td><td>${p.v == null ? "no entry" : f.fmt(p.v)}</td></tr><tr><td>Hazard ratio</td><td>${f2(p.hr)}</td></tr><tr><td>10 ln HR</td><td>${sgn(p.dt, 2)} yr</td></tr><tr><td>Overlap factor a</td><td>${f.adj}</td></tr><tr><td>Contribution</td><td>${sgn(p.adjDt, 2)} yr</td></tr>${f.id === "vo2" ? `<tr><td>Age target used</td><td>${f1(vo2Target(H.age, cfg.sex))}</td></tr>` : ""}</table>`);
  const el = chart({ x: xs, xfmt: (v) => (hi > 1000 ? Math.round(v / 1000) + "k" : f0(v)), series: [{ v: ys, c: "#5aa9ff", label: "HR", fmt: f2 }, { v: ys.map((y, i) => (i === near ? y : null)), c: "#3ddc97", label: "You", w: 8, hideTip: true }], refs: [{ y: 1, label: "1.00" }], fmt: f2 });
  if (near >= 0) { const svg = el.querySelector("svg"); const path = svg.querySelectorAll("path"); const last = path[path.length - 1]; last.setAttribute("stroke-linecap", "round"); }
  $("#fc").appendChild(el);
}

function Inputs() {
  sheet(`<h3>Inputs and settings</h3><div class="notice">Everything on this page is <b>sample data</b>: no Garmin account is connected. Your RPE ratings, check-ins and these inputs are kept on this phone only.</div>
  <label class="f">Birth year <input type="number" id="i-by" value="${cfg.birthYear}" min="1930" max="2010"></label>
  <label class="f">Sex <select id="i-sex"><option ${cfg.sex === "male" ? "selected" : ""}>male</option><option ${cfg.sex === "female" ? "selected" : ""}>female</option></select></label>
  <label class="f">Max HR (bpm) <input type="number" id="i-mhr" value="${cfg.maxHR}"></label>
  <label class="f">VO₂ max (latest) <input type="number" id="i-vo2" value="${cfg.vo2 ?? ""}" placeholder="none"></label>
  <label class="f">Body fat % <input type="number" id="i-bf" value="${cfg.bodyFat ?? ""}" placeholder="none"></label>
  <label class="f">Bedtime load term (+15 min) <input type="checkbox" id="i-lt" ${cfg.loadTerm ? "checked" : ""}></label>
  <div class="row" style="margin-top:12px;gap:8px"><button class="btn" id="i-save">Save</button><button class="btn ghost" id="i-reset">Clear my entries</button><button class="btn ghost" data-go="formulas">Formula log</button></div>`);
  $("#i-save").onclick = () => { const n = (id) => { const v = $(id).value; return v === "" ? null : +v; };
    cfg = { ...cfg, birthYear: n("#i-by") || 1986, sex: $("#i-sex").value, maxHR: n("#i-mhr") || 200, vo2: n("#i-vo2"), bodyFat: n("#i-bf"), loadTerm: $("#i-lt").checked };
    store.set("cfg", cfg); rebuild(); closeSheet(); render(); };
  $("#i-reset").onclick = () => { overrides = { rpe: {}, checkin: {} }; store.set("rpe", {}); store.set("checkin", {}); cfg = { ...DEFAULT_CONFIG }; store.set("cfg", {}); rebuild(); closeSheet(); render(); };
}
$("#inputsBtn").onclick = Inputs;

function Formulas() {
  view.innerHTML = `<h2>Formula log</h2><p class="small muted">Badges: Established (published method as published) · Adapted (published method, our inputs or thresholds) · My heuristic (no published basis).</p>` +
    Object.entries(F).map(([id, f]) => `<div class="card"><div class="row sp"><b>${f.name}</b>${badge(f.ev)}</div><div class="small muted">${id} · ${f.v}</div><div class="formula">${esc(f.tex)}</div><div class="small muted">${esc(f.src)}</div></div>`).join("") + Footer();
}

const Footer = () => `<div class="build">${BUILD} · sample data · <span class="w" data-go="formulas">formula log</span></div>`;

// ---------- router ----------
const TABS = [["today", "◉", "Today"], ["sleep", "☾", "Sleep"], ["load", "▤", "Load"], ["activities", "♥", "Activities"], ["healthspan", "⌛", "Healthspan"]];
$("#tabs").innerHTML = TABS.map(([k, i, l]) => `<button data-go="${k}"><b>${i}</b>${l}</button>`).join("");
function render() {
  closeSheet(); workings.clear(); for (const k in charts) delete charts[k];
  const h = location.hash.slice(1) || "today";
  const [r, arg] = h.split("/");
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.go === (r === "act" ? "activities" : r === "readiness" ? "today" : r)));
  ({ today: Today, readiness: Readiness, sleep: Sleep, load: Load, activities: Activities, act: () => Activity(arg), healthspan: Healthspan, formulas: Formulas }[r] || Today)();
}
document.addEventListener("click", (e) => {
  const w = e.target.closest("[data-w]"); if (w) { e.stopPropagation(); openWorkings(w.dataset.w); return; }
  if (e.target.closest(".rpe,.ci-scale,#ci,button.btn:not([data-go])")) return;
  const g = e.target.closest("[data-go]"); if (g) { closeSheet(); const to = g.dataset.go; if (location.hash.slice(1) === to) render(); else location.hash = to; scrollTo(0, 0); }
}, true);
addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
rebuild(); render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
