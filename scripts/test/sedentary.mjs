// v18.3: Garmin daily summary → sitting fields (values from the r74 probe of 21 Nov 2026, read-only)
import { fromSummary } from "../../src/sync.js";
const ok = (c, m) => { if (!c) { console.log("FAIL", m); process.exit(1); } console.log("ok  ", m); };
const r = fromSummary({ sedentarySeconds: 52126, activeSeconds: 6567, highlyActiveSeconds: 2867, sleepingSeconds: 24840, durationInMilliseconds: 86400000 });
ok(r.sedMin === 869 && r.activeMin === 109 && r.hiActiveMin === 48 && r.gSleepMin === 414 && r.sedFullDay, "probe day maps to minutes");
ok(fromSummary({}) === null && fromSummary(null) === null, "no sedentary field: nothing stored");
console.log("all passed");
