// v14.3 (v4 round 2): the AI drafts weekly plans, and the coach hears about the plan only when it's relevant.
// Steven's rules (task "Version 4.0", 19–20 Nov): "plans are basically habit trackers, you pick the habits you want to try to
// enforce. I'd ask the ai for a plan to increase my vo2max and it would suggest the habits"; the AI builds plans "through the
// same configuration. They mustn't just be kept as a memory piece or a prompt"; the coach and pushes acknowledge the plan
// "when relevant … Don't over serve it"; never a miss at bedtime.
// So: the drafting model (Opus 5.5) can only return catalogue pieces through a tool; Ember's code validates them with
// cleanPlan; nothing is saved until he taps Start on the phone (then it's an ordinary plan row with source "ai" and the goal).
// Plan mentions: Ember's code picks at most one fact a day (public/plan.js planFact), never in illness/travel mode.
import { call, MODELS, checkInsight, MEDICAL, medPrefix, NOT_MED } from "./ai.js";
import { CATALOG, ACT_CATS, cleanPlan, catalogueForAI, planCtx, planFact, pieceTitle, aimTxt, usualInfo, pieceKey, currentPlan } from "../public/plan.js";
import { JOURNAL_CATALOG } from "../public/patterns.js";

export const DRAFT = { model: MODELS.report, maxTokens: 3000, timeout: 50000 }; // Opus 5.5, as the r62 spec says
const TYPES = CATALOG.map((D) => D.type);
const T_PROPOSE = { name: "propose_plan", description: "Propose the plan. Call exactly once.", input_schema: { type: "object", properties: {
  aim: { type: "string", description: "What the plan aims at, in a few words (e.g. 'Raise VO2 max'). Shown above the plan, never scored." },
  summary: { type: "string", description: "Two or three plain sentences to him: what the habits are and why they serve the goal. Numbers about him only from HIS DATA; research figures in their own sentence without 'you', attributed." },
  pieces: { type: "array", minItems: 1, maxItems: 6, items: { type: "object", properties: {
    type: { type: "string", enum: TYPES }, x: { type: "number" }, n: { type: "integer" }, t: { type: "integer" }, k: { type: "string" }, cat: { type: "string", enum: Object.keys(ACT_CATS) },
    why: { type: "string", description: "One short sentence: why this habit serves the goal." } }, required: ["type", "why"] } } }, required: ["aim", "summary", "pieces"] } };

const SYSTEM = `You draft weekly plans for Ember, Steven's personal health and training app (Garmin data). A plan is a small set of habits he chooses to enforce for a Sunday-to-Saturday week. You suggest the habits for his goal; he reviews them and decides.
Rules:
- Only pieces from CATALOGUE, with values inside each field's range and step. Habits only: never a result (HRV, resting HR, VO2 max, readiness) as a piece. A goal like "raise my VO2 max" becomes the habits that move it.
- Start from HIS USUAL: one piece a little above his usual is the new habit; the rest hold or build on what he already does. Plans stick better with one new habit at a time. Training step-ups of about 10–15% a week.
- 2 to 4 pieces is usually right; never more than 6.
- Behaviour pieces (jyes / jno) use journal keys from journalItems only. Activity pieces use the activity types listed.
- Coaching, never diagnosis. Plain British English, second person, no lists in the summary, no em dashes.
Call propose_plan exactly once.`;

