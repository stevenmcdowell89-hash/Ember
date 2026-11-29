// v13.0 (r56, Steven 20 Nov "Go C"): the morning coach. When last night's sleep lands, the cron builds Ember's model on the
// server, works out the morning's candidate stories (public/story.js) and lets the AI look around his history with tools:
// Ember's stories (optional, facts only), recent days, the session's own history and an open "run a check" with the same
// fluke guard as Patterns. The AI picks one angle and publishes the push line and the brief. Its numbers about him must
// come from what the tools returned. Fail soft: no key, off, over budget, late, or a failed check → the push uses the
// code's top story and the brief falls back to Ember's own text. Nothing here writes to his data except the coach's own
// result (meta 'coach_am') and its 7-morning memory (meta 'coach_mem').
import { buildModel, DEFAULT_CONFIG, fromGarmin, planner } from "../public/model.js";
import { runPatterns } from "../public/patterns.js";
import { stories, recentDays, runCheck, guard, dayFacts, weekday, hm, soFar, daysLike, asOf, libBehaviours, READY_BANDS, readyBand } from "../public/story.js";
import { logChecks } from "./library.js";
import { readAll } from "./sync.js";
import { call, chat, MODELS, SYSTEM_INSIGHT, checkInsight, MEDICAL, medicalGuard, medPrefix, aiStatus, month } from "./ai.js";
import { dailyData, queryData, T_DAILY, T_SQL } from "./data.js";
import { draftPlan, planFactFor, markPlanFact } from "./plans.js";
import { planCtx, planSummary } from "../public/plan.js";

export const COACH = { deadline: 55000, maxTurns: 7, words: 110 };
const NUM = /\d/;
// v17.0 (Steven 22 Nov 08:34: drop the "is worth testing" steer): a sentence that hedges an unclear check is refused once,
// then cut out (the rest of the take stands)
export const HEDGE = /\bworth (testing|a test|trying|checking|watching|keeping an eye on|keeping tabs on|exploring|looking into)\b/i;
export const dropHedges = (t) => (typeof t === "string" ? t.split(/(?<=[.!?])\s+/).filter((x) => !HEDGE.test(x)).join(" ").trim() : t);

// The model on the server, from the same code the phone runs. upto = a past date for dry runs (replays).
export async function modelFor(env, upto = null, raw0 = null) {
  const raw = raw0 ? { ...raw0, days: raw0.days.map((d) => ({ ...d })), acts: raw0.acts.map((a) => ({ ...a })) } : await readAll(env);
  if (upto) { raw.days = raw.days.filter((d) => d.date <= upto); raw.acts = raw.acts.filter((a) => String(a.startLocal || "").slice(0, 10) <= upto); }
  const M = buildModel(fromGarmin(raw), DEFAULT_CONFIG, { rpe: {}, checkin: {} });
  return { M, PAT: runPatterns(M.days, raw.inputs.journal || {}, { extra: libBehaviours(raw.inputs.libcheck) }), journal: raw.inputs.journal || {}, inputs: raw.inputs };
}

// What the code says on its own (AI off, late or failed): the top story's push and the top lines for the brief
export function codeTake(S) {
  const top = S[0];
  return { push_title: top.push.title, push_body: top.push.body, brief: S.slice(0, 2).map((s) => s.line).join("\n\n"), angle: top.kind, ai: false };
}

// ---------- tools (v13.2: one loop for every surface: morning, day so far, evening, after a workout; and the chat) ----------
const T_STORIES = { name: "ember_stories", description: "Ember's own candidate angles for this morning, ranked, as facts (no wording). Only available AFTER you have looked at his data yourself and have your own angle: it is a cross-check that you haven't missed something, not a starting point.", input_schema: { type: "object", properties: {} } };
const T_RECENT = { name: "recent_days", description: "One line of facts per day for the last N days (readiness, HRV, resting HR, sleep, sleep timing and stages, Garmin's sleep score and feedback, strain, the day's main session, steps).", input_schema: { type: "object", properties: { days: { type: "integer", minimum: 3, maximum: 21 } } } };
// v18.12 (Steven 28 Nov 20:29: "Not sure why it couldn't rate other sports originally, then why it only has 180 days?"): the
// tool used to take one sport and stop at 180 days, so a "rank this against my last year" question came back padel-only and
// short. It now covers every sport unless one is named, reaches back over all the history Ember holds (D1 from 1 Jan 2025),
// says where that history starts, and gives counts and today's rank so the coach doesn't count by hand.
const T_SESSIONS = { name: "session_history", description: "His sessions from the history Ember holds (it starts on the date given as historyStartsOn): date, sport, start, minutes, zone 4–5 minutes, strain, and the next morning's readiness. Leave activity out to cover EVERY sport (padel, run, ride, walk, strength, other); name one only when he asks about that sport or you're comparing a session with others of its kind. days = how far back (default 365; 0 = everything stored). The result gives the window, counts per sport, the latest session's rank by strain, and either every session or, when there are many, the highest-strain ones. One call answers a ranking question across all his activities.", input_schema: { type: "object", properties: { activity: { type: "string", description: "Optional: padel, run, ride, walk, strength or other. Leave out for all sports." }, days: { type: "integer", description: "How many days back; default 365, 0 = all stored history" } } } };
const T_CHECK = { name: "run_check", description: "Run a comparison over his last 180 days: days matching 'when' against all other days, on one outcome (read the next morning, or that night for sleep outcomes). Ember applies the same fluke guard as its Patterns page across every check you run. Only a result whose verdict starts with 'finding' may be told to him as 'on your data'; a 'not clear' or 'too few days' result is left out of the message entirely.",
  input_schema: { type: "object", properties: {
    when: { type: "object", properties: { activity: { type: "string" }, rest: { type: "boolean" }, startAfter: { type: "string", description: "HH:MM" }, startBefore: { type: "string", description: "HH:MM" }, minZone45: { type: "number" }, minStrain: { type: "number" }, maxStrain: { type: "number" }, minSteps: { type: "number" }, asleepAfter: { type: "string", description: "HH:MM" }, weekday: { type: "string" }, without: { type: "string", description: "leave out every day with this activity, from both sides (e.g. high-strain days without padel against other days without padel)" } } },
    outcome: { type: "string", enum: ["readiness", "hrv", "restingHR", "sleep", "awake", "rem", "deep", "garminScore"] } }, required: ["when", "outcome"] } };
