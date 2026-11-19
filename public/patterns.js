// Pattern engine (v3 round 2, v11.0): Ember's own library of checks. No AI: code finds the patterns, and every finding
// carries a code-written sentence. A later AI round may explain findings and add research; if it is off, these stand.
//
//  1. Pairs: every "thing you do" × every outcome × lag (the night after, a night later, two nights later), over the last
//     180 days. Days in illness/travel mode are left out on both sides. A journal tag only compares nights you journaled
//     (an empty journal entry is a real "no"; a night with no entry is unknown). Welch t-test per comparison, then a
//     Benjamini–Hochberg false-discovery guard across all comparisons (q ≤ 0.10), plus a minimum effect size (|d| ≥ 0.35)
//     and a minimum real-world difference per outcome, so flukes and trivia stay out.
//  2. Trends: each metric's last 30 days against the 90 before, same test and guard.
//  3. Streaks: current runs of good days (sleep ≥ 7 h, strain in the target window, ≥ 8,000 steps, journal logged).
//  4. Records: the best value in 90 days (HRV, resting HR, sleep score, readiness, steps) landing in the last 7 days.
// New journal tags and activity types join automatically (behaviours are built from whatever is in the data).

export const PATTERNS_V = "patterns v1";
const ok = (x) => x != null && Number.isFinite(x);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const vari = (a, m) => (a.length > 1 ? a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) : null);
const phi = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2); return z >= 0 ? (1 + y) / 2 : (1 - y) / 2; };
// Two-sided p for Welch's t, via a normal approximation to t that is good from about 5 degrees of freedom
export function welch(a, b) {
  const ma = mean(a), mb = mean(b), va = vari(a, ma), vb = vari(b, mb); if (va == null || vb == null) return null;
  const se2 = va / a.length + vb / b.length; if (!(se2 > 0)) return null;
  const t = (ma - mb) / Math.sqrt(se2), df = se2 ** 2 / ((va / a.length) ** 2 / (a.length - 1) + (vb / b.length) ** 2 / (b.length - 1));
  const z = (t * (1 - 1 / (4 * df))) / Math.sqrt(1 + (t * t) / (2 * df));
  const sp = Math.sqrt(((a.length - 1) * va + (b.length - 1) * vb) / (a.length + b.length - 2));
  return { ma, mb, diff: ma - mb, t, df, p: 2 * (1 - phi(Math.abs(z))), d: sp > 0 ? (ma - mb) / sp : 0 };
}
export function bh(ps, q = 0.1) { // Benjamini–Hochberg: returns the q-values (adjusted p) in input order
  const idx = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0]), m = ps.length, out = new Array(m); let min = 1;
  for (let k = m - 1; k >= 0; k--) { const [p, i] = idx[k]; min = Math.min(min, (p * m) / (k + 1)); out[i] = min; }
  return out;
}

// Outcomes read from the row of the morning after (lag 0), one more (lag 1) or two more (lag 2)
export const OUTCOMES = [
  { k: "hrv", name: "HRV", unit: "ms", up: true, min: 2, f: (d) => d.hrv },
  { k: "rhr", name: "resting HR", unit: "bpm", up: false, min: 1, f: (d) => d.rhr },
  { k: "sleep", name: "sleep", unit: "min", up: true, min: 15, f: (d) => d.total },
  { k: "deep", name: "deep sleep", unit: "min", up: true, min: 8, f: (d) => d.deep },
  { k: "rem", name: "REM sleep", unit: "min", up: true, min: 8, f: (d) => d.rem },
  { k: "awake", name: "time awake in the night", unit: "min", up: false, min: 8, f: (d) => d.awake },
  { k: "score", name: "Garmin sleep score", unit: "", up: true, min: 3, f: (d) => d.garminScore },
  { k: "ready", name: "readiness", unit: "", up: true, min: 5, f: (d) => d.ready?.score },
];
const LAGS = ["the night after", "a night later", "two nights later"];
export const JOURNAL_TAGS = [
  { k: "alcohol", name: "Alcohol", txt: "alcohol" }, { k: "caffeine", name: "Late caffeine", txt: "caffeine after 2 pm" },
  { k: "meal", name: "Late meal", txt: "a meal within 2 h of bed" }, { k: "stress", name: "Stressful day", txt: "a stressful day" },
  { k: "screens", name: "Screens in bed", txt: "screens in bed" }, { k: "travel", name: "Travel", txt: "travel" },
  { k: "ill", name: "Feeling ill", txt: "feeling ill" },
];
const CAT_TXT = { padel: "padel", strength: "a strength session", run: "a run", ride: "a ride", walk: "a walk of 30+ min", other: "another workout" };

