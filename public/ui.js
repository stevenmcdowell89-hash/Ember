// UI primitives: formatting, palette, rings, sparklines, the readable chart, explainer blocks.
// Chart rules (principle 3): labelled y-axis with units, gridlines both ways, "avg" line, "today/you" marker,
// good-range bands where one exists, a one-line caption on every chart, axis text ≥ 11 px.
import { mean } from "./model.js";

export const $ = (s, el = document) => el.querySelector(s);

// ---------- formatting ----------
export const hm = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = Math.round(min); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
export const hmL = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = Math.round(Math.abs(min)); return `${min < 0 ? "−" : ""}${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
export const clock = (min) => { if (min == null || Number.isNaN(min)) return "–"; const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const f0 = (x) => (x == null || Number.isNaN(x) ? "–" : Math.round(x).toLocaleString("en-GB"));
export const f1 = (x) => (x == null || Number.isNaN(x) ? "–" : x.toFixed(1));
export const f2 = (x) => (x == null || Number.isNaN(x) ? "–" : x.toFixed(2));
export const sgn = (x, d = 1) => (x == null || Number.isNaN(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(d));
export const D = (s) => new Date(s + "T12:00:00Z");
export const dlabel = (s) => D(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const dlong = (s) => D(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
export const short = (s) => D(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const monthY = (s) => D(s).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
export const wday = (s) => D(s).toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2);
export const addDays = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const qual = (q) => (q ? q.toLowerCase().replace(/_/g, " ") : "–");
export const ord = (k) => k + (k % 10 === 1 && k !== 11 ? "st" : k % 10 === 2 && k !== 12 ? "nd" : k % 10 === 3 && k !== 13 ? "rd" : "th");

// ---------- palette: one accent per domain ----------
// v9.0 palette (Steven's design steer, 19 Nov 2026): warm dark base; ember = today/attention, blue = normal or target band,
// lavender = sleep, amber = warning/load, green = healthy. Same roles as before, new values.
export const COL = { green: "#5fc9a0", amber: "#f5b83d", red: "#ff8a6b", blue: "#8fb0ff", violet: "#a99bff", teal: "#4fc4c4", grey: "#3a322c", orange: "#ff7a45", ink: "#f4eee8", muted: "#b5aba2", dim: "#9c928a", band: "#2f4470", bandN: "#25344f", soft: "#ffb38a" };
export const DOM = { sleep: COL.violet, strain: COL.orange, recovery: COL.green, hr: COL.red, hrv: COL.blue, bb: COL.teal, stress: COL.amber };
export const ST_COL = { green: COL.green, amber: COL.amber, red: COL.red, high: COL.blue, none: COL.grey, insufficient: COL.grey };
export const CAT_COL = { strength: "#a99bff", padel: "#4fc4c4", run: "#5fc9a0", ride: "#f5b83d", walk: "#b5aba2", other: "#9c928a" };
export const CAT_AB = { strength: "STR", padel: "PDL", run: "RUN", ride: "RDE", walk: "WLK", other: "ACT" };
export const STG = { deep: "#4b63e0", light: "#8496f5", rem: "#b394ff", awake: "#5d6572" };
export const scoreCol = (s) => (s == null ? COL.grey : s >= 67 ? COL.green : s >= 34 ? COL.amber : COL.red);
export const badge = (ev) => `<span class="badge b-${ev}">${ev}</span>`;

// ---------- rings and sparklines ----------
export function ring(pct, color, size = 92, stroke = 8, inner = "") {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0));
  return `<div class="ringwrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-opacity=".16" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${Math.max(0.01, c * p - 0.01).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="ring-in">${inner}</div></div>`;
}
export function spark(vals, color, { w = 140, h = 34, band, bars = false } = {}) {
  const v = vals.map((x) => (x == null || Number.isNaN(x) ? null : x)), okv = v.filter((x) => x != null);
  if (okv.length < 2) return `<svg width="100%" height="${h}"></svg>`;
  let lo = Math.min(...okv, ...(band || [])), hi = Math.max(...okv, ...(band || [])); if (hi === lo) hi = lo + 1; if (bars) lo = Math.min(0, lo);
  const X = (i) => (bars ? ((i + 0.5) / v.length) * w : (i / (v.length - 1)) * (w - 6) + 3), Y = (x) => h - 3 - ((x - lo) / (hi - lo)) * (h - 6);
  let s = `<svg class="spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`;
  if (band) s += `<rect x="0" width="${w}" y="${Y(band[1])}" height="${Math.max(1, Y(band[0]) - Y(band[1]))}" fill="${color}" opacity=".14" rx="2"/>`;
  if (bars) { const bw = (w / v.length) * 0.56; v.forEach((x, i) => { if (x != null) s += `<rect x="${X(i) - bw / 2}" y="${Y(x)}" width="${bw}" height="${Math.max(1, Y(lo) - Y(x))}" rx="1" fill="${color}" opacity="${i === v.length - 1 ? 1 : 0.42}"/>`; }); }
  else { let p = ""; v.forEach((x, i) => { if (x != null) p += `${p ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`; }); const last = v.length - 1 - [...v].reverse().findIndex((x) => x != null);
    s += `<path d="${p}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/><circle cx="${X(last)}" cy="${Y(v[last])}" r="2.6" fill="${color}"/>`; }
  return s + "</svg>";
}

