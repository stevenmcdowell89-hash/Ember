// v13.0 (r56, Steven 20 Nov "Go C"): the morning coach. When last night's sleep lands, the cron builds Ember's model on the
// server, works out the morning's candidate stories (public/story.js) and lets the AI look around his history with tools:
// Ember's stories (optional, facts only), recent days, the session's own history and an open "run a check" with the same
// fluke guard as Patterns. The AI picks one angle and publishes the push line and the brief. Its numbers about him must
// come from what the tools returned. Fail soft: no key, off, over budget, late, or a failed check → the push uses the
// code's top story and the brief falls back to Ember's own text. Nothing here writes to his data except the coach's own
// result (meta 'coach_am') and its 7-morning memory (meta 'coach_mem').
import { buildModel, DEFAULT_CONFIG, fromGarmin } from "../public/model.js";
import { runPatterns } from "../public/patterns.js";
import { stories, recentDays, runCheck, guard, mainAct, dayFacts, weekday } from "../public/story.js";
import { readAll } from "./sync.js";
import { call, MODELS, SYSTEM_INSIGHT, checkInsight, MEDICAL, aiStatus, month } from "./ai.js";

export const COACH = { deadline: 55000, maxTurns: 7, words: 110 };
const NUM = /\d/;

// The model on the server, from the same code the phone runs. upto = a past date for dry runs (replays).
export async function modelFor(env, upto = null) {
  const raw = await readAll(env);
  if (upto) { raw.days = raw.days.filter((d) => d.date <= upto); raw.acts = raw.acts.filter((a) => String(a.startLocal || "").slice(0, 10) <= upto); }
  const M = buildModel(fromGarmin(raw), DEFAULT_CONFIG, { rpe: {}, checkin: {} });
  return { M, PAT: runPatterns(M.days, raw.inputs.journal || {}), journal: raw.inputs.journal || {} };
}

// What the code says on its own (AI off, late or failed): the top story's push and the top lines for the brief
export function codeTake(S) {
  const top = S[0];
  return { push_title: top.push.title, push_body: top.push.body, brief: S.slice(0, 2).map((s) => s.line).join("\n\n"), angle: top.kind, ai: false };
}

const TOOLS = [
  { name: "ember_stories", description: "Ember's own candidate stories for this morning, ranked, as facts (no wording). Optional: use, combine or ignore them. Each has kind, weight and facts.", input_schema: { type: "object", properties: {} } },
  { name: "recent_days", description: "One line of facts per day for the last N days (readiness, HRV, resting HR, sleep, sleep timing and stages, Garmin's sleep score and feedback, strain, the day's main session, steps).", input_schema: { type: "object", properties: { days: { type: "integer", minimum: 3, maximum: 21 } } } },
  { name: "session_history", description: "Every session of one activity type in the last 180 days, with the next morning's readiness. Use it to compare yesterday's session with others of its kind.", input_schema: { type: "object", properties: { activity: { type: "string", description: "padel, run, ride, walk, strength, other" } }, required: ["activity"] } },
  { name: "run_check", description: "Run a comparison over his last 180 days: days matching 'when' against all other days, on one outcome. Ember applies the same fluke guard as its Patterns page across every check you run this morning. Only a result whose verdict starts with 'finding' may be told to him as 'on your data'; 'not clear' or 'too few days' may only be 'worth testing' or left out.",
    input_schema: { type: "object", properties: {
      when: { type: "object", properties: { activity: { type: "string" }, rest: { type: "boolean" }, startAfter: { type: "string", description: "HH:MM" }, startBefore: { type: "string", description: "HH:MM" }, minZone45: { type: "number" }, minStrain: { type: "number" }, maxStrain: { type: "number" }, minSteps: { type: "number" }, asleepAfter: { type: "string", description: "HH:MM" }, weekday: { type: "string" } } },
      outcome: { type: "string", enum: ["readiness", "hrv", "restingHR", "sleep", "awake", "rem", "deep", "garminScore"] } }, required: ["when", "outcome"] } },
  { name: "publish", description: "Publish this morning's push and brief. Call once, last.", input_schema: { type: "object", properties: {
    push_title: { type: "string", description: "At most 45 characters, no numbers" }, push_body: { type: "string", description: "At most 130 characters, no numbers. The one thing worth knowing, so he wants to tap." },
    brief: { type: "string", description: "Two short paragraphs, at most 110 words: the insight (why this morning looks like this, what's different, a pattern only if the data backs it), then what to do today and what it sets up." },
    angle: { type: "string", description: "A few words naming today's angle, for the memory of recent mornings" } }, required: ["push_title", "push_body", "brief", "angle"] } },
];

