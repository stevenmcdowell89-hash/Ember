// Web Push from the Worker (v3 round 1, v10.0). No AI anywhere in here: Ember's own code decides when a push is due,
// writes its words and picks the page it opens. A later AI round may only add a teaser line through a fail-soft hook,
// and the code-written message below always goes out unchanged if that hook times out, has no budget or is switched off.
//
import { plannerB, modePeriods, modeOn } from "../public/model.js";
import { d1Store, pushLine } from "./ai.js";
import { morningTake, surfaceTake, modelFor } from "./coach.js";
import { nudge as nudgeCheck, NUDGE } from "../public/story.js";
// Secrets (wrangler secret put, never in the repo): VAPID_PUBLIC (base64url raw P-256 point), VAPID_PRIVATE (base64url d).
// Tables: push_sub (from 0001, one row per phone; never deleted, `off`/`gone` live in its JSON) and push_log (0003).

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const enc = new TextEncoder();
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) { const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await crypto.subtle.sign("HMAC", k, data)); }

// RFC 8291 (aes128gcm) payload encryption for one subscription
export async function encryptPayload(sub, text) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, cat(enc.encode("WebPush: info\0"), ua, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm.slice(0, 32));
  const cek = (await hmac(prk, cat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(enc.encode(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

// VAPID (RFC 8292) JWT, ES256
export async function vapidAuth(env, endpoint) {
  const pub = unb64u(env.VAPID_PUBLIC);
  const jwk = { kty: "EC", crv: "P-256", d: env.VAPID_PRIVATE, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true };
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const h = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const p = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "https://ember.steven-mcdowell-89.workers.dev" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(h + "." + p));
  return `vapid t=${h}.${p}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`;
}

export async function sendOne(env, sub, msg, ttl) {
  const body = await encryptPayload(sub, JSON.stringify(msg));
  const r = await fetch(sub.endpoint, { method: "POST", body, headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(Math.max(60, Math.round(ttl))), urgency: "high", topic: msg.type, authorization: await vapidAuth(env, sub.endpoint) } });
  return { code: r.status, ok: r.status >= 200 && r.status < 300, detail: r.ok ? "" : (await r.text().catch(() => "")).slice(0, 200) };
}

// ---------- settings ----------
// One set of settings for all of his phones (stored in meta 'push_cfg'). Monthly and nudge have no content yet: they
// were listed so the switches existed; both are built now (monthly v12.0, nudge v13.3, which stays off by default).
export const TYPES = {
  morning: { name: "Morning: recovery ready", ready: true, def: true },
  workout: { name: "After a workout", ready: true, def: true },
  bedtime: { name: "Bedtime reminder", ready: true, def: true },
  // v18.0 (v6.0, Steven 22 Nov, option B for the weekly): the single Sunday review split in two. "sunday" keeps its key (and
  // his switch) as the Training week on Sunday morning; "sundayEve" is the Lifestyle week on Sunday evening.
  sunday: { name: "Sunday morning: Training week", ready: true, def: true },
  sundayEve: { name: "Sunday evening: Lifestyle week", ready: true, def: true },
  monthly: { name: "Monthly report", ready: true, def: true },
  nudge: { name: "Live strain nudge", ready: true, def: false }, // v13.3: unlocked, off until he turns it on
  weighin: { name: "Weigh-in reminder", ready: true, def: true }, // v17.1 (Steven 20 Nov 20:22): after x days without a weigh-in
};
export const CFG_V = 2; // v2 (v12.0): monthly became ready, so a "false" saved before v12.0 (when it was locked off) is not his choice
export const DEFAULT_PUSH_CFG = { on: Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.def])), lead: 90, quiet: { from: "23:00", to: "07:00" }, weigh: { days: 7, at: "08:00" } };
export const LEADS = [60, 90, 120];
// v17.1 weigh-in reminder: x (days without a weigh-in) and the time it shows are his to set in Settings → Notifications
export const WEIGH_DAYS = [3, 5, 7, 10, 14, 21, 30], WEIGH_HOURS = 4;
const hhmm = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function cleanCfg(c = {}) {
  const d = DEFAULT_PUSH_CFG, on = {};
  for (const k in TYPES) on[k] = TYPES[k].ready ? (typeof c.on?.[k] === "boolean" && !(k === "monthly" && (c.v || 1) < 2) ? c.on[k] : d.on[k]) : false;
  return { v: CFG_V, on, lead: LEADS.includes(+c.lead) ? +c.lead : d.lead, quiet: { from: hhmm(c.quiet?.from) ? c.quiet.from : d.quiet.from, to: hhmm(c.quiet?.to) ? c.quiet.to : d.quiet.to },
    weigh: { days: WEIGH_DAYS.includes(+c.weigh?.days) ? +c.weigh.days : d.weigh.days, at: hhmm(c.weigh?.at) ? c.weigh.at : d.weigh.at } };
}

