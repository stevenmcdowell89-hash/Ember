// Push tests (v10.0): when each push is due (pure logic) and, if http_ece is installable, that the RFC 8291 payload
// decrypts and the VAPID JWT verifies. Run: node scripts/test/push.mjs [path to a node_modules holding http_ece]
import { duePushes, pushState, recommendedBed, cleanCfg, london, fromLondon, inQuiet, encryptPayload, vapidAuth } from "../../src/push.js";
import { createRequire } from "node:module";
import crypto from "node:crypto";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const cfg = cleanCfg({});
const T = (s) => Date.parse(s); // UTC instants
// London clock: BST and GMT
ok(london(T("2026-07-01T06:30:00Z")).min === 7 * 60 + 30, "BST: 06:30Z is 07:30 London");
ok(london(T("2026-11-19T06:30:00Z")).min === 6 * 60 + 30, "GMT: 06:30Z is 06:30 London");
ok(fromLondon("2026-07-01", 23 * 60) === T("2026-07-01T22:00:00Z"), "fromLondon BST");
ok(fromLondon("2026-11-19", 23 * 60) === T("2026-11-19T23:00:00Z"), "fromLondon GMT");
ok(inQuiet(23 * 60 + 30, cfg.quiet) && inQuiet(60, cfg.quiet) && !inQuiet(7 * 60, cfg.quiet) && !inQuiet(22 * 60, cfg.quiet), "quiet 23:00–07:00 wraps midnight");
// v12.0: monthly push on the 1st from 09:00, for the month just ended; the state picks the words, never figures
{ const m = duePushes({ now: T("2026-12-01T10:00:00Z"), cfg });
  ok(m.length === 1 && m[0].type === "monthly" && m[0].key === "2026-12" && m[0].msg.url === "/#month/2026-11" && /November/.test(m[0].msg.title), "monthly: 1 Dec opens November's report");
  ok(duePushes({ now: T("2026-12-02T10:00:00Z"), cfg }).every((p) => p.type !== "monthly"), "no monthly push on the 2nd");
  const low = duePushes({ now: T("2026-11-19T07:15:00Z"), cfg, today: { sTotal: 420, sEnd: "2026-11-19T06:40:00.0" }, state: "low" });
  ok(/still recovering/.test(low[0].msg.body) && !/\d/.test(low[0].msg.body), "low state: gentler morning words, no figures");
  const rows = Array.from({ length: 31 }, (_, k) => ({ date: `2026-10-${String(k + 1).padStart(2, "0")}`, j: { hrv: 60, rhr: 50 } })); rows.push({ date: "2026-11-01", j: { hrv: 48, rhr: 54 } });
  const st = pushState(rows, "2026-11-01"); ok(st.state === "low" && !/\d/.test(st.words), "pushState: HRV well under and RHR over average = low, in words only");
  ok(pushState(rows, "2026-10-31").state === "ok", "pushState: an ordinary night = ok"); }
