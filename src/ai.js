// The AI layer (v12.0, v3 round 3): wired, dormant until Steven adds ANTHROPIC_API_KEY as a Worker secret.
// Strictly fail-soft. Every call is given the text Ember's own code already wrote (public/coach.js); the AI may only re-word
// it. If there is no key, the switch is off, the month's budget can't cover the call, it times out, errors, refuses, or
// uses a number that isn't in the code's text or facts, the code-written text is returned unchanged. Chat is the only part
// that needs AI; without it, chat says so plainly.
// Models: Sonnet 5.5 day to day (outlook, page notes, briefs, push lines, chat), Opus 5.5 for the reports' paragraph.
// Budget: a hard $20 a month, tracked in D1 (ai_log). Before each call the worst case of that call must fit under the cap.
import Anthropic from "@anthropic-ai/sdk";

export const CAP_USD = 20;
export const MODELS = { day: "claude-sonnet-5-5", report: "claude-opus-5-5" };
// $ per million tokens (Anthropic first-party prices, Nov 2026). Cache writes 1.25× input. Unknown models (a server-side
// fallback, say) are priced at the dearest rate here so the cap stays safe.
export const PRICES = { "claude-sonnet-5-5": { in: 2, out: 10, cr: 0.1 }, "claude-opus-5-5": { in: 4, out: 20, cr: 0.2 }, "claude-sonnet-5": { in: 2, out: 10, cr: 0.2 }, "claude-opus-4-8": { in: 5, out: 25, cr: 0.5 } };
const DEAREST = { in: 5, out: 25, cr: 0.5 };
export const priceOf = (model) => PRICES[model] || Object.entries(PRICES).find(([k]) => String(model || "").startsWith(k))?.[1] || DEAREST;
export function costOf(model, u = {}) {
  const p = priceOf(model);
  return ((u.input_tokens || 0) * p.in + (u.cache_creation_input_tokens || 0) * p.in * 1.25 + (u.cache_read_input_tokens || 0) * p.cr + (u.output_tokens || 0) * p.out) / 1e6;
}
// Worst case before sending: ~3.5 characters a token (rounded up) plus the whole output allowance
export const worstCost = (model, chars, maxTokens) => { const p = priceOf(model); return (Math.ceil(chars / 3.5) * p.in + maxTokens * p.out) / 1e6; };
export const month = (now = Date.now()) => new Date(now).toISOString().slice(0, 7);

