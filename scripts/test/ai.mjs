// AI layer tests (v12.0) with a mocked Anthropic API: no real calls, no key, nothing sent anywhere.
// Run: node scripts/test/ai.mjs
import { enrich, chat, pushLine, aiStatus, checkNumbers, costOf, worstCost, CAP_USD, MODELS, MEDICAL } from "../../src/ai.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

const memStore = (spent = 0, on = true) => { const rows = [], cache = {}; let cfg = { on };
  if (spent) rows.push({ month: new Date().toISOString().slice(0, 7), usd: spent, status: "ok" });
  return { rows, cache, async spent(m) { const r = rows.filter((x) => x.month === m && x.usd > 0); return { usd: r.reduce((s, x) => s + x.usd, 0), calls: r.length }; },
    async log(r) { rows.push(r); }, async getCache(k) { return cache[k] || null; }, async putCache(k, t) { cache[k] = t; }, async cfg() { return cfg; }, async setCfg(c) { cfg = { on: !!c.on }; }, async recent() { return rows; } }; };
const reply = (text, extra = {}) => ({ id: "msg_1", type: "message", role: "assistant", model: extra.model || "claude-sonnet-5-5", content: [{ type: "text", text }], stop_reason: extra.stop || "end_turn", usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } });
const mock = (fn) => { const f = async (url, init) => { f.calls.push({ url: String(url), init, body: JSON.parse(init.body), headers: init.headers }); return fn(f.calls.length); }; f.calls = []; return f; };
const res = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "request-id": "req_x" } });
const env = { ANTHROPIC_API_KEY: "sk-test-placeholder" }; // a placeholder: the mock answers, nothing leaves this process
const code = "Readiness is 43% today (moderate; 30-day avg 61%). HRV 39 ms (avg 57), resting HR 59 bpm (avg 51). Be in bed by 23:10.";

// no key / off switch / budget: the code text comes back and the API is never called
{ const f = mock(() => res(reply("x"))); const r = await enrich({}, memStore(), { kind: "outlook", key: "a", text: code, fetch: f });
  ok(!r.ai && r.text === code && r.why === "no key" && !f.calls.length, "no key → code text, no call"); }
{ const f = mock(() => res(reply("x"))); const r = await enrich(env, memStore(0, false), { kind: "outlook", key: "a", text: code, fetch: f });
  ok(!r.ai && r.text === code && r.why === "off" && !f.calls.length, "off switch → code text, no call"); }
{ const f = mock(() => res(reply("x"))), s = memStore(CAP_USD - 0.001); const r = await enrich(env, s, { kind: "outlook", key: "a", text: code, fetch: f });
  ok(!r.ai && r.why === "budget" && !f.calls.length && s.rows.some((x) => x.status === "skipped"), "over the $20 cap → code text, no call, logged as skipped"); }

// a good re-wording: only his numbers → used, cost logged, cached
{ const good = "Your recovery is 43% today against a 30-day average of 61%: HRV is 39 ms (usually 57) and resting HR 59 bpm (usually 51), so your body is still catching up. Be in bed by 23:10.";
  const f = mock(() => res(reply(good))), s = memStore(); const r = await enrich(env, s, { kind: "outlook", key: "2026-11-19|h", text: code, facts: "", fetch: f });
  ok(r.ai && r.text === good, "AI text with only his numbers is used");
  const b = f.calls[0].body; ok(b.model === MODELS.day && b.max_tokens === 1500 && b.fallbacks === "default" && b.output_config.effort === "low", "Sonnet 5.5, 1500 max tokens, low effort, server-side fallback");
  ok(/server-side-fallback-2026-07-01/.test(new Headers(f.calls[0].headers).get("anthropic-beta") || "") && /\/v1\/messages/.test(f.calls[0].url), "beta header + /v1/messages");
  const logged = s.rows.find((x) => x.status === "ok"); ok(logged && Math.abs(logged.usd - (1000 * 2 + 200 * 10) / 1e6) < 1e-9, "spend logged at Sonnet 5.5 prices ($0.004)");
  const r2 = await enrich(env, s, { kind: "outlook", key: "2026-11-19|h", text: code, fetch: f }); ok(r2.ai && r2.cached && f.calls.length === 1, "second open of the same text: cached, no new call"); }

