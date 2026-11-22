// Pattern engine v2 (v11.1). Ember's own code, no AI. It answers one question: which things you DO move your sleep and
// recovery most, for better or worse, over the last 90 days?
//
// Timing is exact and the same for every behaviour: a behaviour belongs to a day (or that evening). "That night" is the
// sleep that starts that evening, which Garmin files under the next morning; "next morning's readiness" is the readiness
// worked out from that sleep. Nothing looks further ahead.
//
// Only behaviours are tested (journal behaviours, activity types and their timing, rest days, step counts, bedtime timing),
// never outcomes dressed up as causes (no "high-strain days"). Each behaviour gets ONE headline: next morning's readiness
// if that moved, else that night's sleep score, else its strongest single measure. Other outcomes that moved with it are
// folded into one "also" line. Tautologies are dropped (bedtime timing is never tested against sleep length).
// Guard: Welch t per comparison, Benjamini–Hochberg q ≤ 0.10 across all of them, |effect| ≥ 0.35 SD and a minimum real
// difference. Ranked by |effect| × confidence. New / emerging: passes now but didn't in the 90 days before, or grew a lot.

export const PATTERNS_V = "patterns v3.1";
export const WINDOW = 90;
const ok = (x) => x != null && Number.isFinite(x);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const vari = (a, m) => (a.length > 1 ? a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) : null);
const phi = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2); return z >= 0 ? (1 + y) / 2 : (1 - y) / 2; };
export function welch(a, b) {
  const ma = mean(a), mb = mean(b), va = vari(a, ma), vb = vari(b, mb); if (va == null || vb == null) return null;
  const se2 = va / a.length + vb / b.length; if (!(se2 > 0)) return null;
  const t = (ma - mb) / Math.sqrt(se2), df = se2 ** 2 / ((va / a.length) ** 2 / (a.length - 1) + (vb / b.length) ** 2 / (b.length - 1));
  const z = (t * (1 - 1 / (4 * df))) / Math.sqrt(1 + (t * t) / (2 * df));
  const sp = Math.sqrt(((a.length - 1) * va + (b.length - 1) * vb) / (a.length + b.length - 2));
  return { ma, mb, diff: ma - mb, t, df, p: 2 * (1 - phi(Math.abs(z))), d: sp > 0 ? (ma - mb) / sp : 0 };
}
export function bh(ps) { const idx = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0]), m = ps.length, out = new Array(m); let min = 1; for (let k = m - 1; k >= 0; k--) { const [p, i] = idx[k]; min = Math.min(min, (p * m) / (k + 1)); out[i] = min; } return out; }

// Outcomes, all read from the row of the next morning (where Garmin files the sleep that started that evening)
export const OUTCOMES = [
  { k: "ready", when: "next morning's readiness", short: "readiness", unit: "", up: true, min: 5, f: (n) => n.ready?.score },
  { k: "score", when: "that night's sleep score", short: "sleep score", unit: "", up: true, min: 3, f: (n) => n.garminScore },
  { k: "hrv", when: "that night's HRV", short: "HRV", unit: "ms", up: true, min: 2, f: (n) => n.hrv },
  { k: "rhr", when: "next morning's resting HR", short: "resting HR", unit: "bpm", up: false, min: 1, f: (n) => n.rhr },
  { k: "sleep", when: "that night's sleep", short: "sleep", unit: "min", up: true, min: 15, f: (n) => n.total, sleepLen: true },
  { k: "deep", when: "that night's deep sleep", short: "deep", unit: "min", up: true, min: 8, f: (n) => n.deep, sleepLen: true },
  { k: "rem", when: "that night's REM sleep", short: "REM", unit: "min", up: true, min: 8, f: (n) => n.rem, sleepLen: true },
  { k: "awake", when: "that night's time awake", short: "awake", unit: "min", up: false, min: 8, f: (n) => n.awake, sleepLen: true },
];
const HEADLINE = ["ready", "score"];