// ---------- the number check ----------
// Every number in the AI's text must appear in the code-written text or the facts (formatting aside: 12,000 = 12000,
// 7.0 = 7), plus the standard windows Ember uses. Otherwise the AI text is thrown away.
const WINDOWS = ["7", "14", "30", "60", "90"];
// A number is digits with optional thousands groups (12,000) and one decimal or clock part (5.2, 23:10). A comma not
// followed by exactly three digits ends the number ("HRV 47, resting HR …" is 47), so nothing can parse as NaN.
export const nums = (s) => (String(s).replace(/zones? 4[–-]5/gi, "").match(/\d+(?:,\d{3}(?!\d))*(?:[.:]\d+)?/g) || []).map((x) => x.replace(/,/g, ""));
const norm = (x) => (/:/.test(x) ? x.padStart(5, "0") : String(+x));
export function checkNumbers(text, allowedText, strict = false) {
  const ok = new Set([...nums(allowedText), ...(strict ? [] : WINDOWS)].map(norm)), bad = nums(text).map(norm).filter((x) => !ok.has(x));
  return { ok: !bad.length, bad };
}
// v12.3 (Steven 23:18: "regurgitating numbers … no wider insight"): the insight check. His numbers stay guarded, and
// clearly attributed general-knowledge figures may pass. Sentence by sentence: a sentence that talks about him (you /
// your …) may only use numbers from his data; a sentence with no "you" that is attributed to research or the general
// population ("studies", "most adults", "guidelines", "on average" …) may carry its own figures. Any other number fails.
const YOU = /\b(you|your|you're|you've|you'll|yours|yourself)\b/i;
export const ATTRIB = /\b(research|stud(y|ies)|trials?|meta-analys[ie]s|evidence|guidelines?|literature|population|most (adults|people)|adults|people|on average|in general|typically|experts?|scientists?|data from|according to|biobank|recommend\w*|advice|findings?)\b/i;
export const sentences = (t) => String(t).replace(/(\d)\.(\d)/g, "$1․$2").split(/(?<=[.!?])\s+|\n+/).map((x) => x.replace(/․/g, ".").trim()).filter(Boolean);
export function checkInsight(text, allowedText) {
  const ok = new Set([...nums(allowedText), ...WINDOWS].map(norm)), bad = [], general = [];
  for (const sn of sentences(text)) {
    const ns = nums(sn).map(norm).filter((x) => !ok.has(x)); if (!ns.length) continue;
    if (!YOU.test(sn) && ATTRIB.test(sn)) { general.push(sn); continue; }
    bad.push(...ns);
  }
  return { ok: !bad.length, bad, general };
}

// Coaching, not diagnosis: anything that names a condition or treatment goes back to the code version
// v18.14 (Steven 29 Nov 20:15 "??"): "dose" and "depress…" went: they are everyday training words ("training dose",
// "depressed HRV") and a data answer about his strain target was swapped for the GP line. Depression, dosage and
// medication stay.
export const MEDICAL = /\b(diagnos\w*|disease|disorder|infection|covid|influenza|virus|apnoea|apnea|insomnia|arrhythmia|afib|atrial|depression|depressive|antidepressant\w*|anxiety disorder|medication|medicine|prescri\w*|dosage|supplement dose)\b/i;
// A question that is itself about health rather than his numbers: symptoms, conditions, treatment, "should I see a doctor".
export const MEDICAL_Q = /\b(diagnos\w*|disease|disorder|infection|covid|flu|influenza|virus|apnoea|apnea|insomnia|arrhythmia|afib|atrial|palpitation\w*|chest pain|pain|symptom\w*|sick|ill|illness|condition|depress(ed|ion|ive)?|anxiety|medication|medicine|meds|pill\w*|prescri\w*|dose(?! of (?:training|exercise|cardio|strain|zone|work|running|padel))|dosage|supplement\w*|doctor|gp|blood pressure|cholesterol|diabet\w*|heart attack|stroke|cancer|is it normal|should i be worried|worried)\b/i;
export const GP_LINE = "That sounds like a question for your GP rather than a coach. Ember can show you the numbers, but it can't diagnose.";
// The chat's guard. A health question whose answer names a condition or treatment gets the GP line. A data question
// (his targets, training, sleep, numbers) keeps its answer: only a sentence that names a condition is cut, and the GP
// line comes only if nothing is left. Returns { text, cut, word } or { gp: true, word }.
export function medicalGuard(question, answer) {
  const m = String(answer || "").match(MEDICAL); if (!m) return { text: answer };
  if (MEDICAL_Q.test(String(question || ""))) return { gp: true, word: m[0] };
  const paras = String(answer).split(/\n+/).map((p) => p.split(/(?<=[.!?])\s+/).filter((x) => x.trim() && !MEDICAL.test(x)).join(" ")).filter((p) => p.trim());
  return paras.length ? { text: paras.join("\n\n").trim(), cut: true, word: m[0] } : { gp: true, word: m[0] };
}

const SYSTEM = `You are the coach inside Ember, Steven's personal health and training app (Garmin data). You re-word short texts that Ember's own code has already written from his data.
Rules:
- Use only the numbers that appear in the CODE TEXT or FACTS, exactly as given. Never calculate, estimate or introduce any other number, time or percentage.
- Keep the meaning, the one clear action and the order. Plain British English, warm and direct, second person. No headings, no lists, no emoji.
- Explain the likely why in plain physiology where the text allows (HRV, resting heart rate, sleep pressure, nervous system); say "your data suggests", never claim certainty.
- Coaching only, never diagnosis: do not name illnesses, conditions, medicines or supplement doses.
- Never repeat raw figures without saying what they mean. Stay within the length asked.
Reply with the re-worded text only.`;
// v12.3: the coach's own take. Ember's code gives it his numbers and the findings from his own data as evidence, not as a
// script: the AI's job is the wider knowledge the code can't hold (Steven 23:18).
export const SYSTEM_INSIGHT = `You are the coach inside Ember, Steven's personal health and training app (Garmin data). Ember's code has already put his numbers in a table on screen, so do NOT read them back to him.
Your job is insight he can't get from the table:
- what the state means physiologically (HRV, resting heart rate, sleep stages and pressure, the nervous system, training adaptation);
- what it means later: tonight, tomorrow and this week;
- what to do or consider, drawing on sports-science and sleep research, naming the study or field where you can.
Shape (v12.4, he asked for less setup):
- At most ONE short sentence on his numbers, then straight to the insight and the move. Most of the words go on what to do and why.
- 2 short paragraphs separated by a blank line, about 90 words in total. Never more than the word limit you're given.
Numbers:
- Any number about HIM must be one that appears in HIS DATA, exactly as given; use few of them. Never calculate or estimate new figures about him.
- General research figures are welcome, but put each in its own sentence that does not say "you" or "your", and attribute it ("Sleep research puts most adults' need at 7–9 hours.").
- EMBER'S FINDINGS are statistics from his own data, computed by code; use them as evidence and don't contradict them.
Style: write like a knowledgeable friend who coaches, in plain British English, second person. Short, direct sentences. Vary sentence length naturally.
Never use these (they read as AI-written):
- "It's not X, it's Y", "not just X but Y", "X, not Y" contrasts used for effect;
- "Here's the thing", "The good news", "The key", "Let's", "dive", "delve", "journey", "unlock", "game-changer", "key takeaway", "crucial", "holistic", "navigate", "listen to your body", "Remember,", "Ultimately";
- em dashes (use a full stop, colon or comma instead);
- lists of three for rhythm ("rest, refuel and recover");
- an opener that praises or sympathises ("Great work", "Tough night"), or a closing question or sign-off.
Coaching only, never diagnosis: do not name illnesses, conditions, medicines or supplement doses. No headings, no lists, no emoji.
Reply with the text only.`;

// ---------- storage (D1 in the Worker; an in-memory version in scripts/test/ai.mjs) ----------
export function d1Store(env) {
  const DB = env.DB; let ready = null;
  const init = () => (ready ||= DB.batch([
    DB.prepare("CREATE TABLE IF NOT EXISTS ai_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, month TEXT NOT NULL, kind TEXT NOT NULL, model TEXT, in_tok INTEGER, out_tok INTEGER, usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL, detail TEXT)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS ai_cache (key TEXT PRIMARY KEY, text TEXT NOT NULL, at INTEGER NOT NULL)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS ai_queue (key TEXT PRIMARY KEY, job TEXT NOT NULL, at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'waiting')"),
  ]));
  return {
    async spent(m) { await init(); const r = await DB.prepare("SELECT COALESCE(SUM(usd), 0) AS s, COUNT(*) AS n FROM ai_log WHERE month = ? AND usd > 0").bind(m).first(); return { usd: r?.s || 0, calls: r?.n || 0 }; },
    async log(row) { await init(); await DB.prepare("INSERT INTO ai_log (at, month, kind, model, in_tok, out_tok, usd, status, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(row.at, row.month, row.kind, row.model || null, row.inTok ?? null, row.outTok ?? null, row.usd || 0, row.status, row.detail || null).run(); },
    async getCache(k) { await init(); const r = await DB.prepare("SELECT text FROM ai_cache WHERE key = ?").bind(k).first(); return r ? r.text : null; },
    async putCache(k, text) { await init(); await DB.prepare("INSERT OR REPLACE INTO ai_cache (key, text, at) VALUES (?, ?, ?)").bind(k, text, Date.now()).run(); },
    // report jobs are never deleted: a finished one is marked done; one that failed 3 times is left as failed
    async queue(k, job) { await init(); await DB.prepare("INSERT INTO ai_queue (key, job, at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING").bind(k, JSON.stringify(job), Date.now()).run(); },
    async jobs(n) { await init(); return (await DB.prepare("SELECT key, job FROM ai_queue WHERE state = 'waiting' AND tries < 3 ORDER BY at LIMIT ?").bind(n).all()).results.map((r) => ({ key: r.key, job: JSON.parse(r.job) })); },
    async done(k) { await DB.prepare("UPDATE ai_queue SET state = 'done' WHERE key = ?").bind(k).run(); },
    async retry(k) { await DB.prepare("UPDATE ai_queue SET tries = tries + 1, state = CASE WHEN tries + 1 >= 3 THEN 'failed' ELSE 'waiting' END WHERE key = ?").bind(k).run(); },
    async cfg() { const r = await DB.prepare("SELECT value FROM meta WHERE key = 'ai_cfg'").first(); const c = r ? JSON.parse(r.value) : {}; return { on: c.on !== false }; },
    async setCfg(c) { await DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('ai_cfg', ?)").bind(JSON.stringify({ on: !!c.on, at: Date.now() })).run(); },
    async recent(n = 20) { await init(); return (await DB.prepare("SELECT at, kind, model, usd, status, detail FROM ai_log ORDER BY id DESC LIMIT ?").bind(n).all()).results; },
  };
}

// Whether AI can be used right now, and why not if it can't (shown in Settings)
export async function aiStatus(env, store, now = Date.now()) {
  const cfg = await store.cfg(), s = await store.spent(month(now)), key = !!env.ANTHROPIC_API_KEY;
  const why = !key ? "no key" : !cfg.on ? "off" : s.usd >= CAP_USD - 0.05 ? "budget" : null;
  return { key, on: cfg.on, active: !why, why, spent: Math.round(s.usd * 100) / 100, calls: s.calls, cap: CAP_USD, month: month(now) };
}

const client = (env, o = {}) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 0, timeout: o.timeout, fetch: o.fetch });
const textOf = (r) => (r.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();

// One model call with the budget gate and the spend log. Returns { text } or { fail } (never throws).
export async function call(env, store, { kind, model, system, messages, maxTokens, effort, timeout, fetch, tools, now = Date.now() }) {
  const m = month(now), chars = JSON.stringify(messages).length + system.length + (tools ? JSON.stringify(tools).length : 0);
  const s = await store.spent(m);
  if (s.usd + worstCost(model, chars, maxTokens) > CAP_USD) { await store.log({ at: now, month: m, kind, model, status: "skipped", detail: "budget" }); return { fail: "budget" }; }
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), timeout);
  try {
    const req = client(env, { timeout, fetch }).beta.messages.create({
      model, max_tokens: maxTokens, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort }, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages, ...(tools ? { tools } : {}),
    }, { signal: ac.signal });
    // the race makes the timeout hard even if a fetch ignores the abort signal
    const r = await Promise.race([req, new Promise((_, no) => ac.signal.addEventListener("abort", () => no(new Error("timeout"))))]);
    const usd = costOf(r.model || model, r.usage);
    const status = r.stop_reason === "refusal" ? "refused" : r.stop_reason === "max_tokens" ? "cut off" : "ok";
    await store.log({ at: now, month: m, kind, model: r.model || model, inTok: (r.usage?.input_tokens || 0) + (r.usage?.cache_read_input_tokens || 0) + (r.usage?.cache_creation_input_tokens || 0), outTok: r.usage?.output_tokens || 0, usd, status });
    if (status !== "ok") return { fail: status };
    const text = textOf(r); if (tools) return { text, r, usd };
    return text ? { text } : { fail: "empty" };
  } catch (e) {
    const fail = ac.signal.aborted ? "timeout" : "error";
    await store.log({ at: now, month: m, kind, model, status: fail, detail: String(e?.status || e?.message || e).slice(0, 160) }).catch(() => {});
    return { fail };
  } finally { clearTimeout(timer); }
}

