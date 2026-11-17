// Round 8: insights that serve the data rather than show it. Everything here reads the built model (buildModel) and
// returns plain words plus the numbers behind them. Nothing is fetched; nothing is stored.
// Date convention: d.hrv and d.rhr belong to the night ending on morning d, so behaviour on day d shows up on day d + 1.
import { mean, sd, planner, weekEndIdx, HM_SIGNALS } from "./model.js";

const ok = (x) => x != null && Number.isFinite(x);
const clk = (m) => { const v = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`; };
const hmL = (min) => { const m = Math.round(Math.abs(min)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const lateOnset = (d) => d.onset != null && d.onset > 0 && d.onset < 600; // asleep after midnight (onset is minutes from that morning's midnight)

// ---------- sleep debt (F-SLP-5): this week's shortfall against your baseline need, night by night ----------
export function sleepDebt(M) {
  const P = planner(M), B = P.B;
  M.days.forEach((d, i) => { const w = M.days.slice(Math.max(0, i - 6), i + 1); d.debt7 = w.some((q) => q.total != null) ? w.reduce((s, q) => s + (q.total != null ? Math.max(0, B - q.total) : 0), 0) : null; });
  return { B, debt7: M.today.total != null ? M.today.debt7 : M.days[M.days.length - 2].debt7, payback: P.debt, P };
}

// ---------- "why it moved" rules (F-INS-1) ----------
// Each rule: a behaviour on day d (yes/no), an outcome on day d + 1 (or the same night), and the bad direction.
// A card shows only when both groups have n ≥ 6 and the gap is ≥ 0.5 SD of the outcome.
export const RULES = [
  { id: "evening", what: "an evening session (starting 19:00 or later)", short: "evening session", pred: (d) => d.acts.some((a) => a.start >= 19 * 60 && a.dur >= 20), out: "hrv", next: true, bad: -1,
    detail: (d) => { const a = d.acts.filter((q) => q.start >= 19 * 60 && q.dur >= 20).pop(); return a ? `${(a.name || a.cat).toLowerCase()} at ${clk(a.start)}` : ""; } },
  { id: "eveningRhr", what: "an evening session (starting 19:00 or later)", short: "evening session", pred: (d) => d.acts.some((a) => a.start >= 19 * 60 && a.dur >= 20), out: "rhr", next: true, bad: 1, merge: "evening" },
  { id: "strain", what: "a strain 11+ day", short: "high strain", pred: (d) => ok(d.strain) && d.strain >= 11, out: "ready", next: true, bad: -1, detail: (d) => `strain ${r1(d.strain)}` },
  { id: "stress", what: "a high-stress day (Garmin average 35+)", short: "high stress", pred: (d) => ok(d.stress) && d.stress >= 35, out: "hrv", next: true, bad: -1, detail: (d) => `stress average ${Math.round(d.stress)}` },
  { id: "late", what: "going to sleep after midnight", short: "late bedtime", pred: (d, n) => lateOnset(n), out: "hrv", next: true, bad: -1, detail: (d, n) => `asleep at ${clk(n.onset)}` },
];
const OUT = { hrv: { name: "HRV", unit: "ms", get: (d) => d.hrv, fmt: (v) => Math.round(v) + " ms" }, rhr: { name: "resting HR", unit: "bpm", get: (d) => d.rhr, fmt: (v) => r1(v) + " bpm" },
  ready: { name: "readiness", unit: "%", get: (d) => d.ready?.score, fmt: (v) => Math.round(v) + "%" } };

export function whyCards(M, { from = 240 } = {}) {
  const D = M.days.slice(-from), cards = [];
  for (const R of RULES) {
    const yes = [], no = [], o = OUT[R.out];
    for (let i = 0; i < D.length - 1; i++) { const d = D[i], n = D[i + 1], v = o.get(n); if (!ok(v)) continue; (R.pred(d, n) ? yes : no).push(v); }
    const all = [...yes, ...no], s = sd(all);
    if (yes.length < 6 || no.length < 6 || !s) continue;
    const a = mean(yes), b = mean(no), eff = (a - b) / s;
    if (Math.abs(eff) < 0.5 || Math.sign(a - b) !== R.bad) continue;
    cards.push({ ...R, o, n: yes.length, nNo: no.length, a, b, eff });
  }
  // fold the resting-HR half of the evening rule into the HRV card
  const ev = cards.find((c) => c.id === "evening"), evR = cards.find((c) => c.id === "eveningRhr");
  if (ev && evR) ev.also = evR;
  return cards.filter((c) => !c.merge || !ev).map((c) => ({ ...c, text: `After ${c.what}, your next ${c.o.name} averages ${c.o.fmt(c.a)} against ${c.o.fmt(c.b)} otherwise${c.also ? `, and resting HR ${c.also.o.fmt(c.also.a)} against ${c.also.o.fmt(c.also.b)}` : ""}.`, n: c.n }));
}

// Likely causes for this morning, from yesterday (and last night's bedtime). Only rules with a card on your data count.
export function yesterdayCauses(M, i = M.days.length - 1, cards = whyCards(M)) {
  const n = M.days[i], d = M.days[i - 1]; if (!d || !n) return { hits: [], checked: [] };
  const ids = new Set(cards.flatMap((c) => [c.id, c.also?.id].filter(Boolean))), hits = [], checked = [];
  for (const R of RULES) { if (R.merge) continue; checked.push(R.short); if (ids.has(R.id) && R.pred(d, n)) hits.push({ id: R.id, short: R.short, detail: R.detail ? R.detail(d, n) : "", card: cards.find((c) => c.id === R.id) }); }
  return { hits, checked, date: d.date };
}

// ---------- trend callouts in plain words (F-FLAG-2: rewords F-FLAG-1 and adds slow trends) ----------
const FW = { hrv: ["HRV", "above", "below", 1], rhr: ["Resting HR", "above", "below", -1], total: ["Sleep", "longer than", "shorter than", 1], onset: ["Bedtime", "later than", "earlier than", 0], resp: ["Breathing rate", "above", "below", -1] };
export function callouts(M) {
  const t = M.today, i = M.days.length - 1, out = [];
  const tone = (good) => (good == null ? "" : good ? "good" : "bad");
  // runs: how many days in a row a signal has sat ≥ 1 SD on the same side of normal
  for (const [k, [name, up, down, goodDir]] of Object.entries(FW)) {
    let n = 0, sgn = 0; for (let j = i; j >= 0; j--) { const z = M.days[j]["z_" + k]; if (!ok(z) || Math.abs(z) < 1) break; const s = Math.sign(z); if (sgn && s !== sgn) break; sgn = s; n++; }
    if (n >= 3) { const norm = k === "total" ? "usual" : k === "onset" ? "usual" : "your normal"; out.push({ txt: `${name} ${sgn > 0 ? up : down} ${norm} ${n} ${k === "total" || k === "onset" ? "nights" : "days"} running`, tone: tone(goodDir ? sgn === goodDir : null), go: { hrv: "m/hrv", rhr: "m/rhr", total: "m/sleep", onset: "consistency", resp: "m/resp" }[k] }); }
    else { const z = t["z_" + k]; if (ok(z) && Math.abs(z) >= 2) out.push({ txt: `${name} well ${z > 0 ? up : down} ${k === "total" || k === "onset" ? "usual" : "your normal"} last night`, tone: tone(goodDir ? Math.sign(z) === goodDir : null), go: { hrv: "m/hrv", rhr: "m/rhr", total: "m/sleep", onset: "consistency", resp: "m/resp" }[k] }); }
  }
  // slow trends: last 14 days against the same 14 days three months ago
  const win = (a, b) => M.days.slice(Math.max(0, i - a), Math.max(0, i - b) + 1);
  const rNow = mean(win(13, 0).map((d) => d.rhr)), rThen = mean(win(104, 91).map((d) => d.rhr));
  if (ok(rNow) && ok(rThen) && Math.abs(rNow - rThen) >= 2) out.push({ txt: `Resting HR ${rNow < rThen ? "down" : "up"} ${Math.round(Math.abs(rNow - rThen))} bpm over 3 months`, tone: tone(rNow < rThen), go: "m/rhr" });
  const hNow = mean(win(13, 0).map((d) => d.hrv)), hThen = mean(win(104, 91).map((d) => d.hrv));
  if (ok(hNow) && ok(hThen) && Math.abs(hNow / hThen - 1) >= 0.08) out.push({ txt: `HRV ${hNow > hThen ? "up" : "down"} ${Math.round(Math.abs(hNow / hThen - 1) * 100)}% over 3 months`, tone: tone(hNow > hThen), go: "m/hrv" });
  const sri = t.sri, sPrev = M.days.slice(Math.max(0, i - 60), i - 6).map((d) => d.sri).filter(ok);
  if (ok(sri) && sPrev.length > 30) { if (sri >= Math.max(...sPrev)) out.push({ txt: "Sleep regularity is your best in 2 months", tone: "good", go: "consistency" }); else if (sri <= Math.min(...sPrev)) out.push({ txt: "Sleep regularity is your lowest in 2 months", tone: "bad", go: "consistency" }); }
  const vh = M.src.vo2Hist || []; if (vh.length >= 2) { const last = vh[vh.length - 1], old = vh.filter((q) => q.date <= iso6(last.date)).pop(); if (old && Math.abs(last.v - old.v) >= 1) out.push({ txt: `VO₂ max ${last.v > old.v ? "up" : "down"} ${r1(Math.abs(last.v - old.v))} over 6 months`, tone: tone(last.v > old.v), go: "vo2" }); }
  return out;
}
const iso6 = (s) => { const d = new Date(s + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 6); return d.toISOString().slice(0, 10); };

// One sentence for "this signal right now", for the readiness card (replaces the 7-day status colour)
export function trendSentence(M) {
  const c = callouts(M).filter((q) => /^(HRV|Resting HR)/.test(q.txt) && /running|last night/.test(q.txt));
  if (c.length) return c[0];
  const d = M.today; if (d.hrvZ == null && d.rhrZ == null) return { txt: "Still building your baseline", tone: "" };
  const hz = d.hrvZ ?? 0, rz = d.rhrZ ?? 0;
  if (hz <= -0.5 || rz >= 0.5) return { txt: `This week: ${hz <= -0.5 ? "HRV below" : "resting HR above"} your normal`, tone: "bad" };
  if (hz >= 0.5 && rz <= 0) return { txt: "This week: HRV above your normal", tone: "good" };
  return { txt: "This week: HRV and resting HR at your normal", tone: "" };
}

// ---------- the daily "what to do" line (F-INS-2) ----------
export function whatToDo(M, debt = sleepDebt(M)) {
  const d = M.today, s = d.ready.score, T = d.target, H = d.health, P = debt.P, bits = [], act = [];
  const rec = s == null ? null : s >= 67 ? "Well recovered" : s >= 34 ? "Moderately recovered" : "Low recovery";
  const ry = T?.ratioY, load = ry == null ? null : ry > 1.5 ? "load is ramping sharply" : ry > 1.3 ? "load is ramping" : ry < 0.8 ? "load is light" : "load is normal";
  if (H?.level === "red") return { txt: `${H.off} health signals are outside your normal: rest today, drink water and watch for a cold. Bed by ${clk(P.bedtime)}.`, tone: "bad" };
  if (rec) bits.push(rec + (load ? ` and ${load}` : ""));
  else if (load) bits.push(load[0].toUpperCase() + load.slice(1));
  const v = d.strain, so = ok(v) && d.acts.length ? ` (${r1(v)} so far)` : "";
  if (T && T.state === "in" && d.acts.length) act.push(`You're in today's band at ${r1(v)}; anything more is optional`);
  else if (T && T.state === "over") act.push(`You're over today's band at ${r1(v)}: keep the rest of the day easy`);
  else if (T) act.push((T.step === 2 ? `A hard session fits; aim for ${r1(T.lo)}–${r1(T.hi)}` : T.step === 1 ? `Train as planned; aim for ${r1(T.lo)}–${r1(T.hi)}` : `Keep it easy; aim for ${r1(T.lo)}–${r1(T.hi)}`) + so);
  const bed = `Bed by ${clk(P.bedtime)}` + (debt.debt7 >= 60 ? `, you're ${hmL(debt.debt7)} short this week` : "");
  const watch = H?.level === "amber" ? ` ${H.off === 1 ? "One health signal is" : "Two health signals are"} off, so don't push past the band.` : "";
  return { txt: `${bits.join("")}. ${act.join("")}.${watch} ${bed}.`.replace(/^\. /, ""), tone: s == null ? "" : s >= 67 ? "good" : s < 34 ? "bad" : "" };
}