// Morning
const today = { sTotal: 420, sEnd: "2026-11-19T06:40:00.0" };
let d = duePushes({ now: T("2026-11-19T07:15:00Z"), cfg, today });
ok(d.length === 1 && d[0].type === "morning" && !d[0].skip && d[0].msg.url === "/#?coach=morning", "morning goes once sleep is in");
ok(!/\d/.test(d[0].msg.title + d[0].msg.body), "morning text has no figures");
ok(duePushes({ now: T("2026-11-19T06:50:00Z"), cfg, today }).length === 0, "morning waits for quiet hours to end (06:50)");
ok(duePushes({ now: T("2026-11-19T13:10:00Z"), cfg, today }).length === 0, "no morning push after 13:00");
ok(duePushes({ now: T("2026-11-19T07:15:00Z"), cfg, today, done: new Set(["morning|2026-11-19"]) }).length === 0, "morning only once");
ok(duePushes({ now: T("2026-11-19T07:15:00Z"), cfg: cleanCfg({ on: { morning: false } }), today }).length === 0, "morning switch off");
ok(duePushes({ now: T("2026-11-19T07:15:00Z"), cfg, today: { sTotal: 420, sEnd: "2026-11-18T06:40:00.0" } }).length === 0, "yesterday's sleep doesn't count");
// Workout
const acts = [{ id: "111", name: "Padel", type: "padel", startLocal: "2026-11-19T18:00:00.0", dur: 90 }, { id: "222", name: "Strength", type: "strength_training", startLocal: "2026-11-19T12:00:00.0", dur: 40 }, { id: "333", name: "Old", type: "running", startLocal: "2026-11-18T08:00:00.0", dur: 40 }];
d = duePushes({ now: T("2026-11-19T19:45:00Z"), cfg, acts });
ok(d.length === 1 && d[0].key === "111" && d[0].msg.url === "/#act/111?coach=workout", "workout push for the session that just ended only");
d = duePushes({ now: T("2026-11-19T13:00:00Z"), cfg, acts });
ok(d.length === 1 && d[0].key === "222" && d[0].msg.actions[0].url === "/#log/222", "lift gets a Log sets button");
// Bedtime: plan 23:00, lead 90 → 21:30
const plans = { "2026-11-19": "23:00" };
ok(duePushes({ now: T("2026-11-19T21:15:00Z"), cfg, plans }).length === 0, "bedtime not before 21:23");
d = duePushes({ now: T("2026-11-19T21:24:00Z"), cfg, plans });
ok(d.length === 1 && d[0].type === "bedtime" && d[0].msg.url === "/#bedtime?coach=bedtime" && d[0].msg.title === "Bed at 23:00 tonight", "bedtime at the check within 7 min of 21:30");
ok(duePushes({ now: T("2026-11-19T23:01:00Z"), cfg, plans }).length === 0, "no bedtime push after bedtime");
ok(duePushes({ now: T("2026-11-19T21:24:00Z"), cfg }).length === 0, "no plan and no recommendation → nothing");
d = duePushes({ now: T("2026-11-19T22:02:00Z"), cfg, recs: { "2026-11-19": "23:30" } });
ok(d.length === 1 && d[0].key === "2026-11-19" && /Suggested/.test(d[0].msg.body), "recommended bedtime used every night when not planned");
d = duePushes({ now: T("2026-11-19T21:24:00Z"), cfg, plans, recs: { "2026-11-19": "22:00" } });
ok(d.length === 1 && d[0].msg.title === "Bed at 23:00 tonight" && /Your plan/.test(d[0].msg.body), "a plan beats the recommendation");
// recommendedBed: 30 nights asleep 23:00–07:00 → about 23:00 give or take the planner's need/clamp
const rows = Array.from({ length: 30 }, (_, k) => { const date = new Date(Date.UTC(2026, 9, 21 + k)).toISOString().slice(0, 10), base = Date.parse(date + "T00:00:00Z"); return { date, j: { sStart: base - 60 * 6e4, sEnd: base + 7 * 3600e3, sTotal: 450, sAwake: 20 } }; });
const rb = recommendedBed(rows, rows[29].date); ok(/^2[23]:[0-5][05]$/.test(rb || ""), "recommendedBed from stored nights: " + rb);
ok(recommendedBed(rows.slice(0, 3), rows[2].date) === null, "recommendedBed needs 5+ nights");
d = duePushes({ now: T("2026-11-19T22:59:00Z"), cfg: cleanCfg({ lead: 120 }), plans: { "2026-11-19": "01:00" } });
ok(d.length === 1 && !d[0].skip, "after-midnight bedtime (01:00, lead 120 → 23:00) counts for that evening");
d = duePushes({ now: T("2026-11-19T23:01:00Z"), cfg: cleanCfg({ lead: 60 }), plans: { "2026-11-19": "23:45" } });
ok(d.length === 1 && d[0].skip === "quiet hours", "bedtime inside quiet hours is skipped, not held");
// Sunday 22 Nov 2026
ok(duePushes({ now: T("2026-11-22T08:30:00Z"), cfg }).length === 0, "Sunday review waits for 09:00");
d = duePushes({ now: T("2026-11-22T09:05:00Z"), cfg });
ok(d.length === 1 && d[0].type === "sunday" && d[0].msg.url === "/#tweek", "Sunday morning: Training week");
// v18.0: Sunday evening (London = UTC in November): the Lifestyle week, with a Longevity button; off if he switches it off
d = duePushes({ now: T("2026-11-22T17:55:00Z"), cfg }).filter((x) => x.type === "sundayEve");
ok(d.length === 0, "Lifestyle week waits for 18:00");
d = duePushes({ now: T("2026-11-22T18:05:00Z"), cfg }).filter((x) => x.type === "sundayEve");
ok(d.length === 1 && d[0].msg.url === "/#lweek" && d[0].msg.actions[1].url === "/#healthspan", "Sunday evening: Lifestyle week with a Longevity button");
ok(duePushes({ now: T("2026-11-22T18:05:00Z"), cfg: cleanCfg({ on: { sundayEve: false } }) }).every((x) => x.type !== "sundayEve"), "Lifestyle week push can be switched off");
ok(duePushes({ now: T("2026-11-22T22:05:00Z"), cfg }).every((x) => x.type !== "sundayEve"), "Lifestyle week window closes at 22:00");
ok(duePushes({ now: T("2026-11-21T09:05:00Z"), cfg }).length === 0, "not on Saturday");
// v13.3: the nudge is built: off by default, on only when he switches it on
ok(cleanCfg({ on: { monthly: true } }).on.nudge === false && cleanCfg({ on: { nudge: true } }).on.nudge === true, "nudge is off by default and on only by his switch");
ok(cleanCfg({ on: { monthly: false } }).on.monthly === true && cleanCfg({ v: 2, on: { monthly: false } }).on.monthly === false, "monthly: a pre-v12 locked-off false is reset to on; a v2 choice is kept");