// invented numbers, medical wording, refusal, server error, timeout → code text
{ const f = mock(() => res(reply("Readiness 43%, but you need 8 hours and 20 minutes tonight."))), s = memStore(); const r = await enrich(env, s, { kind: "outlook", key: "b", text: code, fetch: f });
  ok(!r.ai && r.text === code && r.why === "unchecked number" && s.rows.some((x) => x.status === "rejected" && /8/.test(x.detail)), "a number not in his data → code text, logged as rejected"); }
{ const f = mock(() => res(reply("HRV 39 ms suggests an infection; consider medication."))); const r = await enrich(env, memStore(), { kind: "outlook", key: "c", text: code, fetch: f });
  ok(!r.ai && r.why === "medical wording", "diagnosis-style wording → code text"); }
{ const f = mock(() => res(reply("", { stop: "refusal" }))); const r = await enrich(env, memStore(), { kind: "outlook", key: "d", text: code, fetch: f }); ok(!r.ai && r.why === "refused", "refusal → code text"); }
{ const f = mock(() => res({ type: "error", error: { type: "api_error", message: "boom" } }, 500)); const r = await enrich(env, memStore(), { kind: "outlook", key: "e", text: code, fetch: f }); ok(!r.ai && r.why === "error" && r.text === code, "API 500 → code text"); }
{ const f = mock(() => new Promise(() => {})); const t0 = Date.now(); const r = await enrich(env, memStore(), { kind: "outlook", key: "f", text: code, timeout: 300, fetch: f });
  ok(!r.ai && r.why === "timeout" && Date.now() - t0 < 2000, "API hangs → code text after the timeout"); }

// reports use Opus 5.5; push lines are strict (no new figures at all) and fall back to the code body
{ const f = mock(() => res(reply("A steady week: HRV averaged 57 ms.", { model: "claude-opus-5-5" }))); const s = memStore();
  const r = await enrich(env, s, { kind: "weekly", key: "w", text: "HRV averaged 57 ms.", report: true, fetch: f });
  ok(r.ai && f.calls[0].body.model === MODELS.report && f.calls[0].body.output_config.effort === "medium", "report paragraph → Opus 5.5, medium effort");
  ok(Math.abs(s.rows[0].usd - (1000 * 4 + 200 * 20) / 1e6) < 1e-9, "Opus spend priced at $4 / $20"); }
{ const body = "Suggested bedtime: about 1 h 30 min to go. A good time to start winding down.";
  const f1 = mock(() => res(reply("About 1 h 30 min to bed: recovery was low, so ease off now."))); ok(await pushLine(env, memStore(), { type: "bedtime", key: "k1", body, facts: "Recovery low.", fetch: f1 }) !== body, "push line: AI wording with the body's own figures is used");
  const f2 = mock(() => res(reply("About 90 minutes to go: your 30-day HRV is down."))); ok(await pushLine(env, memStore(), { type: "bedtime", key: "k2", body, facts: "Recovery low.", fetch: f2 }) === body, "push line: a new figure (even a 30-day window) → the code body goes out");
  ok(await pushLine({}, memStore(), { type: "bedtime", key: "k3", body }) === body, "push line without a key → the code body"); }

// chat: the only AI-only part
{ const r = await chat({}, memStore(), { messages: [{ role: "user", content: "Why is my HRV low?" }] }); ok(r.off === "no key" && /needs AI turned on/.test(r.text), "chat without a key says plainly that it needs AI");
  const r2 = await chat(env, memStore(0, false), { messages: [{ role: "user", content: "hi" }] }); ok(r2.off === "off" && /switched off/.test(r2.text), "chat with AI switched off says so");
  const f = mock(() => res(reply("Your HRV is 39 ms against 57 usually: hard days and short nights both pull it down.")));
  const r3 = await chat(env, memStore(), { messages: [{ role: "user", content: "Why is my HRV low?" }], facts: "HRV 39 ms, 30-day avg 57 ms", fetch: f }); ok(r3.ai && !r3.unchecked, "chat with a key answers from his facts"); }

// status, pricing, the number check
{ const st = await aiStatus({}, memStore()); ok(!st.active && st.why === "no key" && st.cap === 20, "status: dormant without a key, $20 cap");
  ok(checkNumbers("12,000 steps, bed 23:10, 7-day", "12000 steps; 23:10").ok && !checkNumbers("bed 23:20", "23:10").ok, "number check: formatting-insensitive, times exact");
  ok(Math.abs(costOf("claude-unknown", { input_tokens: 1e6 }) - 5) < 1e-9, "unknown (fallback) model priced at the dearest rate");
  ok(worstCost(MODELS.day, 3500, 1500) > 0.0169 && worstCost(MODELS.day, 3500, 1500) < 0.0171, "worst case of a day call ≈ $0.017");
  ok(MEDICAL.test("possible infection") && !MEDICAL.test("your nervous system is recovering"), "medical filter"); }

console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