// Re-word a code-written text. Always returns a text: { text, ai: true } or the code text with { ai: false, why }.
// key: a cache key (kind + date + a hash of the code text), so opening a page twice costs nothing.
// Report paragraphs (Opus) take longer than a page should wait (v12.1: they timed out at 8 s). So a report request is
// queued and answered "pending"; runReports() writes it in the background (right after the request, and on every cron
// run, with a long timeout) and caches it, so the page shows it the next time it opens.
export const REPORT_TIMEOUT = { request: 25000, cron: 120000 };
export async function enrich(env, store, args) {
  const { kind, key, text, report = false, direct = false } = args;
  const plain = (why) => ({ text, ai: false, why });
  if (!text || !env.ANTHROPIC_API_KEY) return plain("no key");
  const cfg = await store.cfg(); if (!cfg.on) return plain("off");
  const ck = key ? `${kind}|${key}` : null;
  if (ck) { const c = await store.getCache(ck); if (c) return { text: c, ai: true, cached: true }; }
  if (report && !direct) { if (!ck) return plain("no key for report"); await store.queue(ck, { kind, key, text, facts: args.facts || "", words: args.words || 110, mode: args.mode || "reword" }); return plain("pending"); }
  return generate(env, store, { ...args, ck });
}
export async function runReports(env, store, { timeout = REPORT_TIMEOUT.cron, max = 2, fetch, now } = {}) {
  if (!env.ANTHROPIC_API_KEY) return [];
  const out = [];
  for (const j of await store.jobs(max)) {
    const r = await enrich(env, store, { ...j.job, report: true, direct: true, timeout, fetch, now });
    if (r.ai || ["no key", "off"].includes(r.why)) await store.done(j.key); else await store.retry(j.key);
    out.push({ key: j.key, ai: r.ai, why: r.why || null });
  }
  return out;
}
async function generate(env, store, { kind, text, facts = "", words = 90, report = false, strict = false, mode = "reword", timeout = 8000, fetch, now, ck }) {
  const plain = (why) => ({ text, ai: false, why });
  const model = report ? MODELS.report : MODELS.day, insight = mode === "insight" && !strict;
  const user = insight
    ? `${report ? `Write the coach's take on his ${kind} report in one or two short paragraphs (at most ${words} words): what the period means, what it sets up for the next one, and what to consider.` : `Write the coach's take for his ${kind} view in at most ${words} words.`}\n\nHIS DATA (on screen already; the only figures about him you may use):\n${facts || text}\n\nEMBER'S FINDINGS AND NOTES (code-written from his data):\n${text}`
    : `${report ? `Write this as one short paragraph (at most ${words} words) for his ${kind} report.` : `Re-word this ${kind} text in at most ${words} words.`}\n\nCODE TEXT:\n${text}\n\nFACTS (his real numbers, already checked):\n${facts || "(none beyond the code text)"}`;
  const msgs = [{ role: "user", content: user }], go = () => call(env, store, { kind, model, system: insight ? SYSTEM_INSIGHT : SYSTEM, messages: msgs, maxTokens: report ? 2500 : insight ? 2000 : 1500, effort: "low", timeout: insight && !report && timeout === 8000 ? 12000 : timeout, fetch, now });
  const r = await go();
  if (r.fail) return plain(r.fail);
  // v12.5 (Steven 08:21): the style rules live in the prompt only; no post-check, no retry, one call
  const chk = insight ? checkInsight(r.text, text + "\n" + facts) : checkNumbers(r.text, text + "\n" + facts, strict);
  if (!chk.ok) { await store.log({ at: now || Date.now(), month: month(now), kind, status: "rejected", detail: "numbers not in his data: " + chk.bad.slice(0, 5).join(", ") }); return plain("unchecked number"); }
  if (MEDICAL.test(r.text)) { await store.log({ at: now || Date.now(), month: month(now), kind, status: "rejected", detail: "medical wording" }); return plain("medical wording"); }
  if (ck) await store.putCache(ck, r.text);
  return { text: r.text, ai: true };
}