export const SYSTEM_COACH = `${SYSTEM_INSIGHT}

THIS JOB: Steven's morning push and brief, written once when last night's sleep lands. His numbers are already in a table on the brief, so the words are for insight, not a read-back.
How to work: look before you write. Use the tools to find what is actually interesting about THIS morning: why it looks like this, what is different from his usual, what his own history says happens next. Ember's candidate stories are only a starting point; ignore them if something else matters more, and never copy their framing. Run your own checks when a question comes up (e.g. does the time of day of a session matter?). Two or three tool calls is usually enough; at most five.
Evidence: say "on your data" only for Ember's pattern findings or a run_check whose verdict starts with "finding". Anything weaker is "worth testing" or left out. If nothing stands out, say so in a sentence and keep it short: a quiet morning is fine.
Variety: RECENT MORNINGS lists what the last mornings led with. Don't lead with the same angle two mornings running unless it is clearly the most important thing.
Numbers: any number about him must appear in a tool result or in HIS DATA exactly as given. The push title and body carry no numbers at all.
Finish by calling publish exactly once.`;

// Run the tool loop. Returns { take, checks, calls, usd } or { fail }.
export async function morningCoach(env, store, { M, PAT, journal = {}, memory = [], i = M.days.length - 1, fetch, now = Date.now(), deadline = COACH.deadline }) {
  const S = stories(M, PAT, { i, journal }), d = M.days[i], start = Date.now(), checks = [], seen = [];
  const libTests = PAT?.tests || 0;
  const his = JSON.stringify({ morning: d.date, weekday: weekday(d.date), today: dayFacts(d), yesterday: dayFacts(M.days[i - 1]), patterns: (PAT?.findings || []).map((f) => ({ pattern: f.text, also: f.also || "", note: f.note || "", basedOn: f.n })) });
  const run = (name, input = {}) => {
    if (name === "ember_stories") return S.map((s) => ({ kind: s.kind, weight: Math.round(s.weight * 100) / 100, facts: s.facts }));
    if (name === "recent_days") return recentDays(M, Math.max(3, Math.min(21, input.days || 10)), i);
    if (name === "session_history") { const out = []; for (let k = Math.max(0, i - 180); k < i; k++) for (const a of (M.days[k].acts || []).filter((a) => (a.cat === input.activity || (a.name || "").toLowerCase() === String(input.activity || "").toLowerCase())))
      out.push({ date: M.days[k].date, weekday: weekday(M.days[k].date), start: dayFacts({ ...M.days[k], acts: [a] }).session.start, minutes: Math.round(a.dur), zone45Min: Math.round(a.z45 || 0), strain: Math.round((a.wStrain || 0) * 10) / 10, nextMorningReadiness: M.days[k + 1]?.ready?.score ?? null });
      return out.length ? out : "no sessions of that type in 180 days"; }
    if (name === "run_check") { const c = runCheck(M, input, { upto: i }); checks.push(c); guard(checks, libTests); return c; }
    return "unknown tool";
  };
  const msgs = [{ role: "user", content: `HIS DATA (today and yesterday; patterns from Ember's library, already through the fluke guard):\n${his}\n\nRECENT MORNINGS (what the coach led with):\n${memory.length ? memory.map((m) => `${m.date}: ${m.angle} — "${m.push_title}"`).join("\n") : "none yet"}\n\nWrite this morning's push and brief. Look first, then publish.` }];
  let calls = 0, usd = 0;
  for (let turn = 0; turn < COACH.maxTurns; turn++) {
    const left = deadline - (Date.now() - start); if (left < 4000) return { fail: "late", calls, usd };
    const r = await call(env, store, { kind: "coach-morning", model: MODELS.day, system: SYSTEM_COACH, messages: msgs, tools: TOOLS, maxTokens: 3000, effort: "low", timeout: left, fetch, now });
    calls++; if (r.fail) return { fail: r.fail, calls, usd }; usd += r.usd || 0;
    const uses = (r.r.content || []).filter((b) => b.type === "tool_use");
    const pub = uses.find((b) => b.name === "publish");
    if (pub) {
      const t = pub.input || {}, allowed = his + "\n" + seen.join("\n");
      const chk = checkInsight(t.brief || "", allowed);
      if (!t.brief || !chk.ok) { await store.log({ at: now, month: month(now), kind: "coach-morning", status: "rejected", detail: "numbers not in tool results: " + (chk.bad || []).slice(0, 5).join(", ") }); return { fail: "unchecked number", calls, usd }; }
      if (MEDICAL.test(t.brief + t.push_title + t.push_body)) { await store.log({ at: now, month: month(now), kind: "coach-morning", status: "rejected", detail: "medical wording" }); return { fail: "medical wording", calls, usd }; }
      const pushOk = t.push_title && t.push_body && !NUM.test(t.push_title + t.push_body) && t.push_title.length <= 60 && t.push_body.length <= 170;
      const code = codeTake(S);
      return { take: { push_title: pushOk ? t.push_title.trim() : code.push_title, push_body: pushOk ? t.push_body.trim() : code.push_body, push_ai: !!pushOk, brief: t.brief.trim(), angle: String(t.angle || "").slice(0, 80), ai: true }, checks, calls, usd, stories: S };
    }
    if (!uses.length) { msgs.push({ role: "assistant", content: r.r.content }, { role: "user", content: "Call publish now." }); continue; }
    msgs.push({ role: "assistant", content: r.r.content });
    msgs.push({ role: "user", content: uses.map((b) => { const res = JSON.stringify(run(b.name, b.input)); seen.push(res); return { type: "tool_result", tool_use_id: b.id, content: res.slice(0, 12000) }; }) });
  }
  return { fail: "no publish", calls, usd };
}

