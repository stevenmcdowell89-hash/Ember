// v15.0 muscle map: counting, caps, old-log conversion, legacy exercises, recovery states, the KB strain fix.
import * as L from "../../public/lift.js";
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("FAIL", m); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const EX = L.EXERCISES, rep = (k, kg, reps) => Array.from({ length: k }, () => ({ kg, reps }));
// His 17 Nov session (read-only copy): bench 4×10 (no tap), double KB clean 7×2 (2–3 left), press 7×1 (0–1), front squat 7×3 (2–3)
const nov17 = { items: [{ ex: "bench", rir: null, sets: rep(4, 42.5, 10) }, { ex: "kb-clean", bells: 2, rir: "2-3", sets: rep(7, 24, 2) }, { ex: "kb-press", bells: 2, rir: "0-1", sets: rep(7, 24, 1) }, { ex: "kb-front-squat", bells: 2, rir: "2-3", sets: rep(7, 24, 3) }] };
const S = L.sessionLift(nov17, EX);
ok(near(S.hard, 11, 0.05), "17 Nov: bench 4 (no tap = full) + ABC 7 rounds of 6 reps = 11: " + S.hard);
ok(JSON.stringify(S.groups) === "[[0],[1,2,3]]", "clean + press + front squat auto-read as one complex");
ok(near(S.byM.quads, 3.5) && near(S.byM.glutes, 35 / 6) && near(S.byM.hamstrings, 14 / 6), "v16.6 pooling in a complex: quads 3 reps a round = ½ set × 7 = 3.5; glutes 2 cleans + 3 squats = 5/6 × 7; hamstrings (clean main) 2/6 × 7");
ok(S.byM.chest === 4 && S.noTap.join() === "bench" && S.items[0].noTap, "v16.6: bench without a tap = full credit → 4, and the session lists it as untapped");
ok(near(S.byM["front-delts"], 4 + 7 / 6) && !S.capped.length, "front delts: bench 4 + 7 single presses pooled = 7/6 → 5.2");
const S20 = L.sessionLift({ items: [{ ex: "kb-clean-press", bells: 2, sets: rep(17, 20, 4) }] }, EX);
ok(!S20.byM.quads && S20.byM["front-delts"] === 10 && S20.byM.back === 5 && S20.byM.biceps === 5 && S20.byM.hamstrings === 10, "clean & press 17×4 (68 reps → 11.3, capped 10): no quads; back and biceps ½; hamstrings main");
const sep = L.sessionLift({ items: nov17.items.map((it, i) => (i > 1 ? { ...it, cx: false } : it)) }, EX);
ok(sep.groups.length === 4 && near(sep.byM.quads, 3.5) && near(sep.byM.glutes, 14 / 6 + 21 / 6), "cx:false splits the complex (glutes then sums the clean and squat pools)");
ok(!S.byM["rear-delts"] && near(S.byM.biceps, 14 / 12) && near(S.byM.calves, 1.75), "rear delts nothing; biceps ½ from the clean (2/6 × 7 × ½); calves ½ from the front squat");
ok(L.effOf({ rir: "0-1" }) === 9 && L.effOf({ rir: "6+" }) === 4 && L.effOf({ eff: 7 }) === 7 && L.effOf({}) == null, "old reps-left → effort");
ok(L.effCredit(10) === 1 && L.effCredit(8) === 1 && L.effCredit(7) === 0.9 && L.effCredit(6) === 0.7 && L.effCredit(5) === 0.7 && L.effCredit(4) === 0.5, "effort credit curve");
// Steven's example: 100 clean & presses as 20 × 5, effort 7 → 10 main (capped), 5 supporting
const dens = { items: [{ ex: "kb-clean-press", bells: 2, eff: 7, block: { min: 20 }, sets: rep(20, 24, 5) }] }, SD = L.sessionLift(dens, EX);
ok(SD.byM["front-delts"] === 10 && SD.byM.glutes === 10 && SD.byM.triceps === 5 && SD.byM.hamstrings === 10 && SD.byM.traps === 5 && !SD.byM.quads, "density block 20×5 @7 (100 reps → 16.7 × 0.9, capped) → 10 main (glutes, hamstrings, front delts), 5 supporting");
// legacy custom exercise (9 groups)
const mm = L.exMuscles({ name: "x", muscles: ["shoulders", "core", "back"] });
ok(mm.main.join() === "front-delts,abs,back" && mm.sup.join() === "side-delts", "old 9-group exercise maps to the 14");
ok(L.MUSCLES.length === 14 && L.VOL_EDGES.join() === "4,10,20,30", "14 muscles, one scale 4/10/20/30 (v16.8)");
ok(Object.values(EX).every((e) => L.exMuscles(e).main.length > 0), "every starter exercise has a main muscle");
ok(L.volZone("chest", 0) === "under" && L.volZone("chest", 3.9) === "under" && L.volZone("chest", 4) === "building" && L.volZone("chest", 9.9) === "building" && L.volZone("chest", 10) === "in" && L.volZone("chest", 20) === "in" && L.volZone("chest", 20.5) === "high" && L.volZone("chest", 30) === "high" && L.volZone("chest", 31) === "over" && L.volZone("hamstrings", 10) === "in" && L.volZone("rear-delts", 1) === "under", "one scale for every muscle (v16.8): <4 · 4–10 · 10–20 · 20–30 · >30");
// recovery: session ends at t0
const t0 = Date.UTC(2026, 10, 17, 14, 0), H = 36e5, lift = { sets: { a: nov17 } }, ses = [{ id: "a", end: t0 }];
const at = (h, sore = {}, today = null) => L.recovery(lift, EX, ses, t0 + h * H, sore, today);
ok(at(10).glutes.state === "loaded" && at(37).glutes.state === "loaded" && at(60).glutes.state === "recovering" && at(97).glutes.state === "fresh", "glutes: big, complex effort 9 (the press) → 96 h window");
ok(at(20).chest.state === "loaded" && at(40).chest.state === "recovering" && at(73).chest.state === "fresh", "chest: big, 3.6 sets → 72 h");
ok(at(10)["rear-delts"].state === "fresh" && at(10).biceps.state === "fresh", "untrained muscles stay fresh");
ok(at(20).triceps.state === "loaded" && at(40).triceps.state === "recovering" && at(73).triceps.state === "fresh", "triceps: small, eff 9 → 72 h window");
ok(at(-1).glutes.state === "fresh", "a session in the future doesn't count");
ok(at(200, { "2026-11-25": { m: ["calves"] } }, "2026-11-25").calves.state === "loaded", "sore today overrides to still loaded");
// strain: KB now counts sets, not kg vs a reference
const old = 7.2, T = L.liftStrain(nov17, EX);
ok(T.shs > old, "17 Nov strain sets went up: " + T.shs.toFixed(2));
const kb17 = L.liftStrain({ items: [{ ex: "kb-clean-press", bells: 2, sets: rep(17, 20, 4) }] }, EX);
ok(near(kb17.items[0].hs, 10), "KB strain: 17 sets × 0.75 (no tap = 7), capped at 10");
ok(L.EXERCISES["kb-clean"].sup.includes("back") && L.EXERCISES["kb-clean"].sup.includes("biceps") && L.EXERCISES["kb-swing"].main.includes("hamstrings") && !L.EXERCISES["push-up"].sup.includes("abs"), "v16.6 consensus mapping: clean adds back + biceps ½, swing hamstrings main, push-up no abs");
ok(L.setEq(10) === 1 && L.setEq(6) === 1 && near(L.setEq(5), 5 / 6) && near(L.setEq(1), 1 / 6), "set-equivalents: 6+ reps = 1, 5 or fewer = reps ÷ 6");
ok(near(L.sessionLift({ items: [{ ex: "kb-press", eff: 6, sets: rep(6, 24, 1) }] }, EX).byM["front-delts"], 0.7), "6 singles at effort 5–6 = 1 set × 0.7");
const ov = { ...L.EXERCISES, "kb-clean": { ...L.EXERCISES["kb-clean"], main: ["glutes", "hamstrings"], sup: ["traps"], edited: true } };
const ov2 = { ...L.EXERCISES, "kb-clean": { ...L.EXERCISES["kb-clean"], main: ["glutes"], sup: ["traps"], edited: true } };
ok(!L.sessionLift({ items: [{ ex: "kb-clean", eff: 8, sets: rep(5, 24, 8) }] }, ov2).byM.hamstrings && !L.sessionLift({ items: [{ ex: "kb-clean", eff: 8, sets: rep(5, 24, 8) }] }, ov2).byM.back, "an edited exercise overrides the built-in muscles (his edit wins)");
ok(L.exList({ exercise: { "kb-clean": { name: "KB clean", main: ["glutes"], sup: [], edited: true } } })["kb-clean"].main.join() === "glutes", "exList: his saved edit replaces the default");
console.log(bad ? `muscle.mjs: ${bad} of ${n} FAILED` : `muscle.mjs: ${n} checks passed`); if (bad) process.exit(1);