// Crypto: decrypt with http_ece (the library web-push uses), verify the JWT with node's crypto
const req = createRequire(process.argv[2] ? process.argv[2] + "/" : import.meta.url);
let ece = null; try { ece = req("http_ece"); } catch { console.log("skip  crypto round-trip (http_ece not installed; pass its node_modules path)"); }
if (ece) {
  const ua = crypto.createECDH("prime256v1"); ua.generateKeys(); const auth = crypto.randomBytes(16);
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } };
  const text = JSON.stringify({ title: "Your recovery is ready", body: "é ✓" });
  const body = Buffer.from(await encryptPayload(sub, text));
  const out = ece.decrypt(body, { version: "aes128gcm", privateKey: ua, dh: undefined, authSecret: auth });
  ok(out.toString() === text, "RFC 8291 payload decrypts with http_ece");
  const v = crypto.createECDH("prime256v1"); v.generateKeys();
  const env = { VAPID_PUBLIC: v.getPublicKey().toString("base64url"), VAPID_PRIVATE: v.getPrivateKey().toString("base64url") };
  const h = await vapidAuth(env, sub.endpoint), [, t, k] = h.match(/^vapid t=([^,]+), k=(.+)$/), [a, b, s] = t.split(".");
  const pub = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: Buffer.from(env.VAPID_PUBLIC, "base64url").subarray(1, 33).toString("base64url"), y: Buffer.from(env.VAPID_PUBLIC, "base64url").subarray(33).toString("base64url") }, format: "jwk" });
  ok(crypto.verify("sha256", Buffer.from(a + "." + b), { key: pub, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")), "VAPID JWT signature verifies");
  const claims = JSON.parse(Buffer.from(b, "base64url")); ok(claims.aud === "https://fcm.googleapis.com" && claims.exp > Date.now() / 1000 && k === env.VAPID_PUBLIC, "VAPID claims: aud, exp, k");
}
// v12.5: real-shaped data. D1 holds sEnd as epoch ms of the local wall clock (Garmin's sleepEndTimestampLocal).
{ const real = { sTotal: 428, sEnd: 1795159804000 }; // 20 Nov 07:30 London, from his D1
  const m = duePushes({ now: T("2026-11-20T08:20:00Z"), cfg, today: real });
  ok(m.length === 1 && m[0].type === "morning" && m[0].key === "2026-11-20", "morning push queues when sEnd is epoch ms (his real 20 Nov row) — the v12.4 miss");
  ok(duePushes({ now: T("2026-11-20T13:05:00Z"), cfg, today: real }).length === 0, "…and not after 13:00");
  ok(duePushes({ now: T("2026-11-21T08:20:00Z"), cfg, today: real }).length === 0, "…and yesterday's night (epoch) doesn't count for today");
  const w = duePushes({ now: T("2026-11-19T14:30:00Z"), cfg, today: null, acts: [{ id: "9", name: "Strength", type: "strength_training", startLocal: "2026-11-19 13:23:00", dur: 29 }] });
  ok(w.some((p) => p.type === "workout"), "workout push: Garmin's space-separated startTimeLocal parses too"); }
// v17.1 weigh-in reminder: x days without a weigh-in, at his time, once per x-day step, off when switched off
{ const c = cleanCfg({ weigh: { days: 7, at: "09:30" } }), w = (now, o = {}) => duePushes({ now: T(now), cfg: o.cfg || c, lastWeigh: o.last ?? "2026-11-10", done: o.done || new Set() }).filter((p) => p.type === "weighin");
  ok(c.on.weighin === true && c.weigh.days === 7 && c.weigh.at === "09:30", "weigh-in cfg: on by default, x and time kept");
  ok(cleanCfg({ weigh: { days: 4, at: "25:00" } }).weigh.days === 7 && cleanCfg({ weigh: { at: "25:00" } }).weigh.at === "08:00", "bad x / time fall back to 7 days / 08:00");
  ok(w("2026-11-16T10:00:00Z").length === 0, "6 days since: nothing");
  const a = w("2026-11-17T10:00:00Z"); ok(a.length === 1 && !/\d/.test(a[0].msg.title) && a[0].msg.url === "/#m/weight", "7 days since, after 09:30: one reminder, opens Weight");
  ok(w("2026-11-17T09:00:00Z").length === 0, "…not before his time");
  ok(w("2026-11-17T14:00:00Z").length === 0, "…not more than 4 h after it");
  ok(w("2026-11-19T10:00:00Z", { done: new Set(["weighin|" + a[0].key]) }).length === 0, "sent once in the step: not again 2 days later");
  ok(w("2026-11-24T10:00:00Z", { done: new Set(["weighin|" + a[0].key]) }).length === 1, "next step (14 days): again");
  ok(w("2026-11-24T10:00:00Z", { last: "2026-11-20" }).length === 0, "a new reading resets the count");
  ok(w("2026-11-17T10:00:00Z", { cfg: cleanCfg({ on: { weighin: false } }) }).length === 0, "switched off: nothing");
  ok(duePushes({ now: T("2026-11-17T10:00:00Z"), cfg: c, lastWeigh: null }).every((p) => p.type !== "weighin"), "no reading at all: nothing (no date to count from)");
  ok(w("2026-11-25T10:00:00Z", { last: "2026-06-01" }).length === 1, "months overdue (his June reading): one reminder at his time"); }
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
