// v16.4 "Ai bug": the evening facts must not hand the night before last to the model as "yesterday", and last night gets a
// code verdict (rough / good / ordinary) with its numbers. Mirrors his 19–20 Nov nights.
import { hisData, nightWord } from "../../src/coach.js";
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
const day = (date, o) => ({ date, total: 450, awake: 15, garminScore: 78, hrv: 55, rhr: 49, onset: -30, acts: [], strain: 6, steps: 9000, ready: { score: 60 }, ...o });
const days = Array.from({ length: 20 }, (_, k) => day(`2026-10-${String(k + 10).padStart(2, "0")}`));
days.push(day("2026-11-19", { total: 412, awake: 43, garminScore: 71, sFeedback: "NEGATIVE_DISCONTINUOUS", hrv: 41, ready: { score: 14 } }));
days.push(day("2026-11-20", { total: 428, awake: 10, garminScore: 92, hrv: 56, ready: { score: 68 } }));
const M = { days, byDate: Object.fromEntries(days.map((d) => [d.date, d])), today: days[days.length - 1] }, i = days.length - 1;
const H = hisData("evening", { M, PAT: null, i, x: { nowMin: 21 * 60 + 40, bed: "23:10" } });
ok(H.yesterday.date === "2026-11-19" && H.yesterday.awakeMin === undefined && H.yesterday.garminSleepFeedback === undefined && H.yesterday.readiness === undefined, "evening: yesterday carries no sleep fields");
ok(H.thisMorning.lastNight.verdict === "a good night" && /92/.test(H.thisMorning.lastNight.because), "last night (score 92) = a good night, with the number: " + JSON.stringify(H.thisMorning.lastNight));
ok(nightWord(days[i - 1], M, i - 1).verdict === "a rough night" && /awake 43 min/.test(nightWord(days[i - 1], M, i - 1).because), "19 Nov's night (awake 43 min) = a rough night");
const Hm = hisData("morning", { M, PAT: null, i });
ok(/NOT last night/.test(Hm.yesterday.nightBeforeLast.note) && Hm.yesterday.nightBeforeLast.awakeMin === 43 && Hm.today.lastNight.verdict === "a good night", "morning: the night before last is labelled as such");
ok(nightWord(day("2026-11-21", {}), M, i).verdict === "an ordinary night", "an ordinary night stays ordinary");
console.log(bad ? `aibug.mjs: ${bad} of ${n} FAILED` : `aibug.mjs: ${n} checks passed`); if (bad) process.exit(1);