// ---------- London clock ----------
const TZ = "Europe/London";
export function london(ts) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`, min = +p.hour * 60 + +p.minute;
  return { date, min, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), wall: Date.parse(date + "T00:00:00Z") + min * 60e3 };
}
// A London wall-clock time ("YYYY-MM-DD", minutes) → epoch ms (handles BST)
export function fromLondon(date, min) { const guess = Date.parse(date + "T00:00:00Z") + min * 60e3; const off = london(guess).wall - Math.floor(guess / 60e3) * 60e3; return guess - off; }
const toMin = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export function inQuiet(min, q) { const a = toMin(q.from), b = toMin(q.to); return a === b ? false : a < b ? min >= a && min < b : min >= a || min < b; }
const pad = (n) => String(n).padStart(2, "0");
const togo = (ms) => { const m = Math.max(5, Math.round(ms / 3e5) * 5), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`; };
const clk = (m) => `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}`;

// v12.5: the date a night ended on. D1 stores sEnd as Garmin's sleepEndTimestampLocal: epoch ms of the LOCAL wall clock
// (07:30 London = "07:30Z"), so its ISO date is the London wake date. Before v12.5 the morning check did
// String(sEnd).slice(0, 10) on that number ("1795159804"), which never equals a date, so no morning push ever queued.
// Strings ("2026-11-20T07:30:04.0") still work.
export const wakeDate = (v) => (v == null || v === "" ? null : typeof v === "number" || /^\d{11,}$/.test(String(v)) ? new Date(+v).toISOString().slice(0, 10) : String(v).slice(0, 10));

