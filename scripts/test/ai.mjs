// AI layer tests (v12.0) with a mocked Anthropic API: no real calls, no key, nothing sent anywhere.
// Run: node scripts/test/ai.mjs
import { tropesIn, enrich, runReports, nums, chat, pushLine, aiStatus, checkNumbers, checkInsight, sentences, costOf, worstCost, CAP_USD, MODELS, MEDICAL } from "../../src/ai.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

const memStore = (spent = 0, on = true) => { const rows = [], cache = {}; let cfg = { on };
  if (spent) rows.push({ month: new Date().toISOString().slice(0, 7), usd: spent, status: "ok" });
  return { rows, cache, async spent(m) { const r = rows.filter((x) => x.month === m && x.usd > 0); return { usd: r.reduce((s, x) => s + x.usd, 0), calls: r.length }; },
    async log(r) { rows.push(r); }, async getCache(k) { return cache[k] || null; }, async putCache(k, t) { cache[k] = t; }, async cfg() { return cfg; }, async setCfg(c) { cfg = { on: !!c.on }; }, async recent() { return rows; },
    q: {}, async queue(k, job) { this.q[k] ||= { job, tries: 0, state: "waiting" }; }, async jobs(n) { return Object.entries(this.q).filter(([, v]) => v.state === "waiting" && v.tries < 3).slice(0, n).map(([key, v]) => ({ key, job: v.job })); },
    async done(k) { this.q[k].state = "done"; }, async retry(k) { const j = this.q[k]; j.tries++; if (j.tries >= 3) j.state = "failed"; } }; };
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
  ok(!r.ai && r.why === "pending" && r.text === "HRV averaged 57 ms." && !f.calls.length, "v12.1: a report paragraph is queued, not written while the page waits");
  const done = await runReports(env, s, { timeout: 120000, fetch: f });
  ok(done.length === 1 && done[0].ai && f.calls[0].body.model === MODELS.report && f.calls[0].body.output_config.effort === "low", "the background run writes it with Opus 5.5 and a long timeout");
  const again = await enrich(env, s, { kind: "weekly", key: "w", text: "HRV averaged 57 ms.", report: true, fetch: f });
  ok(again.ai && again.cached && again.text === "A steady week: HRV averaged 57 ms." && f.calls.length === 1, "the next open shows the cached paragraph, no new call");
  ok(Math.abs(s.rows[0].usd - (1000 * 4 + 200 * 20) / 1e6) < 1e-9, "Opus spend priced at $4 / $20");
  const s2 = memStore(), slow = mock(() => new Promise(() => {}));
  await enrich(env, s2, { kind: "monthly", key: "m", text: "HRV 59 ms.", report: true, fetch: slow });
  const r2 = await runReports(env, s2, { timeout: 200, fetch: slow }); ok(!r2[0].ai && s2.q["monthly|m"].tries === 1 && s2.q["monthly|m"].state === "waiting", "a report that times out stays queued for the next cron run");
  await runReports(env, s2, { timeout: 100, fetch: slow }); await runReports(env, s2, { timeout: 100, fetch: slow }); ok(s2.q["monthly|m"].state === "failed", "after 3 tries it's marked failed (kept, not deleted)"); }
{ const body = "Suggested bedtime: about 1 h 30 min to go. A good time to start winding down.";
  const f1 = mock(() => res(reply("About 1 h 30 min to bed: recovery was low, so ease off now."))); ok(await pushLine(env, memStore(), { type: "bedtime", key: "k1", body, facts: "Recovery low.", fetch: f1 }) !== body, "push line: AI wording with the body's own figures is used");
  const f2 = mock(() => res(reply("About 90 minutes to go: your 30-day HRV is down."))); ok(await pushLine(env, memStore(), { type: "bedtime", key: "k2", body, facts: "Recovery low.", fetch: f2 }) === body, "push line: a new figure (even a 30-day window) → the code body goes out");
  ok(await pushLine({}, memStore(), { type: "bedtime", key: "k3", body }) === body, "push line without a key → the code body"); }

// chat: the only AI-only part
{ const r = await chat({}, memStore(), { messages: [{ role: "user", content: "Why is my HRV low?" }] }); ok(r.off === "no key" && /needs AI turned on/.test(r.text), "chat without a key says plainly that it needs AI");
  const r2 = await chat(env, memStore(0, false), { messages: [{ role: "user", content: "hi" }] }); ok(r2.off === "off" && /switched off/.test(r2.text), "chat with AI switched off says so");
  const f = mock(() => res(reply("Your HRV is 39 ms against 57 usually: hard days and short nights both pull it down.")));
  const r3 = await chat(env, memStore(), { messages: [{ role: "user", content: "Why is my HRV low?" }], facts: "HRV 39 ms, 30-day avg 57 ms", fetch: f }); ok(r3.ai && !r3.unchecked, "chat with a key answers from his facts"); }