// ---------- health monitor summary for a day ----------
export function healthSummary(d) {
  const H = d.health; if (!H || H.level === "none") return { word: "Building baseline", sub: "needs 14 nights of each signal", level: "none" };
  return { level: H.level, word: H.level === "green" ? "All in range" : H.level === "amber" ? `${H.off} signal${H.off > 1 ? "s" : ""} outside normal` : "Possible illness",
    sub: H.level === "green" ? `${H.counted} signals at your normal` : H.level === "amber" ? H.signals.filter((q) => q.off).map((q) => HM_SIGNALS.find((S) => S.k === q.k).name).join(", ") : H.rhrTwo ? "resting HR high two mornings running" : `${H.off} of ${H.counted} signals off` };
}

// ---------- Monday weekly review (F-INS-3) ----------
export function weeklyReview(M, weeksBack = 0) {
  const e = weekEndIdx(M, weeksBack), wk = M.days.slice(Math.max(0, e - 6), e + 1), pv = M.days.slice(Math.max(0, e - 13), Math.max(0, e - 6));
  const B = planner(M).B, cards = whyCards(M);
  const stat = (w) => {
    const sl = w.map((d) => d.total).filter(ok), tg = w.filter((d) => d.target?.state);
    return { sleep: mean(sl), debt: w.reduce((s, d) => s + (d.total != null ? Math.max(0, B - d.total) : 0), 0), sri: w[w.length - 1]?.sri, hit: tg.filter((d) => d.target.state === "in").length, hitOf: tg.length,
      overRecover: tg.filter((d) => d.target.step === 0 && d.target.state === "over").length, hrv: mean(w.map((d) => d.hrv)), rhr: mean(w.map((d) => d.rhr)), ready: mean(w.map((d) => d.ready.score)),
      load: w.reduce((s, d) => s + (d.load || 0), 0), sessions: w.reduce((s, d) => s + d.acts.length, 0), evening: w.filter((d) => d.acts.some((a) => a.start >= 19 * 60 && a.dur >= 20)).length, late: w.filter((d) => lateOnset(d)).length,
      health: w.filter((d) => d.health?.level === "red" || d.health?.level === "amber").length };
  };
  const a = stat(wk), b = stat(pv);
  const scored = wk.map((d, k) => ({ d, i: e - 6 + k })).filter((q) => q.d.ready.score != null);
  const best = scored.reduce((x, y) => (!x || y.d.ready.score > x.d.ready.score ? y : x), null), worst = scored.reduce((x, y) => (!x || y.d.ready.score < x.d.ready.score ? y : x), null);
  const why = (q) => { if (!q) return ""; const c = yesterdayCauses(M, q.i, cards); if (q === best) return c.hits.length ? "" : "nothing that usually costs you the day before"; const hm = q.d.health?.level === "red" || q.d.health?.level === "amber" ? [`health signals off (${q.d.health.off})`] : [];
    return c.hits.length || hm.length ? [...c.hits.map((h) => h.short + (h.detail ? ` (${h.detail})` : "")), ...hm].join(", ") : q.d.total != null && q.d.total < B - 60 ? `short night (${hmL(q.d.total)})` : "no clear cause in the data"; };
  // one focus: the first problem in this order
  const need = B;
  let focus;
  if (a.health >= 3) focus = { txt: "Recovery first: health signals were off on several days. Keep training light until they settle.", go: "health" };
  else if (a.sleep != null && a.sleep < need - 30) focus = { txt: `Sleep: you averaged ${hmL(a.sleep)} against a need of about ${hmL(need)}. Aim for your bedtime target every night.`, go: "bedtime" };
  else if (a.overRecover) focus = { txt: `Respect Recover days: you went over the band on ${a.overRecover} of them.`, go: "target" };
  else if (a.evening >= 2 && cards.some((c) => c.id === "evening")) focus = { txt: `Move hard sessions earlier: ${a.evening} evening sessions this week, and evenings cost you HRV the next morning.`, go: "readiness" };
  else if (a.late >= 3 && cards.some((c) => c.id === "late")) focus = { txt: `Bedtime: asleep after midnight on ${a.late} nights.`, go: "consistency" };
  else if (a.sri != null && a.sri < 80) focus = { txt: "Sleep timing: steadier bed and wake times, weekends included.", go: "consistency" };
  else if (a.hitOf && a.hit < 3) focus = { txt: `Hit your strain band more often: ${a.hit} of ${a.hitOf} days this week.`, go: "target" };
  else focus = { txt: "Keep it going: sleep, timing and training all held up. Repeat the week.", go: "target" };
  return { start: wk[0]?.date, end: wk[wk.length - 1]?.date, a, b, best, worst, whyBest: why(best), whyWorst: why(worst), focus, need };
}