// The cron side: once per morning (the morning push's date). Remembers its result so a re-run doesn't spend again.
export async function morningTake(env, store, date, { fetch, now = Date.now(), model = null } = {}) {
  const get = async (k) => { const r = await env.DB.prepare("SELECT value FROM meta WHERE key = ?").bind(k).first(); return r ? JSON.parse(r.value) : null; };
  const put = (k, v) => env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();
  const cur = await get("coach_am");
  if (cur && cur.date === date && cur.status === "done") return cur;
  const { M, PAT, journal } = model || (await modelFor(env)); // model: tests pass a prebuilt one
  if (M.today.date !== date) return null;
  const S = stories(M, PAT, { journal }), code = codeTake(S);
  const base = { date, at: now, stories: S.slice(0, 4).map((s) => ({ kind: s.kind, line: s.line })), code };
  // a run still marked "running" from an earlier cron (it died or overran) is not retried: the code take goes out
  const st = await aiStatus(env, store, now), retry = !(cur && cur.date === date && cur.status === "running");
  if (!st.active || !retry) { const v = { ...base, status: "done", take: code, why: st.active ? "earlier run did not finish" : st.why }; await put("coach_am", v); return v; }
  await put("coach_am", { ...base, status: "running" });
  const mem = (await get("coach_mem")) || [];
  let res; try { res = await morningCoach(env, store, { M, PAT, journal, memory: mem.filter((m) => m.date < date).slice(-7), fetch, now }); } catch (e) { res = { fail: "error: " + String(e?.message || e).slice(0, 80) }; }
  const v = res.take ? { ...base, status: "done", take: res.take, checks: res.checks, calls: res.calls, usd: Math.round(res.usd * 10000) / 10000 } : { ...base, status: "done", take: code, why: res.fail, calls: res.calls || 0 };
  await put("coach_am", v);
  if (res.take) await put("coach_mem", [...mem.filter((m) => m.date !== date), { date, angle: res.take.angle, push_title: res.take.push_title }].slice(-7));
  return v;
}

// Replay a past morning (or today) without storing anything but the spend log: for checking the coach on real mornings.
export async function dryRun(env, store, date, { fetch } = {}) {
  const { M, PAT, journal } = await modelFor(env, date), now = Date.now();
  const S = stories(M, PAT, { journal }), st = await aiStatus(env, store, now);
  const mem = ((await env.DB.prepare("SELECT value FROM meta WHERE key='coach_mem'").first().then((r) => (r ? JSON.parse(r.value) : []))) || []).filter((m) => m.date < date).slice(-7);
  const res = st.active ? await morningCoach(env, store, { M, PAT, journal, memory: mem, fetch, now }) : { fail: st.why };
  return { date: M.today.date, code: codeTake(S), stories: S.slice(0, 4).map((s) => ({ kind: s.kind, line: s.line, facts: s.facts })), ai: res.take || null, why: res.fail || null, checks: res.checks || [], calls: res.calls || 0, usd: res.usd || 0 };
}