// ---------- the journal catalogue (v11.1) ----------
// type: "yn" (did it or not) · "amount" (yes + how much) · "time" (yes + when). Keys of the v11.0 tags are kept.
export const JOURNAL_SECTIONS = [
  ["food", "Drink & food"], ["evening", "Evening & sleep habits"], ["stress", "Stress & mood"], ["health", "Health & body"],
  ["supp", "Supplements & medication"], ["recovery", "Recovery practices"], ["travel", "Travel & schedule"], ["social", "Social & family"],
];
export const JOURNAL_CATALOG = [
  { k: "alcohol", s: "food", name: "Alcohol", type: "amount", unit: "units", txt: "Alcohol evenings" },
  { k: "caffeine", s: "food", name: "Caffeine after 2 pm", type: "time", txt: "Late-caffeine days" },
  { k: "meal", s: "food", name: "Late meal (within 2 h of bed)", txt: "Late-meal evenings" },
  { k: "heavymeal", s: "food", name: "Large or heavy dinner", txt: "Heavy-dinner evenings" },
  { k: "sugar", s: "food", name: "Sweets or sugar in the evening", txt: "Evenings with sweets" },
  { k: "spicy", s: "food", name: "Spicy food", txt: "Spicy-food evenings" },
  { k: "lowwater", s: "food", name: "Drank little water", txt: "Low-water days" },
  { k: "highprotein", s: "food", name: "High-protein day", txt: "High-protein days" },
  { k: "fasting", s: "food", name: "Fasted or skipped meals", txt: "Fasting days" },
  { k: "screens", s: "evening", name: "Screens in bed", txt: "Screens-in-bed nights" },
  { k: "reading", s: "evening", name: "Read before sleep", txt: "Reading-before-bed nights" },
  { k: "latework", s: "evening", name: "Worked late", txt: "Late-work evenings" },
  { k: "winddown", s: "evening", name: "Wind-down routine", txt: "Wind-down nights" },
  { k: "maskplugs", s: "evening", name: "Eye mask or earplugs", txt: "Eye-mask/earplug nights" },
  { k: "coolroom", s: "evening", name: "Cool bedroom", txt: "Cool-bedroom nights" },
  { k: "sharedbed", s: "evening", name: "Shared bed", txt: "Shared-bed nights" },
  { k: "pet", s: "evening", name: "Pet in the bedroom", txt: "Pet-in-bedroom nights" },
  { k: "lateTV", s: "evening", name: "Late TV or gaming", txt: "Late TV/gaming nights" },
  { k: "stress", s: "stress", name: "Stressful day", txt: "Stressful days" },
  { k: "anxious", s: "stress", name: "Anxious or worried at bed", txt: "Anxious nights" },
  { k: "longday", s: "stress", name: "Long or busy workday", txt: "Long workdays" },
  { k: "conflict", s: "stress", name: "Argument or conflict", txt: "Days with conflict" },
  { k: "goodmood", s: "stress", name: "Good mood", txt: "Good-mood days" },
  { k: "meditation", s: "stress", name: "Meditation or breathwork", txt: "Meditation days" },
  { k: "ill", s: "health", name: "Feeling ill", txt: "Ill days" },
  { k: "sore", s: "health", name: "Sore muscles", txt: "Sore days" },
  { k: "pain", s: "health", name: "Injury or pain", txt: "Days with pain" },
  { k: "headache", s: "health", name: "Headache", txt: "Headache days" },
  { k: "allergies", s: "health", name: "Allergies or blocked nose", txt: "Allergy days" },
  { k: "dehydrated", s: "health", name: "Felt dehydrated", txt: "Dehydrated days" },
  { k: "magnesium", s: "supp", name: "Magnesium", txt: "Magnesium nights" },
  { k: "melatonin", s: "supp", name: "Melatonin or sleep aid", txt: "Sleep-aid nights" },
  { k: "antihist", s: "supp", name: "Antihistamine", txt: "Antihistamine nights" },
  { k: "painkiller", s: "supp", name: "Painkillers", txt: "Painkiller days" },
  { k: "creatine", s: "supp", name: "Creatine", txt: "Creatine days" },
  { k: "medication", s: "supp", name: "Other medication", txt: "Medication days" },
  { k: "sauna", s: "recovery", name: "Sauna", txt: "Sauna days" },
  { k: "cold", s: "recovery", name: "Cold plunge or cold shower", txt: "Cold-exposure days" },
  { k: "stretch", s: "recovery", name: "Stretching or mobility", txt: "Stretching days" },
  { k: "foamroll", s: "recovery", name: "Foam rolling or massage", txt: "Foam-roll/massage days" },
  { k: "morninglight", s: "recovery", name: "Morning daylight", txt: "Morning-daylight days" },
  { k: "nap", s: "recovery", name: "Nap", txt: "Nap days" },
  { k: "travel", s: "travel", name: "Travel", txt: "Travel days" },
  { k: "timezone", s: "travel", name: "Time-zone change", txt: "Time-zone-change days" },
  { k: "earlystart", s: "travel", name: "Early alarm (before 6:30)", txt: "Early-alarm nights" },
  { k: "lateout", s: "travel", name: "Late night out", txt: "Late nights out" },
  { k: "longdrive", s: "travel", name: "Long drive", txt: "Long-drive days" },
  { k: "wfh", s: "travel", name: "Worked from home", txt: "Work-from-home days" },
  { k: "social", s: "social", name: "Social evening", txt: "Social evenings" },
  { k: "kids", s: "social", name: "Woken by kids or family", txt: "Nights woken by family" },
  { k: "intimacy", s: "social", name: "Intimacy", txt: "Intimacy nights" },
  { k: "outdoors", s: "social", name: "Time outdoors", txt: "Outdoor days" },
];
export const DEFAULT_TRACKED = ["alcohol", "caffeine", "meal", "stress", "screens", "travel", "ill"]; // the v11.0 set
export const journalItem = (k, custom = []) => JOURNAL_CATALOG.find((x) => x.k === k) || custom.find((x) => x.k === k) || { k, name: k, txt: `Days with ${k}`, type: "yn" };
// Which behaviours an entry answered: v11.1 entries list them; v11.0 entries answered the default seven.
export const entryTracked = (e) => (Array.isArray(e?.tracked) ? e.tracked : DEFAULT_TRACKED);

