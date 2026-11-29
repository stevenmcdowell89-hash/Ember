// v18.13 (r81, Steven 29 Nov 09:09: "Rather than fixing each of these as I run into them, can we just get the ai access to
// the data rather than some weird subset?"). Two general, read-only tools for the coach instead of more special-purpose ones:
//  · daily_data: any daily figure Ember stores or works out (the same model the phone runs), any date range over all the
//    history Ember loads, as a list or grouped by week / month / year / all, with counts per value for words (e.g. each day's
//    strain target window and whether the day landed below, in or over it) and means / min / max for numbers.
//  · query_data: a read-only SQL SELECT over the stored tables (allow-listed; never meta, which holds the Garmin login, nor the
//    push, AI or log tables). Row and size caps. For anything daily_data doesn't name: raw Garmin fields, the 13 sessions
//    before 2025, lifting sets, per-second activity streams.
// Numbers come back rounded, and counts come with their percentage, so the coach can quote them as given (the chat's
// "not from your data" check accepts any number that appears in a tool result).
import { weekday, readyBand } from "../public/story.js";

const r0 = (v) => (v == null || !Number.isFinite(+v) ? null : Math.round(+v));
const r1 = (v) => (v == null || !Number.isFinite(+v) ? null : Math.round(+v * 10) / 10);
const clock = (m) => { if (m == null || !Number.isFinite(+m)) return null; const x = ((Math.round(+m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
const acts = (d) => d.acts || [];
const hardest = (d) => acts(d).reduce((b, a) => (!b || (a.wStrain || 0) > (b.wStrain || 0) ? a : b), null);

// name → [group, what it is, (day, X) => value]. X: { journal, rpe, weight (by date), vo2 (by date) }
export const METRICS = {
  readiness: ["recovery", "Ember's readiness score 1–99 that morning", (d) => r0(d.ready?.score)],
  readinessBand: ["recovery", "red: low (<34) · yellow: about normal (34–66) · green: peak (67+)", (d) => readyBand(d.ready?.score)],
  hrv: ["recovery", "overnight HRV, ms", (d) => r0(d.hrv)],
  hrvNormalLo: ["recovery", "low edge of his normal HRV band, ms", (d) => r0(d.hrvBand?.[0])],
  hrvNormalHi: ["recovery", "high edge of his normal HRV band, ms", (d) => r0(d.hrvBand?.[1])],
  restingHR: ["recovery", "resting heart rate, bpm", (d) => r0(d.rhr)],
  respiration: ["recovery", "breaths per minute (Garmin daily)", (d) => r1(d.resp)],
  healthFlags: ["recovery", "Ember's health-monitor flags that day (e.g. HRV drift)", (d) => ((d.flags || []).map((f) => f.label).join(", ") || null)],
  possibleIllness: ["recovery", "Ember's possible-illness flag", (d) => !!d.illness],
  away: ["recovery", "marked illness/travel in Settings (left out of 'normal' windows)", (d) => (d.away ? String(d.away.kind || d.away) : null)],
  sleepMin: ["sleep", "minutes asleep (main sleep)", (d) => r0(d.total)],
  deepMin: ["sleep", "deep sleep, min", (d) => r0(d.deep)],
  remMin: ["sleep", "REM sleep, min", (d) => r0(d.rem)],
  lightMin: ["sleep", "light sleep, min", (d) => r0(d.light)],
  awakeMin: ["sleep", "awake during the night, min", (d) => r0(d.awake)],
  napMin: ["sleep", "naps, min", (d) => r0(d.nap)],
  asleepAt: ["sleep", "fell asleep (clock time, the night ending that morning)", (d) => clock(d.onset)],
  wokeAt: ["sleep", "woke (clock time)", (d) => clock(d.wake)],
  garminSleepScore: ["sleep", "Garmin sleep score 0–100", (d) => r0(d.garminScore)],
  sleepRegularity: ["sleep", "Sleep Regularity Index (7 nights)", (d) => r0(d.sri)],
  sleepHR: ["sleep", "average HR asleep, bpm", (d) => r0(d.sHR)],
  sleepStress: ["sleep", "average stress asleep", (d) => r0(d.sStress)],
  strain: ["strain", "Ember's day strain 0–21", (d) => r1(d.strain)],
  targetLo: ["strain", "low edge of that day's strain target window (set from that morning's readiness)", (d) => r1(d.target?.lo)],
  targetHi: ["strain", "high edge of that day's strain target window", (d) => r1(d.target?.hi)],
  targetPoint: ["strain", "middle of that day's target window", (d) => r1(d.target?.point)],
  targetLabel: ["strain", "Recover / Maintain / Build (from readiness)", (d) => d.target?.name || null],
  targetResult: ["strain", "where the day's strain landed against that day's own window: below / in / over (empty on away days)", (d) => d.target?.state || null],
  strainVsTarget: ["strain", "strain minus the middle of the window", (d) => (d.strain != null && d.target?.point != null ? r1(d.strain - d.target.point) : null)],
  load: ["strain", "training load that day", (d) => r0(d.load)],
  acuteLoad: ["strain", "7-day load", (d) => r0(d.acute)],
  chronicLoad: ["strain", "28-day load", (d) => r0(d.chronic)],
  loadRatio: ["strain", "acute:chronic load ratio", (d) => (d.ratio == null ? null : Math.round(d.ratio * 100) / 100)],
  steps: ["activity", "steps", (d) => r0(d.steps)],
  stepGoal: ["activity", "Garmin step goal", (d) => r0(d.stepGoal)],
  stepGoalMet: ["activity", "steps reached the goal", (d) => (d.steps != null && d.stepGoal ? d.steps >= d.stepGoal : null)],
  activeMin: ["activity", "active minutes (Garmin)", (d) => r0(d.activeMin)],
  vigorousMin: ["activity", "highly active minutes (Garmin)", (d) => r0(d.hiActiveMin)],
  sedentaryMin: ["activity", "sitting minutes (Garmin)", (d) => r0(d.sedMin)],
  zone45Min: ["activity", "minutes in HR zones 4–5", (d) => r0(d.z45)],
  zone13Min: ["activity", "minutes in HR zones 1–3", (d) => r0(d.z13)],
  strengthMin: ["activity", "strength-session minutes", (d) => r0(d.strengthMin)],
  sessions: ["activity", "number of recorded sessions", (d) => acts(d).length],
  sessionMin: ["activity", "total session minutes", (d) => r0(acts(d).reduce((s, a) => s + (a.dur || 0), 0))],
  sports: ["activity", "sports done that day, e.g. 'padel' or 'run+strength' ('rest' when none)", (d) => [...new Set(acts(d).map((a) => a.cat || "other"))].join("+") || "rest"],
  mainSport: ["activity", "sport of the day's highest-strain session ('rest' when none)", (d) => hardest(d)?.cat || "rest"],
  mainSessionStart: ["activity", "start time of that session", (d) => (hardest(d) ? clock(hardest(d).start) : null)],
  mainSessionStrain: ["activity", "that session's strain", (d) => (hardest(d) ? r1(hardest(d).wStrain || 0) : null)],
  rpe: ["activity", "his RPE for the day's sessions, if he logged one", (d, X) => { const v = acts(d).map((a) => X.rpe[a.id]).filter((x) => x != null); return v.length ? v.join("+") : null; }],
  stress: ["stress", "average all-day stress 0–100", (d) => r0(d.stress)],
  stressHighMin: ["stress", "minutes of high stress", (d) => r0(d.stressHighMin)],
  stressMedMin: ["stress", "minutes of medium stress", (d) => r0(d.stressMedMin)],
  stressLowMin: ["stress", "minutes of low stress", (d) => r0(d.stressLowMin)],
  restMin: ["stress", "minutes at rest (stress)", (d) => r0(d.restMin)],
  bodyBatteryHigh: ["stress", "Body Battery high", (d) => r0(d.bbHigh)],
  bodyBatteryLow: ["stress", "Body Battery low", (d) => r0(d.bbLow)],
  weightKg: ["body", "weight on days he weighed in", (d, X) => r1(X.weight[d.date]?.kg)],
  bodyFatPct: ["body", "body fat % on weigh-in days", (d, X) => r1(X.weight[d.date]?.bf)],
  vo2max: ["body", "Garmin VO2 max on days it changed", (d, X) => r1(X.vo2[d.date])],
  journalTags: ["habits", "habits he tagged that day (journal), e.g. alcohol", (d, X) => (X.journal[d.date]?.tags || []).join(", ") || null],
};
const NAMES = Object.keys(METRICS);
// Why a figure starts later than the history: Garmin's limits, said plainly
const ALLDAY = "day strain is worked out from Garmin's all-day heart rate, which Garmin only serves for its last months, so there is none before that date (sessions before it still have their own strain: session_history)";
const WHY_LATE = { strain: ALLDAY, targetResult: ALLDAY + "; the target window itself (from readiness) goes back further", strainVsTarget: ALLDAY, weightKg: "weights exist only for days he stepped on a synced scale", vo2max: "Garmin had no VO2 max for him before that", rpe: "he started logging RPE then" };
export const metricList = () => Object.entries(METRICS).map(([k, [g, t]]) => `${k} (${g}): ${t}`).join("\n");

const OPS = { "=": (a, b) => String(a) === String(b), "!=": (a, b) => String(a) !== String(b), ">": (a, b) => a != null && +a > +b, ">=": (a, b) => a != null && +a >= +b, "<": (a, b) => a != null && +a < +b, "<=": (a, b) => a != null && +a <= +b, contains: (a, b) => a != null && String(a).toLowerCase().includes(String(b).toLowerCase()) };
const keyOf = (date, by) => (by === "year" ? date.slice(0, 4) : by === "month" ? date.slice(0, 7) : by === "week" ? (() => { const t = Date.parse(date + "T00:00:00Z"), dow = (new Date(t).getUTCDay() + 6) % 7; return "week of " + new Date(t - dow * 864e5).toISOString().slice(0, 10); })() : "all");
function summarise(rows, ms) {
  const out = { days: rows.length };
  for (const m of ms) {
    const v = rows.map((r) => r[m]).filter((x) => x != null && x !== "");
    if (!v.length) { out[m] = { daysWithData: 0 }; continue; }
    if (v.every((x) => typeof x === "number")) { const s = v.reduce((a, b) => a + b, 0); out[m] = { daysWithData: v.length, mean: r1(s / v.length), min: Math.min(...v), max: Math.max(...v), ...(/Min$|^steps$|^sessions$/.test(m) ? { total: r0(s) } : {}) }; }
    else { const c = {}; for (const x of v) c[String(x)] = (c[String(x)] || 0) + 1; out[m] = { daysWithData: v.length, counts: Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => [k, { days: n, pct: Math.round((100 * n) / v.length) }])) }; }
  }
  return out;
}

// input: { metrics: [...], from, to, days, where: [{ metric, op, value }], group: "day"|"week"|"month"|"year"|"all" }
export function dailyData(M, i, input = {}, inputs = {}) {
  const X = { journal: inputs.journal || {}, rpe: inputs.rpe || {}, weight: Object.fromEntries((M.src?.weight || []).map((w) => [w.date, w])), vo2: Object.fromEntries((M.src?.vo2Hist || []).map((h) => [h.date, h.v])) };
  const want = (Array.isArray(input.metrics) ? input.metrics : String(input.metrics || "").split(/[,\s]+/)).map((s) => String(s).trim()).filter(Boolean);
  const bad = want.filter((m) => !METRICS[m]);
  if (!want.length || bad.length) return { error: `${bad.length ? "unknown metric(s): " + bad.join(", ") + ". " : "name at least one metric. "}Available:\n${metricList()}` };
  const where = (Array.isArray(input.where) ? input.where : input.where ? [input.where] : []).filter((w) => w && METRICS[w.metric] && OPS[w.op || "="]);
  const first = M.days[0]?.date, last = M.days[i]?.date;
  let from = /^\d{4}-\d\d-\d\d$/.test(input.from || "") ? input.from : null, to = /^\d{4}-\d\d-\d\d$/.test(input.to || "") ? input.to : last;
  if (!from) from = Number.isFinite(+input.days) && +input.days > 0 ? M.days[Math.max(0, i - Math.round(+input.days) + 1)].date : first;
  const cols = [...new Set([...want, ...where.map((w) => w.metric)])], rows = [];
  for (let k = 0; k <= i; k++) {
    const d = M.days[k]; if (d.date < from || d.date > to) continue;
    const row = { date: d.date, weekday: weekday(d.date).slice(0, 3) };
    for (const m of cols) { try { row[m] = METRICS[m][2](d, X); } catch { row[m] = null; } }
    if (where.every((w) => OPS[w.op || "="](row[w.metric], w.value))) rows.push(row);
  }
  const has = (r, m) => r[m] != null && r[m] !== "", firstWith = Object.fromEntries(want.map((m) => [m, rows.find((r) => has(r, m))?.date || null]));
  // where the figure runs without long gaps (all-day HR has one stray December day, then starts on 1 Jul 2026)
  const steady = (m) => { const ds = rows.filter((r) => has(r, m)).map((r) => Date.parse(r.date)); let k = ds.length - 1; while (k > 0 && ds[k] - ds[k - 1] <= 14 * 864e5) k--; return ds.length ? { from: new Date(ds[k]).toISOString().slice(0, 10), before: k } : null; };
  const why = want.filter((m) => firstWith[m] && !where.length && Date.parse(firstWith[m]) - Date.parse(from) > 20 * 864e5 || (WHY_LATE[m] && steady(m)?.before)).map((m) => { const st = steady(m), extra = WHY_LATE[m] && st?.before ? `; it runs from ${st.from}, with only ${st.before} scattered day${st.before > 1 ? "s" : ""} before` : ""; return `${m} starts on ${firstWith[m]}${extra}: ${WHY_LATE[m] || "there is no data for it before that date"}`; });
  const head = { historyStartsOn: first, historyEndsOn: last, window: { from, to }, matchingDays: rows.length, ...(where.length ? { where } : {}), firstDayWithData: firstWith, ...(why.length ? { dataStarts: why } : {}) };
  const group = ["week", "month", "year", "all"].includes(input.group) ? input.group : "day";
  if (group === "day") {
    if (rows.length <= 120) return { ...head, rows };
    return { ...head, overall: summarise(rows, want), note: `${rows.length} days: too many to list, so this is the summary over the window. Use group "month"/"week", fewer days, or a where filter for a per-day list.` };
  }
  const gs = {}; for (const r of rows) (gs[keyOf(r.date, group)] ||= []).push(r);
  const groups = Object.entries(gs).map(([k, rs]) => ({ period: k, ...summarise(rs, want) }));
  return { ...head, ...(group === "all" ? { overall: groups[0] || { days: 0 } } : { groups: groups.slice(-60), ...(groups.length > 60 ? { note: "latest 60 periods shown" } : {}) }) };
}

// ---------- read-only SQL ----------
export const SQL_TABLES = {
  day: "day(date TEXT, json TEXT): one row per day as stored from Garmin, json keys include sTotal sDeep sRem sLight sAwake sNap sScore sStart sEnd (ms) sFeedback sResp sHR sStress steps stepGoal rhr hrMin hrMax stress stressHighMin stressMedMin stressLowMin restMin bbHigh bbLow bbCharged bbDrained resp spo2 kcal kcalActive imMod imVig floors hrv hrv5mHigh hrvWeekly hrvBaseLow hrvBaseUp hrvStatus strain sedMin activeMin hiActiveMin",
  act: "act(id TEXT, start_local TEXT 'YYYY-MM-DD HH:MM:SS', json TEXT): every stored session incl. the 13 before 2025, json keys id name type startLocal dur (min) avgHR maxHR zones (seconds in zones 1–5) gLoad aeTE anTE teLabel dist speed kcal bbImpact cadence elev pr vo2 sets totalSets activeSets totalReps",
  intraday: "intraday(date TEXT, json TEXT): all-day heart rate per day (json keys hr rest restBase max strain strainCurve); Garmin only serves this for recent months, so it starts later than day",
  act_stream: "act_stream(id TEXT, json TEXT): per-session HR stream (json keys t, hr …); large: select one id at a time",
  input: "input(kind TEXT, key TEXT, value TEXT): what he entered in Ember: kind 'journal' (key date, tags), 'rpe' (key session id), 'sets' (key session id, lifting sets), 'routine', 'plan', 'checkin'",
  pattern: "pattern(id TEXT, json TEXT, first_seen TEXT, last_seen TEXT): Ember's library patterns (already through the fluke guard)",
};
const DENY = /\b(insert|update|delete|drop|alter|create|attach|detach|pragma\w*|vacuum|reindex|analyze|begin|commit|rollback|savepoint|release|load_extension|meta|push_sub|push_log|ai_log|ai_cache|ai_queue|check_log|d1_migrations|_cf_kv|sqlite_\w*)\b|\breplace\s+into\b/i;
export const SQL_CAP = { rows: 200, chars: 12000 };
export function sqlRefusal(sql) {
  const q = String(sql || "").trim().replace(/;\s*$/, "");
  if (!q) return "empty query";
  if (q.length > 2000) return "query too long (2,000 characters at most)";
  const bare = q.replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ");
  if (!/^\s*(select|with)\b/i.test(bare)) return "read-only: one SELECT (or WITH … SELECT) only";
  if (/;/.test(bare)) return "one statement only";
  const m = bare.match(DENY); if (m) return `not allowed here: ${m[0]} (read-only; tables: ${Object.keys(SQL_TABLES).join(", ")})`;
  return null;
}
export async function queryData(env, input = {}) {
  const why = sqlRefusal(input.sql); if (why) return { error: why };
  const q = String(input.sql).trim().replace(/;\s*$/, "");
  try {
    const res = (await env.DB.prepare(`SELECT * FROM (${q}) LIMIT ${SQL_CAP.rows + 1}`).all()).results || [];
    const more = res.length > SQL_CAP.rows, rows = res.slice(0, SQL_CAP.rows);
    let out = { rows: rows.length, ...(more ? { note: `more than ${SQL_CAP.rows} rows: only the first ${SQL_CAP.rows} are here; aggregate (COUNT, AVG, GROUP BY) instead` } : {}), result: rows };
    if (JSON.stringify(out).length > SQL_CAP.chars) { let n = rows.length; while (n > 1 && JSON.stringify(rows.slice(0, n)).length > SQL_CAP.chars - 400) n = Math.floor(n * 0.7); out = { rows: rows.length, note: `result too large: first ${n} rows shown; select fewer columns (json_extract) or aggregate`, result: rows.slice(0, n).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" && v.length > 2000 ? v.slice(0, 2000) + "…" : v]))) }; }
    return out;
  } catch (e) { return { error: "query failed: " + String(e.message || e).slice(0, 300) }; }
}

export const T_DAILY = { name: "daily_data", description: `Any daily figure Ember stores or works out, for any dates in all the history Ember holds (historyStartsOn in the result): readiness, HRV, resting HR, sleep and its stages and timing, strain, each day's own strain target window (targetLo/targetHi) and whether that day landed below / in / over it (targetResult), load, steps, zones, sessions and sports, stress, Body Battery, weight, VO2 max, habits he tagged, RPE. Leave from/days out for all history. group "day" lists days (up to 120, else a summary); "week"/"month"/"year"/"all" gives per-period counts (with %) for words and mean/min/max/total for numbers. 'where' filters days, e.g. [{"metric":"sports","op":"contains","value":"padel"}] or [{"metric":"readiness","op":">=","value":67}]. One call answers "how often", "all time", "by month" and "on days when" questions. Metrics:\n${metricList()}`,
  input_schema: { type: "object", properties: {
    metrics: { type: "array", items: { type: "string", enum: NAMES } },
    from: { type: "string", description: "YYYY-MM-DD; leave out (with days) for all history" }, to: { type: "string", description: "YYYY-MM-DD; default today" },
    days: { type: "integer", description: "last N days instead of from" },
    group: { type: "string", enum: ["day", "week", "month", "year", "all"] },
    where: { type: "array", items: { type: "object", properties: { metric: { type: "string", enum: NAMES }, op: { type: "string", enum: Object.keys(OPS) }, value: {} }, required: ["metric", "value"] } } }, required: ["metrics"] } };
export const T_SQL = { name: "query_data", description: `Read-only SQL (SQLite, one SELECT; json_extract(json,'$.key') reads the stored JSON) over Ember's stored tables, for anything daily_data doesn't name: raw Garmin fields, sessions before Ember's history start, lifting sets, HR streams. At most ${SQL_CAP.rows} rows; aggregate with COUNT/AVG/GROUP BY where you can. Tables:\n${Object.values(SQL_TABLES).join("\n")}`,
  input_schema: { type: "object", properties: { sql: { type: "string" } }, required: ["sql"] } };