// v9.0 RangeSparkline (Today's HRV, resting HR and regularity cards): last N values against your normal band (shaded, its two
// limits labelled in an 18 px gutter) or a dashed threshold; the last value is labelled, its dot in ember when out of range.
export function rangeSpark(vals, { w = 148, h = 64, band, threshold, color = COL.blue, out = false, fmt = (x) => Math.round(x), label = "" } = {}) {
  const v = vals.map((x) => (x == null || Number.isNaN(x) ? null : x)), ok = v.filter((x) => x != null);
  if (ok.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const refs = band ? band : threshold != null ? [threshold] : [];
  let lo = Math.min(...ok, ...refs), hi = Math.max(...ok, ...refs); const padv = (hi - lo || 1) * 0.18; lo -= padv; hi += padv;
  const g = 22, X = (i) => g + 4 + (i / (v.length - 1)) * (w - g - 10), Y = (x) => 14 + (1 - (x - lo) / (hi - lo)) * (h - 28);
  let s = `<svg class="rspark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">`;
  if (band) s += `<rect x="${g}" width="${w - g}" y="${Y(band[1])}" height="${Math.max(1, Y(band[0]) - Y(band[1]))}" fill="${COL.bandN}" rx="2"/><text x="0" y="${Y(band[0]) - Y(band[1]) < 11 ? Y(band[1]) - 1 : Y(band[1]) + 3.5}" class="rs-ax">${fmt(band[1])}</text><text x="0" y="${Y(band[0]) - Y(band[1]) < 11 ? Y(band[0]) + 9 : Y(band[0]) + 3.5}" class="rs-ax">${fmt(band[0])}</text>`;
  else if (threshold != null) s += `<line x1="${g}" x2="${w}" y1="${Y(threshold)}" y2="${Y(threshold)}" stroke="${COL.dim}" stroke-dasharray="3 3"/><text x="0" y="${Y(threshold) + 3.5}" class="rs-ax">${fmt(threshold)}</text>`;
  let p = ""; v.forEach((x, i) => { if (x != null) p += `${p ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`; });
  const li = v.length - 1 - [...v].reverse().findIndex((x) => x != null), lx = X(li), ly = Y(v[li]);
  const prev = v.slice(0, li).filter((x) => x != null).pop(), below = prev != null && Y(prev) < ly;
  s += `<path d="${p}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="4" fill="${out ? COL.orange : color}"/>`;
  s += `<text x="${lx - 8}" y="${below ? Math.min(h - 1, ly + 16) : Math.max(9, ly - 9)}" text-anchor="end" class="rs-v" style="fill:${out ? COL.soft : COL.ink}">${fmt(v[li])}</text>`;
  return s + "</svg>";
}

// ---------- the readable chart ----------
// x: index labels (dates, minutes...) — or, with xd: [a, b], numeric x values placed on a continuous axis.
// series: { v, c, label, bars, stack, range: [lo[], hi[]], dots, area, step, dash, w, colorFn, axis2, hideTip, fmt }
// env: [lo[], hi[]] shaded envelope (baseline / load band) · bands: [{ lo, hi, c, label }] horizontal good ranges
// avg: number → dashed "avg" line, only on charts without a band (the band is the single reference) · you: index → marker labelled youLabel · shade: [{ a, b, c, label }] x-ranges
// youOn: index of the series the "you" ring sits on (default: the first with a value there) · youText: replaces the "you" label text · marks: [{ x, label, c }] vertical event markers · caption: one line under the chart
const tipEl = () => document.getElementById("tip");
const niceStep = (span, n) => { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; };
export function chart(o) {
  const { x, series, h = 200, xd, xticks, xfmt = short, fmt = f1, unit = "", yMin, yMax, bands = [], refs = [], avg, you, youLabel = "today", shade = [], marks = [], onPick, caption, env, y2, yfmt, nTicks = 4, ystep } = o;
  const W0 = Math.max(260, Math.round(o.w || 360)), pad = { l: 40, r: y2 ? 34 : 10, t: 20, b: 24 }, iw = W0 - pad.l - pad.r, ih = h - pad.t - pad.b, n = x.length;
  const primary = series.filter((s) => !s.axis2), stacked = primary.some((s) => s.stack), hasBars = primary.some((s) => s.bars || s.range) && !xd;
  let vals = primary.flatMap((s) => (s.range ? [...s.range[0], ...s.range[1]] : s.v)).filter((v) => v != null && Number.isFinite(v));
  if (stacked) vals = vals.concat(x.map((_, i) => primary.filter((s) => s.stack).reduce((a, s) => a + (s.v[i] || 0), 0)));
  const ext = [...vals, ...(env ? env.flat().filter((v) => v != null) : []), ...bands.flatMap((b) => [b.lo, b.hi]).filter((v) => v != null && Number.isFinite(v) && yMin == null), ...refs.map((r) => r.y), ...(avg != null ? [avg] : [])];
  let lo = yMin ?? Math.min(...ext), hi = yMax ?? Math.max(...ext);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1; } if (hi === lo) hi = lo + 1;
  const zeroBase = primary.some((s) => s.bars) && lo >= 0;
  const step = ystep || niceStep(hi - lo, nTicks), yf = yfmt || (step < 1 && fmt === f0 ? f1 : fmt);
  if (yMin == null) lo = zeroBase ? 0 : Math.floor((lo - step * 0.25) / step) * step; if (yMax == null) hi = Math.ceil((hi + step * 0.15) / step) * step;
  const X = xd ? (i) => pad.l + ((x[i] - xd[0]) / (xd[1] - xd[0])) * iw : (i) => pad.l + (n === 1 ? iw / 2 : hasBars ? ((i + 0.5) / n) * iw : (i / (n - 1)) * iw);
  const XV = xd ? (v) => pad.l + ((v - xd[0]) / (xd[1] - xd[0])) * iw : (i) => X(i);
  const Y = (v) => pad.t + ih - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * ih;
  let Y2; if (y2) { const a = y2.min, b = y2.max; Y2 = (v) => pad.t + ih - ((v - a) / (b - a || 1)) * ih; }
  let s = `<svg viewBox="0 0 ${W0} ${h}" width="100%" height="${h}" preserveAspectRatio="none">`;
  if (unit) s += `<text class="ax unit" x="${pad.l - 6}" y="11" text-anchor="end">${unit}</text>`;
  bands.forEach((b) => { const yt = Y(Math.min(hi, b.hi ?? hi)), yb = Y(Math.max(lo, b.lo ?? lo)); if (yb > yt) s += `<rect x="${pad.l}" y="${yt}" width="${iw}" height="${yb - yt}" fill="${b.c}" opacity="${b.op ?? 0.1}"/>${b.label ? `<text class="ax band" x="${W0 - pad.r - 4}" text-anchor="end" y="${yt + 12}" style="fill:${b.c}">${b.label}</text>` : ""}`; });
  shade.forEach((r) => { const a = XV(r.a), b = XV(r.b); if (b > a) s += `<rect x="${a}" y="${pad.t}" width="${Math.max(1, b - a)}" height="${ih}" fill="${r.c}"/>${r.label ? `<text class="ax" x="${a + 3}" y="${pad.t + 11}" style="fill:${r.lc || COL.muted}">${r.label}</text>` : ""}`; });
  // horizontal grid + y labels
  for (let v = lo; v <= hi + 1e-9; v += step) s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(v)}" y2="${Y(v)}" class="${Math.abs(v - lo) < 1e-9 ? "g0" : "g"}"/><text class="ax" x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${yf(v)}</text>`;
  if (y2) for (let k = 0; k <= 2; k++) { const v = y2.min + ((y2.max - y2.min) * k) / 2; s += `<text class="ax" x="${W0 - pad.r + 5}" y="${Y2(v) + 4}">${(y2.fmt || f0)(v)}</text>`; }
  // x ticks + light vertical guides
  if (xd) (xticks || []).forEach((v, k, arr) => { const px = XV(v); s += `<line x1="${px}" x2="${px}" y1="${pad.t}" y2="${pad.t + ih}" class="gv"/><text class="ax" x="${px}" y="${h - 6}" text-anchor="${k === 0 && px - pad.l < 12 ? "start" : k === arr.length - 1 && W0 - pad.r - px < 12 ? "end" : "middle"}">${xfmt(v)}</text>`; });
  else { const nt = xticks ?? Math.min(n <= 7 ? n - 1 : n <= 14 ? 6 : 4, n - 1);
    for (let k = 0; k <= nt; k++) { const i = Math.round((k / Math.max(1, nt)) * (n - 1)); s += `<line x1="${X(i)}" x2="${X(i)}" y1="${pad.t}" y2="${pad.t + ih}" class="gv"/><text class="ax" x="${X(i)}" y="${h - 6}" text-anchor="${k === 0 && !hasBars && nt > 0 ? "start" : k === nt && !hasBars && nt > 0 ? "end" : "middle"}">${xfmt(x[i])}</text>`; } }
  if (env) { let p = ""; for (let i = 0; i < n; i++) if (env[1][i] != null) p += `${p ? "L" : "M"}${X(i)},${Y(env[1][i])}`; for (let i = n - 1; i >= 0; i--) if (env[0][i] != null) p += `L${X(i)},${Y(env[0][i])}`; if (p) s += `<path d="${p}Z" fill="${o.envC || COL.blue}" opacity=".16"/>`; }
  const bw = Math.max(1.5, Math.min(26, (iw / Math.max(1, n)) * 0.64)), base = x.map(() => 0);
  series.forEach((se) => {
    const YY = se.axis2 ? Y2 : Y;
    if (se.range) se.range[0].forEach((a, i) => { const b = se.range[1][i]; if (a == null || b == null) return; const c = se.colorFn ? se.colorFn(i) : se.c; s += `<rect x="${X(i) - bw / 2}" y="${YY(b)}" width="${bw}" height="${Math.max(2, YY(a) - YY(b))}" rx="${Math.min(3, bw / 3)}" fill="${c}" opacity="${se.op ?? 0.9}"/>`; });
    else if (se.bars) { const bwi = se.bw ? se.bw(iw) : bw; se.v.forEach((v, i) => { if (v == null || v === 0) return; const b0 = se.stack ? base[i] : se.from ?? Math.max(lo, 0), top = se.stack ? b0 + v : v, col = se.colorFn ? se.colorFn(v, i) : se.c, y0 = Math.min(YY(b0), YY(top)), hh = Math.max(1, Math.abs(YY(b0) - YY(top)));
      s += `<rect x="${X(i) - bwi / 2}" y="${y0}" width="${bwi}" height="${hh}" fill="${col}" ${se.stack ? "" : `rx="${Math.min(2, bwi / 3)}"`} opacity="${se.op ?? 1}"/>`; if (se.stack) base[i] += v; }); }
    else { const pts = se.v.map((v, i) => (v == null ? null : [X(i), YY(v)])); const segs = []; let cur = [];
      pts.forEach((p, i) => { if (!p || (se.gap && i && x[i] - x[i - 1] > se.gap)) { if (cur.length && (!se.connect || p)) { segs.push(cur); cur = []; } if (!p) return; } cur.push(p); }); if (cur.length) segs.push(cur);
      segs.forEach((sg) => { const d = se.step ? sg.map((p, j) => (j ? `H${p[0].toFixed(1)}V${p[1].toFixed(1)}` : `M${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join("") : sg.map((p, j) => `${j ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
        if (se.area) s += `<path d="${d}L${sg[sg.length - 1][0]},${pad.t + ih}L${sg[0][0]},${pad.t + ih}Z" fill="${se.c}" opacity="${se.areaOp ?? 0.14}"/>`;
        s += `<path d="${d}" fill="none" stroke="${se.c}" stroke-width="${se.w || 2}" stroke-linejoin="round" stroke-linecap="round" ${se.dash ? 'stroke-dasharray="5 4"' : ""} ${se.op != null ? `opacity="${se.op}"` : ""}/>`; });
      if (se.dots) pts.forEach((p, i) => { if (p) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${se.r || 2.8}" fill="${se.colorFn ? se.colorFn(se.v[i], i) : se.c}"/>`; }); }
  });
  refs.forEach((r) => (s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="${r.c || COL.muted}" stroke-dasharray="2 4" stroke-width="1.4"/><text class="ax lbl" x="${W0 - pad.r - 3}" y="${Y(r.y) - 5}" text-anchor="end" style="fill:${r.c || COL.muted}">${r.label || ""}</text>`));
  // One reference per chart: a band (normal / good range) wins, so no avg line is drawn on top of it
  if (avg != null && Number.isFinite(avg) && !env && !bands.length) s += `<line x1="${pad.l}" x2="${W0 - pad.r}" y1="${Y(avg)}" y2="${Y(avg)}" stroke="${COL.ink}" stroke-opacity=".75" stroke-dasharray="6 4" stroke-width="1.3"/><text class="ax lbl" x="${pad.l + 4}" y="${Y(avg) - 5}" style="fill:${COL.ink}">avg ${(o.avgFmt || fmt)(avg)}</text>`;
  marks.forEach((m) => { const px = XV(m.x); s += `<line x1="${px}" x2="${px}" y1="${pad.t}" y2="${pad.t + ih}" stroke="${m.c || COL.ink}" stroke-width="1.4" stroke-dasharray="2 3"/><circle cx="${px}" cy="${pad.t + 3}" r="3.5" fill="${m.c || COL.ink}"/>${m.label ? `<text class="ax lbl" x="${px + 6}" y="${pad.t + 7 + (m.row || 0) * 13}" style="fill:${m.c || COL.ink}">${m.label}</text>` : ""}`; });
  if (you != null && you >= 0 && you < n) { const se = (o.youOn != null && series[o.youOn]) || series.find((q) => !q.axis2 && !q.range && q.v[you] != null) || series[0]; let v = se.range ? se.range[1][you] : se.v[you]; if (se.stack) v = primary.filter((q) => q.stack).reduce((a, q) => a + (q.v[you] || 0), 0);
    if (v != null) { const px = X(you), py = Y(v), right = px > pad.l + iw * 0.8; s += `<circle cx="${px}" cy="${py}" r="5.5" fill="none" stroke="${COL.ink}" stroke-width="2"/><text class="ax lbl you" x="${right ? px - 9 : px + 9}" y="${Math.max(pad.t + 9, Math.min(py - 8, pad.t + ih - 16))}" text-anchor="${right ? "end" : "start"}">${o.youText ?? `${youLabel} ${(se.fmt || fmt)(v)}`}</text>`; } }
  s += `<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" stroke="${COL.ink}" stroke-width="1" visibility="hidden"/></svg>`;
  const el = document.createElement("div"); el.className = "chart" + (onPick ? " pickable" : ""); el.innerHTML = s + (caption ? `<div class="cap">${caption}</div>` : "");
  const svg = el.firstChild, cross = svg.querySelector(".cross"), tip = tipEl();
  const idx = (e) => { const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W0; if (xd) { const v = xd[0] + ((px - pad.l) / iw) * (xd[1] - xd[0]); let bi = 0; x.forEach((q, i) => { if (Math.abs(q - v) < Math.abs(x[bi] - v)) bi = i; }); return bi; }
    return Math.max(0, Math.min(n - 1, hasBars ? Math.floor(((px - pad.l) / iw) * n) : Math.round(((px - pad.l) / iw) * (n - 1)))); };
  let downAt = null, lastI = 0;
  const move = (e) => { if (!n) return; const r = svg.getBoundingClientRect(), i = (lastI = idx(e));
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    tip.innerHTML = `<b>${xfmt(x[i], true)}</b> ` + series.filter((se) => !se.hideTip).map((se) => { const v = se.range ? (se.range[0][i] == null ? null : `${(se.fmt || fmt)(se.range[0][i])}–${(se.fmt || fmt)(se.range[1][i])}`) : se.v[i] == null ? null : (se.fmt || fmt)(se.v[i]); return `<span style="color:${se.c}">${se.label}: ${v ?? "–"}</span>`; }).join(" · ") + (onPick ? ` <span class="tiphint">tap to open</span>` : "");  tip.hidden = false;
    const tw = tip.offsetWidth, cx = r.left + (X(i) / W0) * r.width; tip.style.left = Math.min(innerWidth - 8 - tw / 2, Math.max(8 + tw / 2, cx)) + "px"; tip.style.top = r.top + "px"; }; // v17.0: kept inside the screen
  const end = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); downAt = [e.clientX, Date.now()]; move(e); });
  svg.addEventListener("pointermove", (e) => { if (e.pressure > 0 || e.pointerType === "mouse") move(e); });
  svg.addEventListener("pointerup", (e) => { end(); if (onPick && downAt && Math.abs(e.clientX - downAt[0]) < 8 && Date.now() - downAt[1] < 500) onPick(lastI); downAt = null; });
  ["pointercancel", "pointerleave"].forEach((t) => svg.addEventListener(t, end));
  return el;
}
export const legend = (items) => `<div class="legend">${items.map(([c, l, k]) => `<span><i class="${k || ""}" style="background:${c}"></i>${l}</span>`).join("")}</div>`;
export const linreg = (ys) => { const p = ys.map((y, i) => [i, y]).filter(([, y]) => y != null); if (p.length < 3) return null; const mx = mean(p.map((q) => q[0])), my = mean(p.map((q) => q[1])); const b = p.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / p.reduce((s, [x]) => s + (x - mx) ** 2, 0); return { a: my - b * mx, b }; };

// ---------- explainer (principle 2): what it is · what good looks like (your value on a scale) · what to do ----------
// scale: { v, fmt, min, max, bands: [[from, to, label, colour]], note } · how: { fid, inputs, F } rendered collapsed
export function scaleBar(sc) {
  if (!sc) return "";
  const { min, max, bands, v, fmt = f0 } = sc, P = (q) => Math.max(0, Math.min(100, ((q - min) / (max - min)) * 100));
  const vb = v == null ? null : bands.find(([a, b]) => v >= Math.min(a, b) && v <= Math.max(a, b)) || (v < min === min < max ? bands[0] : bands[bands.length - 1]);
  return `<div class="scalebar"><div class="sb-track">${bands.map(([a, b, l, c]) => `<i style="left:${Math.min(P(a), P(b))}%;width:${Math.abs(P(b) - P(a))}%;background:${c}"></i>`).join("")}${v != null ? `<b style="left:${P(v)}%"><span class="${P(v) < 22 ? "lft" : P(v) > 78 ? "rgt" : ""}">${sc.youLabel || "you"} ${fmt(v)}</span></b>` : ""}</div>
    <div class="sb-lbl">${bands.map(([a, b, l, c]) => `<span style="left:${(P(a) + P(b)) / 2}%;color:${c}">${l}</span>`).join("")}</div>${vb ? `<div class="sb-verdict" style="color:${vb[3]}">${sc.verdict || vb[2]}</div>` : ""}${sc.note ? `<div class="ks">${sc.note}</div>` : ""}</div>`;
}
// ---------- ⓘ explainers (principle 2, round 5): values, targets, bands and charts stay on the page; the explanation text
// opens in a bottom sheet from an ⓘ button. info() registers a body and returns the button; app.js opens the sheet.
export const INFO = {}; let infoN = 0;
export const resetInfo = () => { for (const k in INFO) delete INFO[k]; infoN = 0; };
export const info = (title, body, page = false) => { const id = "i" + ++infoN; INFO[id] = { title, body, page }; return `<button class="info" data-info="${id}" aria-label="Explain ${esc(String(title || "this").replace(/<[^>]+>/g, ""))}">i</button>`; };
const howBlock = (how, F) => { const f = how && F ? F[how.fid] : null; if (!f) return "";
  return `<div class="ex-h">How it's calculated ${badge(f.ev)}</div><p class="ks">${f.plain || ""}</p><details class="how"><summary>Formula and inputs</summary><pre class="formula">${esc(f.tex)}</pre>${how.inputs && Object.keys(how.inputs).length ? `<table class="kv">${Object.entries(how.inputs).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>` : ""}<p class="note">Source: ${esc(f.src)} · ${how.fid} · ${f.v}</p></details>`; };
// explain(): with no title it is the page's explainer (ⓘ next to the page title); with a title it is a section's.
// The scale (your value placed on good / ok / poor) stays visible; what / what to do / how move into the sheet.
export function explain({ title, what, scale, todo, how, F, extra = "" }) {
  const body = `${what ? `<p class="ex-what">${what}</p>` : ""}${todo ? `<div class="ex-h">What to do with it</div><p class="ex-do">${todo}</p>` : ""}${extra}${howBlock(how, F)}`;
  const btn = info(title || null, body, !title);
  if (!scale) return title ? `<section class="panel explain"><div class="sec"><span>${title}</span>${btn}</div></section>` : "";
  return `<section class="panel explain"><div class="sec"><span>${title || "Where you are"}</span>${title ? btn : ""}</div>${scaleBar(scale)}</section>`;
}