// One draft. Returns { draft } or { fail }. Never writes his data.
export async function draftPlan(env, store, { goal, M, journal = {}, jconf = null, fetch, now = Date.now() }) {
  goal = String(goal || "").replace(/\s+/g, " ").trim().slice(0, 160); if (!goal) return { fail: "no goal" };
  const custom = Array.isArray(jconf?.custom) ? jconf.custom : [], ctx = planCtx(M, journal, custom);
  const cats = Object.keys(ACT_CATS).filter((k) => k === "any" || M.days.slice(-180).some((d) => (d.acts || []).some((a) => a.cat === k)));
  const his = { today: M.today.date, journalItems: [...JOURNAL_CATALOG, ...custom].map((j) => ({ k: j.k, name: j.name })), trackedInJournal: jconf?.tracked || null, activityTypesHeDoes: cats,
    last8Weeks: { sleepAvg: usualInfo({ type: "sleepAvg", v: { x: 420 } }, ctx).med, vo2max: M.today.vo2 ?? null } };
  const cat = catalogueForAI(ctx, cats);
  const msgs = [{ role: "user", content: `GOAL (his words): ${goal}\n\nCATALOGUE (the only pieces allowed; hisUsualPerWeek is the median of his last 8 full weeks):\n${JSON.stringify(cat)}\n\nHIS DATA:\n${JSON.stringify(his)}\n\nDraft the plan.` }];
  const r = await call(env, store, { kind: "plan-draft", model: DRAFT.model, system: SYSTEM, messages: msgs, tools: [T_PROPOSE], maxTokens: DRAFT.maxTokens, effort: "medium", timeout: DRAFT.timeout, fetch, now });
  if (r.fail) return { fail: r.fail };
  const use = (r.r.content || []).find((b) => b.type === "tool_use" && b.name === "propose_plan"); if (!use) return { fail: "no proposal", usd: r.usd };
  const t = use.input || {}, raw = Array.isArray(t.pieces) ? t.pieces : [];
  const asPiece = (q) => ({ type: q.type, v: Object.fromEntries(["x", "n", "t", "k", "cat"].filter((k) => q[k] != null).map((k) => [k, q[k]])) });
  const pieces = cleanPlan(raw.map(asPiece), ctx), whyOf = {};
  raw.forEach((q) => { const c = cleanPlan([asPiece(q)], ctx)[0]; if (c && typeof q.why === "string") whyOf[pieceKey(c)] = q.why.trim().slice(0, 200); });
  if (!pieces.length) return { fail: "nothing valid", usd: r.usd };
  // v14.4: his usuals as he'd read them too (rounded, and as Ember formats them), so a summary that says "about 156 min" or
  // "6h 33m" isn't thrown out for rounding (both dry runs on his data fell back to the code summary)
  const usualForms = cat.filter((c) => c.hisUsualPerWeek != null).flatMap((c) => { const v = c.hisUsualPerWeek; return [Math.round(v), Math.round(v / 60 * 10) / 10, `${Math.floor(v / 60)}h ${String(Math.round(v % 60)).padStart(2, "0")}m`]; });
  const allowed = JSON.stringify(cat) + JSON.stringify(his) + goal + JSON.stringify(pieces.map((p) => aimTxt(p))) + " " + usualForms.join(" ");
  let summary = typeof t.summary === "string" ? t.summary.trim().slice(0, 600) : "", sumAi = true;
  if (MEDICAL.test(summary)) summary = medPrefix(summary); // v18.15: kept, with the not-medical-advice line
  if (!summary || !checkInsight(summary, allowed).ok) { summary = `A draft for "${goal}": ${pieces.length} ${pieces.length === 1 ? "habit" : "habits"}, each starting from your usual. Review them below.`; sumAi = false; }
  const why = (p) => { const w = whyOf[pieceKey(p)] || ""; return w && checkInsight(w, allowed).ok ? (MEDICAL.test(w) ? `${NOT_MED} ${w}` : w) : ""; };
  const draft = { id: "d" + now.toString(36), goal, aim: String(t.aim || goal).trim().slice(0, 80), summary, summaryAi: sumAi, dropped: raw.length - pieces.length,
    pieces: pieces.map((p) => ({ ...p, why: why(p), title: pieceTitle(p, ctx), aimTxt: aimTxt(p) })) };
  return { draft, usd: r.usd };
}

// At most one plan mention a day, across the coach surfaces. Returns the fact to hand the coach, or null.
// The day's mention is used up only when a take that was given it is published (markPlanFact).
export async function planFactFor(env, store, { M, journal = {}, inputs = {}, surface, nowMin }) {
  try {
    const ctx = planCtx(M, journal, inputs.jconf?.me?.custom || []), f = planFact(inputs.plan || {}, ctx, surface, nowMin);
    if (!f) return null;
    if (await store.getCache(`planmention|${ctx.today}`)) return null;
    return f;
  } catch { return null; }
}
export const markPlanFact = (store, date, surface, f) => store.putCache(`planmention|${date}`, JSON.stringify({ surface, kind: f.kind, piece: f.piece }));
export { currentPlan };