// Behaviours: functions of day i returning true / false / null (unknown)
function behaviours(days, journal) {
  const B = [], cats = new Set(); for (const d of days) for (const a of d.acts || []) cats.add(a.cat);
  for (const c of cats) B.push({ k: "cat:" + c, txt: `days with ${CAT_TXT[c] || c}`, f: (d) => (d.acts || []).some((a) => a.cat === c && (c !== "walk" || a.dur >= 30)) });
  B.push({ k: "evening", txt: "days with a session starting after 7 pm", f: (d) => (d.acts || []).some((a) => a.start >= 19 * 60) });
  B.push({ k: "z45", txt: "days with 10+ min in zones 4–5", f: (d) => (ok(d.z45) ? d.z45 >= 10 : null) });
  B.push({ k: "steps10k", txt: "days over 10,000 steps", f: (d) => (ok(d.steps) ? d.steps >= 10000 : null) });
  const st = days.map((d) => d.strain).filter(ok).sort((a, b) => a - b), p75 = st.length >= 20 ? st[Math.floor(st.length * 0.75)] : null;
  if (p75 != null) B.push({ k: "hardday", txt: `days with strain ${p75.toFixed(1)} or more (your top quarter)`, f: (d) => (ok(d.strain) ? d.strain >= p75 : null) });
  B.push({ k: "latebed", txt: "nights asleep after midnight", night: true, f: (d, n) => (n && ok(n.onset) ? n.onset >= 0 : null) });
  const tags = new Set(JOURNAL_TAGS.map((t) => t.k)); for (const e of Object.values(journal)) for (const t of e?.tags || []) tags.add(t);
  for (const t of tags) { const jt = JOURNAL_TAGS.find((x) => x.k === t); B.push({ k: "j:" + t, txt: `evenings with ${jt ? jt.txt : t}`, journal: true, f: (d) => (journal[d.date] ? (journal[d.date].tags || []).includes(t) : null) }); }
  return B;
}