const T_LIKE = { name: "days_like_today", description: "His past days (last 120) that stood where today stands at this time of day (similar strain so far): how they finished against their target window, how he slept that night and his readiness the next morning, next to all days. Counts and averages only, not a tested effect. Optional 'session': true = only days with a session done by this time, false = only days without.", input_schema: { type: "object", properties: { session: { type: "boolean" } } } };
const PUB = (props, required) => ({ name: "publish", description: "Publish. Call once, last.", input_schema: { type: "object", properties: { ...props, angle: { type: "string", description: "A few words naming the angle, for the memory of recent takes" } }, required: [...required, "angle"] } });
// v13.4: the coach's own "one move". When its take is shown it replaces Ember's code-written move line under it, so the two can
// never disagree (orchestrator's v13.2 check: "9.1 strain to reach today's window" under a take that said skip a hard push).
const P_MOVE = { type: "string", description: "The one move: a single concrete action that follows from your brief (e.g. 'A 30-minute easy walk before dinner' or 'Skip the hard session and be in bed by your bedtime'), at most 90 characters. It replaces Ember's own move line under your take, so it must agree with the brief. Numbers only as given in HIS DATA or a tool result." };
const P_BODY = { type: "string", description: "At most 130 characters, no numbers. The one thing worth knowing, so he wants to tap." };

const COMMON = `How to work: look before you write. Before you publish, check your angle against his data with at least one of the look tools (publish is refused until you have). A "not clear" result is a fine answer: leave that point out of the message altogether. Don't hedge it ("is worth testing", "worth keeping an eye on", "whether that holds … is worth testing"): Steven asked for those to go. Never force a finding. Two or three tool calls is usually enough; at most five.
Backing: a claim about what usually happens to HIM ("evening games cost you", "you sleep worse after days like this", "that usually means…") needs backing you can point to: a pattern listed in HIS DATA, counts you read off daily_data, session_history or days_like_today, or a run_check. daily_data reaches any daily figure over all his history; never say Ember lacks something without looking. If you want to make such a claim and have no backing, run the check. If you don't run it, don't make the claim.
Evidence: say "on your data" only for Ember's pattern findings or a run_check whose verdict starts with "finding". Counts are stated as counts ("on 9 of your 14 days like this"). Anything weaker is left out. If nothing stands out, say so in a sentence and keep it short: a quiet day is fine.
Variety: the memory lists what recent takes led with. Don't lead with the same angle twice running. A subject that led two of the last three (the same sport, the same sleep point) should not lead again unless today's data is clearly about it; a session from two or more days ago is rarely today's story.
Strain or the activity: where a library pattern's note says whether an effect holds on high-strain days without an activity, or is specific to the activity, that is the answer; give it as the note says. To test "without padel" yourself, use run_check with when.without (a check over all high-strain days includes padel days and can't answer it).
${READY_BANDS} Each day's readinessBand says which. Call readiness low, poor, rough or a dip only when it is red; a yellow morning is an ordinary one (you may say it's a little under his best, never that it's low). Green is a good morning to train hard.
Tone: warm and easy to read, like a coach who's on his side. Plain everyday words over clinical ones ("your body's still catching up", not "autonomic recovery is incomplete"); credit what went well before what to change.
Numbers: any number about him must appear in a tool result or in HIS DATA exactly as given. Push text carries no numbers at all.
Clock times: only state a time that appears in HIS DATA or a tool result.
Nights: "last night" is the night that ended this morning (thisMorning / today). Describe it (rough, broken, poor, good) only as thisMorning.lastNight.verdict says, with the number it gives; an ordinary night isn't worth a word. A "yesterday" block is the day before: never use its numbers for last night.
Plain words: no general filler (e.g. how much sleep most adults need). Don't pad with "research suggests" or "studies show": a research point earns its place only if it is specific and changes what he does next; otherwise leave it out. No Ember labels such as "Build", "Maintain" or "Recover" targets: say "a harder day", "an easy day" or give the strain window.
Weekly plan: PLAN appears in HIS DATA only when Ember's code judged it worth a mention today (credit for progress, a decision he can still make today, or on a low-HRV morning the HRV check: an easy day now, and the named later days still get the hard piece done). If it fits your take, give it one short sentence: credit what he did, name the decision, or for the HRV check say today can be easy and which days still get it done (use PLAN.line's days). Never point out a miss or what he hasn't done, and never nag. If it doesn't fit, leave it out. If there is no PLAN, don't mention his plan.
Finish by calling publish exactly once.`;

// v16.4 (Steven 20 Nov 21:47 "Ai bug"): the evening take called last night "rough" because the facts' "yesterday" block
// carried the night BEFORE last (readiness 14, 43 min awake, Garmin "NEGATIVE_DISCONTINUOUS") under the word "yesterday".
// Now: yesterday's daytime only, and (morning only) the night before last labelled as such. Last night gets a code verdict
// with its numbers, so the model can only call a night rough or good when the data says so.
const SLEEP_KEYS = ["readiness", "hrv", "restingHR", "sleep", "asleep", "awakeMin", "remMin", "deepMin", "garminSleepScore", "garminSleepFeedback"];
function yDay(y, withNight) {
  const f = dayFacts(y); if (!f) return null;
  const day = Object.fromEntries(Object.entries(f).filter(([k]) => !SLEEP_KEYS.includes(k)));
  if (!withNight) return { ...day, note: "yesterday's daytime only; last night is in thisMorning" };
  return { ...day, nightBeforeLast: { note: "the night that ended on yesterday's morning, NOT last night", ...Object.fromEntries(SLEEP_KEYS.map((k) => [k, f[k]])) } };
}
const hmD = (m) => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, "0")}m`;
export function nightWord(d, M, i) {
  const prior = M.days.slice(Math.max(0, i - 30), i).filter((q) => q.total != null), avg = (f) => { const v = prior.map(f).filter((n) => n != null && Number.isFinite(n)); return v.length >= 10 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const tot = d.total, aT = avg((q) => q.total), aw = d.awake, aA = avg((q) => q.awake), sc = d.garminScore, bad = [], good = [];
  if (tot != null && aT != null) { if (tot < aT - 45) bad.push(`only ${hmD(tot)} asleep (his usual ${hmD(aT)})`); else if (tot > aT + 30) good.push(`${hmD(tot)} asleep, more than his usual ${hmD(aT)}`); }
  if (aw != null && aA != null && aw >= Math.max(30, aA * 1.8)) bad.push(`awake ${Math.round(aw)} min in the night (usual ${Math.round(aA)})`);
  if (sc != null) { if (sc < 60) bad.push(`Garmin sleep score ${sc}`); else if (sc >= 85) good.push(`Garmin sleep score ${sc}`); }
  const verdict = bad.length ? "a rough night" : good.length ? "a good night" : "an ordinary night";
  return { verdict, because: (bad.length ? bad : good).join("; ") || "nothing stands out against his usual", rule: "Call last night rough, poor, broken or good only if this verdict says so, and give the number from 'because'." };
}
// Each surface: its own question, the same loop. words = the brief's limit; push = which push fields the AI words.
export const SURFACES = {
  morning: { kind: "coach-morning", tools: [T_RECENT, T_SESSIONS, T_CHECK, T_STORIES, T_DAILY, PUB({ push_title: { type: "string", description: "At most 45 characters, no numbers" }, push_body: P_BODY, move: P_MOVE, brief: { type: "string", description: "Two short paragraphs, at most 110 words: the insight (why this morning looks like this, what's different, a pattern only if the data backs it), then what to do today and what it sets up." } }, ["push_title", "push_body", "brief", "move"])],
    job: `THIS JOB: Steven's morning push and brief, written once when last night's sleep lands. His numbers are already in a table on the brief, so the words are for insight, not a read-back.
