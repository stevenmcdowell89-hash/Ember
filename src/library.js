// The pattern library grows over time (v13.5; requirements: "checks that prove useful are promoted into the library as
// configuration, and Opus proposes new checks monthly"). Ember's code decides everything except the monthly proposal.
//
//   1. Every check the coach or the chat runs on his live data is logged (D1 table check_log). Replays (dry runs) are not.
//   2. Promotion (daily, no AI): a check whose verdict was "finding" on 2+ separate days in the last 60 days becomes a
//      library check: an input row kind 'libcheck' (configuration, never deleted). From then on the Patterns page tests it
//      like every built-in behaviour, against every outcome, under the same fluke guard. It shows only when it passes.
//   3. Monthly proposal (the 1st, from 09:30 London, one Opus call ≈ $0.02–0.05): Opus sees the library's behaviours, the
//      checks run last month and how they came out, and proposes up to 3 new checks. Each is validated and added "on
//      trial": tested like the rest, shown only if it passes. A trial that hasn't passed after 90 days is retired
//      (kept, marked retired, no longer tested). At most 10 checks are active, so the guard isn't diluted.
import { call, aiStatus, MODELS } from "./ai.js";
// London clock (local copy: importing push.js would make a cycle through coach.js)
const london = (ts) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };

export const LIB = { findDays: 2, findWindow: 60, maxActive: 10, trialDays: 90, proposeMax: 3, proposeAt: 9 * 60 + 30 };
const WHEN_KEYS = { activity: "s", rest: "b", startAfter: "t", startBefore: "t", minZone45: "n", minStrain: "n", maxStrain: "n", minSteps: "n", asleepAfter: "t", weekday: "w", without: "s" };
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const ACTS = ["padel", "run", "ride", "walk", "strength", "other"];

// A clean 'when' (only known keys, sane values) or null
export function cleanWhen(w) {
  if (!w || typeof w !== "object") return null; const o = {};
  for (const [k, v] of Object.entries(w)) {
    const t = WHEN_KEYS[k]; if (!t || v == null || v === "") continue;
    if (t === "s") { const s = String(v).toLowerCase().trim(); if (!ACTS.includes(s)) return null; o[k] = s; }
    else if (t === "b") { if (typeof v !== "boolean") return null; o[k] = v; }
    else if (t === "t") { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v))) return null; o[k] = String(v); }
    else if (t === "n") { const n = +v; if (!Number.isFinite(n) || n < 0 || n > 100000) return null; o[k] = Math.round(n * 10) / 10; }
    else if (t === "w") { if (!WEEKDAYS.includes(String(v))) return null; o[k] = String(v); }
  }
  if (!Object.keys(o).length || (o.without && o.activity === o.without)) return null;
  return o;
}
export const whenKey = (w) => JSON.stringify(Object.keys(w).sort().reduce((o, k) => ((o[k] = w[k]), o), {}));
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const libId = (w) => "x" + hash(whenKey(w));
// Already a built-in behaviour (public/patterns.js behaviours()): one activity alone, or rest days alone
export const builtIn = (w) => { const k = Object.keys(w); return k.length === 1 && (k[0] === "activity" || k[0] === "rest"); };

const NAME = { padel: "Padel", run: "Running", ride: "Riding", walk: "Walks", strength: "Strength", other: "Other sessions" };
// A plain label for a check, written by code (Opus's own label is kept only if it is short and has no figures of its own)
export function labelFor(w) {
  const p = [w.activity ? NAME[w.activity] : w.rest === true ? "Rest days" : w.rest === false ? "Training days" : "Days"];
  if (w.startAfter) p.push(`starting after ${w.startAfter}`); if (w.startBefore) p.push(`starting before ${w.startBefore}`);
  if (w.minZone45 != null) p.push(`with ${w.minZone45}+ min in zones 4–5`);
  if (w.minStrain != null) p.push(`strain ${w.minStrain}+`); if (w.maxStrain != null) p.push(`strain up to ${w.maxStrain}`);
  if (w.minSteps != null) p.push(`${Math.round(w.minSteps).toLocaleString("en-GB")}+ steps`);
  if (w.asleepAfter) p.push(`asleep after ${w.asleepAfter}`); if (w.weekday) p.push(`on ${w.weekday}s`);
  if (w.without) p.push(`(no ${NAME[w.without].toLowerCase()} that day)`);
  return p.join(", ").replace(/^(\w+), /, "$1 ");
}