const hmin = (v) => { const m = Math.round(v); return m >= 90 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`; };
const fmtV = (o, v) => (o.unit === "min" ? hmin(v) : o.unit ? `${Math.round(v * 10) / 10} ${o.unit}` : `${Math.round(v)}`);
const fmtD = (o, v) => (o.unit === "min" ? `${Math.round(Math.abs(v))} min` : o.unit ? `${Math.round(Math.abs(v) * 10) / 10} ${o.unit}` : `${Math.round(Math.abs(v))} points`);

// days: model days (buildModel) oldest first, with .away set for illness/travel. journal: { date: { tags: [] } }.
export function runPatterns(days, journal = {}, opt = {}) {
  const N = opt.window ?? 180, Q = opt.q ?? 0.1, DMIN = opt.dmin ?? 0.35, NMIN = opt.nmin ?? 6, last = days.length - 1;
  const from = Math.max(0, last - N), tests = [];
  for (const b of behaviours(days.slice(from), journal))
    for (const o of OUTCOMES) for (let lag = 0; lag < 3; lag++) {
      const yes = [], no = [];
      for (let i = from; i <= last - 1 - lag; i++) {
        const d = days[i], t = days[i + 1 + lag]; if (d.away || t.away || days[i + 1].away) continue;
        const x = b.f(d, days[i + 1]), y = o.f(t); if (x == null || !ok(y)) continue; (x ? yes : no).push(y);
      }
      if (yes.length < NMIN || no.length < NMIN) continue;
      const w = welch(yes, no); if (!w) continue;
      tests.push({ b, o, lag, nYes: yes.length, nNo: no.length, ...w });
    }
  const trendTests = [];
  for (const o of [...OUTCOMES.filter((x) => x.k !== "score"), { k: "steps", name: "daily steps", unit: "", up: true, min: 800, f: (d) => d.steps }, { k: "strain", name: "day strain", unit: "", up: true, min: 1, f: (d) => d.strain }, { k: "sri", name: "sleep regularity (SRI)", unit: "", up: true, min: 4, f: (d) => d.sri }]) {
    const rec = days.slice(Math.max(0, last - 29), last + 1).filter((d) => !d.away).map(o.f).filter(ok), base = days.slice(Math.max(0, last - 119), Math.max(0, last - 29)).filter((d) => !d.away).map(o.f).filter(ok);
    if (rec.length < 14 || base.length < 30) continue;
    const w = welch(rec, base); if (w) trendTests.push({ o, nYes: rec.length, nNo: base.length, ...w });
  }
  const all = [...tests, ...trendTests], qv = bh(all.map((t) => t.p), Q);
  all.forEach((t, i) => (t.q = qv[i]));
  const keep = (t) => t.q <= Q && Math.abs(t.d) >= DMIN && Math.abs(t.diff) >= t.o.min;
  // one finding per behaviour × outcome: the lag with the strongest evidence
  const best = {};
  for (const t of tests.filter(keep)) { const id = `${t.b.k}|${t.o.k}`; if (!best[id] || t.p < best[id].p) best[id] = t; }
  const findings = Object.values(best).map((t) => {
    const good = (t.diff > 0) === t.o.up, word = t.diff > 0 ? "higher" : "lower";
    return { id: `pair:${t.b.k}|${t.o.k}`, kind: "pair", beh: t.b.k, out: t.o.k, lag: t.lag, journal: !!t.b.journal, good, nYes: t.nYes, nNo: t.nNo, yes: r1(t.ma), no: r1(t.mb), diff: r1(t.diff), d: r2(t.d), p: r4(t.p), q: r4(t.q), unit: t.o.unit,
      text: `After ${t.b.txt}, your ${t.o.name} ${LAGS[t.lag]} was ${fmtD(t.o, t.diff)} ${word} on average (${fmtV(t.o, t.ma)} vs ${fmtV(t.o, t.mb)}; ${t.nYes} vs ${t.nNo} nights).` };
  });
  for (const t of trendTests.filter(keep)) {
    const good = (t.diff > 0) === t.o.up;
    findings.push({ id: `trend:${t.o.k}`, kind: "trend", out: t.o.k, good, nYes: t.nYes, nNo: t.nNo, yes: r1(t.ma), no: r1(t.mb), diff: r1(t.diff), d: r2(t.d), p: r4(t.p), q: r4(t.q), unit: t.o.unit,
      text: `Your ${t.o.name} over the last 30 days averaged ${fmtV(t.o, t.ma)}, ${fmtD(t.o, t.diff)} ${t.diff > 0 ? "up" : "down"} on the 90 days before (${fmtV(t.o, t.mb)}).` });
  }
  // streaks
  const STREAKS = [
    { k: "sleep7", txt: "nights with 7 h or more of sleep", f: (d) => (ok(d.total) ? d.total >= 420 : null) },
    { k: "target", txt: "days with strain in your target window", f: (d) => (d.target?.state ? d.target.state === "in" : null), skipToday: true },
    { k: "steps8k", txt: "days over 8,000 steps", f: (d) => (ok(d.steps) ? d.steps >= 8000 : null), skipToday: true },
    { k: "journal", txt: "evenings journaled", f: (d) => !!journal[d.date], skipToday: true },
  ];
  for (const S of STREAKS) {
    const end = S.skipToday ? last - 1 : last; let cur = 0, longest = 0, run = 0;
    for (let i = from; i <= end; i++) { const v = days[i].away ? null : S.f(days[i]); if (v === true) run++; else if (v === false) run = 0; longest = Math.max(longest, run); }
    for (let i = end; i >= from; i--) { const v = days[i].away ? null : S.f(days[i]); if (v === true) cur++; else if (v === false) break; }
    if (cur >= 3) findings.push({ id: `streak:${S.k}`, kind: "streak", good: true, n: cur, longest, text: `${cur} ${S.txt} in a row${cur >= longest ? ", your longest run in 6 months" : ` (longest in 6 months: ${longest})`}.` });
  }
  // records
  const RECS = [{ k: "hrv", name: "HRV", up: true, unit: "ms", f: (d) => d.hrv }, { k: "rhr", name: "resting HR", up: false, unit: "bpm", f: (d) => d.rhr }, { k: "score", name: "Garmin sleep score", up: true, unit: "", f: (d) => d.garminScore }, { k: "ready", name: "readiness", up: true, unit: "", f: (d) => d.ready?.score }, { k: "steps", name: "steps", up: true, unit: "", f: (d) => d.steps }];
  for (const R of RECS) {
    const win = days.slice(Math.max(0, last - 89), last + 1).filter((d) => !d.away && ok(R.f(d))); if (win.length < 45) continue;
    const bestD = win.reduce((a, d) => ((R.up ? R.f(d) > R.f(a) : R.f(d) < R.f(a)) ? d : a));
    if (bestD.date >= days[Math.max(0, last - 6)].date) findings.push({ id: `record:${R.k}`, kind: "record", good: true, date: bestD.date, v: R.f(bestD), text: `Your ${R.up ? "best" : "lowest"} ${R.name} in 90 days: ${Math.round(R.f(bestD))}${R.unit ? " " + R.unit : ""} on ${new Date(bestD.date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}.` });
  }
  const order = { pair: 0, trend: 1, record: 2, streak: 3 };
  findings.sort((a, b) => order[a.kind] - order[b.kind] || (a.q ?? 1) - (b.q ?? 1));
  return { v: PATTERNS_V, date: days[last].date, tests: all.length, window: N, findings };
}
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 1e4) / 1e4;