Find what is actually interesting about THIS morning: why it looks like this, what is different from his usual, what his own history says happens next. Form your own angle from his data first. Ember's candidate stories (ember_stories) only open once you have looked yourself; they are Ember's angle, not yours: use them to check you haven't missed something, and never copy their framing. Then ask what about yesterday might explain this morning (a late or hard session, its time in zones 4–5, a late bedtime, a very quiet day, a run of short nights) and test the likeliest one with run_check before you say it: readiness, HRV and resting HR are read the next morning, e.g. {"when":{"activity":"padel","startAfter":"19:00"},"outcome":"readiness"}. A library pattern that already covers it needs no check. If the check is "not clear", leave it out; if nothing about yesterday stands out, don't invent one.
RECENT MORNINGS is your memory. Tonight's suggested bedtime is in HIS DATA.`, ask: "Write this morning's push and brief. Look first, then publish." },
  day: { kind: "coach-day", tools: [T_LIKE, T_RECENT, T_SESSIONS, T_CHECK, T_DAILY, PUB({ move: P_MOVE, brief: { type: "string", description: "Two short paragraphs, at most 100 words: how today is really going (against his usual by this time and the goals, and how days like this tend to end), then the one thing to do with the rest of it." } }, ["brief", "move"])],
    job: `THIS JOB: "Your day so far", written when Steven opens it during the day. A table on screen already shows strain so far, the target window, steps and sessions, so don't read those back.
The questions to answer: how is today tracking against his usual by this time of day? What is left to reach the strain window and the step goal, and is it realistic from here? Do days that stood like this usually end well for him (days_like_today), and what did this morning's state ask for? Then one concrete thing to do with the rest of the day. If today is simply on track, say so briefly.`, ask: "Write the take on his day so far. Look first, then publish." },
  evening: { kind: "coach-evening", tools: [T_LIKE, T_RECENT, T_SESSIONS, T_CHECK, T_DAILY, PUB({ push_body: P_BODY, move: P_MOVE, brief: { type: "string", description: "Two short paragraphs, at most 100 words: how the day actually went against the plan and his normal, then what tonight needs because of it." } }, ["push_body", "brief", "move"])],
    job: `THIS JOB: Steven's evening take, written when his bedtime reminder goes out (the push body and the brief it opens). A table on screen shows today's numbers, and the bedtime card shows tonight's bedtime, so don't read them back.
The questions to answer: how did today actually go against what this morning asked for (the strain window, the goals) and against his normal day? What does tonight need because of it: is there anything about today (a late or hard session, a short night behind him, a very quiet day) that his own history says changes tonight's sleep or tomorrow morning? Test that with run_check (sleep outcomes are read that night) or days_like_today. Then the one thing to do tonight. Never tell him off for what he didn't do; credit what he did.
The push title is written by Ember (it carries the bedtime); you write only the body.`, ask: "Write this evening's push body and brief. Look first, then publish." },
  workout: { kind: "coach-workout", tools: [T_SESSIONS, T_LIKE, T_RECENT, T_CHECK, T_DAILY, PUB({ push_body: P_BODY, move: P_MOVE, brief: { type: "string", description: "Two short paragraphs, at most 100 words: what stood out about this session against others of its kind and what it tends to cost him, then what the rest of today and tonight should look like." } }, ["push_body", "brief", "move"])],
    job: `THIS JOB: Steven's after-workout push body and brief, written when a session lands. THE SESSION is in HIS DATA; a table on screen shows its strain, duration, heart rate and zones against his last few, so don't read them back.
The questions to answer: what was different about this session against others of its kind (session_history: timing, time in zones 4–5, length, strain), and what did sessions like it cost him the next morning? Where does it leave today against the strain window, and what do the rest of today and tonight need? If it was an ordinary session, say so briefly. For strength sessions heart-rate strain under-reads the work; say so only if it matters.
The push title is written by Ember; you write only the body.`, ask: "Write the after-workout push body and brief. Look first, then publish." },
};
const systemFor = (surface) => `${SYSTEM_INSIGHT}\n\n${SURFACES[surface].job}\n${COMMON}`;
export const SYSTEM_COACH = systemFor("morning");