// ---------- what is due now (pure: unit-tested in scripts/test/push.mjs) ----------
// state: { now, cfg, today: day row JSON for London today, acts: [{id,name,type,startLocal,dur}], plans: {date: "HH:MM"},
//   recs: {date: "HH:MM"} (Ember's recommended bedtime for that evening, recommendedBeds()), done: Set("type|key") }
// Returns [{ type, key, due, until, msg }] or { skip } entries for pushes that can no longer go (quiet hours ate their window).
export const MORNING_UNTIL = 13 * 60, SUNDAY_AT = 9 * 60, SUNDAY_UNTIL = 21 * 60, SUNDAY_EVE_AT = 18 * 60, SUNDAY_EVE_UNTIL = 22 * 60, WORKOUT_HOURS = 4, EARLY_MIN = 7;
// state: "low" | "ok" | "good" | null, from pushState(): last night's HRV and resting HR against his 30-day averages.
// It only picks the words (no figures in a push: Steven, 18 Nov); the brief the push opens has the numbers.
const MORNING_BODY = { low: "Your body is still recovering this morning. Tap to see why, with the coach.", good: "You've recovered well overnight. Tap for what today can take.", ok: "Last night's sleep is in. Tap to see how you've recovered." };
// lastWeigh: "YYYY-MM-DD" of his newest weight reading (Garmin), or null if there's none
export function duePushes({ now, cfg, today, acts = [], plans = {}, recs = {}, done = new Set(), state = null, nudge = null, lastWeigh = null }) {
  const L = london(now), out = [], want = (type, key) => cfg.on[type] && !done.has(type + "|" + key);
  // Morning: last night's sleep has landed (stored on the wake date) and it's still the morning
  if (want("morning", L.date) && today && today.sTotal > 0 && wakeDate(today.sEnd) === L.date && L.min < MORNING_UNTIL)
    out.push({ type: "morning", key: L.date, due: now, until: fromLondon(L.date, MORNING_UNTIL), msg: { title: "Your recovery is ready", body: MORNING_BODY[state] || MORNING_BODY.ok, url: "/#?coach=morning", actions: [{ action: "a1", title: "Coach", url: "/#?coach=morning" }, { action: "a2", title: "Sleep", url: "/#night/" + L.date }] } });
  // After a workout: a session that ended in the last few hours and hasn't had its push
  for (const a of acts) {
    if (!a.startLocal || !want("workout", a.id)) continue;
    const endWall = Date.parse(a.startLocal.slice(0, 19) + "Z") + (a.dur || 0) * 60e3;
    if (!(endWall <= L.wall + 5 * 60e3 && L.wall - endWall < WORKOUT_HOURS * 3600e3)) continue;
    const strength = /strength|weight/i.test(a.type || ""), nm = (a.name || "Workout").slice(0, 60);
    out.push({ type: "workout", key: a.id, due: now, until: now + (WORKOUT_HOURS * 3600e3 - (L.wall - endWall)), msg: { title: `${nm}: review ready`, body: strength ? "Session saved. Log your sets so the strain and muscle part count them." : "Session saved. Tap for how it went against your usual and what to do next.", url: "/#act/" + a.id + "?coach=workout", actions: strength ? [{ action: "a1", title: "Log sets", url: "/#log/" + a.id }, { action: "a2", title: "Coach", url: "/#act/" + a.id + "?coach=workout" }] : [{ action: "a1", title: "Coach", url: "/#act/" + a.id + "?coach=workout" }, { action: "a2", title: "Session", url: "/#act/" + a.id }] } });
  }
  // Bedtime (v10.1, every night): lead minutes before tonight's planned bedtime, else Ember's recommended bedtime
  for (const eve of [L.date, addDays(L.date, -1)]) {
    const bed = plans[eve] || recs[eve], mine = !!plans[eve]; if (!bed || !want("bedtime", eve)) continue;
    const bm = toMin(bed), bedTs = fromLondon(bm < 12 * 60 ? addDays(eve, 1) : eve, bm), due = bedTs - cfg.lead * 60e3;
    if (now >= due - EARLY_MIN * 60e3 && now < bedTs) out.push({ type: "bedtime", key: eve, bed, mine, due, until: bedTs, msg: { title: `Bed at ${bed} tonight`, body: `${mine ? "Your plan" : "Suggested bedtime"}: about ${togo(bedTs - now)} to go. ${state === "low" ? "Recovery has been low today, so a gentle wind-down now helps you bounce back." : "A good time to start winding down."}`, url: "/#bedtime?coach=bedtime", actions: [{ action: "a1", title: "Tonight", url: "/#bedtime?coach=bedtime" }, { action: "a2", title: "Journal", url: "/#journal" }] } });
  }
  // Sunday morning: the Training week (Sun–Sat); Sunday evening: the Lifestyle week, with this week's Longevity score
  if (L.dow === 0 && want("sunday", L.date) && L.min >= SUNDAY_AT && L.min < SUNDAY_UNTIL)
    out.push({ type: "sunday", key: L.date, due: fromLondon(L.date, SUNDAY_AT), until: fromLondon(L.date, SUNDAY_UNTIL), msg: { title: "Your training week is ready", body: "Last week's sessions, hard minutes and lifting against the week before.", url: "/#tweek", actions: [{ action: "a1", title: "Training week", url: "/#tweek" }] } });
  if (L.dow === 0 && want("sundayEve", L.date) && L.min >= SUNDAY_EVE_AT && L.min < SUNDAY_EVE_UNTIL)
    out.push({ type: "sundayEve", key: L.date, due: fromLondon(L.date, SUNDAY_EVE_AT), until: fromLondon(L.date, SUNDAY_EVE_UNTIL), msg: { title: "Your lifestyle week is ready", body: "Sleep, steps, heart and this week's Longevity score against the week before.", url: "/#lweek", actions: [{ action: "a1", title: "Lifestyle week", url: "/#lweek" }, { action: "a2", title: "Longevity", url: "/#healthspan" }] } });
  // Monthly (v12.0): the 1st of the month from 09:00, the report for the month just ended
  if (L.date.slice(8) === "01" && want("monthly", L.date.slice(0, 7)) && L.min >= SUNDAY_AT && L.min < SUNDAY_UNTIL) {
    const ym = addDays(L.date, -1).slice(0, 7), nm = new Date(ym + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
    out.push({ type: "monthly", key: L.date.slice(0, 7), due: fromLondon(L.date, SUNDAY_AT), until: fromLondon(L.date, SUNDAY_UNTIL), msg: { title: `Your ${nm} report is ready`, body: "The month in one page: a training half, a lifestyle half and the same month a year ago.", url: "/#month/" + ym, actions: [] } });
  }
  // Live strain nudge (v13.3): at most one a day; runPush works out whether one is worth sending (public/story.js nudge())
  if (nudge && !nudge.skip && nudge.msg && want("nudge", L.date)) out.push({ type: "nudge", key: L.date, kind: nudge.kind, due: now, until: fromLondon(L.date, nudge.until), msg: nudge.msg });
  // Weigh-in (v17.1): once x days have passed since the last weigh-in, at his chosen time; then once in each further x days
  // until a new reading arrives (key = last reading's date # step, so a new reading starts the count again; runPush reads
  // every weigh-in key ever sent, not just the last 3 days)
  if (lastWeigh && cfg.weigh) {
    const x = cfg.weigh.days, since = Math.round((Date.parse(L.date) - Date.parse(lastWeigh)) / 864e5), at = toMin(cfg.weigh.at), key = `${lastWeigh}#${Math.floor(since / x)}`;
    if (since >= x && L.min >= at && L.min < at + WEIGH_HOURS * 60 && want("weighin", key))
      out.push({ type: "weighin", key, due: fromLondon(L.date, at), until: fromLondon(L.date, at + WEIGH_HOURS * 60), msg: { title: "Time for a weigh-in", body: `No new weight reading in ${x === 7 ? "a week" : `${x} days`}. A quick step on the scale keeps your body numbers and Longevity score current.`, url: "/#m/weight", actions: [{ action: "a1", title: "Weight", url: "/#m/weight" }] } });
  }
  // Quiet hours hold a push back; if its window closes before they end, it is logged as skipped instead
  return out.map((p) => {
    if (!inQuiet(L.min, cfg.quiet)) return p;
    const end = toMin(cfg.quiet.to), endTs = fromLondon(end > L.min ? L.date : addDays(L.date, 1), end);
    return endTs >= p.until ? { ...p, skip: "quiet hours" } : null;
  }).filter(Boolean);
}

// Ember's recommended bedtime for an evening: the same planner B the app shows (public/model.js plannerB), fed the
// last ~120 stored nights in the shape fromGarmin gives it, with illness/travel days marked from his mode periods.
export function recommendedBed(rows, eve, modes = []) {
  const days = rows.filter((r) => r.date <= eve).slice(-120).map((r) => { const x = r.j, base = Date.parse(r.date + "T00:00:00Z"), n = Math.round(base / 864e5);
    return { n, date: r.date, dow: new Date(base).getUTCDay(), onset: x.sStart != null ? (x.sStart - base) / 6e4 : null, wake: x.sEnd != null ? (x.sEnd - base) / 6e4 : null, total: x.sTotal ?? null, awake: x.sAwake ?? null, nap: x.sNap || 0, strain: x.strain ?? null, away: modeOn(modes, r.date) }; });
  if (!days.length || days[days.length - 1].date !== eve) { const n = Math.round(Date.parse(eve + "T00:00:00Z") / 864e5); days.push({ n, date: eve, dow: new Date(n * 864e5).getUTCDay(), onset: null, wake: null, total: null, nap: 0, strain: null, away: modeOn(modes, eve) }); }
  const P = plannerB(days); if (!P || P.bedtime == null || Number.isNaN(P.bedtime)) return null;
  return clk(((Math.round(P.bedtime / 5) * 5) % 1440 + 1440) % 1440);
}

// Today's state for the push wording: last night's HRV and resting HR against his 30-day averages (illness/travel days left
// out). Words only. The phone's readiness score isn't on the Worker, so this is its two overnight inputs, not the score.
const okn = (x) => x != null && Number.isFinite(+x) && x !== "";
export function pushState(rows, date, modes = []) {
  const i = rows.findIndex((r) => r.date === date), cur = i >= 0 ? rows[i].j : null;
  const prior = rows.slice(Math.max(0, (i >= 0 ? i : rows.length) - 30), i >= 0 ? i : rows.length).filter((r) => !modeOn(modes, r.date)).map((r) => r.j);
  const avg = (k) => { const v = prior.map((x) => x[k]).filter(okn).map(Number); return v.length >= 10 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const hrv = cur && okn(cur.hrv) ? +cur.hrv : null, rhr = cur && okn(cur.rhr) ? +cur.rhr : null, ah = avg("hrv"), ar = avg("rhr");
  if (hrv == null || ah == null) return { state: null, words: "" };
  const lowH = hrv < ah * 0.9, highR = rhr != null && ar != null && rhr > ar + 2, goodH = hrv > ah * 1.05, goodR = rhr != null && ar != null && rhr <= ar;
  const state = (lowH && highR) || hrv < ah * 0.85 ? "low" : goodH && goodR ? "good" : "ok";
  const words = [`Last night's HRV was ${lowH ? "below" : goodH ? "above" : "close to"} his usual level`, rhr != null && ar != null ? `resting heart rate ${highR ? "above" : goodR ? "at or below" : "close to"} its usual level` : "", `overall recovery today: ${state}`].filter(Boolean).join("; ") + ".";
  return { state, words };
}

// The newest weigh-in date in meta 'weight' (Garmin's list, oldest first)
export const lastWeighOf = (row) => { try { const w = JSON.parse(row?.value || "[]"); return w.length ? w[w.length - 1].date : null; } catch { return null; } };

// ---------- storage ----------
export async function ensureTables(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS push_log (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, key TEXT NOT NULL, sub TEXT, status TEXT NOT NULL, code INTEGER, detail TEXT, due_at INTEGER, sent_at INTEGER NOT NULL, shown_at INTEGER, clicked_at INTEGER, nonce TEXT)").run();
}
export const subId = async (endpoint) => b64u((await crypto.subtle.digest("SHA-256", enc.encode(endpoint))).slice(0, 6));
export async function getCfg(env) { const r = await env.DB.prepare("SELECT value FROM meta WHERE key='push_cfg'").first(); return cleanCfg(r ? JSON.parse(r.value) : {}); }
export async function liveSubs(env) {
  const { results } = await env.DB.prepare("SELECT endpoint, json, created_at FROM push_sub").all();
  return results.map((r) => ({ ...JSON.parse(r.json), created_at: r.created_at })).filter((s) => !s.off && !s.gone && s.endpoint && s.keys);
}

// Send one message to every live phone and log each attempt. 404/410 = the phone dropped the subscription → marked gone.
export async function deliver(env, p) {
  const subs = await liveSubs(env), now = Date.now(), res = [];
  if (!subs.length) { await env.DB.prepare("INSERT INTO push_log (type, key, sub, status, detail, due_at, sent_at) VALUES (?, ?, NULL, 'failed', 'no phone has notifications on', ?, ?)").bind(p.type, p.key, p.due ?? now, now).run(); return [{ ok: false, detail: "no subscription" }]; }
  for (const s of subs) {
    const id = await subId(s.endpoint), nonce = b64u(crypto.getRandomValues(new Uint8Array(9)));
    const row = await env.DB.prepare("INSERT INTO push_log (type, key, sub, status, due_at, sent_at, nonce) VALUES (?, ?, ?, 'sending', ?, ?, ?) RETURNING id").bind(p.type, p.key, id, p.due ?? now, now, nonce).first();
    let r; try { r = await sendOne(env, s, { ...p.msg, type: p.type, id: row.id, n: nonce }, ((p.until ?? now + 4 * 3600e3) - now) / 1000); } catch (e) { r = { ok: false, code: null, detail: String(e.message || e).slice(0, 200) }; }
    await env.DB.prepare("UPDATE push_log SET status=?, code=?, detail=? WHERE id=?").bind(r.ok ? "sent" : "failed", r.code, r.detail || null, row.id).run();
    if (r.code === 404 || r.code === 410) await env.DB.prepare("UPDATE push_sub SET json=? WHERE endpoint=?").bind(JSON.stringify({ ...s, created_at: undefined, gone: Date.now() }), s.endpoint).run();
    res.push(r);
  }
  return res;
}

// Called at the end of every cron run. Each type+key goes out once (a 'sent' or 'skipped' row ends it; 3 failures too).
export async function runPush(env, now = Date.now()) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return { skipped: "no VAPID keys" };
  await ensureTables(env);
  const subs = await liveSubs(env); if (!subs.length) return { skipped: "no phones" };
  const cfg = await getCfg(env), L = london(now);
  const [today, acts, plans, log, recent, modeRows, wRow] = await Promise.all([
    env.DB.prepare("SELECT json FROM day WHERE date=?").bind(L.date).first(),
    env.DB.prepare("SELECT json FROM act WHERE start_local >= ? ORDER BY start_local").bind(addDays(L.date, -1)).all(),
    env.DB.prepare("SELECT key, value FROM input WHERE kind='bedplan' AND key >= ?").bind(addDays(L.date, -1)).all(),
    env.DB.prepare("SELECT type, key, status, sent_at FROM push_log WHERE sent_at > ?").bind(now - 3 * 864e5).all(),
    env.DB.prepare("SELECT date, json_extract(json, '$.sStart') AS sStart, json_extract(json, '$.sEnd') AS sEnd, json_extract(json, '$.sTotal') AS sTotal, json_extract(json, '$.sAwake') AS sAwake, json_extract(json, '$.sNap') AS sNap, json_extract(json, '$.strain') AS strain, json_extract(json, '$.hrv') AS hrv, json_extract(json, '$.rhr') AS rhr FROM day WHERE date BETWEEN ? AND ? ORDER BY date").bind(addDays(L.date, -125), L.date).all(),
    env.DB.prepare("SELECT key, value FROM input WHERE kind='mode'").all(),
    env.DB.prepare("SELECT value FROM meta WHERE key='weight'").first(),
  ]);
  const fails = {}, done = new Set();
  for (const r of log.results) { const k = r.type + "|" + r.key; if (r.status === "sent" || r.status === "skipped") done.add(k); if (r.status === "failed") fails[k] = (fails[k] || 0) + 1; }
  for (const k in fails) if (fails[k] >= 3) done.add(k);
  for (const r of (await env.DB.prepare("SELECT key FROM push_log WHERE type='weighin' AND status IN ('sent','skipped')").all()).results) done.add("weighin|" + r.key);
  const pl = {}; for (const r of plans.results) { const v = JSON.parse(r.value); if (v?.bed && hhmm(v.bed)) pl[r.key] = v.bed; }
  const rows = recent.results.map((r) => ({ date: r.date, j: r })), recs = {};
  const modes = modePeriods(Object.fromEntries(modeRows.results.map((r) => [r.key, JSON.parse(r.value)])));
  // The planner replay costs a few ms of CPU, so it runs only in the evening window a bedtime push can fall in
  // (17:00–03:00 London) and is cached in meta 'bed_rec' for an hour (strain and naps can still nudge it during the evening).
  if (cfg.on.bedtime && (L.min >= 17 * 60 || L.min < 3 * 60)) {
    const cache = (await env.DB.prepare("SELECT value FROM meta WHERE key='bed_rec'").first().then((r) => (r ? JSON.parse(r.value) : {})).catch(() => ({}))) || {}, fresh = {};
    for (const eve of L.min < 12 * 60 ? [addDays(L.date, -1)] : [L.date]) {
      if (pl[eve]) continue;
      const c = cache[eve]; recs[eve] = c && now - c.at < 3600e3 ? c.bed : recommendedBed(rows, eve, modes);
      fresh[eve] = c && now - c.at < 3600e3 ? c : { bed: recs[eve], at: now };
    }
    if (Object.keys(fresh).length) await env.DB.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('bed_rec', ?)").bind(JSON.stringify(fresh)).run();
  }
  const S = pushState(rows, L.date, modes);
  // v13.3: the live strain nudge. Only when it's switched on, none has gone today and it's inside its hours: build the
  // model (same code as the phone) and let nudge() decide. Any error → no nudge (never blocks the other pushes).
  let ndg = null;
  // v13.4: and only when today's heart rate is fresh (the same test nudge() makes), read off today's row first, so a watch
  // that hasn't synced costs no model build. A build is ~0.1 s of CPU; at most 32 a day (every 15 min, 12:00–20:00).
  const tj = today ? JSON.parse(today.json) : null, fresh = tj && tj.hrEnd != null && L.min - tj.hrEnd <= NUDGE.stale;
  if (cfg.on.nudge && fresh && !done.has("nudge|" + L.date) && L.min >= NUDGE.overFrom && L.min < NUDGE.overTo) {
    try { const { M } = await modelFor(env), i = M.days.length - 1;
      if (M.days[i]?.date === L.date) ndg = nudgeCheck(M, i, L.min, { recentWorkoutPush: log.results.some((r) => r.type === "workout" && r.status === "sent" && now - r.sent_at < 2 * 3600e3),
        sentThisWeek: (await env.DB.prepare("SELECT COUNT(DISTINCT key) AS n FROM push_log WHERE type='nudge' AND status='sent' AND sent_at > ?").bind(now - 7 * 864e5).first())?.n || 0 }); }
    catch (e) { console.log("nudge", String(e?.message || e)); }
  }
  const due = duePushes({ now, cfg, today: tj, acts: acts.results.map((r) => JSON.parse(r.json)), plans: pl, recs, done, state: S.state, nudge: ndg, lastWeigh: lastWeighOf(wRow) });
  const sent = [];
  for (const p of due) {
    if (p.skip) { await env.DB.prepare("INSERT INTO push_log (type, key, status, detail, due_at, sent_at) VALUES (?, ?, 'skipped', ?, ?, ?)").bind(p.type, p.key, p.skip, p.due, now).run(); continue; }
    // v13.0: the morning push carries the morning coach's finding (AI, server-side tool loop), or the code's top story
    // when AI is off, late or fails; if even that throws, the old plain line goes out. Never blocks the push.
    if (p.type === "morning") {
      try { const v = await morningTake(env, d1Store(env), p.key, { now }); if (v?.take) p.msg = { ...p.msg, title: v.take.push_title, body: v.take.push_body }; }
      catch (e) { console.log("coach", String(e?.message || e)); }
    }
    // v13.2: the bedtime and after-workout pushes carry the coach's line (same tool loop as the morning, written once and
    // stored, so the brief the push opens is ready). Ember's title stays; a strength push keeps its "log your sets" ask.
    // AI off, late, failed or figures in the line → the code's body goes out unchanged. Never blocks the push.
    else if (p.type === "bedtime" || p.type === "workout") {
      try { const v = await surfaceTake(env, d1Store(env), p.type === "bedtime" ? "evening" : "workout", { id: p.key, eve: p.key, bed: p.bed, mine: p.mine, now });
        if (v?.take?.push_ai && v.take.push_body && !(p.type === "workout" && /Log your sets/.test(p.msg.body))) p.msg = { ...p.msg, body: v.take.push_body }; }
      catch (e) { console.log("coach", String(e?.message || e)); }
    }
    // Sunday: AI may re-word the body (3 s, no new figures: its facts are words only); anything else and the code's body goes out
    else if (env.ANTHROPIC_API_KEY && p.type !== "monthly") p.msg = { ...p.msg, body: await pushLine(env, d1Store(env), { type: p.type, key: p.key, body: p.msg.body, facts: S.words }) };
    await deliver(env, p); sent.push(p.type + "|" + p.key);
  }
  return { sent };
}

// Replay the nudge decision for past days at a time of day (no push, nothing stored): what it would have sent, or why not.
export async function nudgeDry(env, dates, at = "16:00") {
  const { readAll } = await import("./sync.js"), { asOf } = await import("../public/story.js"), raw = await readAll(env), m = toMin(at), out = [], sent = []; // sent: replayed sends, for the 7-day cap
  for (const date of dates.filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).sort().slice(0, 31)) { const { M } = await modelFor(env, date, raw), i = M.days.length - 1; if (M.days[i]?.date !== date) { out.push({ date, at, skip: "no data for that date" }); continue; }
    asOf(M, i, m); const wk = sent.filter((x) => Date.parse(date) - Date.parse(x) < 7 * 864e5).length, r = nudgeCheck(M, i, m, { sentThisWeek: wk }), d = M.days[i]; if (!r.skip) sent.push(date); out.push({ date, at, strainThen: d.strain, gap: d.target && !d.target.paused ? Math.round((d.target.lo - d.strain) * 10) / 10 : null, window: d.target && !d.target.paused ? `${d.target.lo.toFixed(1)}–${d.target.hi.toFixed(1)}` : "paused", ...(r.skip ? { send: false, why: r.skip } : { send: true, kind: r.kind, title: r.msg.title, body: r.msg.body, facts: r.facts }) }); }
  const skips = {}; for (const o of out) if (o.why) skips[o.why.replace(/\(.*\)|\d+/g, "#").trim()] = (skips[o.why.replace(/\(.*\)|\d+/g, "#").trim()] || 0) + 1;
  return { at, would_send: out.filter((o) => o.send).length, of: out.length, skips, days: out };
}

export const pushTest = (env) => deliver(env, { type: "test", key: String(Date.now()), due: Date.now(), until: Date.now() + 3600e3, msg: { title: "Ember test", body: "Notifications work on this phone. Tap to open Notifications.", url: "/#notify" } });
export { clk };