// ---------- behaviours ----------
const CAT = { padel: "Padel days", strength: "Strength days", run: "Run days", ride: "Ride days", walk: "Days with a 30+ min walk" };
export function behaviours(days, journal = {}, custom = [], extra = []) {
  const B = [], cats = new Set(); for (const d of days) for (const a of d.acts || []) cats.add(a.cat);
  for (const c of cats) if (CAT[c]) B.push({ k: "cat:" + c, label: CAT[c], f: (d) => (d.acts || []).some((a) => a.cat === c && (c !== "walk" || a.dur >= 30)) });
  B.push({ k: "evening", label: "Evening training (a session starting after 7 pm)", f: (d) => (d.acts || []).some((a) => a.start >= 19 * 60) });
  B.push({ k: "morning", label: "Morning training (a session before 9 am)", f: (d) => (d.acts || []).some((a) => a.start < 9 * 60 && a.cat !== "walk") });
  B.push({ k: "hard", label: "Hard sessions (10+ min in zones 4–5)", f: (d) => (ok(d.z45) ? d.z45 >= 10 : null) });
  B.push({ k: "long", label: "Long sessions (90+ min)", f: (d) => (d.acts || []).some((a) => a.dur >= 90 && a.cat !== "walk") });
  B.push({ k: "rest", label: "Rest days (no workout)", f: (d) => !(d.acts || []).some((a) => a.cat !== "walk") });
  B.push({ k: "steps12k", label: "Very active days (12,000+ steps)", f: (d) => (ok(d.steps) ? d.steps >= 12000 : null) });
  B.push({ k: "steps5k", label: "Low-movement days (under 5,000 steps)", f: (d) => (ok(d.steps) ? d.steps < 5000 : null) });
  // Strain is a behaviour again (v11.2, Steven 21:31): his top-quarter strain days, whatever made them high
  const st = days.map((d) => d.strain).filter(ok).sort((a, b) => a - b), p75 = st.length >= 20 ? st[Math.floor(st.length * 0.75)] : null;
  if (p75 != null) B.push({ k: "strain", label: `High-strain days (${p75.toFixed(1)}+)`, p75, f: (d) => (ok(d.strain) ? d.strain >= p75 : null) });
  B.push({ k: "latebed", label: "Late nights (asleep after midnight)", noSleepLen: true, f: (d, n) => (n && ok(n.onset) ? n.onset >= 0 : null) });
  B.push({ k: "earlybed", label: "Early nights (asleep before 22:30)", noSleepLen: true, f: (d, n) => (n && ok(n.onset) ? n.onset < -90 : null) });
  const keys = new Set(); for (const e of Object.values(journal)) { for (const t of entryTracked(e)) keys.add(t); for (const t of e?.tags || []) keys.add(t); }
  for (const k of keys) {
    const it = journalItem(k, custom), ans = (d) => { const e = journal[d.date]; if (!e) return null; const yes = (e.tags || []).includes(k); return yes ? true : entryTracked(e).includes(k) ? false : null; };
    B.push({ k: "j:" + k, label: it.txt || it.name, journal: true, f: ans });
    if (k === "alcohol") B.push({ k: "j:alcohol3", label: "Evenings with 3+ units of alcohol", journal: true, f: (d) => { const v = ans(d); if (v !== true) return v; const u = journal[d.date]?.amt?.alcohol; return ok(u) ? u >= 3 : null; } });
  }
  // v13.5: the checks the library has grown (src/library.js): promoted from the coach's own findings or proposed by Opus.
  // extra: [{ k: "x:<id>", label, f }] (built by libBehaviours() in story.js); tested exactly like the built-in ones.
  for (const x of extra) if (x && x.k && x.f && !B.some((b) => b.k === x.k)) B.push({ k: x.k, label: x.label, lib: true, f: x.f });
  return B;
}