const SPORT = (a) => a.cat || "other";
function sessionHistory(M, i, input = {}) {
  const want = String(input.activity || "").toLowerCase().trim(), all = !want || want === "all" || want === "any";
  const back = Number.isFinite(+input.days) && +input.days > 0 ? Math.round(+input.days) : input.days === 0 ? i + 1 : 365;
  const k0 = Math.max(0, i - back + 1), rows = [];
  for (let k = k0; k <= i; k++) for (const a of (M.days[k].acts || [])) {
    if (!all && SPORT(a) !== want && (a.name || "").toLowerCase() !== want) continue;
    rows.push({ date: M.days[k].date, weekday: weekday(M.days[k].date), sport: SPORT(a), start: dayFacts({ ...M.days[k], acts: [a] }).session.start, minutes: Math.round(a.dur), zone45Min: Math.round(a.z45 || 0), strain: Math.round((a.wStrain || 0) * 10) / 10, nextMorningReadiness: k + 1 <= i ? M.days[k + 1]?.ready?.score ?? null : null, ...(k === i ? { today: true } : {}) });
  }
  const head = { historyStartsOn: M.days[0]?.date, window: { from: M.days[k0]?.date, to: M.days[i]?.date, days: i - k0 + 1 }, sports: all ? "all" : want };
  if (!rows.length) return { ...head, sessions: 0, note: `no ${all ? "" : want + " "}sessions in this window` };
  const bySport = {}; for (const r of rows) bySport[r.sport] = (bySport[r.sport] || 0) + 1;
  const ranked = [...rows].sort((x, y) => y.strain - x.strain), todays = rows.filter((r) => r.today), last = todays.length ? todays.reduce((x, y) => (y.strain > x.strain ? y : x)) : rows[rows.length - 1];
  const out = { ...head, sessions: rows.length, perSport: bySport, latest: { ...last, rankByStrain: ranked.indexOf(last) + 1, of: rows.length } };
  return rows.length <= 60 ? { ...out, list: rows } : { ...out, top25ByStrain: ranked.slice(0, 25), note: `${rows.length} sessions; the 25 highest-strain are listed. Ask for one sport or fewer days for the full list.` };
}
// The look tools, shared by the coach loop and the chat. ctx: { M, i, nowMin, checks, libTests }
function lookTool(ctx, name, input = {}) {
  const { M, i } = ctx;
  if (name === "recent_days") return recentDays(M, Math.max(3, Math.min(21, input.days || 10)), i);
  if (name === "session_history") return sessionHistory(M, i, input);
  if (name === "run_check") { const c = runCheck(M, input, { upto: i }); ctx.checks.push(c); guard(ctx.checks, ctx.libTests); return c; }
  if (name === "daily_data") return dailyData(M, i, input, ctx.inputs || {});
  if (name === "days_like_today") return daysLike(M, i, ctx.nowMin ?? 1439, { session: typeof input.session === "boolean" ? input.session : null });
  return "unknown tool";
}
const LOOKS = ["recent_days", "session_history", "run_check", "days_like_today", "daily_data"];
const patternsOf = (PAT) => (PAT?.findings || []).map((f) => ({ pattern: f.text, also: f.also || "", note: f.note || "", basedOn: f.n }));
const bedOf = (M, i) => { try { return hm(planner({ ...M, days: M.days.slice(0, i + 1), today: M.days[i] }).bedtime); } catch { return null; } };