// v12.1: the number check never sees NaN; valid wording passes, invented numbers still fail
{ ok(nums("HRV 47, resting HR 59 (avg 51), 12,000 steps, 5.2–7.2, bed 23:00.").join() === "47,59,51,12000,5.2,7.2,23:00", "extractor: trailing commas, ranges, thousands and times");
  ok(!nums("a, b 1,5 and 47, 3.").some((x) => Number.isNaN(+x.replace(":", ""))), "extractor: never NaN");
  const codeTxt = "Readiness is 43% today (moderate; 30-day avg 61%). HRV 39 ms (avg 57), resting HR 59 bpm (avg 51). Today's strain target is Maintain, 7.5–13.0. Be in bed by 23:00.";
  ok(checkNumbers("Readiness 43%, below your usual 61. HRV 39, resting HR 59, so aim for 7.5–13 strain and bed by 23:00.", codeTxt).ok, "a valid re-wording with commas, ranges, 13 vs 13.0 and a time passes");
  const bad = checkNumbers("HRV 39, resting HR 59; aim for 8 hours and bed by 22:45.", codeTxt); ok(!bad.ok && bad.bad.join() === "8,22:45" && !bad.bad.includes("NaN"), "invented 8 hours and 22:45 are rejected by name"); }

// v12.3 (Steven 23:18): insight, not restatement. His numbers stay guarded; attributed research figures may pass.
{ const his = "Readiness: 43% (30-day avg 61%)\nHRV: 39 ms (30-day avg 57 ms)\nSleep last night: 6h 12m (need 7h 40m)\nBe in bed by 23:10.";
  ok(checkInsight("Sleep research puts most adults' need at 7–9 hours. Your 6h 12m last night is why today feels heavier.", his).ok, "research figure in its own attributed sentence (7–9 h) + his own 6h 12m → passes");
  ok(checkInsight("Studies of HRV-guided training found that HRV usually rebounds within 24–48 hours of easier load.", his).ok, "\"HRV dips 24–48 h\" attributed to studies → passes");
  ok(checkInsight("A 2019 meta-analysis found evening exercise ending 1 hour before bed doesn't harm sleep.", his).ok, "a dated, attributed study (2019, 1 hour) → passes");
  const a = checkInsight("Your HRV of 34 ms says you're still recovering.", his); ok(!a.ok && a.bad.includes("34"), "a figure presented as HIS that isn't in his data (HRV 34) → rejected");
  const b = checkInsight("Research shows you need 8 hours tonight.", his); ok(!b.ok && b.bad.includes("8"), "a research figure applied to him (\"you need 8 hours\") → rejected: general figures must stay general");
  const c = checkInsight("Tonight aim for 8 hours.", his); ok(!c.ok, "an unattributed new figure → rejected");
  const d = checkInsight("Most adults need 7.5 hours. Your readiness of 43% is below your 61% normal.", his); ok(d.ok && d.general.length === 1, "decimals don't split sentences; one general sentence found");
  ok(sentences("HRV 5.2 ms. Next one!\nThird").length === 3, "sentence splitter keeps decimals");
  // the coach's take: wider knowledge prompt, his data as the only personal figures, research allowed, his numbers checked
  const take = "Your body is still catching up: HRV under its usual range means the rest-and-repair side isn't back in charge yet.\n\nSleep research puts most adults' need at 7–9 hours, and a short night lowers the ceiling for the next day. Tonight matters more than today's session: be in bed by 23:10.";
  const f = mock(() => res(reply(take))), s = memStore(); const r = await enrich(env, s, { kind: "page-morning", key: "v3|x", text: "Your body hasn't absorbed the last day or two yet.\nTonight: sleep need…", facts: his, mode: "insight", words: 170, fetch: f });
  ok(r.ai && r.text === take, "insight mode: a take with a research figure and only his numbers is used");
  const sys = f.calls[0].body.system[0].text, user = f.calls[0].body.messages[0].content;
  ok(/do NOT read them back/.test(sys) && /what it means later/.test(sys) && /General research figures are welcome/.test(sys) && /HIS DATA/.test(user) && /EMBER'S FINDINGS/.test(user) && f.calls[0].body.max_tokens === 2000, "insight prompt: no read-back, wider knowledge, what it means later; his data and Ember's findings as evidence");
  const f2 = mock(() => res(reply("Your HRV of 31 ms is low. Studies say 7–9 hours."))); const r2 = await enrich(env, memStore(), { kind: "page-morning", key: "v3|y", text: "x", facts: his, mode: "insight", fetch: f2 });
  ok(!r2.ai && r2.why === "unchecked number", "insight mode: an invented personal figure (HRV 31) → code text");
  const f3 = mock(() => res(reply("Studies say 7–9 hours."))); ok((await pushLine(env, memStore(), { type: "bedtime", key: "k9", body: "Bed soon.", facts: "", fetch: f3 })) === "Bed soon.", "push lines stay strict: no research figures in a notification");
  const f4 = mock(() => res(reply("Your HRV is 39 ms against 57 usually. Studies of HRV-guided training suggest 24–48 hours of easier load."))); const r4 = await chat(env, memStore(), { messages: [{ role: "user", content: "Why is my HRV low?" }], facts: his, fetch: f4 });
  ok(r4.ai && !r4.unchecked, "chat: attributed research figures aren't flagged; his numbers check"); }

// v12.4 (Steven 23:50): less setup, no AI tropes. The prompt bans them; a post-check retries once, then falls back.
{ const his = "Readiness: 43% (30-day avg 61%)\nBe in bed by 23:10.";
  const tropey = "It's not about last night's numbers, it's about the trend. Here's the thing: sleep debt adds up — so bed by 23:10.";
  const clean = "Last night left you short. Sleep research puts most adults' need at 7–9 hours, and a regular bedtime repays debt faster than a lie-in.\n\nBe in bed by 23:10.";
  ok(tropesIn(tropey).length === 3 && !tropesIn(clean).length, "trope check: catches \"it's not X, it's Y\", \"here's the thing\", em dash; passes plain text");
  ok(tropesIn("How did that feel?").includes("closing question") && tropesIn("Let’s dive into last night.").length && tropesIn("This isn’t a failure, it is data.").length, "trope check: closing question, curly apostrophes");
  const f = mock((n) => res(reply(n === 1 ? tropey : clean))), s = memStore();
  const r = await enrich(env, s, { kind: "page-bedtime", key: "v4|a", text: "x", facts: his, mode: "insight", fetch: f });
  ok(r.ai && r.text === clean && f.calls.length === 2 && /Rewrite that without/.test(f.calls[1].body.messages[2].content) && s.rows.some((x) => x.status === "retried"), "a tropey take is retried once with the problems named; the clean retry is used");
  const f2 = mock(() => res(reply(tropey))), s2 = memStore(); const r2 = await enrich(env, s2, { kind: "page-bedtime", key: "v4|b", text: "Ember's own text.", facts: his, mode: "insight", fetch: f2 });
  ok(!r2.ai && r2.why === "style" && r2.text === "Ember's own text." && f2.calls.length === 2, "still tropey after the retry → Ember's own text (2 calls at most)");
  const sys = f.calls[0].body.system[0].text; ok(/At most ONE short sentence on his numbers/.test(sys) && /em dashes/.test(sys) && /It's not X, it's Y/.test(sys) && /about 90 words/.test(sys), "prompt: one line of setup at most, ~90 words, the banned patterns listed");
  const f3 = mock(() => new Promise(() => {})); const t0 = Date.now(); const r3 = await enrich(env, memStore(), { kind: "page-x", key: "v4|c", text: "plain", facts: his, mode: "insight", timeout: 300, fetch: f3 }); ok(!r3.ai && r3.text === "plain" && Date.now() - t0 < 2000, "the wait is bounded: a hang falls back to Ember's text"); }

// status, pricing, the number check
{ const st = await aiStatus({}, memStore()); ok(!st.active && st.why === "no key" && st.cap === 20, "status: dormant without a key, $20 cap");
  ok(checkNumbers("12,000 steps, bed 23:10, 7-day", "12000 steps; 23:10").ok && !checkNumbers("bed 23:20", "23:10").ok, "number check: formatting-insensitive, times exact");
  ok(Math.abs(costOf("claude-unknown", { input_tokens: 1e6 }) - 5) < 1e-9, "unknown (fallback) model priced at the dearest rate");
  ok(worstCost(MODELS.day, 3500, 1500) > 0.0169 && worstCost(MODELS.day, 3500, 1500) < 0.0171, "worst case of a day call ≈ $0.017");
  ok(MEDICAL.test("possible infection") && !MEDICAL.test("your nervous system is recovering"), "medical filter"); }

console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
