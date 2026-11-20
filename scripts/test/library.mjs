// v13.5 tests: the pattern library growing over time (src/library.js). A D1 stand-in on node:sqlite (in memory); no real
// D1, no real AI: the monthly Opus proposal runs against a mocked fetch. Run: node scripts/test/library.mjs
import { DatabaseSync } from "node:sqlite";
import { sampleData, buildModel, DEFAULT_CONFIG, dayNum } from "../../public/model.js";
import { runPatterns } from "../../public/patterns.js";
import { libBehaviours, runCheck, guard } from "../../public/story.js";
import { cleanWhen, builtIn, labelFor, libId, whenKey, promotable, logChecks, promote, libList, validProposals, propose, libraryCron, LIB } from "../../src/library.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// a D1-shaped wrapper: prepare().bind().run()/first()/all()
const d1 = () => { const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE input (kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (kind, key)); CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)");
  const st = (sql, args = []) => ({ bind: (...a) => st(sql, a), run: async () => db.prepare(sql).run(...args), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }) });
  return { db, prepare: (sql) => st(sql) }; };
const memStore = () => { const rows = []; return { rows, async cfg() { return { on: true }; }, async spent() { const r = rows.filter((x) => x.usd > 0); return { usd: r.reduce((s, x) => s + x.usd, 0), calls: r.length }; }, async log(r) { rows.push(r); } }; };
const res = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json", "request-id": "r" } });
const msg = (content) => ({ id: "m", type: "message", role: "assistant", model: "claude-opus-5-5", content, stop_reason: "tool_use", usage: { input_tokens: 4000, output_tokens: 400 } });
const at = (date, hh = 12) => Date.parse(`${date}T${String(hh).padStart(2, "0")}:00:00Z`); // November: London = UTC

// ---------- specs, labels, ids ----------
ok(JSON.stringify(cleanWhen({ activity: "Padel", startAfter: "19:00", bogus: 1 })) === '{"activity":"padel","startAfter":"19:00"}' && cleanWhen({ activity: "golf" }) === null && cleanWhen({ startAfter: "25:00" }) === null && cleanWhen({}) === null, "cleanWhen: known keys and sane values only");
ok(builtIn({ activity: "padel" }) && builtIn({ rest: true }) && !builtIn({ activity: "padel", startAfter: "19:00" }), "a single activity or rest days is already a built-in behaviour");
ok(labelFor({ activity: "padel", startAfter: "19:00" }) === "Padel starting after 19:00" && labelFor({ minStrain: 14, without: "padel" }) === "Days strain 14+, (no padel that day)".replace("Days strain", "Days strain") && /^Running starting before 09:00, with 10\+ min in zones 4–5$/.test(labelFor({ activity: "run", startBefore: "09:00", minZone45: 10 })), "labels written by code from the spec");
ok(libId({ startAfter: "19:00", activity: "padel" }) === libId({ activity: "padel", startAfter: "19:00" }) && whenKey({ b: 1, a: 2 }) === '{"a":2,"b":1}', "ids don't depend on key order");

// ---------- promotion rule (pure) ----------
const W = { activity: "padel", startAfter: "19:00" }, row = (date, verdict = "finding", w = W) => ({ date, wkey: whenKey(w), spec: JSON.stringify(w), verdict });
ok(promotable([row("2026-11-01"), row("2026-11-01")]).length === 0, "a finding on one day only (even twice) → not promoted");
ok(promotable([row("2026-11-01"), row("2026-11-09")]).length === 1, "a finding on two separate days → promoted");
ok(promotable([row("2026-11-01"), row("2026-11-09", "not clear")]).length === 0, "'not clear' doesn't count");
ok(promotable([row("2026-11-01", "finding", { activity: "padel" }), row("2026-11-09", "finding", { activity: "padel" })]).length === 0, "a built-in behaviour is never promoted again");
ok(promotable([row("2026-11-01"), row("2026-11-09")], [{ id: libId(W) }]).length === 0, "already in the library → not added twice");