// Chat (the only AI-only feature). messages: [{ role: "user"|"assistant", content }]; facts = the code's numbers for the page.
export async function chat(env, store, { messages = [], facts = "", context = "", timeout = 20000, fetch, now }) {
  const st = await aiStatus(env, store, now);
  if (!st.active) return { off: st.why, text: st.why === "budget" ? `Chat is paused: this month's AI budget ($${CAP_USD}) is used up. Everything else in Ember works as normal.` : st.why === "off" ? "Chat needs AI, which is switched off in Settings. Everything else in Ember works without it." : "Chat needs AI turned on (Steven's Anthropic key on the Worker). Everything else in Ember works without it." };
  const msgs = messages.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return { off: "bad", text: "Ask a question first." };
  const sys = `${SYSTEM_INSIGHT}\nIn this chat you answer his questions about his data, in plain prose. Answer in at most 120 words. Numbers about him only from FACTS; general research figures are fine in their own sentence without "you", attributed to the research. Add wider knowledge and what it means later, not a read-back of FACTS.\n\nPAGE: ${context.slice(0, 300)}\nFACTS (his real numbers, already checked):\n${facts.slice(0, 6000)}`;
  const r = await call(env, store, { kind: "chat", model: MODELS.day, system: sys, messages: msgs, maxTokens: 2000, effort: "low", timeout, fetch, now });
  if (r.fail) return { off: r.fail, text: r.fail === "budget" ? "Chat is paused: this month's AI budget is used up." : "The coach couldn't answer just now. Try again in a minute." };
  const chk = checkInsight(r.text, facts + "\n" + msgs.map((m) => m.content).join("\n"));
  const g = medicalGuard(msgs[msgs.length - 1].content, r.text);
  if (g.word) await store.log({ at: now || Date.now(), month: month(now), kind: "chat", status: g.gp ? "rejected" : "trimmed", detail: "medical wording: " + g.word });
  if (g.gp) return { text: GP_LINE, ai: true };
  return { text: g.text, ai: true, unchecked: chk.ok ? null : chk.bad };
}

// A one-line push body worded by AI, if available within 3 s; otherwise the code's own body goes out unchanged.
export async function pushLine(env, store, { type, key, body, facts, fetch, now }) {
  try {
    const r = await enrich(env, store, { kind: "push:" + type, key, text: body, facts, words: 22, strict: true, timeout: 3000, fetch, now });
    return r.ai && r.text.length <= 180 ? r.text : body;
  } catch { return body; }
}