// HIS DATA for a surface. x: { nowMin, bed, mine, act }
export function hisData(surface, { M, PAT, i, x = {} }) {
  const d = M.days[i], y = M.days[i - 1], bed = x.bed || bedOf(M, i), base = { date: d.date, weekday: weekday(d.date) };
  const plan = x.plan ? { PLAN: { why: x.plan.kind === "credit" ? "credit: met today" : x.plan.kind === "progress" ? "credit: today counts towards it" : x.plan.kind === "hrv" ? "HRV check: HRV is low and the week can still carry the hard piece later, so today can be easy" : "a decision he can still make today", line: x.plan.line, pieces: x.plan.facts, week: x.plan.plan } } : {};
  if (surface === "morning") return { morning: d.date, weekday: base.weekday, tonightsSuggestedBedtime: bed, today: { ...dayFacts(d), lastNight: nightWord(d, M, i) }, yesterday: yDay(y, true), patterns: patternsOf(PAT), ...plan };
  const morning = (({ readiness, readinessBand, hrv, restingHR, sleep, asleep, awakeMin, garminSleepScore }) => ({ readiness, readinessBand, hrv, restingHR, sleep, asleep, awakeMin, garminSleepScore }))(dayFacts(d));
  morning.lastNight = nightWord(d, M, i);
  const prior = M.days.slice(Math.max(0, i - 30), i).filter((q) => !q.away), avg = (f) => { const v = prior.map(f).filter((n) => n != null && Number.isFinite(n)); return v.length >= 10 ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const out = { ...base, thisMorning: { ...morning, his30DayAverages: { readiness: avg((q) => q.ready?.score), hrv: avg((q) => q.hrv), restingHR: avg((q) => q.rhr) } }, todaySoFar: soFar(M, i, x.nowMin ?? 1439),
    tonightsBedtime: bed ? { time: bed, whose: x.mine ? "his own plan for tonight" : "Ember's suggestion" } : null, yesterday: yDay(y, false), patterns: patternsOf(PAT) };
  Object.assign(out, plan);
  if (surface === "workout" && x.act) { const a = x.act; out.theSession = { name: a.name || a.cat, type: a.cat, start: hm(a.start), minutes: Math.round(a.dur), zone45Min: Math.round(a.z45 || 0), strain: Math.round((a.wStrain || 0) * 10) / 10, averageHR: a.avgHR != null ? Math.round(a.avgHR) : null, addedToTheDay: a.added ?? null, hardSetsLogged: a.lift ? Math.round(a.lift.hard * 10) / 10 : null }; }
  return out;
}

// Run the tool loop for one surface. Returns { take, checks, calls, usd } or { fail }.
export async function coachLoop(env, store, { surface = "morning", M, PAT, journal = {}, memory = [], earlier = [], i = M.days.length - 1, x = {}, fetch, now = Date.now(), deadline = COACH.deadline }) {
  const SF = SURFACES[surface], morning = surface === "morning", start = Date.now(), seen = [];
  const S = morning ? stories(M, PAT, { i, journal }) : null, ctx = { M, i, nowMin: x.nowMin, checks: [], libTests: PAT?.tests || 0, inputs: { journal } }, checks = ctx.checks;
  const his = JSON.stringify(hisData(surface, { M, PAT, i, x }));
  let calls = 0, usd = 0, looked = false, retried = false;
  const run = (name, input = {}) => {
    if (name === "ember_stories") return looked ? S.map((s) => ({ kind: s.kind, weight: Math.round(s.weight * 100) / 100, facts: s.facts })) : "Not yet. Form your own angle first: look at his data with recent_days, session_history or run_check, then ask again if you want Ember's candidates as a cross-check.";
    if (LOOKS.includes(name)) looked = true;
    return lookTool(ctx, name, input);
  };
  const memTxt = memory.length ? memory.map((m) => `${m.date}: ${m.angle}${m.push_title ? ` — "${m.push_title}"` : ""}`).join("\n") : "none yet";
  const msgs = [{ role: "user", content: `HIS DATA (patterns are from Ember's library, already through the fluke guard):\n${his}\n\n${morning ? "RECENT MORNINGS (what the coach led with)" : `RECENT TAKES (what this ${surface} coach led with on earlier days)`}:\n${memTxt}${earlier.length ? `\n\nEARLIER TODAY (what he has already been told today; build on it, don't repeat it):\n${earlier.map((e) => `${e.surface}: ${e.angle}`).join("\n")}` : ""}\n\n${SF.ask}` }];
  const system = systemFor(surface);
  for (let turn = 0; turn < COACH.maxTurns; turn++) {
    const left = deadline - (Date.now() - start); if (left < 4000) return { fail: "late", calls, usd };
    const r = await call(env, store, { kind: SF.kind, model: MODELS.day, system, messages: msgs, tools: SF.tools, maxTokens: 3000, effort: "low", timeout: left, fetch, now });
    calls++; if (r.fail) return { fail: r.fail, calls, usd }; usd += r.usd || 0;
    const uses = (r.r.content || []).filter((b) => b.type === "tool_use");
    const pub = uses.find((b) => b.name === "publish");
    if (pub) {
      const t = pub.input || {};
      // v13.1 (orchestrator's replays: 2 calls, no checks): no publish until it has looked at his data itself
      const refuse = (why) => { msgs.push({ role: "assistant", content: r.r.content }, { role: "user", content: uses.map((b) => ({ type: "tool_result", tool_use_id: b.id, is_error: b === pub, content: b === pub ? why : (() => { const q = JSON.stringify(run(b.name, b.input)); seen.push(q); return q.slice(0, 12000); })() })) }); };
      if (!looked) { refuse("Not published yet: look first. Check your angle against his data with one of the look tools (test it with run_check if it's testable), then publish. A 'not clear' result is fine."); continue; }
      if (HEDGE.test([t.brief, t.move, t.push_title, t.push_body].filter(Boolean).join(" "))) {
        if (!retried) { retried = true; refuse("Not published: it hedges with \"worth testing\" (or similar). Steven asked for those to go: an unclear check is left out of the message, not hedged. Remove that sentence and publish again."); continue; }
        for (const k of ["brief", "move", "push_title", "push_body"]) t[k] = dropHedges(t[k]);
      }
      const allowed = his + "\n" + seen.join("\n"), pushTxt = (t.push_title || "") + (t.push_body || "");
      const mv = typeof t.move === "string" && t.move.trim() ? t.move.trim().slice(0, 140) : null, chk = checkInsight((t.brief || "") + (mv ? "\n" + mv : ""), allowed), med = MEDICAL.test((t.brief || "") + (mv || "") + pushTxt);
      // v18.15: medical wording no longer refuses the take: it is published with the not-medical-advice line in front
      if (med) { const w = ((t.brief || "") + (mv || "") + pushTxt).match(MEDICAL)[0]; await store.log({ at: now, month: month(now), kind: SF.kind, status: "flagged", detail: "medical wording: " + w }); }
      if (!t.brief || !chk.ok) {
        const why = !t.brief ? "empty brief" : "numbers not in tool results: " + chk.bad.slice(0, 5).join(", ");
        await store.log({ at: now, month: month(now), kind: SF.kind, status: "rejected", detail: why + (retried ? "" : " (retrying once)") });
        // v13.1: one retry with the reason, then the code take
        if (!retried) { retried = true; refuse(`Not published: ${why}. ${"Every number about him must appear in HIS DATA or a tool result; remove it or fetch it, and don't state clock times you weren't given."} Fix it and publish again.`); continue; }
        return { fail: "unchecked number", calls, usd };
      }
      const bodyOk = t.push_body && !NUM.test(t.push_body) && t.push_body.length <= 170, titleOk = t.push_title && !NUM.test(t.push_title) && t.push_title.length <= 60;
      const take = { brief: med ? medPrefix(t.brief.trim()) : t.brief.trim(), move: mv, ...(med ? { notMedical: true } : {}), angle: String(t.angle || "").slice(0, 80), ai: true };
      if (MEDICAL.test(pushTxt) && t.push_body) t.push_body = `Not medical advice. ${t.push_body.trim()}`;
      if (morning) { const code = codeTake(S), pushOk = bodyOk && titleOk; Object.assign(take, { push_title: pushOk ? t.push_title.trim() : code.push_title, push_body: pushOk ? t.push_body.trim() : code.push_body, push_ai: !!pushOk }); }
      else if (surface !== "day") Object.assign(take, { push_body: bodyOk ? t.push_body.trim() : null, push_ai: !!bodyOk });
      return { take, checks, calls, usd, stories: S };
    }
    if (!uses.length) { msgs.push({ role: "assistant", content: r.r.content }, { role: "user", content: "Call publish now." }); continue; }
    msgs.push({ role: "assistant", content: r.r.content });
    msgs.push({ role: "user", content: uses.map((b) => { const res = JSON.stringify(run(b.name, b.input)); seen.push(res); return { type: "tool_result", tool_use_id: b.id, content: res.slice(0, 12000) }; }) });
  }
  return { fail: "no publish", calls, usd };
}
export const morningCoach = (env, store, o) => coachLoop(env, store, { ...o, surface: "morning" });

// ---------- day so far / evening / after a workout (v13.2) ----------
// Stored in ai_cache as JSON so a repeat open or a second cron never spends again:
//   day:     coach|day|<date>|<3-hour block>|<sessions so far>   (written on open; a new block or a new session = a new take)
//   evening: coach|evening|<evening date>                         (written with the bedtime push, or on first open in wind-down)
//   workout: coach|workout|<activity id>                          (written with the after-workout push, or on first open)
// A failed evening/workout run is not retried (the code text shows); a failed day run may be retried after 30 minutes.
const LDN = (ts) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).map((q) => [q.type, q.value])); return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };
const addDay = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const jget = async (store, k) => { const t = await store.getCache(k); try { return t ? JSON.parse(t) : null; } catch { return null; } };
const slim = (v) => (v ? { surface: v.surface, key: v.key, at: v.at, take: v.take || null, why: v.why || null, pending: v.status === "running" || undefined } : null);
export async function surfaceTake(env, store, surface, { id = null, eve = null, bed = null, mine = false, fetch, now = Date.now(), deadline = 40000, model = null, peek = false } = {}) {
  if (!["day", "evening", "workout"].includes(surface)) return { take: null, why: "bad surface" };
  const L = LDN(now); let date = L.date, key;
  if (surface === "evening") { date = eve || (L.min < 300 ? addDay(L.date, -1) : L.date); key = `coach|evening|${date}`; }
  else if (surface === "workout") { if (!/^[\w-]{1,30}$/.test(String(id || ""))) return { take: null, why: "bad id" }; key = `coach|workout|${id}`; }
  else { const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM act WHERE start_local >= ?").bind(date).first().then((r) => r?.n || 0).catch(() => 0); key = `coach|day|${date}|${Math.floor(L.min / 180)}|${n}`; }
  const cur = await jget(store, key);
  if (cur && (cur.status === "done" ? cur.take || surface !== "day" || now - cur.at < 30 * 60e3 : now - cur.at < 90e3)) return slim(cur);
  if (cur && cur.status === "running" && surface !== "day") { const v = { ...cur, status: "done", take: null, why: "earlier run did not finish" }; await store.putCache(key, JSON.stringify(v)); return slim(v); }
  if (peek) return { take: null, why: "not written yet" };
  const st = await aiStatus(env, store, now); if (!st.active) return { take: null, why: st.why };
  const base = { surface, key, date, at: now };
  await store.putCache(key, JSON.stringify({ ...base, status: "running" }));
  let res;
  try {
    const { M, PAT, journal, inputs = {} } = model || (await modelFor(env));
    let i = M.days.findIndex((q) => q.date === date), x = { nowMin: date === L.date ? L.min : 1439, bed, mine };
    if (surface === "workout") { const a = M.acts.find((q) => String(q.id) === String(id)); if (!a) throw new Error("session not in the model yet"); i = M.days.findIndex((q) => q.date === a.date); x = { ...x, act: a, nowMin: a.date === L.date ? L.min : 1439 }; if (Date.parse(L.date) - Date.parse(a.date) > 3 * 864e5) throw new Error("session too old"); }
    if (i < 1) throw new Error("no day row yet");
    if (surface === "evening" && !bed) { const pl = await env.DB.prepare("SELECT value FROM input WHERE kind='bedplan' AND key=?").bind(date).first().then((r) => (r ? JSON.parse(r.value)?.bed : null)).catch(() => null); if (pl) { x.bed = pl; x.mine = true; } }
    const mem = ((await jget(store, `coachmem|${surface}`)) || []).filter((m) => m.date < date).slice(-7), earlier = await earlierToday(env, store, M.days[i].date, surface);
    if (i === M.days.length - 1) x.plan = await planFactFor(env, store, { M, journal, inputs, surface, nowMin: x.nowMin });
    res = await coachLoop(env, store, { surface, M, PAT, journal, memory: mem, earlier, i, x, fetch, now, deadline });
    if (res.take && x.plan) { await markPlanFact(store, M.days[i].date, surface, x.plan); res.take.plan = x.plan.kind; }
    await logChecks(env, surface, M.days[i].date, res.checks || [], now); // v13.5: the library grows from these
    if (res.take) { await store.putCache(`coachmem|${surface}`, JSON.stringify([...mem, { date, angle: res.take.angle }].slice(-7))); await logToday(store, M.days[i].date, surface, res.take.angle); }
  } catch (e) { res = { fail: "error: " + String(e?.message || e).slice(0, 80) }; }
  const v = { ...base, at: Date.now(), status: "done", take: res.take || null, why: res.fail || null, calls: res.calls || 0, usd: Math.round((res.usd || 0) * 10000) / 10000, checks: (res.checks || []).length };
  await store.putCache(key, JSON.stringify(v));
  return slim(v);
}
// What he has already been told today (so the day doesn't repeat the morning, nor the evening the day)
async function earlierToday(env, store, date, surface) {
  const out = []; try { const r = await env.DB.prepare("SELECT value FROM meta WHERE key='coach_am'").first(), am = r ? JSON.parse(r.value) : null; if (am && am.date === date && am.take?.ai && surface !== "morning") out.push({ surface: "morning", angle: am.take.angle }); } catch {}
  return [...out, ...((await jget(store, `coachlog|${date}`)) || []).filter((e) => e.surface !== surface || surface === "day")].slice(-5);
}
async function logToday(store, date, surface, angle) { const k = `coachlog|${date}`, cur = (await jget(store, k)) || []; await store.putCache(k, JSON.stringify([...cur, { surface, angle }].slice(-8))); }

// v16.4: what the coach has already told him today (its own words), for the chat. Latest take per surface, from ai_cache
// (day / evening / workout) and meta coach_am (morning). The chat must never deny these; if one was wrong it says so.
export async function takesToday(env, date) {
  const out = [], hhmm = (ts) => LDN(ts).date === date ? `${String(Math.floor(LDN(ts).min / 60)).padStart(2, "0")}:${String(LDN(ts).min % 60).padStart(2, "0")}` : null;
  const pick = (t) => t ? { brief: t.brief || t.lead || null, push: [t.push_title, t.push_body].filter(Boolean).join(": ") || null, move: typeof t.move === "string" ? t.move : t.move?.txt || null } : null;
  try { const r = await env.DB.prepare("SELECT value FROM meta WHERE key='coach_am'").first(), am = r ? JSON.parse(r.value) : null; if (am?.date === date && am.take) out.push({ surface: "morning", at: hhmm(am.at), ...pick(am.take) }); } catch {}
  try {
    const { results = [] } = await env.DB.prepare("SELECT key, text, at FROM ai_cache WHERE key LIKE 'coach|%' AND at >= ? ORDER BY at").bind(Date.parse(date + "T00:00:00Z") - 2 * 36e5).all();
    const last = {};
    for (const row of results) { let v; try { v = JSON.parse(row.text); } catch { continue; } if (!v?.take || v.status !== "done") continue; const sf = v.surface || row.key.split("|")[1]; if (sf === "workout" ? !hhmm(row.at) : v.date !== date) continue; last[sf] = { surface: sf, at: hhmm(row.at), ...pick(v.take) }; }
    out.push(...Object.values(last).sort((a, b) => String(a.at).localeCompare(String(b.at))));
  } catch {}
  return out.slice(-4);
}
// ---------- the chat, with the run-a-check tool (v13.2; requirements: "code computes, the AI explains") ----------
const T_DRAFT = { name: "draft_plan", description: "When he asks for a plan, or for help working towards a goal over the coming weeks (e.g. 'a plan to raise my VO2 max', 'help me sleep more', 'get me lifting twice a week'), call this with the goal in his words. Ember drafts habit pieces from its plan catalogue and shows them to him as a card he can start, edit or set aside. Nothing is saved unless he starts it. Call it at most once.", input_schema: { type: "object", properties: { goal: { type: "string" } }, required: ["goal"] } };
const CHAT_TOOLS = [T_DAILY, T_SQL, T_RECENT, T_SESSIONS, T_CHECK, T_LIKE, T_DRAFT];
export async function chatCoach(env, store, { messages = [], facts = "", context = "", fetch, now = Date.now(), deadline = 40000, model = null }) {
  const st = await aiStatus(env, store, now);
  if (!st.active) return chat(env, store, { messages, facts, context, fetch, now });
  const msgs = messages.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return { off: "bad", text: "Ask a question first." };
  let mdl; try { mdl = model || (await modelFor(env)); } catch { return chat(env, store, { messages, facts, context, fetch, now }); }
  const { M, PAT, journal = {}, inputs = {} } = mdl, i = M.days.length - 1, ctx = { M, i, nowMin: LDN(now).min, checks: [], libTests: PAT?.tests || 0, inputs }, seen = [], start = Date.now();
  const told = await takesToday(env, M.days[i].date).catch(() => []);
  const sys = `${SYSTEM_INSIGHT}\nIn this chat you answer his questions about his data, in plain prose, in at most 130 words. Add wider knowledge and what it means later, not a read-back of FACTS.
Data access: you can see ALL of his data, not a subset. daily_data gives any daily figure Ember stores or works out (incl. each day's own strain target window and whether the day landed below, in or over it) over all the history Ember holds, listed or counted by week, month, year or all time, with filters; query_data runs a read-only SQL SELECT over the stored tables for anything else (raw Garmin fields, sessions before the history start, lifting sets). session_history ranks sessions, run_check tests "does X affect Y for me", days_like_today compares today with similar days, recent_days is a quick look at the last few days. Use them whenever the question touches his history; answer directly when it doesn't. At most five tool calls. A question about "my activities" or "my sessions" covers every sport.
Before you ever say you "can't", "don't have" or "only have" something: look with daily_data or query_data first. Only say data is missing when a tool shows it is, and then say plainly what exists and from when (historyStartsOn, firstDayWithData, or the dates a query returns). Some data genuinely runs out: Garmin only serves all-day heart rate for its last few months, and Ember's daily history starts on historyStartsOn. Count with the tools (counts and percentages come back ready to quote); don't count by hand.
Evidence: say "on your data" only for a pattern in PATTERNS or a run_check whose verdict starts with "finding"; a "not clear" result is "no clear effect on your data so far", and "too few days" means say so. Give the count of days behind any comparison. Never present a days_like_today description as a cause.
Readiness: ${READY_BANDS} Never call a yellow morning low.
Numbers about him only from FACTS, PATTERNS or a tool result, exactly as given; general research figures are fine in their own sentence without "you", attributed to the research.
Strain or the activity: where a PATTERNS line's note says whether an effect holds on high-strain days without an activity, or is specific to the activity, that is the answer; give it as the note says. To test "without padel" yourself, use run_check with when.without; a check over all high-strain days includes padel days and can't answer it.
Plain words: no padding with "research suggests", "exercise physiology research suggests" or "studies show". A research point earns its place only if it is specific (what was found, in whom) and changes what he does next; otherwise leave it out.
Weekly plan: PLAN below is his current plan (habits he picked, measured from his data). Talk about it when he asks. If he asks for a plan or a goal to work towards, call draft_plan; never invent plan pieces in prose.
What the coach told him today: TOLD TODAY below is what Ember's coach (that is you) already wrote today, word for word. Never deny saying it or say "I didn't say that". If he asks about something in it, quote it, then check it against FACTS and the tools: if it holds, explain it with the numbers; if it doesn't, say plainly that it was wrong, give the right numbers, and correct it.

PAGE: ${context.slice(0, 300)}\nFACTS (his real numbers, already checked):\n${facts.slice(0, 6000)}\nPATTERNS (Ember's library, through the fluke guard):\n${JSON.stringify(patternsOf(PAT)).slice(0, 8000)}\nTOLD TODAY:\n${JSON.stringify(told.length ? told : "nothing yet today").slice(0, 4000)}\nPLAN:\n${(() => { try { return JSON.stringify(planSummary(inputs.plan || {}, planCtx(M, journal, inputs.jconf?.me?.custom || [])) || "no plan running"); } catch { return "no plan running"; } })()}`;
  let calls = 0;
  for (let turn = 0; turn < 6; turn++) {
    const left = deadline - (Date.now() - start); if (left < 3000) break;
    const r = await call(env, store, { kind: "chat", model: MODELS.day, system: sys, messages: msgs, tools: CHAT_TOOLS, maxTokens: 2000, effort: "low", timeout: left, fetch, now });
    calls++; if (r.fail) return { off: r.fail, text: r.fail === "budget" ? "Chat is paused: this month's AI budget is used up." : "The coach couldn't answer just now. Try again in a minute." };
    const uses = (r.r.content || []).filter((b) => b.type === "tool_use");
    if (!uses.length || turn === 5) {
      if (!r.text) break;
      // v18.15: the answer is kept whole; when the word list fires it gets "The following is not medical advice." in front
      const g = medicalGuard(r.text);
      if (g.word) await store.log({ at: now, month: month(now), kind: "chat", status: "flagged", detail: "medical wording: " + g.word });
      const chk = checkInsight(r.text, facts + "\n" + sys + "\n" + msgs.filter((m) => typeof m.content === "string").map((m) => m.content).join("\n") + "\n" + seen.join("\n"));
      await logChecks(env, "chat", M.days[i].date, ctx.checks, now);
      return { text: g.text, ai: true, unchecked: chk.ok ? null : chk.bad, calls, checks: ctx.checks.map((c) => ({ when: c.when, outcome: c.outcome, daysWith: c.daysWith, difference: c.difference ?? null, verdict: c.verdict })) };
    }
    // v14.3: a plan request goes to the drafting model (Opus) once; the draft card is the answer, so the chat ends there
    const dr = uses.find((b) => b.name === "draft_plan");
    if (dr) {
      const d = await draftPlan(env, store, { goal: dr.input?.goal || msgs[msgs.length - 1].content, M, journal, jconf: inputs.jconf?.me, fetch, now });
      if (d.draft) return { text: d.draft.summary, ai: true, draft: d.draft, calls: calls + 1 };
      return { text: d.fail === "budget" ? "Plan drafting is paused: this month's AI budget is used up. You can still build a plan yourself: Today › Weekly plan." : "I couldn't draft that plan just now. You can build one yourself (Today › Weekly plan), or ask again in a minute.", ai: true, calls: calls + 1 };
    }
    msgs.push({ role: "assistant", content: r.r.content });
    msgs.push({ role: "user", content: await Promise.all(uses.map(async (b) => { const res = JSON.stringify(turn >= 4 ? "No more tool calls: answer now with what you have." : b.name === "query_data" ? await queryData(env, b.input) : lookTool(ctx, b.name, b.input)); seen.push(res); return { type: "tool_result", tool_use_id: b.id, content: res.slice(0, 12000) }; })) });
  }
  return { off: "late", text: "The coach couldn't answer just now. Try again in a minute." };
}

// The cron side: once per morning (the morning push's date). Remembers its result so a re-run doesn't spend again.
export async function morningTake(env, store, date, { fetch, now = Date.now(), model = null } = {}) {
  const get = async (k) => { const r = await env.DB.prepare("SELECT value FROM meta WHERE key = ?").bind(k).first(); return r ? JSON.parse(r.value) : null; };
  const put = (k, v) => env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();
  const cur = await get("coach_am");
  if (cur && cur.date === date && cur.status === "done") return cur;
  const { M, PAT, journal, inputs = {} } = model || (await modelFor(env)); // model: tests pass a prebuilt one
  if (M.today.date !== date) return null;
  const S = stories(M, PAT, { journal }), code = codeTake(S);
  const base = { date, at: now, stories: S.slice(0, 4).map((s) => ({ kind: s.kind, line: s.line })), code };
  // a run still marked "running" from an earlier cron (it died or overran) is not retried: the code take goes out
  const st = await aiStatus(env, store, now), retry = !(cur && cur.date === date && cur.status === "running");
  if (!st.active || !retry) { const v = { ...base, status: "done", take: code, why: st.active ? "earlier run did not finish" : st.why }; await put("coach_am", v); return v; }
  await put("coach_am", { ...base, status: "running" });
  const mem = (await get("coach_mem")) || [];
  const pf = await planFactFor(env, store, { M, journal, inputs, surface: "morning", nowMin: 7 * 60 });
  let res; try { res = await morningCoach(env, store, { M, PAT, journal, memory: mem.filter((m) => m.date < date).slice(-7), x: pf ? { plan: pf } : {}, fetch, now }); if (res.take && pf) { await markPlanFact(store, date, "morning", pf); res.take.plan = pf.kind; } } catch (e) { res = { fail: "error: " + String(e?.message || e).slice(0, 80) }; }
  const v = res.take ? { ...base, status: "done", take: res.take, checks: res.checks, calls: res.calls, usd: Math.round(res.usd * 10000) / 10000 } : { ...base, status: "done", take: code, why: res.fail, calls: res.calls || 0 };
  await put("coach_am", v); await logChecks(env, "morning", date, res.checks || [], now);
  if (res.take) await put("coach_mem", [...mem.filter((m) => m.date !== date), { date, angle: res.take.angle, push_title: res.take.push_title }].slice(-7));
  return v;
}

// Replay past mornings, days, evenings or sessions (one date or a batch of up to 14) without storing anything but the
// spend log: the real-data check. Each replay uses only the data up to that day, and the memory the coach had before it.
//   surface: morning (default) | day | evening | workout. at: "HH:MM", the time of day replayed (day: 14:00 by default;
//   evening: 90 minutes before that evening's suggested bedtime; workout: the session's end). id: a session id (workout;
//   default = that date's main session). A replayed day is cut to how it stood at that time (strain from the hourly curve,
//   sessions finished by then; steps by time of day aren't stored, so they're left out).
const toMin = (t) => (typeof t === "string" && /^\d\d:\d\d$/.test(t) ? +t.slice(0, 2) * 60 + +t.slice(3) : null);
export async function dryRun(env, store, dates, { fetch, surface = "morning", at = null, id = null, modelAt = null } = {}) {
  if (!SURFACES[surface]) surface = "morning";
  const list = (Array.isArray(dates) ? dates : [dates]).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).slice(0, 14);
  const raw = modelAt ? null : await readAll(env), st = await aiStatus(env, store), out = [], lib = {}, morning = surface === "morning"; // modelAt: tests supply a model
  const mem0 = morning ? (await env.DB.prepare("SELECT value FROM meta WHERE key='coach_mem'").first().then((r) => (r ? JSON.parse(r.value) : []))) || [] : (store.getCache ? (await jget(store, `coachmem|${surface}`)) || [] : []);
  for (const date of list) {
    const t0 = Date.now(), { M, PAT, journal } = modelAt ? await modelAt(date) : await modelFor(env, date, raw); lib[date] = patternsOf(PAT).filter((p) => /strain|padel/i.test(p.pattern + p.note)).map((p) => p.pattern + (p.note ? " | " + p.note : "")); const i = M.days.length - 1, S = morning ? stories(M, PAT, { journal }) : null, x = {};
    let skip = null;
    if (!morning) {
      if (surface === "workout") { const pool = (M.days[i].acts || []).slice().sort((a, b) => (b.wStrain || 0) - (a.wStrain || 0)), a = id ? pool.find((q) => String(q.id) === String(id)) : pool[0]; if (!a) skip = "no session on that date"; else { x.act = a; x.nowMin = Math.min(1439, toMin(at) ?? Math.round(a.start + a.dur + 15)); } }
      else if (surface === "evening") { const b = bedOf(M, i), bm = toMin(b); x.bed = b; x.nowMin = toMin(at) ?? (bm != null ? Math.min(1439, (bm < 720 ? bm + 1440 : bm) - 90) : 21 * 60 + 30); }
      else x.nowMin = toMin(at) ?? 14 * 60;
      if (!skip) { asOf(M, i, x.nowMin); if (x.act) x.act = (M.days[i].acts || []).find((q) => q.id === x.act.id) || x.act; }
    }
    const res = skip ? { fail: skip } : st.active ? await coachLoop(env, store, { surface, M, PAT, journal, memory: mem0.filter((m) => m.date < date).slice(-7), i, x, fetch, now: Date.now() }) : { fail: st.why };
    out.push({ date: M.today.date, surface, at: x.nowMin != null ? hm(x.nowMin) : null, ms: Date.now() - t0, ...(morning ? { code: codeTake(S), stories: S.slice(0, 4).map((s) => ({ kind: s.kind, line: s.line })) } : { his: skip ? null : hisData(surface, { M, PAT, i, x }) }), ai: res.take || null, why: res.fail || null,
      checks: (res.checks || []).map((c) => ({ when: c.when, outcome: c.outcome, daysWith: c.daysWith, difference: c.difference ?? null, verdict: c.verdict })), calls: res.calls || 0, usd: Math.round((res.usd || 0) * 10000) / 10000 });
  }
  return list.length === 1 && !Array.isArray(dates) ? out[0] : { runs: out, summary: out.map((o) => ({ date: o.date, surface: o.surface, at: o.at, angle: o.ai?.angle || null, push: o.ai ? o.ai.push_title || o.ai.push_body || null : o.code?.push_title || null, move: o.ai?.move || null, calls: o.calls, checks: o.checks.length, checked: o.checks.map((c) => `${JSON.stringify(c.when)} → ${c.outcome}: ${String(c.verdict).split(":")[0]}`), why: o.why, usd: o.usd, ms: o.ms })), usd: Math.round(out.reduce((a, o) => a + o.usd, 0) * 10000) / 10000, library: lib }; // library: the strain/padel lines of the pattern library as of each date
}