const hmin = (v) => { const m = Math.round(Math.abs(v)); return m >= 90 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`; };
const val = (o, v) => (o.unit === "min" ? hmin(v) : o.unit ? `${Math.round(v * 10) / 10} ${o.unit}` : `${Math.round(v)}`);
const dif = (o, v) => (o.unit === "min" ? hmin(v) : o.unit ? `${Math.round(Math.abs(v) * 10) / 10} ${o.unit}` : `${Math.round(Math.abs(v))} points`);
const sgn = (o, v) => `${v > 0 ? "+" : "−"}${o.unit === "min" ? hmin(v) : o.unit ? Math.round(Math.abs(v) * 10) / 10 + " " + o.unit : Math.round(Math.abs(v))}`;

const LATER = { ready: "in readiness the morning after next", score: "in the following night's sleep score", hrv: "in the following night's HRV", rhr: "in resting HR the morning after next", sleep: "in the following night's sleep", deep: "in the following night's deep sleep", rem: "in the following night's REM", awake: "in the following night's time awake" };
const ACT_NAME = { "cat:padel": "padel", "cat:run": "running", "cat:ride": "riding", "cat:walk": "walks" };
const o2 = (o, v) => `${o.short} ${sgn(o, v)}`;
// One window's tests: every behaviour × outcome, from day i0 to i1 (behaviour days). lag 0 reads the next morning's row
// (that night's sleep, next morning's readiness); lag 1 reads one row further on (the following night, the morning after
// next) and leaves out days where the same behaviour happened again the next day, so a "lasting" effect is not just a repeat.
function testWindow(days, B, i0, i1, NMIN, lag = 0, only = null) {
  const tests = [];
  for (const b of B) for (const o of OUTCOMES) {
    if (b.noSleepLen && o.sleepLen) continue; // tautology: a late night is a short night
    if (only && !only(b, o)) continue;
    const yes = [], no = [];
    for (let i = Math.max(0, i0); i <= Math.min(i1, days.length - 2 - lag); i++) {
      const d = days[i], n = days[i + 1], t = days[i + 1 + lag]; if (d.away || n.away || t.away) continue;
      const x = b.f(d, n), y = o.f(t); if (x == null || !ok(y)) continue;
      if (lag && x && b.f(n, days[i + 2]) === true) continue;
      (x ? yes : no).push(y);
    }
    if (yes.length < NMIN || no.length < NMIN) continue;
    const w = welch(yes, no); if (w) tests.push({ b, o, nYes: yes.length, nNo: no.length, ...w });
  }
  const q = bh(tests.map((t) => t.p)); tests.forEach((t, i) => (t.q = q[i]));
  return tests;
}
const passes = (t, DMIN, Q) => t.q <= Q && Math.abs(t.d) >= DMIN && Math.abs(t.diff) >= t.o.min;
function summarise(tests, DMIN, Q) {
  const byB = {};
  for (const t of tests) (byB[t.b.k] ||= []).push(t);
  const out = {};
  for (const [k, ts] of Object.entries(byB)) {
    const pass = ts.filter((t) => passes(t, DMIN, Q)); if (!pass.length) continue;
    const head = HEADLINE.map((h) => pass.find((t) => t.o.k === h)).find(Boolean) || pass.sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    const good = (head.diff > 0) === head.o.up, conf = Math.min(1, -Math.log10(Math.max(head.q, 1e-6)) / 3);
    out[k] = { head, also: pass.filter((t) => t !== head), good, score: Math.abs(head.d) * conf };
  }
  return out;
}

// days: model days oldest first (with .away). journal: { date: { tags, tracked?, amt?, time? } }. custom: his own behaviours.
export function runPatterns(days, journal = {}, opt = {}) {
  const N = opt.window ?? WINDOW, Q = opt.q ?? 0.1, DMIN = opt.dmin ?? 0.35, NMIN = opt.nmin ?? 6, custom = opt.custom || [], last = days.length - 1;
  const B = behaviours(days.slice(Math.max(0, last - 2 * N)), journal, custom, opt.extra || []);
  const now = testWindow(days, B, last - N, last - 1, NMIN), before = testWindow(days, B, last - 2 * N, last - N - 1, NMIN);
  const S = summarise(now, DMIN, Q), P = summarise(before, DMIN, Q), testedBefore = new Set(before.map((t) => t.b.k));
  // the days each behaviour happened in the window, to fold twins together (padel is usually also the evening session)
  const yesDays = {}; for (const b of B) { const set = new Set(); for (let i = Math.max(0, last - N); i < last; i++) if (!days[i].away && b.f(days[i], days[i + 1]) === true) set.add(i); yesDays[b.k] = set; }
  const overlap = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (Math.min(a.size, b.size) || 1); }; // share of the rarer one's days
  // Strain or the activity? (Steven's rule.) For each activity whose finding goes the same way as high strain, test high-strain
  // days WITHOUT that activity against ordinary days without it. If the effect holds there too, strain is the cause and the
  // activity line is dropped; if not, it's specific to the activity and the strain line is dropped. Strength is never merged
  // into strain (its effect is different): it shows like any other behaviour, only if it has a pattern.
  const split = {};
  const sb = B.find((b) => b.k === "strain");
  if (sb && S.strain) {
    for (const k of Object.keys(S).filter((k) => k.startsWith("cat:") && k !== "cat:strength" && S[k].good === S.strain.good)) {
      const cb = B.find((b) => b.k === k), o = S.strain.head.o, yes = [], no = [];
      for (let i = Math.max(0, last - N); i <= last - 1; i++) { const d = days[i], n = days[i + 1]; if (d.away || n.away || cb.f(d, n)) continue; const x = sb.f(d, n), y = o.f(n); if (x == null || !ok(y)) continue; (x ? yes : no).push(y); }
      const w = yes.length >= NMIN && no.length >= NMIN ? welch(yes, no) : null;
      const holds = !!w && w.p < 0.05 && Math.abs(w.d) >= DMIN && Math.sign(w.diff) === Math.sign(S.strain.head.diff);
      split[k] = { holds, n: yes.length, diff: w ? w.diff : null, o, name: ACT_NAME[k] || k.slice(4) };
    }
    const ks = Object.keys(split);
    if (ks.length) {
      const hold = ks.filter((k) => split[k].holds);
      if (hold.length) { S.strain.note = hold.map((k) => `Holds on high-strain days without ${split[k].name} too (${split[k].n} days, ${o2(split[k].o, split[k].diff)}), so it's the strain, not the ${split[k].name}${S[k].head.o.k === S.strain.head.o.k && (S[k].head.ma - S.strain.head.ma) * (S.strain.head.o.up ? 1 : -1) < 0 ? `; ${split[k].name} days are the hardest of them (${S[k].head.o.short} ${val(S[k].head.o, S[k].head.ma)})` : ""}.`).join(" "); for (const k of hold) delete S[k]; }
      else { for (const k of ks) S[k].note = `Specific to ${split[k].name}: high-strain days without it ${split[k].n < NMIN ? `were too few to test (${split[k].n})` : `showed no clear effect (${split[k].n} days)`}.`; delete S.strain; }
    }
  }
  // Lasting effects: the same behaviour's headline, one step further on; shown only if it passes the guard on its own
  const lag1 = testWindow(days, B.filter((b) => S[b.k]), last - N, last - 2, NMIN, 1);
  // only the same direction counts as lasting (an opposite move the day after is a rebound, e.g. a rest day before a hard one)
  const L1 = {}; for (const t of lag1) if (passes(t, DMIN, Q) && t.o.k === S[t.b.k]?.head.o.k && Math.sign(t.diff) === Math.sign(S[t.b.k].head.diff)) L1[t.b.k] = t;
  const findings = Object.entries(S).map(([k, s]) => {
    const h = s.head, o = h.o, prev = P[k];
    // "new" only when the 90 days before had enough nights to test it and it didn't show; "stronger" when it grew a lot
    const emerging = !prev ? (testedBefore.has(k) ? "new" : null) : Math.abs(h.d) - Math.abs(prev.head.d) >= 0.3 ? "stronger" : null;
    const also = s.also.map((t) => `${t.o.short} ${sgn(t.o, t.diff)}`).join(", ");
    return { id: "beh:" + k, kind: s.good ? "positive" : "negative", beh: k, label: h.b.label, journal: !!h.b.journal, out: o.k, good: s.good, emerging,
      yes: r1(h.ma), no: r1(h.mb), diff: r1(h.diff), d: r2(h.d), q: r4(h.q), nYes: h.nYes, nNo: h.nNo, score: r2(s.score), unit: o.unit,
      text: `${h.b.label} → ${o.when} ${dif(o, h.diff)} ${h.diff > 0 ? "higher" : "lower"} (${val(o, h.ma)} vs ${val(o, h.mb)})`,
      // v17.0 (Steven 20 Nov: "some of the language … is very dry"): the same line as a sentence, for the Patterns page
      soft: `${h.b.label}: ${o.when} is usually ${dif(o, h.diff)} ${h.diff > 0 ? "higher" : "lower"} (${val(o, h.ma)}, against ${val(o, h.mb)} on other days).`,
      also: also ? `Also: ${also}` : "", n: `Based on ${h.nYes} days with it and ${h.nNo} without`, note: s.note || "",
      lasts: L1[k] ? `It lasts: still ${dif(o, L1[k].diff)} ${L1[k].diff > 0 ? "higher" : "lower"} ${LATER[o.k]} (${val(o, L1[k].ma)} vs ${val(o, L1[k].mb)})` : "" };
  });
  // Twins: two behaviours where ≥ 70% of the rarer one's days are also the other's, same direction → keep the stronger, name the other
  findings.sort((a, b) => b.score - a.score);
  for (let i = 0; i < findings.length; i++) for (let j = i + 1; j < findings.length; j++) {
    const a = findings[i], b = findings[j]; if (a.twin || b.twin || a.good !== b.good || a.beh === "cat:strength" || b.beh === "cat:strength") continue;
    if (overlap(yesDays[a.beh], yesDays[b.beh]) >= 0.7) { b.twin = a.id; a.also = (a.also ? a.also + ". " : "") + `Mostly the same days as: ${b.label.replace(/ \(.*\)$/, "").toLowerCase()}`; }
  }
  const live = findings.filter((f) => !f.twin);
  const top = (good) => live.filter((f) => f.good === good).slice(0, 5);
  const positive = top(true), negative = top(false);
  const emerging = live.filter((f) => f.emerging).slice(0, 3);
  // why fewer than 5: behaviours that had enough nights to test at all
  const tested = new Set(now.map((t) => t.b.k)).size;
  return { v: PATTERNS_V, date: days[last].date, window: N, tests: now.length, tested, behaviours: B.length, labels: B.map((b) => b.label), extra: B.filter((b) => b.lib).map((b) => b.k), positive, negative, emerging, findings: live };
}
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 1e4) / 1e4;