// ---------- log → promote → the library, on the D1 stand-in ----------
{ const DB = d1(), env = { DB }, chk = (verdict) => ({ when: W, outcome: "readiness", daysWith: 12, daysWithout: 160, difference: -8.2, q: 0.04, verdict });
  ok(await logChecks(env, "evening", "2026-11-03", [chk("finding: you may say 'on your data'")], at("2026-11-03")) === 1, "a live check is logged (check_log)");
  await logChecks(env, "chat", "2026-11-05", [chk("not clear: you may only say 'worth testing'"), { when: { activity: "golf" }, verdict: "finding" }], at("2026-11-05"));
  ok((await promote(env, at("2026-11-06"))) === 0, "one finding day so far → nothing promoted");
  await logChecks(env, "morning", "2026-11-12", [chk("finding: you may say 'on your data'")], at("2026-11-12"));
  ok((await promote(env, at("2026-11-13"))) === 1, "a second finding day → promoted");
  const L = await libList(env); ok(L.length === 1 && L[0].status === "promoted" && L[0].source === "coach" && L[0].label === "Padel starting after 19:00" && /2 separate days/.test(L[0].why), "stored as configuration (input row 'libcheck'), with its label and why");
  ok((await promote(env, at("2026-11-14"))) === 0, "promoting again adds nothing");
  ok(DB.db.prepare("SELECT COUNT(*) AS n FROM check_log WHERE spec LIKE '%golf%'").get().n === 0, "a malformed spec isn't logged");

  // ---------- the library runs it like a built-in behaviour ----------
  const M = buildModel(sampleData(dayNum(new Date("2026-11-19T12:00:00Z"))), DEFAULT_CONFIG, { rpe: {}, checkin: {} });
  const rows = Object.fromEntries(L.map(({ id, ...v }) => [id, v])), plain = runPatterns(M.days, {}), grown = runPatterns(M.days, {}, { extra: libBehaviours(rows) });
  ok(grown.behaviours === plain.behaviours + 1 && grown.extra[0] === "x:" + L[0].id && grown.labels.includes("Padel starting after 19:00") && grown.tests > plain.tests, "runPatterns tests the grown check like the rest (more tests in the guard)");
  ok(libBehaviours({ a: { when: W, status: "retired", label: "x" } }).length === 0, "a retired check is no longer tested");
  const wo = libBehaviours({ b: { when: { minStrain: 1, without: "padel" }, status: "trial", label: "y" } })[0], padelDay = M.days.find((q) => (q.acts || []).some((a) => a.cat === "padel"));
  ok(wo.f(padelDay) === null, "'without padel': padel days count on neither side");

  // ---------- the monthly Opus proposal ----------
  const proposal = { checks: [{ when: { activity: "run", startBefore: "09:00" }, why: "Morning runs might set up the night differently." }, { when: { activity: "padel" }, why: "built-in" }, { when: { activity: "golf" }, why: "bad" }, { when: W, why: "dup" }, { when: { minZone45: 20 }, why: "Long hard efforts." }] };
  ok(validProposals(proposal, L).length === 2, "proposals: unknown activities, built-ins and duplicates are dropped");
  const f = async (url, init) => { f.calls.push(JSON.parse(init.body)); return res(msg([{ type: "tool_use", id: "t", name: "propose_checks", input: proposal }])); }; f.calls = [];
  const s = memStore(), P = await propose({ DB, ANTHROPIC_API_KEY: "sk-test-placeholder" }, s, { PAT: grown, fetch: f, now: at("2026-12-01", 10) });
  const L2 = await libList(env), trials = L2.filter((x) => x.status === "trial");
  ok(P.proposed === 2 && trials.length === 2 && trials.every((x) => x.source === "opus" && x.added === "2026-12-01") && f.calls[0].model === "claude-opus-5-5" && s.rows[0].kind === "library-propose", "Opus proposes; valid ones join on trial (one Opus call, logged as library-propose)");
  ok(/fluke guard/.test(f.calls[0].system[0].text) && /Padel starting after 19:00 \[promoted\]/.test(f.calls[0].messages[0].content) && /CHECKS THE COACH RAN LAST MONTH/.test(f.calls[0].messages[0].content), "it sees the library, what passes and last month's checks");
  const P3 = await propose({ DB, ANTHROPIC_API_KEY: "sk-test-placeholder" }, memStore(), { PAT: grown, fetch: f, now: at("2027-03-02", 10) });
  ok(P3.retired === 2 && (await libList(env)).filter((x) => x.status === "retired").length === 2 && (await libList(env)).find((x) => x.status === "promoted"), "trials that haven't passed in 90 days are retired (kept, marked); promoted checks stay");
  const off = await propose({ DB }, memStore(), { PAT: grown, fetch: f, now: at("2027-04-01", 10) }); ok(off.proposed === 0 && off.why === "no key", "AI off → no proposal; everything else unchanged");

  // ---------- the cron ----------
  const DB2 = d1(), e2 = { DB: DB2, ANTHROPIC_API_KEY: "sk-test-placeholder" }; let built = 0; const mf = async () => { built++; return { M, PAT: plain }; };
  const c1 = await libraryCron(e2, memStore(), { now: at("2026-12-01", 3), modelFor: mf, fetch: f });
  const c2 = await libraryCron(e2, memStore(), { now: at("2026-12-01", 10), modelFor: mf, fetch: f });
  const c3 = await libraryCron(e2, memStore(), { now: at("2026-12-01", 11), modelFor: mf, fetch: f });
  ok(!("promoted" in c1) && !("propose" in c1) && "promoted" in c2 && c2.propose?.proposed >= 1 && !("promoted" in c3) && !("propose" in c3) && built === 1, "cron: promotion once a day after 04:00, the proposal once a month on the 1st from 09:30");
  const c4 = await libraryCron(e2, memStore(), { now: at("2026-12-02", 10), modelFor: mf, fetch: f }); ok("promoted" in c4 && !("propose" in c4) && built === 1, "cron: the 2nd → promotion only, no model build, no AI"); }

console.log(fails ? `\n${fails} FAILED` : "\nall library checks passed"); process.exit(fails ? 1 : 0);