// ---------- 1. the log ----------
export async function ensureLog(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS check_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, date TEXT NOT NULL, surface TEXT NOT NULL, wkey TEXT NOT NULL, spec TEXT NOT NULL, outcome TEXT, n_with INTEGER, n_without INTEGER, diff REAL, q REAL, verdict TEXT NOT NULL)").run();
}
const verdictOf = (c) => (/^finding/.test(c.verdict || "") ? "finding" : /^not clear/.test(c.verdict || "") ? "not clear" : "too few");
export async function logChecks(env, surface, date, checks = [], now = Date.now()) {
  if (!checks.length || !env?.DB) return 0; let n = 0;
  try { await ensureLog(env);
    for (const c of checks) { const w = cleanWhen(c.when); if (!w) continue;
      await env.DB.prepare("INSERT INTO check_log (at, date, surface, wkey, spec, outcome, n_with, n_without, diff, q, verdict) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(now, date, surface, whenKey(w), JSON.stringify(w), c.outcome || null, c.daysWith ?? null, c.daysWithout ?? null, c.difference ?? null, c.q ?? null, verdictOf(c)).run(); n++; }
  } catch (e) { console.log("check_log", String(e?.message || e)); }
  return n;
}

// ---------- the configuration (input rows kind 'libcheck': { when, label, status, source, added, why, retired? }) ----------
export async function libList(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM input WHERE kind='libcheck'").all();
  return results.map((r) => ({ id: r.key, ...JSON.parse(r.value) }));
}
const putLib = (env, id, v) => env.DB.prepare("INSERT OR REPLACE INTO input (kind, key, value, updated_at) VALUES ('libcheck', ?, ?, ?)").bind(id, JSON.stringify(v), Date.now()).run();
export const active = (list) => list.filter((x) => x.status === "promoted" || x.status === "trial");

// ---------- 2. promotion (pure part: unit-tested) ----------
// rows: [{ date, wkey, spec, verdict }] from the last LIB.findWindow days. Returns the 'when's to promote.
export function promotable(rows, list = []) {
  const have = new Set(list.map((x) => x.id)), by = {};
  for (const r of rows) if (r.verdict === "finding") (by[r.wkey] ||= { spec: r.spec, days: new Set() }).days.add(r.date);
  const out = [];
  for (const { spec, days } of Object.values(by)) { const w = cleanWhen(typeof spec === "string" ? JSON.parse(spec) : spec); if (!w || builtIn(w) || have.has(libId(w)) || days.size < LIB.findDays) continue; out.push({ when: w, days: days.size }); }
  return out.sort((a, b) => b.days - a.days);
}
export async function promote(env, now = Date.now()) {
  await ensureLog(env); const L = london(now), from = new Date(Date.parse(L.date) - LIB.findWindow * 864e5).toISOString().slice(0, 10);
  const rows = (await env.DB.prepare("SELECT date, wkey, spec, verdict FROM check_log WHERE date >= ? AND verdict = 'finding'").bind(from).all()).results;
  const list = await libList(env), room = LIB.maxActive - active(list).length, add = promotable(rows, list).slice(0, Math.max(0, room));
  for (const p of add) await putLib(env, libId(p.when), { when: p.when, label: labelFor(p.when), status: "promoted", source: "coach", added: L.date, why: `A "finding" in the coach's own checks on ${p.days} separate days.` });
  return add.length;
}

// ---------- 3. the monthly proposal (Opus) ----------
const T_PROPOSE = { name: "propose_checks", description: "Propose up to 3 new checks for Ember's pattern library.", input_schema: { type: "object", properties: { checks: { type: "array", maxItems: 3, items: { type: "object", properties: {
  when: { type: "object", description: "Same fields as run_check's 'when': activity, rest, startAfter, startBefore (HH:MM), minZone45, minStrain, maxStrain, minSteps, asleepAfter (HH:MM), weekday, without (an activity whose days are left out of both sides)." },
  why: { type: "string", description: "One sentence: why this could matter for him, from last month's checks or the research. No numbers about him." } }, required: ["when", "why"] } } }, required: ["checks"] } };
export const SYSTEM_PROPOSE = `You maintain the library of checks behind Ember's Patterns page for Steven (Garmin data: sleep, HRV, resting heart rate, readiness, sessions with start time, minutes, zones 4–5 and strain, steps). Every check in the library is tested each day against every outcome (that night's sleep and next morning's readiness, HRV and resting HR) over the last 90 days, under a fluke guard (Benjamini–Hochberg q ≤ 0.10, a minimum effect size), and shows only if it passes.
Once a month you may propose up to 3 new checks. Good proposals: a specific, behavioural condition he controls (timing, intensity, length, combinations) that the library doesn't already cover, and that last month's checks or sports-science and sleep research suggest could matter for him. Each extra check costs a little statistical power for all the others, so propose fewer rather than weak ones; proposing none is fine. Never propose an outcome dressed up as a cause (e.g. "bad sleep nights"). Call propose_checks once.`;
export function validProposals(input, list, builtInLabels = []) {
  const have = new Set(list.map((x) => x.id)), out = [];
  for (const c of (input?.checks || []).slice(0, 10)) { const w = cleanWhen(c?.when); if (!w || builtIn(w) || have.has(libId(w))) continue; have.add(libId(w)); out.push({ when: w, why: String(c.why || "").replace(/\s+/g, " ").slice(0, 200) }); }
  return out.slice(0, LIB.proposeMax);
}
export async function propose(env, store, { M = null, PAT = null, fetch, now = Date.now() } = {}) {
  const L = london(now), list = await libList(env), act = active(list);
  // retire trials that haven't passed in 90 days (kept, marked retired; no longer tested)
  const passing = new Set((PAT?.findings || []).map((f) => f.beh)), cut = new Date(Date.parse(L.date) - LIB.trialDays * 864e5).toISOString().slice(0, 10);
  let retired = 0; for (const x of act) if (x.status === "trial" && x.added <= cut && !passing.has("x:" + x.id)) { const { id, ...v } = x; await putLib(env, id, { ...v, status: "retired", retired: L.date }); retired++; }
  const room = Math.min(LIB.proposeMax, LIB.maxActive - (act.length - retired)); if (room <= 0) return { proposed: 0, retired, why: "library full" };
  const st = await aiStatus(env, store, now); if (!st.active) return { proposed: 0, retired, why: st.why };
  await ensureLog(env); const from = new Date(Date.parse(L.date) - 31 * 864e5).toISOString().slice(0, 10);
  const log = (await env.DB.prepare("SELECT wkey, outcome, verdict, COUNT(*) AS n FROM check_log WHERE date >= ? GROUP BY wkey, outcome, verdict ORDER BY n DESC LIMIT 60").bind(from).all()).results;
  const msg = `THE LIBRARY NOW (built-in behaviours, then added checks):\n${(PAT?.labels || []).join("\n") || "(not available)"}\n${list.map((x) => `${x.label} [${x.status}]`).join("\n") || "(no added checks yet)"}\n\nPATTERNS THAT PASS NOW:\n${(PAT?.findings || []).map((f) => f.text).join("\n") || "none"}\n\nCHECKS THE COACH RAN LAST MONTH (when → outcome: verdict × times):\n${log.map((r) => `${r.wkey} → ${r.outcome}: ${r.verdict} × ${r.n}`).join("\n") || "none"}\n\nPropose at most ${room}.`;
  const r = await call(env, store, { kind: "library-propose", model: MODELS.report, system: SYSTEM_PROPOSE, messages: [{ role: "user", content: msg }], tools: [T_PROPOSE], maxTokens: 1500, effort: "medium", timeout: 60000, fetch, now });
  if (r.fail) return { proposed: 0, retired, why: r.fail };
  const use = (r.r.content || []).find((b) => b.type === "tool_use" && b.name === "propose_checks"), add = validProposals(use?.input, list).slice(0, room);
  for (const p of add) await putLib(env, libId(p.when), { when: p.when, label: labelFor(p.when), status: "trial", source: "opus", added: L.date, why: p.why });
  return { proposed: add.length, retired, usd: r.usd };
}

// ---------- the cron: promotion once a day (after 04:00 London), the proposal once a month ----------
export async function libraryCron(env, store, { now = Date.now(), modelFor = null, fetch } = {}) {
  const L = london(now), get = async (k) => (await env.DB.prepare("SELECT value FROM meta WHERE key=?").bind(k).first())?.value, set = (k, v) => env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").bind(k, v).run();
  const out = {};
  if (L.min >= 4 * 60 && (await get("lib_day")) !== L.date) { await set("lib_day", L.date); out.promoted = await promote(env, now); }
  if (L.date.slice(8) === "01" && L.min >= LIB.proposeAt && (await get("lib_month")) !== L.date.slice(0, 7) && modelFor) {
    await set("lib_month", L.date.slice(0, 7)); const { M, PAT } = await modelFor(env); out.propose = await propose(env, store, { M, PAT, fetch, now });
  }
  return out;
}
