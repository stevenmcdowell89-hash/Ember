import { modePeriods, modeOn, PLAN_B, debtAt, fromGarmin, sampleData, sampleIntraday, sampleStream, buildModel, planner, anchorHistory, healthspan, levers, weekEndIdx, direction, factorWeekly, factorInputs, HS_FACTORS, factorHR, vo2Target, HM_SIGNALS, DEFAULT_CONFIG, CATS, MODEL, STRENGTH_K, READY_W, READY_SC, tgtPoint, STRAIN_RAMP, STRAIN_B, STRAIN_K, STRAIN_TMAX, STRAIN_TH, strainScale, mean, median, sd, circMean, circSD, dayNum, iso } from "./model.js";
import { complexGroups, autoComplex, EXERCISES, MUSCLES, MUSCLE_INFO, muscleOf, exMuscles, volZone, VOL_EDGES, recovery, EFFORT, effLabel, effOf, effCredit, DEFAULT_EFF, SHORT_REPS, POOL_REPS, SESSION_CAP, MIN_LOAD, WIN_SMALL, WIN_BIG, WIN_EXTRA, TYPES, TM_SHARE, liftInputs, exList, slug, sessionLift, maxes, lastLog, prefill, testE1rm, TEST_CAP, weeklyHard, HS_UNITS, KB_HR_SHARE, NOVELTY_CAP } from "./lift.js";
import { runPatterns, WINDOW as PAT_WINDOW, JOURNAL_CATALOG, JOURNAL_SECTIONS, DEFAULT_TRACKED, journalItem } from "./patterns.js";
import { outlook as coachOutlook, brief as coachBrief, pageNote, pageBrief, pageKind, homePhase, homeBrief, chipFor, autoPrompt, weekExtras, monthly, monthOf, prevMonth, nextMonth, monthName, markSeen, GP, dur as cdur, clk as cclk } from "./coach.js";
import { stories as morningStories, libBehaviours } from "./story.js";
import { CATALOG, SECTIONS, MAX_PIECES, ACT_CATS, AVOID, PIECE_STATE, pieceDef, pieceTitle, aimTxt, pieceKey, cleanPlan, planList, currentPlan, startPlan, evalWeek, planCtx, planHistory, weekValue, usual, suggestPiece, stepUp, planWarnings, usualInfo, paceLine, weekStartOf, samplePlan, planFact } from "./plan.js";
import { sleepDebt, whyCards, yesterdayCauses, trendSentence, healthSummary, weeklyReview } from "./insights.js";
import { $, hm, hmL, clock, f0, f1, f2, sgn, D, dlabel, dlong, short, monthY, wday, addDays, esc, qual, ord, COL, DOM, ST_COL, CAT_COL, CAT_AB, STG, scoreCol, badge, ring, spark, rangeSpark, chart, legend, linreg, explain, scaleBar, INFO, resetInfo, info } from "./ui.js";

const BUILD = "v18.16 · build 2026-12-18 15:26";
const view = $("#view");

// ---------- persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("hd." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hd." + k, JSON.stringify(v)); } catch {} },
};
let cfg = { ...DEFAULT_CONFIG, ...store.get("cfg", {}) };
let overrides = { rpe: store.get("rpe", {}), checkin: store.get("checkin", {}) };
let SRC = null, M = null, loadState = { status: "loading", msg: "" }, lastFetch = 0;
let DEBT = null;
const rebuild = () => { seedSample(); M = buildModel(SRC, cfg, overrides); DEBT = sleepDebt(M); PAT = null; };
// Sample mode (v14.0): a demo plan and a few journal evenings so the plan screens have something to show. Memory only.
const seedSample = () => { if (!SRC || SRC.source !== "sample" || SRC.inputs.plan) return; const S = samplePlan(SRC.days); SRC.inputs.plan = S.plan; SRC.inputs.journal ||= S.journal; };
(() => { const u = new URL(location.href), k = u.searchParams.get("k"); if (k) { store.set("k", k); u.searchParams.delete("k"); history.replaceState(null, "", u.pathname + u.hash); } })();
const token = () => store.get("k", null);
const isSample = () => SRC && SRC.source === "sample";

// ---------- data + freshness ----------
async function fetchRaw() {
  const r = await fetch("/api/data", { headers: { "x-view-token": token() } });
  if (!r.ok) throw new Error(r.status === 401 ? "link token not accepted" : "data fetch failed (" + r.status + ")");
  const raw = await r.json(); store.set("raw", raw); lastFetch = Date.now(); return raw;
}
async function loadData({ fresh = true } = {}) {
  const k = token();
  if (!k) { SRC = sampleData(dayNum(new Date())); loadState = { status: "sample" }; rebuild(); render(); return; }
  const cached = store.get("raw", null);
  if (cached && !SRC) { try { SRC = fromGarmin(cached); loadState = { status: "garmin", msg: "cached" }; rebuild(); render(); } catch {} }
  try { SRC = fromGarmin(await fetchRaw()); loadState = { status: "garmin", msg: "" }; }
  catch (e) { if (!SRC) { SRC = sampleData(dayNum(new Date())); loadState = { status: "sample", msg: String(e.message) }; } else loadState = { status: "garmin", msg: "offline" }; }
  rebuild(); render(); setTimeout(storePatterns, 1500);
  // AI status (v12.0): once known, pages that can be re-worded (briefs, reports) render again; nothing waits for it
  if (!isSample()) aiLoad().then(() => { if (!aiOn()) return; if (/^#(month|week)/.test(location.hash)) render(); if (coachState.open && coachState.brief) openCoach(coachState.page, { brief: coachState.brief.kind, arg: coachState.brief.arg, snap: coachState.snap }); });
  // Opening the app asks the Worker for a fresh Garmin pull when the last one is over 10 minutes old (rate-limited server-side)
  if (fresh && !isSample()) {
    const age = Date.now() - Date.parse(SRC.sync?.last?.at || 0);
    if (age > 10 * 60e3) {
      loadState.msg = "refreshing"; chip();
      try { const j = await (await fetch("/api/sync", { method: "POST", headers: { "x-view-token": k } })).json(); if (!j.skipped && !j.error) { SRC = fromGarmin(await fetchRaw()); rebuild(); } } catch {}
      loadState.msg = ""; render();
    }
  }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && M && !isSample() && Date.now() - lastFetch > 5 * 60e3) loadData(); });
async function saveInput(kind, key, value) {
  const lift = ["sets", "routine", "exercise", "tm", "rmtest", "sore"].includes(kind);
  if (!lift) { overrides[kind][key] = value; store.set(kind, overrides[kind]); } // lifting logs: server only (sample mode: memory only)
  if (SRC && SRC.inputs) (SRC.inputs[kind] ||= {})[key] = value;
  if (token() && !isSample()) fetch("/api/input", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ kind, key, value }) }).catch(() => {});
}
// Past days are cached for the session; today is always refetched (the v3 cache froze the HR line at 17:06)
const dayCache = {};
async function intraday(date) {
  if (isSample()) return sampleIntraday(M.byDate[date] || M.today);
  if (date !== M.today.date && dayCache[date]) return dayCache[date];
  try { const r = await fetch("/api/day?date=" + date, { headers: { "x-view-token": token() } }); if (r.ok) { const j = await r.json(); if (date !== M.today.date) dayCache[date] = j; return j; } } catch {}
  return { hr: [] };
}
const streamCache = {};
async function actStream(a) {
  if (isSample()) return sampleStream(a);
  if (streamCache[a.id]) return streamCache[a.id];
  try { const r = await fetch("/api/act?id=" + a.id, { headers: { "x-view-token": token() } }); if (r.ok) return (streamCache[a.id] = await r.json()); } catch {}
  return { t: [], hr: [], poly: [] };
}
// Round 8 fix: when a session has landed but the all-day HR hasn't caught up, say both.
const actsTo = () => { const t = M?.today; if (!t || !t.acts.length) return null; const e = Math.max(...t.acts.map((a) => a.start + a.dur)); const u = SRC?.sync?.hrUpto; return u && u.date === t.date && e > u.min + 2 ? e : null; };
const upTo = () => { const u = SRC?.sync?.hrUpto; if (!u) return null; return u.date === M.today.date ? clock(u.min) : `${short(u.date)} ${clock(u.min)}`; };
const nowMin = () => { const t = new Date(); return t.getHours() * 60 + t.getMinutes(); };

// ---------- formula log (each formula is also in a collapsed "How it's calculated" on its own page) ----------
const F = {
  "HM-1": { name: "Health monitor", v: MODEL.health, ev: "Adapted", plain: "Each overnight signal (HRV, resting HR, sleeping HR, breathing rate, sleep stress, and blood oxygen if Garmin has it) is compared with your own last 60 nights. Your normal is your average ± 2 SD, never narrower than a set floor. A signal counts as off only when it's outside in the direction illness pushes it. 0 off: in range. 1–2: watch. 3 or more, or resting HR above +2 SD two mornings running: possible illness, and the strain target is held at Recover.", tex: "normal = mean₆₀ ± max(2·SD₆₀, floor)   (HRV on ln scale)\nfloors: HRV ±12%, RHR ±3, sleeping HR ±3, breathing ±1, sleep stress ±6, SpO₂ ±2\noff = outside normal in the illness direction\nlevel = red if off ≥ 3 or RHR z > 2 two mornings; amber if off ≥ 1" },
  "INS-1": { name: "Why it moved", v: "insights v1", ev: "Heuristic", plain: "For each behaviour (evening session, strain 13+, high-stress day, asleep after midnight), compare the next morning's HRV, resting HR or readiness on days with and without it, over your last 240 days. A card shows only with 6+ examples on each side and a gap of at least 0.5 SD.", tex: "gap = (mean_yes − mean_no) / SD_all;  show if n_yes ≥ 6, n_no ≥ 6, |gap| ≥ 0.5, in the bad direction" },
  "INS-3": { name: "Weekly review", v: "insights v1", ev: "Heuristic", plain: "Last complete week (Sun–Sat, ready on Sunday morning) against the week before. The focus is the first of: several health-monitor days off, sleep 30+ min under need, going over on Recover days, 2+ evening sessions (if that costs you HRV), 3+ nights asleep after midnight (if that costs you), regularity under 80, fewer than 3 days in the strain band.", tex: "—" },
  "SLP-5": { name: "Sleep debt", v: MODEL.sleep, ev: "Adapted", plain: "Each of the last 7 nights' shortfall against your baseline need (your usual sleep + 30 min, at least 7 h), with recent nights counting most: last night in full, then halving every 2 nights (71%, 50%, 35%, 25%, 18%, 13%). A short night has mostly faded after about 4 nights, which matches how long recovery sleep takes in the lab (Kitamura 2016: about 4 nights to repay 1 h of debt), but a run of short nights still stacks up, because deficits accumulate (Van Dongen 2003). A steady 1 h a night short settles at about 3 h rather than growing for ever. Longer nights don't cancel short ones directly; time does.", tex: "debt = Σ_k=0..6 w_k · max(0, B − sleep_k),  w_k = 0.5^(k/2)  (k = nights ago)\nB = max(7 h, median₂₈ sleep + 30 min)", src: "Weights: half-life 2 nights, set from Kitamura et al. 2016 (Sci Rep 6:35812) and Van Dongen et al. 2003 (Sleep 26:117)" },
  "RDY-5": { name: "Readiness number", v: MODEL.readiness, ev: "Heuristic", plain: "Three things from last night, each compared with your own last 60 days. HRV: higher than your normal is better, and low-normal costs less than clearly low. Resting HR: above your normal counts in full; below it earns only 30%, because it rarely drops and you can't push it down in the short term. One step is at least 3 bpm, since Garmin reports whole beats. Sleep: one step for every 2 hours short of Garmin's need, and 75% of Garmin's awake time beyond 30 minutes counts as sleep (restless-but-asleep time is where Garmin and WHOOP disagree most). The three are combined (HRV 45%, resting HR 30%, sleep 25%) and put on a fixed scale centred on your typical morning: a typical morning for you is about 50 (you usually sleep short of Garmin's need, so a night with all three exactly at your normal is about 69), each step away moves it the same amount every time, and red (under 34) needs a clearly worse night than usual. Since v8.6 (18 Nov 2026) this replaced ranking each morning against your last 90 days, which made about 40% of mornings red. Garmin sometimes revises the day's resting HR (or HRV and sleep) at a later sync in the morning; readiness then updates with it, and every page shows the same updated number.", tex: `z_HRV = (ln HRV_last night − mean₆₀ ln HRV) / SD₆₀        (clamped ±3)\nz_RHR = −(RHR_last night − mean₆₀) / max(SD₆₀, 3 bpm)    (clamped ±3; if above 0, × 0.3)\nsleep = Garmin sleep + 0.75 · max(0, awake − 30 min)\nz_sleep = (sleep − need) / 120 min                    (clamped −2…+1)\nc = ${READY_W.hrv}·z_HRV + ${READY_W.rhr}·z_RHR + ${READY_W.sleep}·z_sleep   (missing ones re-weighted)\nscore = 100 · Φ((c + ${READY_SC.centre}) / ${READY_SC.step})                  (clamped 1…99; your typical c ≈ −0.5)\ncontribution of a signal = score − score with that signal at your normal`, src: "No validated composite exists. Inputs follow Plews 2013 (ln HRV vs baseline) and Buchheit 2014. Weights, the sleep credit and the scale are my choices, checked against your WHOOP colours for 1–18 Nov 2026 (14 of 18 mornings the same colour)." },
  "RDY-4": { name: "Readiness status (the colour)", v: MODEL.readiness, ev: "Adapted", plain: "Uses 7-day averages, which smooth out single bad nights. This is the part the research supports for adjusting training.", tex: "HRV: z = (mean₇ ln HRV − mean₆₀ ln HRV) / SD₆₀; amber < −0.5, red < −1\nRHR: z = (mean₇ RHR − mean₆₀) / SD₆₀; amber > +0.5, red > +1\nstatus: red if any red or two amber; amber if one amber", src: "Vesterinen 2016; Plews 2013/2014; Radin 2020" },
  "STRAIN-1": { name: "Day strain", v: MODEL.strain, ev: "Heuristic", plain: "Every 2-minute heart-rate sample adds to a running total, weighted by how hard your heart is working against your own heart-rate reserve: from your normal resting HR (your average over the last 60 days) up to your max of about 193. It uses your normal, not that morning's, so a high resting HR after a hard day, poor sleep or illness doesn't make the same effort count for less; that morning's resting HR goes into readiness instead. The weight rises steeply with intensity (Banister's TRIMP with a steeper curve), so a minute at 165 bpm counts about 3.7 times a minute at 125, and 90 minutes of padel averaging 155 scores well above an hour's Zone 2 run. Below 20% of your reserve (about 79 bpm) nothing counts; from there to 35% (about 101 bpm) a minute counts only partly, so getting ready, stairs and a stroll for coffee add a little. The total goes on the 0–21 scale, fitted to your own WHOOP padel sessions and days. Above 16 the scale gets steadily harder to climb: each extra point needs more effort than the last, so a big day lands around 18–19 and 21 is never actually reached (a run plus padel on the same day reads about 18–19, not a maxed-out 21). Below 16 nothing changes. As you get fitter your heart rate is lower for the same work, so the same session gives less strain: your physiology is the calibration. Logged sets add a muscle part (STRAIN-4) to the same total. v8.8 (18 Nov 2026) brought in the steeper curve and the refit; v8.10 switched to your normal resting HR. History was recomputed each time.", tex: `T = Σ Δt · x · 0.64 e^(${STRAIN_B} x) · ramp(x)\nramp(x) = 0 below ${STRAIN_TH}, rising linearly to 1 at ${(STRAIN_TH + STRAIN_RAMP).toFixed(2)}, 1 above\nx = (HR − RHR_normal) / (HR_max − RHR_normal), RHR_normal = mean resting HR of the previous 60 days\nT_day = T_HR + Σ muscle units of the day's logged sessions (STRAIN-4)\nL = 21 · ln(1 + T/${STRAIN_K}) / ln(1 + ${STRAIN_TMAX}/${STRAIN_K})\nstrain = L up to 16; above 16: 16 + 5 · (1 − e^(−(L − 16)/5)) (soft top, never reaches 21)\nexponent and scale fitted to your WHOOP padel sessions and days (Oct–Nov 2026)\nearlier versions: v2 every sample above resting, v3 a hard line at ${STRAIN_TH}, v4 the ramp with exponent 1.92; history recomputed each time`, src: "Banister 1991 TRIMP over the day, with the exponent steepened and the scale fitted to your own WHOOP figures (WHOOP doesn't publish its formula). Load (LOAD-2) keeps Banister's standard 1.92." },
  "STRAIN-3": { name: "Workout strain", v: MODEL.strain, ev: "Heuristic", plain: "The same strain, worked out from the session's own heart-rate recording (about every 5 seconds) instead of the 2-minute all-day feed. 'Added to the day' is how much higher the day's strain is with the session than without it; because the scale is a log, the same session adds less to a busy day. Sessions with logged sets also get a muscle part (STRAIN-4), added in the same units before the scale.", tex: `session T = T_HR + muscle units (STRAIN-4)\nT_HR = Σ Δt · x · 0.64 e^(${STRAIN_B} x) · ramp(x) over recording samples (same weighting as STRAIN-1)\nworkout strain = same scale as day strain (STRAIN-1), soft top above 16\nadded = strain(day T) − strain(day T − session T)\nhardest 10 min = the 10-minute window with the most T, as a share of the session`, src: "Same scale as day strain (STRAIN-1)." },
  "STRAIN-4": { name: "Muscle part of strain", v: MODEL.strain, ev: "Heuristic", plain: "Logged sets count by how many you did, weighted by your muscle-effort tap (9–10 = 1.0, 7–8 = 0.75, 5–6 = 0.4, 3–4 or less = 0.15; no tap counts as 7) and the size of the movement, at most 10 per exercise. Since v15.0 kettlebells count the same way (the sets you did), instead of kg moved against a reference set, which undercounted autoregulated density work. Ballistic kettlebell moves (swings, cleans, snatches, clean & press) lose 30%, the share heart rate already sees. A session well above your usual volume for a muscle counts up to 1.2×. Each counted set is worth 9 strain units, the same units as the heart-rate part, so both go through one log scale. The 9 units, the 30% and the cap of 10 are judgement calls (heuristics), not published values. The muscle map does not feed strain.", tex: `per exercise: hs = min(${SESSION_CAP}, sets done × effort share)   [effort share: 9–10 → 1.0 · 7–8 → 0.75 · 5–6 → 0.4 · ≤ 4 → 0.15; no tap → ${DEFAULT_EFF}]
kettlebells and timed blocks: the same rule (sets done), since v15.0
strain hs = hs × size (compound 1, isolation 0.5) × (ballistic KB: 1 − ${KB_HR_SHARE})
novelty = mean over the lift's main muscles of clamp(session sets ÷ your 6-month median per session, 1, ${NOVELTY_CAP}) (needs 3 earlier sessions)
muscle units = ${HS_UNITS} × Σ strain hs × novelty   [heuristic: ${HS_UNITS} units ≈ a hard 20-set lift scores like your median padel session]
session T = T_HR + muscle units; day T = T_HR(day) + Σ muscle units`, src: "Sets per muscle as the unit of lifting dose: Schoenfeld et al. 2017, Baz-Valle et al. 2022, Pelland et al. 2024. The conversion to strain units is Ember's own calibration (r12–r14 handovers); WHOOP's is unpublished." },
  "MUSCLE-1": { name: "Muscle map: weekly sets", v: "v16.8", ev: "Heuristic", plain: "Each exercise names its main and supporting muscles (Ember's estimate from several sources, v16.6; your own edits win). A set you log counts 1 for each main muscle and ½ for each supporting muscle (Pelland 2024 found indirect sets fit best at half). Each set is credited by your muscle-effort tap on a gentle curve: 8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, 4 or less = 0.5 (Robinson 2024: closer to failure helps, gently); no tap = full credit (v16.6). Short sets are pooled by reps (v16.6): a set of 6 or more reps counts as one set, but sets of 5 reps or fewer add their reps together and every 6 reps = 1 set (a single press = ⅙). This is a heuristic: set counting is supported for roughly 6–20+ reps taken near failure (Baz-Valle 2021), and heavy sets of 3 need about twice as many sets for the same growth (Schoenfeld 2014); the 6-reps-per-set conversion is Ember's rule of thumb, so treat low-rep totals as an estimate. A kettlebell timed block counts the sets you did, rated once by the block's effort. A complex (exercises done back to back as one round, like the armor building complex) counts once per muscle per round, at the best role any part gives that muscle; that muscle's reps for the round are the reps of the parts at that role. At most 10 counted sets per muscle per session (a heuristic for diminishing returns). Only sets you log in Ember count, never Garmin's. The weekly totals are graded on one scale for every muscle (v16.8), from Pelland et al. 2026, which counted sets the same fractional way: under 4 little or none, 4–10 some growth (real, but less than more sets would give), 10–20 productive (the target, most of the week's growth), 20–30 diminishing returns, over 30 very high (few studies). It replaced RP's per-muscle MEV/MAV/MRV coaching numbers, which were never tested muscle by muscle and assume direct sets only. It's guidance on what's being hit, not a measurement.", tex: `set-equivalent(set) = 1 if reps ≥ ${SHORT_REPS + 1}, else reps ÷ ${POOL_REPS}   [heuristic]\ncounted(exercise, muscle) = min(${SESSION_CAP}, Σ set-equivalents × credit)   credit: 8–10 → 1.0 · 7 → 0.9 · 5–6 → 0.7 · ≤ 4 → 0.5 · no tap → 1.0\ncomplex: per round, the muscle's reps = Σ reps of the parts at its best role (main 1, else ½); set-equivalent of that\nmuscle(session) = min(${SESSION_CAP}, Σ main counted + ½ Σ supporting counted)\nweek = Σ sessions in the last 7 days (map) or Sun–Sat (chart)\nzone (v16.8, every muscle): Little or none (< 4, or 0 sets) · Some growth (4 to < 10) · Productive (10–20, the target) · Diminishing returns (> 20–30) · Very high (> 30)`, src: "Pelland et al. 2026, Sports Medicine 56:481–505 (dose-response of weekly fractional sets, 67 studies; the scale's edges are its efficiency tiers, rounded); Robinson et al. 2024 (proximity to failure); Baz-Valle et al. 2021 (set counting across rep ranges); Schoenfeld et al. 2014 (3RM vs 10RM sets); Exercise muscles: Ember's consensus of StrengthLog, Jefit, ExRx and EMG studies (docs/research/exercise-muscles.md)." },
  "MUSCLE-2": { name: "Muscle map: recovery", v: "v15.0", ev: "Heuristic", plain: "Three states, no percentages, because no validated fatigue half-life model exists. A session that gave a muscle at least 2 counted sets starts a window: 72 h for big muscles (chest, back, quads, hamstrings, glutes), 48 h for the rest, plus 24 h if your effort on it reached 9–10 or it got more than 8 counted sets. The first half of the window is still loaded, the second half recovering, then fresh. Marking a muscle sore today makes it still loaded for the day. Muscles typically recover over roughly 24–72 h, longer after sets to failure and more volume.", tex: `window = (big ? ${WIN_BIG} : ${WIN_SMALL}) h + (effort ≥ 9 or sets > 8 ? ${WIN_EXTRA} h : 0)   (needs ≥ ${MIN_LOAD} counted sets)\nstill loaded: end → end + window/2 · recovering: → end + window · fresh after · sore today → still loaded`, src: "Recovery time course after resistance exercise: Morán-Navarro et al. 2017, Schoenfeld & Grgic 2018 (frequency reviews). Windows are Ember's heuristic." },
  "TGT-1": { name: "Daily strain target", v: MODEL.target, ev: "Heuristic", plain: "The target is a number that moves with this morning's readiness score: the higher the score, the more strain it asks for. Aim for the number, give or take 1. The label (Recover, Maintain or Build) comes from the readiness word (Poor under 34, Moderate 34–66, Good 67+) and the number always sits inside that label's fixed range: Recover 4.5–7.5, Maintain 7.5–13, Build 12–15. Those ranges never move with how much you've trained; your fitness shows up in the strain number itself, because it is measured against your own heart-rate reserve. A possible-illness flag holds the target at Recover (no more than 6). Your load ratio doesn't change the target: readiness already reads how you've absorbed recent training, and the ratio is on the Load page for you to judge. Today's training never moves today's target.", tex: "score 1–33 (Poor) → target 4.5 … 7.5 in a straight line\nscore 34–66 (Moderate) → 7.5 … 13\nscore 67–99 (Good) → 13 … 15\nwindow = target ± 1 · illness flag → Recover, target ≤ 6\nprogress = today's day strain against the window", src: "WHOOP describes a recovery-steered strain target but doesn't publish it. The ranges are the ones Ember used on 18 Nov 2026, pinned at your request; the straight-line mapping and the ±1 window are my choices. The load-ratio cut was removed in v8.9: HRV-guided training works on its own (Kiviniemi 2007, Vesterinen 2016, Javaloyes 2019) and the load ratio's injury evidence is disputed (Impellizzeri 2020)." },
  "LOAD-2": { name: "Session load (TRIMP)", v: MODEL.load, ev: "Adapted", plain: "Heart-rate minutes from the session's own recording, every second above resting, weighted so harder minutes count much more. Older sessions without a recording use Garmin's time in each zone instead. Load feeds the weekly load and the load ratio; strain is the separate 0–21 number.", tex: "TRIMP = Σ Δt · x · 0.64 e^(1.92 x)   over recording samples with x > 0\nx = (HR − HR_rest) / (HR_max − HR_rest)\nno recording: Σ_zones (t_z / 60) · x(HR_mid(z)) · …, time below zone 1 at min(avgHR, Z1 floor)", src: "Banister 1991" },
  "LOAD-3": { name: "Strength top-up from RPE", v: MODEL.load, ev: "Heuristic", plain: "Wrist HR misses short lifting sets, so a rated strength session uses the higher of its HR load and its rating.", tex: `strength load = max(TRIMP, RPE × minutes × ${STRENGTH_K})`, src: "Foster 2001 session-RPE" },
  "LOAD-4": { name: "Load ratio (acute ÷ chronic)", v: MODEL.load, ev: "Adapted", plain: "Acute = your load over roughly the last week, chronic = roughly the last month, both as daily averages that weight recent days more. The ratio says how this week compares with what you're used to.", tex: "acute = EWMA of daily TRIMP, λ = 2/(7+1)\nchronic = EWMA, λ = 2/(28+1)\nratio = acute / chronic\nband on the chart = 0.8–1.3 × chronic", src: "Williams 2017 (EWMA). Injury prediction is disputed (Impellizzeri 2020), so it's shown as context only." },
  "STRESS-1": { name: "Stress timeline (estimate)", v: "stress v1", ev: "Heuristic", plain: "Garmin's API gives no stress timeline. This uses the closest thing it does give: how far your heart rate sits above resting while you're not asleep or exercising. Smoothed over 10 minutes. Walking and climbing stairs also raise it, so read it next to what you were doing.", tex: "excess = HR − RHR_day   (outside sleep and recorded sessions)\nsmoothed: 10-minute moving average\ncalm < 10 · low 10–20 · medium 20–30 · high ≥ 30 bpm above resting", src: "Heuristic. Garmin's own stress score uses HRV, which the API doesn't expose minute by minute." },
  "BB-1": { name: "Body Battery 24 hours", v: "bb v2", ev: "Presentation", plain: "Garmin's own score. The API gives about six turning points a day plus events (sleep, activity, stress, recovery); the line joins those points.", tex: "line = Garmin key points, joined\nshaded: sleep (violet), sessions (sport colour)\nmarkers: Garmin events with their impact", src: "Garmin Personal API: bodyBattery reports" },
  "SLP-2": { name: "Sleep consistency", v: MODEL.sleep, ev: "Established", plain: "Bedtimes and wake times are averaged on a clock (so 23:50 and 00:10 average to midnight, not noon). The \"How your window is shifting\" chart (v16.8) is not an average of your nights: it shows the body-clock window from the bedtime planner (SLP-4), week by week.", tex: "midpoint = (sleep start + wake) / 2\nmeans and SDs on circular clock time\nbody-clock window (week) = anchor bedtime → usual wake, from SLP-4 (see there)", src: "Circular statistics" },
  "SLP-3": { name: "Sleep Regularity Index", v: MODEL.sleep, ev: "Adapted", plain: "Take every minute of the last 7 days and ask: were you in the same state (asleep or awake) at the same minute the day before? 100 = identical every day, 0 = random.", tex: "SRI = −100 + 200 · P(same state 24 h apart), 7 days, main sleep only", src: "Phillips 2017; Windred 2024 (UK Biobank, 60,977 people)" },
  "SLP-4": { name: "Bedtime planner B (anchor + nudge)", v: "planner B (v11.0; window chart v16.8)", ev: "Adapted", plain: "A steady anchor bedtime: your usual wake time minus your baseline need (your habitual sleep + 30 min, at least 7 h) divided by how efficiently you sleep, kept within −30/+15 min of your usual bedtime. It's recalculated each Sunday and moves at most 15 min a week. Tonight's suggestion is the anchor minus a small nudge: a quarter of your weighted sleep debt plus 10 min after a big day (strain 14+), at most 30 min, less any nap, and shrunk when your regularity is low (full at SRI 80+, a quarter at 60 or below). It never moves more than 15 min from last night's suggestion. Illness/travel days are left out of the anchor; travel days get no nudge. The bedtime reminder uses the same planner, unless you planned your own time. Sleep → Consistency → \"How your window is shifting\" (v16.8) draws the anchor and usual wake week by week: the planner replayed over 3 or 6 months (plus 4 weeks to warm up), each week read on its last day, so it moves exactly as these rules allow; this week's point always matches tonight's anchor.", tex: "anchor_raw = wake_usual − B / SE,  B = max(7 h, habitual + 30),  clamped usual −30 / +15\nanchor_week = clamp(anchor_raw, anchor_last ± 15)          (Sundays)\nnudge = min(30, 0.25·debt + 10·[strain ≥ 14]) − naps,  × w_SRI\nw_SRI = clamp((SRI − 60) / 20, 0.25, 1)\ntonight = clamp(anchor − nudge, last night ± 15)\nwindow(week w) = [anchor, wake_usual] on the last day of w (Sun–Sat; this week: today)", src: "Anchor and regularity: Phillips 2017, Windred 2024; debt payback: Kitamura 2016; caps are judgement" },
  "HS-2": { name: "Longevity age", v: MODEL.healthspan, ev: "Adapted", plain: "Worked out once a week, on Sunday, from data up to the end of Saturday. Each factor's 6-month average is read off a published risk curve (a hazard ratio against someone at target), turned into years with 10 × ln(HR), shrunk by its overlap weight, and the years are added to your age. At target a factor is worth exactly 0 years.", tex: "week end = last Saturday before today (weeks run Sun–Sat)\nyears_i = a_i · 10 ln HR_i(6-month mean_i)\nlongevity age = age + Σ years_i\nheading for = age + Σ a_i · 10 ln HR_i(30-day mean_i)", src: "Method after the WHOOP white paper; curves rebuilt from the cited studies; the overlap weights a_i are judgement" },
  "HS-3": { name: "Pace of ageing", v: MODEL.healthspan, ev: "Adapted", plain: "How your last 30 days compare with your last 6 months, as a speed: 1.0× is one year per year, lower is better.", tex: "pace = (0.5 + (Σ₃₀ − Σ₆ₘ)) / 0.5, clamped [−1, 3]", src: "WHOOP definition" },
  "HS-4": { name: "Levers and direction of travel", v: MODEL.healthspan, ev: "Heuristic", plain: "Lever: starting from your last 30 days, one set step on each factor (e.g. +10 min zone 4–5 a week), valued on the curve after overlap; the biggest gain wins and the list is re-ranked weekly. Direction: a factor is improving if its 30-day years are at least 0.1 better than its 6-month years, slipping if 0.1 worse, otherwise steady.", tex: "gain_i = a_i · 10 (ln HR_i(v30 + step_i) − ln HR_i(v30))\nlever = argmin gain_i\ndirection_i = years_i(30 d) − years_i(6 mo): < −0.1 improving, > +0.1 slipping", src: "My heuristic" },
  "FLAG-1": { name: "Outlier and drift flags", v: "trends v1", ev: "Heuristic", plain: "A value 2 SD from your 60-day normal, or 3 days in a row 1 SD the same way.", tex: "|z| ≥ 2 vs 60-day baseline; drift = 3 days ≥ 1 SD same way", src: "Heuristic" },
};

// ---------- chart mounting ----------
const charts = {}; const slot = (id) => `<div data-chart="${id}"></div>`;
const mount = () => { for (const [id, make] of Object.entries(charts)) { const s = view.querySelector(`[data-chart="${id}"]`); if (!s) continue; const p = s.parentElement, cs = getComputedStyle(p); s.replaceWith(make(p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))); } };
const sec = (t, right = "") => `<div class="sec"><span>${t}</span>${right}</div>`;
const more = (t) => `<span class="more">${t}</span>`;
const back = (extra = "") => `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button>${extra}</div>`;
function chip() {
  const el = $("#srcChip"); if (!el) return;
  el.innerHTML = loadState.status === "loading" ? `<span class="src">loading</span>` : isSample() ? `<span class="src sample">Sample data</span>`
    : (() => { const A = dataAge(), st = A && A.age > STALE_MIN; // v18.16: "synced HH:MM · n h ago", amber after 2 h
      return `<span class="src live ${st ? "stale" : ""}">${loadState.msg === "refreshing" ? "refreshing…" : A ? `synced ${A.date === M.today.date ? clock(A.min) : short(A.date) + " " + clock(A.min)} · ${agoTxt(A.age)}` : "Garmin"}${loadState.msg && loadState.msg !== "refreshing" ? " · " + loadState.msg : ""}</span>`; })();
}
// "A normal day by now" (v7.2): the typical cumulative strain at the minute today's data reaches (HR, or a session estimated
// past it), not at the end of the current clock hour. Before v7.2 it read typ[hour] = "by the end of this hour", while the
// HR feed often lags 30–60 min, so a normal day always looked ahead of you.
const typAt = (typ, min) => { if (!typ || min == null) return null; const h = min / 60 - 1, a = Math.floor(h), f = h - a, v = (k) => (k < 0 ? 0 : typ[Math.min(23, k)]); return strainScale(v(a) + (v(a + 1) - v(a)) * f); };
const dataMin = (d) => { const u = SRC?.sync?.hrUpto, hrM = u && u.date === d.date ? u.min : d.hrEnd; const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(); return Math.min(nowM, Math.max(hrM ?? nowM, d.strainEst?.upTo ?? 0)); };
const typicalCurve = (date, n = 28) => { const ds = M.days.filter((d) => d.date < date && d.strainCurve).slice(-n); return ds.length >= 5 ? Array.from({ length: 24 }, (_, h) => median(ds.map((d) => d.strainCurve[h]))) : null; };
const stateTxt = { green: "Ready to train", amber: "Take care", red: "Back off", none: "No data", high: "Unusually high", insufficient: "Building baseline" };
// v8.5: one name ("Readiness") and one scale (Good 67+ / Moderate 34–66 / Poor < 34) everywhere the number shows.
const readyWord = (s) => (s == null ? "–" : s >= 67 ? "Good" : s >= 34 ? "Moderate" : "Poor");
// The line under the number describes the same three inputs the number uses (last night), never the 7-day trend.
const lastNightLine = (R) => { const P = R?.parts || {}, nm = { hrv: "HRV", rhr: "resting HR", sleep: "sleep" }, lo = [], hi = [];
  for (const k of ["hrv", "rhr", "sleep"]) { const z = P[k]; if (z == null) continue; if (z <= -0.5) lo.push(nm[k]); else if (z >= 0.5) hi.push(nm[k]); }
  const j = (a) => a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0], cap = (t) => t[0].toUpperCase() + t.slice(1);
  if (!lo.length && !hi.length) return { txt: "Last night: HRV, resting HR and sleep near your normal", tone: "" };
  return { txt: "Last night: " + [lo.length ? `${j(lo)} worse than your normal` : "", hi.length ? `${j(hi)} better than your normal` : ""].filter(Boolean).join("; "), tone: lo.length > hi.length ? "bad" : hi.length > lo.length ? "good" : "" }; };
const lastNight = () => (M.today.total != null ? M.today : M.days[M.days.length - 2]);

// ---------- TODAY ----------
// Round 5: a calm first screen with four things (readiness, today's strain target, last night, load), then a clear
// "More detail" break and everything else further down the scroll.
const TGT_COL = [COL.red, COL.amber, COL.green];
const tgtWord = (T) => (!T ? "–" : T.paused ? "Paused" : ["Recover", "Maintain", "Build"][T.step]);
const tgtLine = (T, v, typNow) => {
  if (!T) return "";
  if (v == null) return "No strain data yet today.";
  if (v < T.lo) return `${f1(T.lo - v)} to go to reach the window${typNow != null ? ` · a normal day has ${f1(typNow)} by now` : ""}`;
  if (v <= T.hi) return `In the window. ${f1(T.hi - v)} of room left before you go over.`;
  return `Over target by ${f1(v - T.hi)}. Keep the rest of the day easy.`;
};
const pastLine = (T, v) => (v == null ? "No strain data that day." : v < T.lo ? `Finished ${f1(T.lo - v)} under the window.` : v <= T.hi ? "Finished in the window." : `Finished ${f1(v - T.hi)} over the window.`);
// v9.0: the strain card's stat row says what tgtLine said, as three figures
const tgtStats = (T, v, typNow, ry) => {
  if (v == null) return `<div class="ks t-line">No strain data yet today.</div>`;
  const c1 = v < T.lo ? [f1(T.lo - v), "to reach window", ""] : v <= T.hi ? [f1(T.hi - v), "room left", ""] : [f1(v - T.hi), "over target", "c-bad"];
  const cells = [c1, ...(typNow != null ? [[f1(typNow), "normal by now", ""]] : []), ...(ry != null ? [[f2(ry) + "×", "load " + (ry > 1.3 ? "ramping" : ry < 0.8 ? "light" : "OK"), ry > 1.3 ? "c-amber" : ry < 0.8 ? "" : "c-green"]] : [])];
  return `<div class="tstats">${cells.map(([n, l, c]) => `<div><b class="${c}">${n}</b><span>${l}</span></div>`).join("")}</div>`;
};
const capTxt = (T) => (T.illness && !T.paused ? "Held at Recover: possible-illness flag" : "");
// v16.0 (Steven 20 Nov: "Explanations of how things are calculated don't need to be shown"): what's in today's strain number.
// These sentences used to sit on the Today card; now they're behind the card's ⓘ and on the Target page.
const tgtFacts = (d, T, live = true) => [
  live && d.strainEst ? `Includes ${f1(d.strainHr - strainScale(d.strainHrT - d.strainEst.extra))} from your session to ${clock(d.strainEst.upTo)}, estimated from its zones until Garmin's all-day heart rate catches up.` : "",
  d.strainM > 0 ? `Includes +${f1(d.strain - d.strainHr)} from your logged sets (heart rate alone: ${f1(d.strainHr)}).` : "",
  T && capTxt(T) ? capTxt(T) + "." : "",
  T && !T.paused && d.strain != null && d.strain > T.hi ? `Over the window by ${f1(d.strain - T.hi)}: keep the rest of the day easy.` : ""].filter(Boolean);
// v18.9: the ring sits on the orange strain line (youOn: 1), not the typical-day line drawn first.
// v18.8: the through-the-day strain curve (the Strain target page; Today's "Today so far" panel used it until v18.11).
// v17.0 (Steven 17 Nov: "'data to 8.5' … no idea what that means"): the ring reads "4.1 by 08:00": strain so far at the
// last full hour Garmin has sent
function dayCurve(d, T, live, h = 140) {
  const typ = typicalCurve(d.date), hr = live ? new Date().getHours() : 23, hrs = Array.from({ length: 24 }, (_, i) => i);
  const youH = live ? Math.max(0, Math.min(23, Math.floor(dataMin(d) / 60) - 1)) : null;
  return (w) => chart({ w, x: hrs, h, xfmt: (h, f) => (f ? `by ${String(h + 1).padStart(2, "0")}:00` : String(h).padStart(2, "0") + ":00"), xticks: 4, fmt: f0, yMin: 0, unit: "strain",
    bands: T ? [{ lo: T.lo, hi: T.hi, c: COL.blue, op: 0.16, label: "target" }] : [], yMax: Math.ceil(Math.max(T ? T.hi + 1 : 0, ...(typ || []).map(strainScale), ...(d.strainCurve || []).map(strainScale), 1) / 2) * 2,
    series: [{ v: typ ? typ.map(strainScale) : hrs.map(() => null), c: COL.dim, label: "Typical", dash: true, fmt: f1, w: 1.8 }, { v: (d.strainCurve || []).map((t, h) => (h <= hr ? strainScale(t) : null)), c: DOM.strain, label: "Today", area: true, fmt: f1 }],
    you: youH, youOn: 1, youText: youH == null ? undefined : `${f1(strainScale((d.strainCurve || [])[youH] ?? 0))} by ${String(youH + 1).padStart(2, "0")}:00`, caption: live ? "Dashed: your typical day. Band: today's target." : "Dashed: your typical day then. Band: that day's target." });
}
function targetBar(T, v, typNow, big = false) {
  const P = (x) => Math.max(0, Math.min(100, (x / 21) * 100));
  return `<div class="tbar ${big ? "big" : ""}"><div class="tb-track"><i class="tb-band" style="left:${P(T.lo)}%;width:${P(T.hi) - P(T.lo)}%"></i><i class="tb-fill" style="width:${P(v ?? 0)}%"></i>${typNow != null ? `<i class="tb-typ" style="left:${P(typNow)}%"></i>` : ""}</div>
    <div class="tb-ax"><span>0</span><span style="left:${P(7)}%">7</span><span style="left:${P(14)}%">14</span><span class="r">21</span></div></div>`;
}
// v9.0: the key under the strain bar (now · typical by now · target)
const tbKey = (T, v, typNow, nowWord = "now") => `<div class="tb-key"><span><i class="k-fill"></i>${nowWord} ${f1(v)}</span>${typNow != null ? `<span><i class="k-tick"></i>typical by now ${f1(typNow)}</span>` : ""}<span><i class="k-band"></i>target ${f1(T.lo)}–${f1(T.hi)}</span></div>`;
const toneCls = (t) => (t === "good" ? "c-green" : t === "bad" ? "c-amber" : "");
const HM_COL = { green: COL.green, amber: COL.amber, red: COL.red, none: COL.muted };
const HM_DOT = (q) => (!q || q.state === "none" ? COL.grey : q.off ? COL.red : q.state === "in" ? COL.green : COL.blue);
// five small dots, one per health signal, for the Today card
const hmDots = (d) => `<div class="hmdots" role="img" aria-label="${(d.health?.signals || []).filter((q) => q.k !== "spo2" || q.state !== "none").length} health signals">${(d.health?.signals || []).filter((q) => q.k !== "spo2" || q.state !== "none").map((q) => `<i style="background:${HM_DOT(q)}"></i>`).join("")}</div>`;
// v7.2: the date header steps Today back through past days (#d/<date>), in place on the Today tab like a date picker.
// A past day shows what that morning and day looked like: no live "by now", no bedtime for tonight, no inputs.
// v16.5 (Steven 22:11, "A"): the journal is one tile lower on Today; rating lives on the session page, plan start and the
// weekly review on Longevity, and the morning check-in is gone (stored check-ins are kept; none were ever logged).
function journalTile() {
  const done = !!journalFor(eveDate()), n = jconf().tracked.length;
  return `<a class="panel tap half jtile" data-go="journal"><div class="row sp"><span class="clbl">Tonight's journal</span><span class="more">›</span></div><span class="hv sm ${done ? "c-green" : ""}">${done ? "Done ✓" : `${n}<small>to tick</small>`}</span></a>`;
}
// ---------- v18.16 glance-first Today ----------
// How old the newest Garmin data is (the watch's last upload reaching Garmin), in minutes: the later of the all-day HR
// and today's last session end. Ember's own cron runs every 15 min; the age is the watch → Garmin gap, Garmin's limit.
const STALE_MIN = 120;
const dataAge = () => {
  const u = SRC?.sync?.hrUpto, t = M?.today; if (!u || !t) return null;
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  if (u.date === t.date) { const min = Math.max(u.min, actsTo() ?? -1); return { min, date: u.date, age: Math.max(0, nowM - min) }; }
  const dd = Math.round((Date.parse(t.date) - Date.parse(u.date)) / 864e5);
  return { min: u.min, date: u.date, age: Math.max(0, nowM + dd * 1440 - u.min) };
};
const agoTxt = (m) => (m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`);
// One ring: tap opens the thing's own page. win = [lo, hi, colour] marks the target window on the strain ring.
function gRing(go, frac, col, val, sub, label, win, big) {
  const r = 42, C = 2 * Math.PI * r, p = Math.max(0, Math.min(1, Number.isFinite(frac) ? frac : 0)), arc = (a, b) => `${(C * Math.max(0.002, b - a)).toFixed(1)} ${C.toFixed(1)}`;
  return `<a class="g3 tap ${big ? "big" : ""}" data-go="${go}"><div class="g3r"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-opacity=".16" stroke-width="8"/>
    ${win ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${win[2]}" stroke-opacity=".55" stroke-width="8" stroke-dasharray="${arc(win[0], win[1])}" stroke-dashoffset="${(-C * win[0]).toFixed(1)}" transform="rotate(-90 50 50)"/>` : ""}
    ${p > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${arc(0, p)}" transform="rotate(-90 50 50)"/>` : ""}</svg>
    <div class="g3in"><span class="g3v" style="color:${col}">${val}</span><span class="g3s">${sub}</span></div></div><span class="g3l">${label}</span></a>`;
}
// The one sentence under the rings: what today means, from the numbers only (no AI, nothing to wait for).
function daySentence(d, R, T, sl, need, sleepPct, HS, live, staleAt) {
  const out = [`<b style="color:${scoreCol(R.score)}">${readyWord(R.score)}.</b>`];
  if (sl.total != null && need) out.push(sleepPct < 0.85 ? `Short night (${hmL(sl.total)} of ${hmL(need)}).` : sleepPct >= 1 ? `Full night (${hmL(sl.total)}).` : `${hmL(sl.total)} of ${hmL(need)} sleep.`);
  if (HS.level === "amber" || HS.level === "red") out.push(`${esc(HS.word)}: ${esc(HS.sub)}.`);
  if (T) {
    const v = d.strain, w = `${f1(T.lo)}–${f1(T.hi)}`;
    if (T.paused) out.push(`Strain target paused (${T.paused === "ill" ? "illness" : "travel"} mode).`);
    else if (!live) out.push(`${pastLine(T, v)} Target was ${w}.`);
    else if (v == null || v < T.lo) out.push(T.step === 0 ? `Keep it light today: strain ${w}.` : `Aim for strain ${w} today${v ? `; ${f1(T.lo - v)} to go` : ""}.`);
    else if (v <= T.hi) out.push(`You're in your strain window (${w}); ${f1(T.hi - v)} of room left.`);
    else out.push(`Over your strain window by ${f1(v - T.hi)}: keep the rest of the day easy.`);
  }
  if (staleAt) out.push(`<span class="c-amber">Garmin's newest data is from ${clock(staleAt.min)}, so today's strain and steps are behind until your watch syncs.</span>`);
  return out.join(" ");
}
const lrow = (go, label, sub, val) => `<a class="lrow tap" data-go="${go}"><div class="ln"><b>${label}</b>${sub ? `<span class="ks">${sub}</span>` : ""}</div><div class="lr"><span class="num">${val}</span></div><span class="chev">›</span></a>`;
// ▲/▼ only when outside the normal band, green if that's the good side
const bandMark = (v, band, good) => { if (v == null || !band) return ""; const o = v < band[0] ? -1 : v > band[1] ? 1 : 0; if (!o) return ""; const ok = (o > 0) === (good === "up"); return `<i class="bmark ${ok ? "c-green" : "c-bad"}">${o > 0 ? "▲" : "▼"}</i>`; };
const dayWord = (date) => (date === M.today.date ? "Today" : date === M.days[M.days.length - 2]?.date ? "Yesterday" : null);
const curM = () => M; // Home shadows M with the model as it stood on the chosen day
function Home(date) {
  const GM = curM(), idx = date ? GM.days.findIndex((q) => q.date === date) : GM.days.length - 1;
  if (idx < 0 || (date && idx === GM.days.length - 1)) { go("", { replace: true }); return; }
  const live = idx === GM.days.length - 1;
  const M = live ? GM : { ...GM, days: GM.days.slice(0, idx + 1), today: GM.days[idx] }; // the model as it stood that day
  const d = M.today, R = d.ready, P = planner(M), H = healthspan(M), y = M.days[M.days.length - 2], sl = d.total != null ? d : y, T = d.target;
  const need = sl.sleepNeedG || P.need, bbNow = live ? d.bbLatest ?? d.bbHigh : d.bbHigh;
  const debt = live ? DEBT.debt7 : debtAt(M.days, M.days.indexOf(sl), P.B);
  const typ = typicalCurve(d.date), hr = live ? new Date().getHours() : 23, typNow = live ? typAt(typ, dataMin(d)) : null;
  const un = live ? M.days.slice(-3).flatMap((q) => q.acts).filter((a) => a.needsRpe) : [], ciDone = !!d.checkin;
  const kpi = (go, l, v, sub, c = "") => `<a class="kpi tap" data-go="${go}"><span class="kl">${l}</span><span class="kv" ${c ? `style="color:${c}"` : ""}>${v}</span><span class="ks">${sub}</span></a>`;
  const delta = (v, base, good, fmt = f0) => v == null || base == null ? "" : `<span class="delta ${Math.abs(v - base) < 1e-6 ? "" : (v > base) === (good === "up") ? "c-green" : "c-amber"}">${v >= base ? "▲" : "▼"} ${fmt(Math.abs(v - base))}</span>`;
  const tile = (go, label, value, sub, sp, dl = "") => `<a class="tile tap" data-go="${go}"><div class="row sp"><span class="kl">${label}</span>${dl}</div><div class="tv">${value}</div>${sp}<div class="ks">${sub}</div></a>`;
  const sleepPct = sl.total != null ? sl.total / need : null;
  // v9.0 card pieces (presentation only; same values as v8)
  const drv = (l, v, fmt, band, good, ref) => { const o = v == null || !band ? 0 : v < band[0] ? -1 : v > band[1] ? 1 : 0, bad = o !== 0 && (o > 0) !== (good === "up");
    return `<span class="dl">${l}</span><span class="dv">${fmt(v)}${o ? ` <i class="${bad ? "c-bad" : "c-green"}">${o > 0 ? "▲" : "▼"}</i>` : ""}</span><span class="dr">${ref}</span>`; };
  const rtile = (go, label, value, dl, cid, a0, a1, cap = "") => `<a class="panel tap half" data-go="${go}"><div class="row sp"><span class="clbl">${label}</span>${dl}</div><span class="hv">${value}</span><div class="rs-slot">${slot(cid)}</div>${a0 ? `<div class="rs-x"><span>${a0}</span><span>${a1}</span></div>` : ""}${cap ? `<div class="rs-cap">${cap}</div>` : ""}</a>`;
  const stile = (go, l, v, sub, frac, c, link = false) => `<a class="stile tap" data-go="${go}"><span class="kl">${l}</span><span class="sv">${v}</span>${frac != null ? `<div class="sbar"><i style="width:${Math.max(4, Math.min(100, frac * 100))}%;background:${c}"></i></div>` : ""}<span class="ks ${link ? "lnk" : ""}">${sub}</span></a>`;
  const dayBars = (ds) => { const mx = Math.max(1, ...ds.map((q) => q.strain || 0));
    return `<div class="daybars" role="img" aria-label="Daily strain, last 14 days">${ds.map((q, i) => `<i style="height:${Math.max(4, ((q.strain || 0) / mx) * 100)}%;background:${i === ds.length - 1 ? DOM.strain : q.target?.state === "in" ? COL.blue : "#4a3f38"}"></i>`).join("")}</div>`; };
  const TS = trendSentence(M), HS = healthSummary(d), sunday = d.dow === 0;
  const fresh = dataAge(), stale = live && !isSample() && fresh != null && fresh.age > STALE_MIN;
  const ry = T?.ratioY, loadChip = ry == null ? "" : `<span class="ks">· load <b class="${ry > 1.3 ? "c-amber" : ry < 0.8 ? "" : "c-green"}">${ry > 1.3 ? "ramping" : ry < 0.8 ? "light" : "OK"}</b> ${f2(ry)}×</span>`;
  const prev = GM.days[idx - 1], next = GM.days[idx + 1], vo2 = (SRC?.vo2Hist || []).filter((q) => q.date <= d.date).pop();
  const last = M.days.slice(-7), hitDays = live ? last.slice(0, -1) : last, hit7 = { n: hitDays.filter((q) => q.target?.state === "in").length, of: hitDays.filter((q) => q.target?.state).length };
  let html = `<div class="dash">
  <div class="dayhead"><button class="btn ghost sm" ${prev ? `data-go="d/${prev.date}"` : "disabled"} aria-label="Previous day">‹</button><label class="datepick">${(() => { const w = live ? "Today" : dayWord(d.date); return w ? `${w}<span class="ks"> · ${live ? short(d.date) : dlong(d.date)}</span>` : dlong(d.date); })()}<input type="date" id="hpick" value="${d.date}" min="${GM.days[0].date}" max="${GM.today.date}"></label>${live ? homeChip() : `<button class="btn ghost sm" ${next ? `data-go="${next.date === GM.today.date ? "" : "d/" + next.date}"` : "disabled"} aria-label="Next day">›</button>`}</div>
  ${modeBanner(d, live)}
  ${/* v18.16 (Steven 18 Dec, "Do A"): glance first. Three rings (sleep, readiness, strain against today's target),
     one code-written sentence, then short rows that each open their own page. The strain card's figures live on the
     Strain target page. */ ""}
  <section class="panel hero rings3" style="--acc:${scoreCol(R.score)}"><i class="glow" aria-hidden="true"></i>
    <div class="r3">
      ${gRing("night/" + sl.date, sleepPct, DOM.sleep, sleepPct != null ? f0(sleepPct * 100) + "<small>%</small>" : "–", hmL(sl.total), live ? "Sleep" : "Sleep before", null, false)}
      ${gRing(live ? "readiness" : "night/" + d.date, R.score != null ? R.score / 100 : null, scoreCol(R.score), `${R.score ?? "–"}<small>%</small>`, readyWord(R.score), "Readiness", null, true)}
      ${T ? gRing(live ? "target" : "target/" + d.date, d.strain != null ? d.strain / 21 : 0, DOM.strain, f1(d.strain), T.paused ? "paused" : `of ${f1(T.point)}`, live && stale ? `<span class="c-amber">as of ${clock(fresh.min)}</span>` : `Strain · ${tgtWord(T)}`, T.paused ? null : [T.lo / 21, T.hi / 21, TGT_COL[T.step]], false)
        : gRing("m/strain", d.strain != null ? d.strain / 21 : 0, DOM.strain, f1(d.strain), "of 21", "Strain", null, false)}
    </div>
    <p class="dayline">${daySentence(d, R, T, sl, need, sleepPct, HS, live, stale ? fresh : null)}</p>
  </section>
  ${planCard(live)}
  ${/* the day's own sessions stay a list (each opens its session); with none, one short row in the list below */ ""}${daySessions(d).length ? `<section class="panel list todays">${sec(live ? "Today's sessions" : "Sessions that day")}${daySessions(d).map(sesRow).join("")}</section>` : ""}
  <section class="panel list rows3">
    ${lrow(live ? "health" : "health/" + d.date, "Health monitor", esc(HS.sub), `<span style="color:${HM_COL[HS.level]}">${esc(HS.word)}</span>`)}
    ${lrow("m/hrv", "HRV", d.hrvBand ? `your normal ${f0(d.hrvBand[0])}–${f0(d.hrvBand[1])} ms` : "last night", `${f0(sl.hrv)}<small> ms</small> ${bandMark(sl.hrv, d.hrvBand, "up")}`)}
    ${lrow("m/rhr", "Resting HR", d.rhrBand ? `your normal ${f0(d.rhrBand[0])}–${f0(d.rhrBand[1])} bpm` : "", `${f0(d.rhr ?? y.rhr)}<small> bpm</small> ${bandMark(d.rhr ?? y.rhr, d.rhrBand, "down")}`)}
    ${lrow("night/" + sl.date, live ? "Last night" : "Night before", `${hmL(sl.total)} of ${hmL(need)} needed`, debt != null ? `<span class="${debt >= 120 ? "c-amber" : ""}">${hmL(debt)}</span><small> debt</small>` : hmL(sl.total))}
    ${daySessions(d).length ? "" : lrow("day/" + d.date, "Sessions", live ? "none yet today" : "none that day", "0")}
    ${lrow("m/steps", "Steps", `of ${f0(STEP_TARGET)}`, `<span class="${d.steps >= STEP_TARGET ? "c-green" : ""}">${f0(d.steps)}</span>`)}
    ${lrow("m/bb", "Body Battery", live ? "now" : "high", f0(bbNow))}
    ${live ? lrow("bedtime", "Tonight", `to bed, for ${clock(P.wakeTarget)} · ${planFor(eveDate()) ? `your plan ${planFor(eveDate())}` : `need ${hmL(P.need)}`}`, clock(P.bedtime))
      : lrow("night/" + (next ? next.date : d.date), "Bed that night", `suggested ${clock(P.bedtime)}`, next?.onset != null ? clock(next.onset) : "–")}
    ${live ? (() => { const done = !!journalFor(eveDate()); return lrow("journal", "Tonight's journal", done ? "done" : "tick it before bed", done ? `<span class="c-green">Done ✓</span>` : `${jconf().tracked.length}<small> to tick</small>`); })() : ""}
  </section>
`;
  html += `</div>` + Footer();
  view.innerHTML = html; document.documentElement.style.setProperty("--state", scoreCol(R.score));
  const oc = $("#hchip"); if (oc) oc.onclick = (e) => { e.preventDefault(); openCoach(""); };
  const hp = $("#hpick"); if (hp) hp.onchange = (e) => { const v = e.target.value; if (v) go(v >= GM.today.date ? "" : "d/" + v, { replace: true }); };
  /* v18.16: the HRV / resting HR sparklines left Today with their tiles; they are on their own pages */
  mount();
}
const actRow = (a) => `<a class="act tap" data-go="act/${a.id}"><span class="cat" style="--c:${CAT_COL[a.cat]}">${CAT_AB[a.cat]}</span><div class="grow"><div class="an">${esc(a.name || CATS[a.cat])}${a.pr ? ' <span class="pr">PR</span>' : ""}</div>
  <div class="ks">${dlabel(a.date)} · ${Math.round(a.dur)} min${a.dist ? ` · ${a.dist.toFixed(1)} km` : ""}${a.avgHR ? ` · ${f0(a.avgHR)} bpm` : ""}</div></div><div class="num r"><b>${a.wStrain != null ? f1(a.wStrain) : "–"}</b><div class="ks">${a.needsRpe ? "strain · rate it" : "strain"}</div></div></a>`;

// ---------- check-in ----------
const CI = [["energy", "Energy", "drained → fresh"], ["soreness", "Soreness", "very sore → none"]];
const CI_MORE = [["motivation", "Motivation", "none → keen"], ["stress", "Stress", "high → relaxed"], ["wellbeing", "Wellbeing", "low → great"]];
let ciDraft = {}, ciMore = false;
function CheckinCard() {
  const row = ([k, l, hint]) => `<div class="ci-item"><div class="row sp"><span>${l}</span><span class="ks">${hint}</span></div><div class="ci-scale" data-ci="${k}">${[1, 2, 3, 4, 5].map((v) => `<button data-v="${v}" class="${ciDraft[k] === v ? "on" : ""}">${v}</button>`).join("")}</div></div>`;
  return `<div class="panel" id="ci"><div class="row sp"><b>Morning check-in</b><span class="ks">feeds the 7-day status</span></div>${CI.map(row).join("")}${ciMore ? CI_MORE.map(row).join("") : `<button class="link" id="ciMore">+ 3 more</button>`}<button class="btn" id="ciSave">Save</button></div>`;
}
function bindCheckin() {
  view.querySelectorAll("[data-ci]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; ciDraft[g.dataset.ci] = +b.dataset.v; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
  const m = $("#ciMore"); if (m) m.onclick = () => { ciMore = true; render(); };
  const s = $("#ciSave"); if (s) s.onclick = () => { if (!ciDraft.energy || !ciDraft.soreness) { s.textContent = "Tap energy and soreness first"; return; } saveInput("checkin", M.today.date, { ...ciDraft }); ciDraft = {}; ciMore = false; rebuild(); render(); };
}
function bindRpe() {
  view.querySelectorAll("[data-rpe]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; saveInput("rpe", g.dataset.rpe, +b.dataset.v); b.classList.add("on"); setTimeout(() => { rebuild(); render(); }, 200); }));
}

// ---------- READINESS detail ----------
let rdyRange = store.get("rdyRange", 30);
function Readiness() {
  const d = M.today, R = d.ready, P = R.parts || {}, C = R.contrib || {}, sl = lastNight(), TS = trendSentence(M), cards = whyCards(M), YC = yesterdayCauses(M, M.days.length - 1, cards);
  const lnBase = d.hrvBand ? Math.exp((Math.log(d.hrvBand[0]) + Math.log(d.hrvBand[1])) / 2) : null, rBase = d.rhrBand ? (d.rhrBand[0] + d.rhrBand[1]) / 2 : null;
  const row = (k, name, val, base, why) => `<div class="contrib"><div class="row sp"><b>${name}</b><span class="cpts ${C[k] == null ? "" : C[k] >= 0 ? "c-green" : "c-red"}">${C[k] == null ? "not available" : (C[k] >= 0 ? "+" : "−") + Math.abs(C[k]) + " points"}</span></div><div class="row sp ks"><span>${val}</span><span>${base}</span></div><div class="cbar2"><i style="left:50%;width:${Math.min(50, Math.abs(P[k] ?? 0) * 16.6)}%;${(P[k] ?? 0) < 0 ? "transform:translateX(-100%);background:" + COL.red : "background:" + COL.green}"></i><b></b></div></div>`;
  const ds = M.days.slice(-rdyRange);
  charts.rd = (w) => chart({ w, x: ds.map((q) => q.date), h: 210, yMin: 0, yMax: 100, ystep: 25, fmt: f0, unit: "%", series: [{ v: ds.map((q) => q.ready.score), c: COL.ink, label: "Readiness", w: 1.4, op: 0.5, dots: true, r: 3.4, colorFn: (v) => scoreCol(v), fmt: (v) => f0(v) + "%" }],
    bands: [{ lo: 67, hi: 100, c: COL.green, label: "good 67+" }, { lo: 34, hi: 67, c: COL.amber, op: 0.05 }, { lo: 0, hi: 34, c: COL.red, label: "poor < 34" }], avg: mean(ds.map((q) => q.ready.score)), you: ds.length - 1, youLabel: "today",
    xfmt: (s, f) => (f ? dlabel(s) : ds.length <= 7 ? wday(s) : short(s)), onPick: (i) => go("night/" + ds[i].date), caption: "Each dot is a morning, coloured by band. Tap one to see that night." });
  view.innerHTML = back(badge("Heuristic")) + `<h1 class="ptitle">Readiness</h1><div class="cols">
  <section class="panel hero-d" style="--acc:${scoreCol(R.score)}"><div class="row" style="gap:16px">${ring((R.score ?? 0) / 100, scoreCol(R.score), 112, 9, `<div class="rv">${R.score ?? "–"}</div><div class="rl">%</div>`)}
    <div><div class="hero-w" style="color:${scoreCol(R.score)}">${readyWord(R.score)}</div><div class="ks">${dlong(d.date)}</div><div class="ks ${toneCls(lastNightLine(R).tone)}" style="margin-top:6px">${esc(lastNightLine(R).txt)}</div></div></div></section>
  ${explain({ what: "How ready your body looks for strain today, from three things measured last night: heart-rate variability, resting heart rate and how much you slept against what you needed. Each is judged against your own last 60 days, not population norms, on a fixed scale where a typical morning <i>for you</i> is about 50%.",
    scale: { v: R.score, min: 0, max: 100, bands: [[0, 33, "poor", COL.red], [34, 66, "moderate", COL.amber], [67, 100, "good", COL.green]], fmt: (v) => v + "%", youLabel: "today" },
    todo: R.score >= 67 ? "Green light: a hard session or a big day fits well today." : R.score >= 34 ? "Middle of your range: train as planned, but let how the warm-up feels decide on intensity." : "Low for you: favour an easy session, technique work or rest, and protect tonight's sleep. One low morning is common; several in a row is the signal.",
    how: { fid: "RDY-5", inputs: { "HRV z": f2(P.hrv), "Resting HR z (inverted)": f2(P.rhr), "Sleep z": f2(P.sleep), "Awake time credited (min)": f0(P.credit), Combined: f2(R.comb), "Scale centre": f2(R.mu) } }, F })}
  <section class="panel">${sec("What moved today's number", info("What moved today's number", `<p><b>HRV.</b> Higher than your normal is better: your nervous system has settled. Weighted most, because it reacts first to strain, alcohol, illness and stress.</p><p><b>Resting heart rate.</b> Above your normal counts in full; below it counts only a little, because it rarely drops. A rise of 3–5 bpm often comes with a hard day, a late meal, alcohol or a cold coming on.</p><p><b>Sleep vs need.</b> One step for every 2 hours short of Garmin's need. 75% of Garmin's awake time beyond 30 minutes counts as sleep, because restless-but-asleep time is where Garmin and WHOOP disagree most.</p><p class="ks">The bar shows how far each sits from your normal (centre line); the points are what it added to or took off the number.</p>`))}
    ${row("hrv", "HRV", `${f0(sl.hrv)} ms last night`, lnBase ? `your normal ≈ ${f0(lnBase)} ms` : "", "Higher than your normal is better: your nervous system has settled. Weighted most, because it reacts first to strain, alcohol, illness and stress.")}
    ${row("rhr", "Resting heart rate", `${f0(d.rhr)} bpm`, rBase ? `your normal ≈ ${f1(rBase)} bpm` : "", "Above your normal counts in full; below it counts only a little, because it rarely drops. A rise of 3–5 bpm often comes with a hard day, a late meal, alcohol or a cold coming on.")}
    ${row("sleep", "Sleep vs need", `${hmL(sl.total)} slept${P.credit > 0 ? ` + ${f0(P.credit)} min awake credited` : ""}`, `needed ${hmL(P.need)}`, "One step for every 2 hours short of Garmin's need. 75% of Garmin's awake time beyond 30 minutes counts as sleep, because restless-but-asleep time is where Garmin and WHOOP disagree most.")}
    <a class="link" data-go="night/${sl.date}">Last night's sleep in detail ›</a> · <a class="link" data-go="target">Today's strain target ›</a></section>
  <section class="panel">${sec("Likely causes from yesterday", badge("Heuristic"))}
    ${YC.hits.length ? YC.hits.map((h) => `<div class="cause"><b>${esc(h.short[0].toUpperCase() + h.short.slice(1))}</b>${h.detail ? ` <span class="ks">${esc(h.detail)}</span>` : ""}<div class="ks">${esc(h.card.text)} (${h.card.n} times)</div></div>`).join("") : `<div class="ks">Nothing from yesterday that usually lowers your readiness. Checked: ${YC.checked.join(", ")}.</div>`}</section>
  <section class="panel">${sec("What moves your readiness", info("What moves your readiness", "<p>Links between what you did and your readiness the next morning, from your own last 8 months. A card only shows when each side has at least 6 examples and the gap is at least half a standard deviation of that measure. These are associations in your data, not proof of cause, but they're <i>yours</i>.</p><p>Checked and not shown on your data (too small an effect): going to sleep after midnight. Short sleep didn't change next-day strain, and weekend nights weren't different.</p>"))}
    ${cards.length ? cards.map((c) => `<div class="cause"><div>${esc(c.text)}</div><div class="ks">${c.n} times · gap ${f1(Math.abs(c.eff))} SD</div></div>`).join("") : `<div class="ks">Not enough examples yet.</div>`}</section>
  <section class="panel">${sec("This week's trend", `<span class="row" style="gap:8px">${badge("Adapted")}${info("This week's trend", `<p>The number reacts to last night. The trend uses 7-day averages instead, because single nights are noisy and the research on adjusting training uses the weekly trend. Until round 8 this was shown as a colour, which could disagree with the number (e.g. 17% on a green day), so the colour now always follows the number and the trend is a sentence.</p><div class="ex-h">How the status is decided</div><p class="ks">${F["RDY-4"].plain}</p><pre class="formula">${esc(F["RDY-4"].tex)}</pre>`)}</span>`)}
    <table class="kv"><tr><td><i class="sw" style="background:${ST_COL[R.hrv]}"></i>HRV, 7-day vs normal</td><td>${sgn(d.hrvZ, 2)} SD</td></tr><tr><td><i class="sw" style="background:${ST_COL[R.rhr]}"></i>Resting HR, 7-day vs normal</td><td>${sgn(d.rhrZ, 2)} SD</td></tr></table></section>
  <section class="panel wide">${sec("History", `<div class="seg">${[[14, "14d"], [30, "1M"], [91, "3M"]].map(([n, l]) => `<button data-rr="${n}" class="${rdyRange === n ? "on" : ""}">${l}</button>`).join("")}</div>`)}${slot("rd")}</section>
  </div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-rr]").forEach((b) => (b.onclick = () => { rdyRange = +b.dataset.rr; store.set("rdyRange", rdyRange); render(); }));
}

// ---------- STRAIN TARGET (round 5) ----------
let tgtRange = store.get("tgtRange", 30);
async function Target(date) {
  // v18.10 (Steven 28 Nov 17:40: "I don't need the 'how the target was set', that's covered in my recovery score. The info that
  // is on the day so far screen all needs brought onto that screen ... not a level below it"): the day page's sections
  // (daySecs) are on this page; the "how the target was set" section is gone (the ⓘ keeps the explanation).
  // v18.8 (Steven 28 Nov: "that big strain target widget is to show how I've gotten to that level of strain, not just how the
  // target came to be"): the page leads with the strain so far and the through-the-day curve from Today's "Today so far"
  // panel, then the sessions that built it; how the target was set sits further down. target/<date> is the same for a past day.
  const d = (date && M.byDate[date]) || M.today, live = d === M.today, T = d.target;
  if (!T) { if (date) NotFound("That day has no strain target."); else go("", { replace: true }); return; }
  const h0 = location.hash; view.innerHTML = `<div class="loading">Loading ${dlabel(d.date)}…</div>`;
  const I = await intraday(d.date); if (location.hash !== h0) return;
  const { S, setCharts, wire, typ } = daySecs(d, I);
  const typNow = live ? typAt(typicalCurve(d.date), dataMin(d)) : null;
  const ds = M.days.slice(-tgtRange), past = ds.slice(0, -1).filter((q) => q.target?.state), cnt = (k) => past.filter((q) => q.target.state === k).length, youI = ds.indexOf(d);
  const sCol = (q) => (q.target?.state === "in" ? COL.green : q.target?.state === "over" ? COL.orange : COL.muted);
  charts.tc = dayCurve(d, T, live, 180);
  charts.tg = (w) => chart({ w, x: ds.map((q) => q.date), h: 220, yMin: 0, fmt: f1, unit: "strain", xfmt: (s, f) => (f ? dlabel(s) : ds.length <= 14 ? wday(s) : short(s)),
    series: [{ range: [ds.map((q) => q.target?.lo ?? null), ds.map((q) => q.target?.hi ?? null)], c: COL.muted, label: "Target", op: 0.3, fmt: f1, colorFn: (i) => TGT_COL[ds[i].target?.step ?? 1] },
      { v: ds.map((q) => q.strain), c: DOM.strain, label: "Strain", dots: true, r: 4, w: 0.01, op: 0, fmt: f1, colorFn: (v, i) => sCol(ds[i]) }],
    you: youI >= 0 ? youI : undefined, youLabel: live ? "today" : "that day", onPick: (i) => go("day/" + ds[i].date), caption: "Bars: each day's target window, the target ± 1 (red Recover, amber Maintain, green Build). Dots: the strain you did; green = in the window, orange = over, grey = under. Tap a day to open it." });
  const why = `<div class="ex-h">Why a number, not a band</div><p>Two Moderate mornings aren't the same: a 40 and a 65 ask for different days. So the target is a number that rises with your readiness score, and the label (Recover, Maintain, Build) is only a name for where it sits. Aim for the number; landing within 1 of it counts as hitting it.</p>
    <div class="ex-h">Why no load-ratio cut</div><p>Earlier versions lowered the target when this week's load ran well above your usual. That mostly counted the same thing twice: if recent training is too much, it shows up in your HRV, resting HR and sleep, and readiness lowers the target. The load ratio is still on the Load page for you to use yourself.</p>
    <div class="ex-h">The fixed ranges</div><p>Recover 4.5–7.5, Maintain 7.5–13, Build 12–15. They don't move with how much you've trained. What changes is the strain number, which is measured against your own heart-rate reserve, so as you get fitter the same session gives less strain. Strain counts the whole day, so walking about and normal life count towards it too.</p>`;
  const line = T.paused ? `Target paused: ${T.paused === "ill" ? "illness" : "travel"} mode.` : live ? tgtLine(T, d.strain, typNow) : pastLine(T, d.strain);
  view.innerHTML = back(`<span class="row" style="gap:6px">${badge("Heuristic")}${live ? "" : `<a class="btn ghost sm" data-go="day/${d.date}">Day ›</a>`}</span>`) + `<h1 class="ptitle">Strain target${live ? "" : `<small class="ks"> · ${dlabel(d.date)}</small>`}</h1><div class="cols">
  <section class="panel hero-d" style="--acc:${TGT_COL[T.step]}"><div class="row sp"><div><div class="kl">${live ? "Strain so far" : "Day strain"}</div><div class="hero-num" style="color:${DOM.strain}">${f1(d.strain)}</div><div class="ks">of 21</div></div><div class="r"><div class="kl">${live ? "Today" : "That day"} · ${tgtWord(T)}</div><div class="t-num big">${T.paused ? "–" : f1(T.point)}</div><div class="ks">${T.paused ? "paused" : `aim ${f1(T.lo)}–${f1(T.hi)}`}</div></div></div>
    ${targetBar(T, d.strain, typNow, true)}${d.strain != null && !T.paused ? tbKey(T, d.strain, typNow, live ? "strain so far" : "day strain") : ""}
    ${/* v18.16: Today's stat row (to go / normal by now / load) lives here now; live, it says what the line said */ live && !T.paused ? tgtStats(T, d.strain, typNow, d.target?.ratioY) : `<div class="ks t-line">${line}</div>`}${tgtFacts(d, T, live).filter((t) => !/^Over the window/.test(t)).map((t) => `<div class="ks">${esc(t)}</div>`).join("")}</section>
  <section class="panel today-curve wide">${sec(live ? "Today so far" : "Through the day", more(`<a class="link" data-go="m/strain">${typ ? `typical full day ${f1(strainScale(typ[23]))} · ` : ""}trend ›</a>`))}${slot("tc")}${legend([[DOM.strain, live ? "strain today" : "strain"], [COL.dim, "your typical day", "dash"], [COL.band, "target band"]])}</section>
  ${S.sessions}
  ${S.hr}
  ${S.bb}
  ${S.stress}
  ${explain({ what: "A daily strain number to aim for, set by the morning's readiness score. The better you've recovered, the higher it is; it moves a little with every point of readiness, not in three steps. This page shows how the day's strain built up against it: the curve through the day against your typical day, the sessions, heart rate, Body Battery and stress.",
    todo: "Plan the day's training to land within 1 of the number. Below it is fine on a busy day; going well over it on a Recover day is the thing to avoid. If you land near it most days and readiness holds up, you're building fitness without overreaching.", extra: why, how: { fid: "TGT-1", inputs: { "Readiness that morning": (d.ready.score ?? "–") + "%", "Possible-illness flag": T.illness ? "yes" : "no", "Target": f1(T.point), "Window": `${f1(T.lo)}–${f1(T.hi)}` } }, F })}
  <section class="panel wide">${sec("Target vs what you did", `<div class="seg">${[[14, "14d"], [30, "1M"], [91, "3M"]].map(([n, l]) => `<button data-tr="${n}" class="${tgtRange === n ? "on" : ""}">${l}</button>`).join("")}</div>`)}${slot("tg")}
    <div class="statgrid tight"><div class="stat"><span class="kl">In the window</span><span class="kv c-green">${cnt("in")}<small>of ${past.length}</small></span></div><div class="stat"><span class="kl">Under</span><span class="kv">${cnt("below")}</span></div><div class="stat"><span class="kl">Over</span><span class="kv" style="color:${COL.orange}">${cnt("over")}</span></div><div class="stat"><span class="kl">Over on Recover days</span><span class="kv">${past.filter((q) => q.target.step === 0 && q.target.state === "over").length}</span></div></div></section>
  <a class="panel tap" data-go="load">${sec("Load ratio", more(`${f2(d.ratio)}× ›`))}<div class="ks">This week's load against your last 4 weeks. Information for you; it doesn't change the target.</div></a>
  </div>${Footer()}`;
  setCharts();
  mount();
  wire();
  view.querySelectorAll("[data-tr]").forEach((b) => (b.onclick = () => { tgtRange = +b.dataset.tr; store.set("tgtRange", tgtRange); render(); }));
}

// ---------- HOW TO USE IT (round 5) ----------
function HowTo() {
  const step = (go, t, s) => `<a class="hstep tap" data-go="${go}"><div><b>${t}</b><div class="ks">${s}</div></div><span class="more">›</span></a>`;
  view.innerHTML = back() + `<h1 class="ptitle">How to use it</h1><div class="cols">
  <section class="panel"><div class="ex-h">Morning · 1 minute</div>
    ${step("readiness", "1. Readiness", "The number says how ready you are from last night's HRV, resting HR and sleep. The 7-day trend on the Readiness page says whether to adjust training this week.")}
    ${step("target", "2. Today's strain target", "Your range for today. Decide now roughly what the day's training will be.")}
    ${step("night/" + lastNight().date, "3. Last night", "Short of your need? Protect tonight's bedtime rather than cancelling training.")}
    ${step("health", "4. Health monitor", "All in range: nothing to do. Signals off: don't push past the target. Possible illness: rest.")}
</section>
  <section class="panel"><div class="ex-h">Before training</div>
    ${step("target", "Strain so far against the target", "How much room is left. On a Recover day, keep the session easy or make it technique work.")}
    ${step("load", "Load ratio, if it's above 1.3", "You're ramping up faster than usual. The target doesn't change for it; your call whether to cap the session.")}
    ${step("readiness", "Evening session?", "On your data, sessions after 19:00 cost you HRV the next morning. Earlier is better when you can.")}</section>
  <section class="panel"><div class="ex-h">After training</div>
    ${step("training", "The session's page", "Heart rate against your last 5 of that type, and where you rank. A run also shows its map.")}
    ${step("training", "Rate strength sessions", "Wrist HR misses lifting, so a 1–10 rating corrects the load. Other sports are rated from heart rate.")}
    ${step("target", "Did you land near the target?", "Over on a Recover day is the one to avoid. Under on a busy day is fine.")}</section>
  <section class="panel"><div class="ex-h">Evening</div>
    ${step("bedtime", "Tonight's bedtime", "Aim for it, ±15 minutes. Regular timing matters as much as length.")}</section>
  <section class="panel"><div class="ex-h">Once a week</div>
    ${step("week", "Weekly review (Sunday)", "Last week against the week before, your best and worst day, and one focus.")}
    ${step("plan", "Weekly plan", "A few habits you pick (Metrics, Behaviours, Activities), measured from your data. Sunday's review says which you met: keep, step up or edit. Or ask the coach for a plan towards a goal and it drafts the habits.")}
    ${step("m/hrv", "HRV and resting HR trends", "Several days below your HRV band, or above your resting-HR band, means ease off and sleep more.")}
    ${step("consistency", "Sleep consistency", "A tight window and regularity of 87+ are the goal.")}
    ${step("target", "Target hit rate", "Most days within 1 of the target, and readiness holding up, means the training is working.")}</section>
  <section class="panel"><div class="ex-h">Once a month</div>
    ${step("m/rhr", "Resting HR over 3–6 months", "Slowly falling means you're getting fitter.")}
    ${step("hs", "Longevity", "Updated weekly on Sunday: the slow-moving picture, which way each factor is heading, and your biggest lever.")}</section>
  <section class="panel wide"><p class="ks">Tap the <span class="info static">i</span> next to any title for what that thing is and how it's worked out.</p></section>
  </div>${Footer()}`;
}

// ---------- DAY detail: HR, strain, Body Battery, stress ----------
let dayWin = store.get("dayWin2", null), dayPan = null;
const inSleep = (d, next) => (m) => (d.wake != null && m < d.wake && (d.onset == null || m >= d.onset)) || (next && next.onset != null && m >= 1440 + next.onset);
const actsAround = (date) => { const d = M.byDate[date], p = M.byDate[addDays(date, -1)]; return [...(p ? p.acts.map((a) => ({ ...a, start: a.start - 1440 })) : []), ...d.acts]; };
function sleepShade(date, a, b) {
  const d = M.byDate[date], p = M.byDate[addDays(date, -1)], n = M.byDate[addDays(date, 1)], out = [];
  const add = (s, e, lbl) => { s = Math.max(a, s); e = Math.min(b, e); if (e > s) out.push({ a: s, b: e, c: "#a08bff26", label: lbl, lc: DOM.sleep }); };
  if (d.onset != null && d.wake != null) add(d.onset, d.wake, "sleep");
  if (p && p.onset != null && p.wake != null) add(p.onset - 1440, p.wake - 1440, "");
  if (n && n.onset != null) add(1440 + n.onset, 1440 + (n.wake ?? 1440 + 480), "sleep");
  return out;
}
const actShade = (date, a, b) => actsAround(date).map((q) => ({ a: Math.max(a, q.start), b: Math.min(b, q.start + q.dur), c: CAT_COL[q.cat] + "33", label: CAT_AB[q.cat], lc: CAT_COL[q.cat] })).filter((r) => r.b > r.a);
const timeTicks = (a, b) => { const span = b - a, st = span <= 90 ? 15 : span <= 300 ? 60 : span <= 720 ? 120 : 240, out = []; for (let m = Math.ceil(a / st) * st; m <= b; m += st) out.push(m); return out; };
const bbEvents = (date) => { const base = Date.parse(date + "T00:00:00Z"), ds = [M.byDate[addDays(date, -1)], M.byDate[date]].filter(Boolean); const seen = new Set();
  return ds.flatMap((q) => q.bbEv || []).map((e) => ({ ...e, m: Math.round((Date.parse(e.start + "Z") + e.offMin * 6e4 - base) / 6e4) })).filter((e) => { const k = e.type + e.m; if (seen.has(k)) return false; seen.add(k); return true; }); };
function bbChart(date, w, win) {
  const base = Date.parse(date + "T00:00:00Z"), [a, b] = win;
  const pts = [M.byDate[addDays(date, -1)], M.byDate[date]].filter(Boolean).flatMap((q) => q.bbPts || []).map(([t, v]) => [Math.round((t - base) / 6e4), v]).sort((p, q) => p[0] - q[0]).filter(([m], i, arr) => m >= a - 400 && m <= b && (!i || arr[i - 1][0] !== m));
  const ev = bbEvents(date).filter((e) => e.m >= a && e.m <= b);
  const evLbl = { SLEEP: "sleep", ACTIVITY: "activity", STRESS: "stress", RECOVERY: "recovery", NAP: "nap" };
  // clip the line to the window: interpolate the edge points
  const vis = pts.filter(([m]) => m >= a), before = pts.filter(([m]) => m < a).pop();
  if (before && vis.length) vis.unshift([a, before[1] + ((vis[0][1] - before[1]) * (a - before[0])) / (vis[0][0] - before[0] || 1)]);
  if (vis.length < 2) return null;
  return chart({ w, x: vis.map((p) => p[0]), xd: [a, b], xticks: timeTicks(a, b), xfmt: clock, h: 200, yMin: 0, yMax: 100, ystep: 25, fmt: f0, unit: "BB",
    shade: [...sleepShade(date, a, b).map((r) => ({ ...r, label: "" })), ...actShade(date, a, b)], series: [{ v: vis.map((p) => p[1]), c: DOM.bb, label: "Body Battery", dots: true, area: true, fmt: f0, w: 2.2 }],
    marks: ev.map((e, i) => ({ x: e.m, label: `${evLbl[e.type] || qual(e.type)} ${e.impact > 0 ? "+" : ""}${e.impact}`, c: e.impact >= 0 ? COL.green : COL.amber, row: i % 3 })),
    bands: [{ lo: 75, hi: 100, c: COL.green, op: 0.06 }, { lo: 0, hi: 25, c: COL.red, op: 0.06 }], caption: "Dots are Garmin's turning points (it shares ~6 a day), joined by straight lines. Violet = sleep, coloured blocks = sessions, markers = Garmin events with their effect." });
}
function stressSeries(date, I) {
  const d = M.byDate[date], next = M.byDate[addDays(date, 1)], rest = I.rest || d.rhr || 50, asleep = inSleep(d, next), acts = d.acts;
  const raw = (I.hr || []).map(([m, b]) => [m, asleep(m) || acts.some((q) => m >= q.start - 5 && m <= q.start + q.dur + 10) ? null : b - rest]);
  return raw.map(([m, v], i) => { if (v == null) return [m, null]; const w = raw.slice(Math.max(0, i - 2), i + 3).map((q) => q[1]).filter((q) => q != null); return [m, mean(w)]; });
}
const stressCol = (v) => (v == null ? COL.grey : v < 10 ? "#3d6fb3" : v < 20 ? COL.blue : v < 30 ? COL.amber : COL.orange);
function stressChart(date, I, w, win) {
  const [a, b] = win, s = stressSeries(date, I).filter(([m]) => m >= a && m <= b); if (s.filter((q) => q[1] != null).length < 5) return null;
  const stressEv = bbEvents(date).filter((e) => e.type === "STRESS" && e.m >= a && e.m <= b);
  return chart({ w, x: s.map((p) => p[0]), xd: [a, b], xticks: timeTicks(a, b), xfmt: clock, h: 170, yMin: 0, ystep: 10, fmt: f0, unit: "+bpm",
    shade: [...sleepShade(date, a, b).map((r) => ({ ...r, c: "#a08bff14" })), ...actShade(date, a, b).map((r) => ({ ...r, label: "" })), ...stressEv.map((e) => ({ a: e.m, b: e.m + e.dur, c: "#ff8a4c30", label: "Garmin: stressful", lc: COL.orange }))],
    series: [{ v: s.map((p) => p[1]), c: COL.amber, label: "Above resting", bars: true, colorFn: (v) => stressCol(v), fmt: (v) => f0(v) + " bpm", bw: (iw) => Math.max(1, iw / ((b - a) / 2) + 0.4) }],
    bands: [{ lo: 30, hi: 999, c: COL.orange, op: 0.06, label: "high" }], caption: "Estimate: heart rate above resting while awake and not in a session, smoothed over 10 min. Walking raises it too. Blue = calm, amber = medium, orange = high." });
}
// v18.10: the day page's sections (heart rate, day strain, Body Battery, stress, sessions), shared with the Strain target page,
// which shows them on the page itself (Steven 28 Nov 17:40: "not a level below it").
function daySecs(d, I) {
  const date = d.date, isToday = date === M.today.date, idx = M.days.indexOf(d);
  const win = dayWin ?? (isToday ? 4 : 24), len = win * 60, lastM = I.hr?.length ? I.hr[I.hr.length - 1][0] : 1440;
  const maxStart = 1440 - len; if (dayPan == null || dayPan > maxStart) dayPan = win === 24 ? 0 : Math.max(0, Math.min(maxStart, (isToday ? lastM + 10 : 18 * 60) - len));
  const pts = (I.hr || []).filter(([m]) => m >= dayPan && m <= dayPan + len), hrVals = pts.map((p) => p[1]);
  const typ = typicalCurve(date), mix = [["High", "stressHighMin", COL.orange], ["Medium", "stressMedMin", COL.amber], ["Low", "stressLowMin", COL.blue], ["Rest", "restMin", "#3d6fb3"]].filter((q) => d[q[1]] != null);
  const prevMix = M.days.slice(Math.max(0, idx - 28), idx), typOf = (k) => median(prevMix.map((q) => q[k]));
  const hiT = typOf("stressHighMin"), hiV = d.stressHighMin;
  const bbWin = isToday ? [nowMin() - 1440, nowMin()] : [0, 1440];
  const S = { hr: `<section class="panel wide">${sec("Heart rate", more(I.hr?.length ? `data up to ${clock(lastM)}` : "no data"))}
    <div class="seg win">${[24, 12, 6, 4, 1].map((h) => `<button data-win="${h}" class="${win === h ? "on" : ""}">${h === 4 ? "Last 4h" : h + "h"}</button>`).join("")}</div>
    ${win < 24 ? `<div class="pan"><button class="btn ghost sm" id="panL">‹</button><input type="range" id="pan" min="0" max="${maxStart}" step="15" value="${dayPan}"><button class="btn ghost sm" id="panR">›</button><span class="ks">${clock(dayPan)}–${clock(dayPan + len)}</span></div>` : ""}
    ${slot("hr")}${legend([["#a08bff55", "sleep"], ...[...new Set(d.acts.map((a) => a.cat))].map((c) => [CAT_COL[c] + "88", CATS[c]])])}
    <div class="statgrid tight">${[["Range", hrVals.length ? `${f0(Math.min(...hrVals))}–${f0(Math.max(...hrVals))}` : "–", "bpm in view"], ["Average", f0(mean(hrVals)), "bpm in view"], ["Resting", f0(d.rhr), "bpm, Garmin"], ["Max", f0(d.hrMax ?? Math.max(...(I.hr || [[0, 0]]).map((p) => p[1]))), "bpm, day"]].map(([l, v, s]) => `<div class="stat"><span class="kl">${l}</span><span class="kv">${v}</span><span class="ks">${s}</span></div>`).join("")}</div></section>`,
    strain: `<a class="panel tap" data-go="m/strain">${sec("Day strain", more("›"))}
    <div class="row" style="gap:14px">${ring((d.strain ?? 0) / 21, DOM.strain, 88, 8, `<div class="rv">${f1(d.strain)}</div>`)}<div><div class="ks">of 21 · ${typ ? `your typical full day ${f1(strainScale(typ[23]))}` : "building typical"}</div>${d.target ? `<div class="ks">target <b style="color:${TGT_COL[d.target.step]}">${tgtWord(d.target)} ${f1(d.target.lo)}–${f1(d.target.hi)}</b>${d.target.state && !isToday ? ` · ${{ in: "in the band", below: "under", over: "over" }[d.target.state]}` : ""}</div>` : ""}</div></div>${slot("st")}</a>`,
    bb: `<section class="panel">${sec("Body Battery", more(isToday ? "last 24 hours" : "this day"))}${slot("bb")}<div class="row sp ks"><span>charged +${f0(d.bbCharged)}</span><span>drained −${f0(d.bbDrained)}</span><a class="link" data-go="m/bb">trend ›</a></div></section>`,
    stress: `<section class="panel wide">${sec("Stress through the day", `<span class="row" style="gap:8px">${badge("Heuristic")}${info("Stress through the day", `<p>${F["STRESS-1"].plain}</p><div class="ex-h">Garmin's stress minutes</div><p>Garmin's stress comes from HRV while you're still: 0–25 rest, 26–50 low, 51–75 medium, 76–100 high. Rest and low are good; a lot of high outside exercise usually means pressure, caffeine, illness or a short night.</p>`)}</span>`)}${slot("sx")}
    <div class="ex-h" style="margin-top:12px">Garmin's stress minutes</div><div class="stack">${mix.map(([l, k, c]) => `<i style="flex:${d[k] || 0};background:${c}"></i>`).join("")}</div>
    <table class="kv">${mix.map(([l, k, c]) => { const t = typOf(k); return `<tr><td><i class="sw" style="background:${c}"></i>${l}</td><td>${hmL(d[k])} <span class="ks">${t ? `typical ${hmL(t)}` : ""}</span></td></tr>`; }).join("")}</table>
    <p class="ks">${hiV == null ? "" : hiT && hiV > hiT * 1.5 + 10 ? `<b class="c-amber">More high stress than usual</b> (${hmL(hiV)} vs your typical ${hmL(hiT)}).` : `<b class="c-green">High stress within your normal</b> (${hmL(hiV)} vs typical ${hmL(hiT)}).`} <a class="link" data-go="m/stress">Stress trend ›</a></p></section>`,
    sessions: `<section class="panel">${sec("Sessions")}${daySessions(d).map(sesRow).join("") || '<div class="ks">No sessions.</div>'}<a class="link" data-go="night/${date}">Sleep that ended this morning ›</a></section>` };
  const setCharts = () => {
    if (pts.length) charts.hr = (w) => chart({ w, x: pts.map((p) => p[0]), xd: [dayPan, dayPan + len], xticks: timeTicks(dayPan, dayPan + len), xfmt: clock, h: 210, fmt: f0, unit: "bpm", ystep: 20,
      shade: [...sleepShade(date, dayPan, dayPan + len), ...actShade(date, dayPan, dayPan + len)], series: [{ v: hrVals, c: DOM.hr, label: "HR", fmt: (v) => f0(v) + " bpm", w: 1.6, gap: 12 }],
      refs: d.rhr ? [{ y: d.rhr, label: "resting " + d.rhr, c: COL.muted }] : [], caption: `Dotted line: your resting HR. Garmin records HR every 2 minutes outside workouts.${isToday ? ` Newest sample ${clock(lastM)}; the watch syncs through your phone, so expect a lag.` : ""}` });
    const hrs = Array.from({ length: 24 }, (_, h) => h);
    charts.st = (w) => chart({ w, x: hrs, h: 130, xfmt: (h, f) => (f ? `by ${String(h + 1).padStart(2, "0")}:00` : String(h).padStart(2, "0") + ":00"), xticks: 4, yMin: 0, fmt: f0, unit: "strain", series: [{ v: typ ? typ.map(strainScale) : hrs.map(() => null), c: COL.dim, label: "Typical", dash: true, fmt: f1, w: 1.8 }, { v: (d.strainCurve || []).map((t, h) => (isToday && h > new Date().getHours() ? null : strainScale(t))), c: DOM.strain, label: "This day", area: true, fmt: f1 }], caption: "Running total; dashed = your median day." });
    charts.bb = (w) => bbChart(date, w, bbWin) || Object.assign(document.createElement("div"), { className: "ks", textContent: "No Body Battery points for this day." });
    charts.sx = (w) => stressChart(date, I, w, [0, isToday ? Math.max(lastM, 60) : 1440]) || Object.assign(document.createElement("div"), { className: "ks", textContent: "Not enough heart-rate data for a timeline." });
  };
  const wire = () => {
    view.querySelectorAll("[data-win]").forEach((b) => (b.onclick = () => { dayWin = +b.dataset.win; store.set("dayWin2", dayWin); dayPan = null; render(); }));
    const pan = $("#pan"); if (pan) { pan.onchange = () => { dayPan = +pan.value; render(); }; $("#panL").onclick = () => { dayPan = Math.max(0, dayPan - len / 2); render(); }; $("#panR").onclick = () => { dayPan = Math.min(maxStart, dayPan + len / 2); render(); }; }
  };
  return { S, setCharts, wire, typ };
}
async function DayView(date) {
  const d = M.byDate[date]; if (!d) { NotFound("That day isn't in Ember's history."); return; }
  view.innerHTML = `<div class="loading">Loading ${dlabel(date)}…</div>`;
  const I = await intraday(date); if (location.hash.slice(1) !== "day/" + date) return;
  const isToday = date === M.today.date, idx = M.days.indexOf(d), prev = M.days[idx - 1], next = M.days[idx + 1];
  const { S, setCharts, wire } = daySecs(d, I);
  view.innerHTML = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button><div class="datenav"><button class="btn ghost sm" ${prev ? `data-go="day/${prev.date}"` : "disabled"}>‹</button><label class="datepick">${dlabel(date)}<input type="date" id="dpick" value="${date}" min="${M.days[0].date}" max="${M.today.date}"></label><button class="btn ghost sm" ${next ? `data-go="day/${next.date}"` : "disabled"}>›</button></div></div>
  <h1 class="ptitle">${isToday ? "Today" : dlong(date)}</h1>
  <div class="cols">
  ${S.hr}
  ${S.strain}
  ${S.bb}
  ${S.stress}
  ${S.sessions}
  </div>${Footer()}`;
  setCharts();
  mount();
  wire();
  $("#dpick").onchange = (e) => { if (e.target.value) go("day/" + e.target.value, { replace: true }); };
}

// ---------- NIGHT: one night of sleep, every sub-score explained ----------
const Q_COL = { EXCELLENT: COL.green, GOOD: COL.green, FAIR: COL.amber, POOR: COL.red };
function Night(date) {
  const d = M.byDate[date]; if (!d) { NotFound("That night isn't in Ember's history."); return; }
  const idx = M.days.indexOf(d), prev = M.days[idx - 1], next = M.days[idx + 1], q = d.sQ || {}, need = d.sleepNeedG || planner(M).need;
  const navh = `<div class="pagehead"><button class="btn ghost sm" data-back>‹ Back</button><div class="datenav"><button class="btn ghost sm" ${prev ? `data-go="night/${prev.date}"` : "disabled"}>‹</button><label class="datepick">Night to ${dlabel(date)}<input type="date" id="npick" value="${date}" min="${M.days[0].date}" max="${M.today.date}"></label><button class="btn ghost sm" ${next ? `data-go="night/${next.date}"` : "disabled"}>›</button></div></div>`;
  if (d.total == null) { view.innerHTML = navh + `<h1 class="ptitle">Sleep</h1><div class="panel ks">No sleep recorded for this night (the watch may not have been worn).</div>` + Footer(); bindPick("npick", "night/"); return; }
  const tot = (d.deep || 0) + (d.light || 0) + (d.rem || 0), pct = (v) => (tot ? ((v || 0) / tot) * 100 : null);
  const hrvB = d.hrvBand || M.today.hrvBand;
  const whys = []; const item = (name, qual0, value, good, why) => { whys.push(`<p><b>${name}.</b> ${why}</p>`); return `<div class="subscore"><div class="row sp"><b>${name}</b>${qual0 ? `<span class="q" style="color:${Q_COL[qual0] || COL.muted}">${qual(qual0)}</span>` : ""}</div><div class="row sp"><span class="kv sm">${value}</span><span class="ks r">good: ${good}</span></div></div>`; };
  const stage = (name, key, lo, hi, why) => { const p = pct(d[key]); return item(name, q[key === "deep" ? "deep" : key === "rem" ? "rem" : "light"], `${hmL(d[key])} · ${f0(p)}%`, `${lo}–${hi}% of sleep`, why); };
  view.innerHTML = navh + `<h1 class="ptitle">Sleep</h1><div class="cols">
  <section class="panel hero-d sleepc" style="--acc:${DOM.sleep}"><div class="row sp"><div><div class="huge">${hmL(d.total)}</div><div class="ks">${clock(d.onset)} → ${clock(d.wake)} · ${f0((d.total / need) * 100)}% of need</div></div>${d.garminScore ? `<div class="r"><div class="kl">Garmin score</div><div class="kv" style="color:${d.garminScore >= 80 ? COL.green : d.garminScore >= 60 ? COL.amber : COL.red}">${d.garminScore}</div></div>` : ""}</div>
    <div class="stack tall">${[["deep", STG.deep], ["light", STG.light], ["rem", STG.rem], ["awake", STG.awake]].map(([k, c]) => `<i style="flex:${d[k] || 0};background:${c}"></i>`).join("")}</div>${legend([[STG.deep, "Deep"], [STG.light, "Light"], [STG.rem, "REM"], [STG.awake, "Awake"]])}
</section>
  ${explain({ what: "Your sleep ending on the morning of " + dlabel(date) + ". Garmin rates each part of the night; below, each rating comes with your value and what good looks like. The ⓘ on Sub-scores says why each matters. Garmin's API shares the totals per stage but not the stage-by-stage timeline, so the bar shows proportions, not when each stage happened.",
    scale: { v: d.total / 60, min: 4, max: 10, bands: [[4, 6, "short", COL.red], [6, 7, "a bit short", COL.amber], [7, 9, "7–9 h", COL.green], [9, 10, "long", COL.blue]], fmt: (v) => hm(v * 60), note: `Garmin's need for you that night: ${hmL(need)}. The adult guideline is 7–9 h (American Academy of Sleep Medicine).` },
    todo: d.total < need - 45 ? "Well short of what you needed: protect tonight. The Tonight card suggests a bedtime that pays some back without shifting your rhythm." : d.total < need ? `A little under your need (${hmL(need - d.total)} short). One night like this is fine; if it repeats, go to bed 20–30 minutes earlier.` : "You got what you needed. Keep the timing steady; regularity matters as much as length." })}
  <section class="panel">${sec("Sub-scores", "<!--WHYS-->")}
    ${item("Duration", q.duration, hmL(d.total), `7–9 h, and near your need (${hmL(need)})`, d.total >= need ? "You slept at least what Garmin estimated you needed." : `You slept ${hmL(need - d.total)} less than Garmin estimated you needed.`)}
    ${item("Awakenings", q.awake, `${f0(d.sAwakeCount)} times · ${hmL(d.awake)} awake`, "2–3 or fewer longer awakenings", "Brief wake-ups are normal (most aren't remembered). Garmin rates it down when you have several, or long ones, because broken sleep loses deep and REM time. Common causes: alcohol, a late meal, a warm room, caffeine after midday, stress. The API doesn't give the times they happened.")}
    ${item("Restlessness", q.restless, qual(q.restless), "Good or better", "Movement during sleep, from the watch's accelerometer. A lot of it usually goes with awakenings and lighter sleep.")}
    ${item("Sleep stress", q.stress, `${f0(d.sStress)} avg`, "under ~15 (Garmin's rest zone is 0–25)", "Garmin's HRV-based stress while asleep. High values mean your body didn't switch fully into recovery: often alcohol, illness or a hard late session.")}
    ${stage("Deep", "deep", 16, 33, "Physical recovery and memory. It comes mostly early in the night, so a late bedtime cuts it first.")}
    ${stage("REM", "rem", 21, 31, "Mental recovery and learning. It comes mostly in the last hours, so an early alarm cuts it first.")}
    ${stage("Light", "light", 30, 64, "The rest of the night. Fine unless it crowds out deep and REM.")}</section>
  <section class="panel">${sec("Overnight body signals")}
    <table class="kv"><tr><td><a class="link" data-go="m/hrv">HRV ›</a></td><td>${f0(d.hrv)} ms <span class="ks">${hrvB ? `normal ${f0(hrvB[0])}–${f0(hrvB[1])}` : ""}</span></td></tr>
    <tr><td><a class="link" data-go="m/rhr">Resting HR ›</a></td><td>${f0(d.rhr)} bpm <span class="ks">${d.rhrBand ? `normal ${f0(d.rhrBand[0])}–${f0(d.rhrBand[1])}` : ""}</span></td></tr>
    <tr><td>Sleeping HR</td><td>${f0(d.sHR)} bpm</td></tr><tr><td><a class="link" data-go="m/resp">Breathing ›</a></td><td>${f1(d.resp)} br/min <span class="ks">${f0(d.sRespLo)}–${f0(d.sRespHi)}</span></td></tr></table>
    <p class="ks">These feed the morning's readiness. <a class="link" data-go="readiness">Readiness ›</a></p></section>
  </div>${Footer()}`;
  view.innerHTML = view.innerHTML.replace("<!--WHYS-->", info("Why each sub-score matters", whys.join("")));
  bindPick("npick", "night/");
}
const bindPick = (id, prefix) => { const el = $("#" + id); if (el) el.onchange = (e) => { if (e.target.value) go(prefix + e.target.value, { replace: true }); }; };

// ---------- METRIC pages: explainer first, then the trend ----------
const RANGES = [["7d", 7], ["14d", 14], ["1M", 30], ["3M", 91], ["6M", 182], ["1Y", 365], ["All", 9999]];
let range = store.get("range", "1M"), anchor = null;
const weightAt = (key) => { const map = Object.fromEntries((SRC.weight || []).map((w) => [w.date, w[key]])); return (d) => map[d.date] ?? null; };
const baseBands = (band, good) => { if (!band) return null; const [a, b] = band, sdv = b - a; return good === "up" ? [[a - 3 * sdv, a - sdv / 2, "well below", COL.red], [a - sdv / 2, a, "a bit low", COL.amber], [a, b, "your normal", COL.green], [b, b + 2 * sdv, "above normal", COL.blue]] : [[a - 2 * sdv, a, "below normal", COL.blue], [a, b, "your normal", COL.green], [b, b + sdv / 2, "a bit high", COL.amber], [b + sdv / 2, b + 3 * sdv, "high", COL.red]]; };
const METRICS = {
  hrv: { name: "HRV, overnight", unit: "ms", c: DOM.hrv, fn: (d) => d.hrv, fmt: f0, env: (d) => d.hrvBand, ev: "Adapted", good: "up",
    what: "Heart-rate variability: how much the time between heartbeats varies, averaged over the night. Higher than <i>your</i> normal usually means your nervous system has recovered; lower points to strain, stress, illness, alcohol or a short night. It differs hugely between people, so only compare with yourself.",
    scale: (d) => { const b = d.hrvBand; if (!b) return null; const lb = [Math.log(b[0]), Math.log(b[1])], s = lb[1] - lb[0], m = (lb[0] + lb[1]) / 2, e = Math.exp; return { v: lastNight().hrv, min: e(m - 2 * s), max: e(m + 1.6 * s), bands: [[e(m - 2 * s), e(m - s), "well below", COL.red], [e(m - s), b[0], "a bit low", COL.amber], [b[0], b[1], "your normal", COL.green], [b[1], e(m + 1.6 * s), "above", COL.blue]], fmt: (v) => f0(v) + " ms", youLabel: "last night" }; },
    todo: "One low night means little. Several nights in a row below the shaded band is the signal to ease off, sleep more and watch for a cold.", caption: "Dots: each night. Shaded band: your normal (60-day baseline ±0.5 SD). Above it is good, below it for several nights is the signal to ease off.", fid: "RDY-4" },
  rhr: { name: "Resting heart rate", unit: "bpm", c: DOM.hr, fn: (d) => d.rhr, fmt: f0, env: (d) => d.rhrBand, ev: "Adapted", good: "down",
    what: "Your lowest steady heart rate, mostly measured while you sleep. Lower than your normal is good; a rise of 3–5 bpm for a day or two usually follows hard training, alcohol, a late meal, poor sleep or an infection. Falling slowly over months usually means you're getting fitter.",
    scale: (d) => { const bb = baseBands(d.rhrBand, "down"); return bb && { v: d.rhr, min: bb[0][0], max: bb[3][1], bands: bb, fmt: (v) => f0(v) + " bpm", youLabel: "today" }; },
    todo: "Up 5+ bpm on two mornings running, with a low HRV, is the classic early sign of illness: take it easy. Otherwise watch the long trend.", caption: "Dots: each morning. Shaded band: your normal (60-day baseline ±0.5 SD). Lower is better; several mornings above it is the warning sign.", fid: "RDY-4" },
  sleep: { name: "Sleep duration", unit: "h", c: DOM.sleep, fn: (d) => (d.total == null ? null : d.total / 60), fmt: (v) => hm(v * 60), yfmt: (v) => f0(v) + "h", bars: true, ev: "Established", good: "up", pickNight: true, bands: [{ lo: 7, hi: 9, c: COL.green, label: "7–9 h" }],
    what: "Time actually asleep, awake time excluded. The adult guideline is 7–9 hours; Garmin also estimates a personal need each night from your recent sleep, strain and HRV.",
    scale: () => ({ v: lastNight().total / 60, min: 4, max: 10, bands: [[4, 6, "short", COL.red], [6, 7, "a bit short", COL.amber], [7, 9, "7–9 h", COL.green], [9, 10, "long", COL.blue]], fmt: (v) => hm(v * 60), youLabel: "last night" }),
    todo: "Aim for the green band most nights. If you're often short, an earlier bedtime by 20–30 minutes works better than catching up at weekends.", caption: "Bars: each night. Green band: 7–9 h. Tap a night for its detail." },
  mid: { name: "Sleep midpoint", c: DOM.sleep, fn: (d) => d.mid, fmt: clock, ev: "Established", fid: "SLP-2", pickNight: true,
    what: "The clock time halfway between falling asleep and waking. It's the simplest single measure of your body clock: if it jumps around, your sleep timing is irregular.",
    todo: "Keep it within about ±30 minutes most days, weekends included.", caption: "Dots: each night's midpoint. Tap one for that night." },
  sri: { name: "Sleep regularity (SRI)", c: DOM.sleep, fn: (d) => d.sri, fmt: f0, ev: "Adapted", fid: "SLP-3", good: "up", bands: [{ lo: 87, hi: 100, c: COL.green, label: "top fifth 87+" }, { lo: 0, hi: 72, c: COL.red, label: "higher risk < 72", op: 0.06 }],
    what: "The Sleep Regularity Index: the chance you're in the same state (asleep or awake) at any minute as at the same minute the day before, over the last 7 days, on a 0–100 scale.",
    scale: (d) => ({ v: d.sri, min: 40, max: 100, bands: [[40, 72, "higher risk", COL.red], [72, 87, "typical", COL.teal], [87, 100, "top fifth", COL.green]], fmt: f0, youLabel: "now" }),
    todo: "In the UK Biobank study (61,000 people) those below about 72 had higher mortality risk; the top fifth were above about 87. Steady bed and wake times move it fastest.", caption: "Each day's SRI over the previous 7 days." },
  strain: { name: "Day strain", c: DOM.strain, fn: (d) => d.strain, fmt: f1, bars: true, yMin: 0, ev: "Heuristic", fid: "STRAIN-1", pickDay: true, bands: [{ lo: 14, hi: 21, c: COL.red, label: "high 14+" }],
    what: "How much load your heart carried across the whole day, from your all-day heart rate, measured against your own heart-rate reserve, from your normal resting HR (60-day average, not that morning's) to your max: minutes from about 79 bpm count a little, rising to full at about 101 bpm, and harder minutes count much more (a minute at 165 bpm about 3.7 times one at 125). It's on a 0–21 log scale fitted to your own WHOOP padel sessions and days, so going from 10 to 12 takes far more than from 4 to 6. Above 16 it gets harder still: a big day lands around 18–19, and 21 is never actually reached.",
    scale: (d) => ({ v: d.strain, min: 0, max: 21, bands: [[0, 10, "light", "#8a5a3c"], [10, 14, "moderate", "#c2703d"], [14, 18, "high", COL.orange], [18, 21, "all out", COL.red]], fmt: f1, youLabel: "today" }),
    todo: "Match it to readiness: on a green morning a high-strain day is fine; on a low morning keep it light or moderate. Your rest days land around 6–9 and padel days around 11–14 (WHOOP's bands: light under 10, moderate 10–13, high 14–17, all out 18+).", caption: "Bars: each day's strain. Tap a day to open it." },
  bb: { name: "Body Battery", c: DOM.bb, fn: (d) => d.bbHigh, fmt: f0, yMin: 0, yMax: 100, rangeBars: [(d) => d.bbLow, (d) => d.bbHigh], ev: "Presentation", pickDay: true, top: "bb",
    what: "Garmin's 0–100 energy reserve. Sleep and calm time charge it; activity and stress drain it. Garmin computes it from HRV, stress and activity; it isn't an input to our readiness.",
    scale: (d) => ({ v: d.bbHigh, min: 0, max: 100, bands: [[0, 25, "very low", COL.red], [25, 50, "low", COL.amber], [50, 75, "medium", COL.teal], [75, 100, "high", COL.green]], fmt: f0, youLabel: "today's peak" }),
    todo: "A morning peak of 75+ means you recharged well. If you wake below 50 for several days, look at sleep length, alcohol and late training.", caption: "Each bar runs from the day's low to its high. Tap a day for its 24-hour line." },
  steps: { name: "Steps", c: COL.teal, fn: (d) => d.steps, fmt: f0, yfmt: (v) => (v >= 1000 ? f0(v / 1000) + "k" : f0(v)), bars: true, ev: "Established", good: "up", pickDay: true, bands: [{ lo: 8000, hi: null, c: COL.green, label: "8k+" }],
    what: "Daily steps from the watch. Mortality benefits level off around 8,000–10,000 a day for adults under 60 (Paluch 2022).",
    scale: (d) => ({ v: d.steps, min: 0, max: 16000, bands: [[0, 5000, "low", COL.red], [5000, 8000, "OK", COL.amber], [8000, 12000, "good", COL.green], [12000, 16000, "very active", COL.blue]], fmt: f0, youLabel: "today" }),
    todo: "The weekly average matters more than any one day.", caption: "Bars: daily steps. Green band: 8,000 and up." },
  stress: { name: "Stress", c: COL.amber, fn: (d) => d.stressHighMin, fmt: (v) => hmL(v), yfmt: (v) => f0(v / 60) + "h", stackMix: true, ev: "Presentation", good: "down", pickDay: true, top: "stress",
    what: "Garmin measures stress from heart-rate variability while you're still: 0–25 rest, 26–50 low, 51–75 medium, 76–100 high. Exercise is excluded. The useful numbers are the minutes in each band, compared with your normal.",
    scale: (d) => ({ v: d.stress, min: 0, max: 100, bands: [[0, 25, "rest", "#3d6fb3"], [26, 50, "low", COL.blue], [51, 75, "medium", COL.amber], [76, 100, "high", COL.orange]], fmt: f0, youLabel: "today's average" }),
    todo: "Lots of rest and low is good. A run of days with more high-stress minutes than usual, outside exercise, usually tracks work pressure, caffeine, short sleep or illness: that's when to protect recovery.", caption: "Stacked bars: minutes of high (orange), medium (amber) and low (blue) stress each day. Tap a day for its timeline." },
  load: { name: "Training load", unit: "TRIMP", c: COL.green, fn: (d) => d.load, fmt: f0, bars: true, sum: true, ev: "Adapted", fid: "LOAD-2", pickDay: true,
    what: "Each session's load (TRIMP) from its own heart-rate recording, or Garmin's zones for older sessions: minutes weighted so hard minutes count much more. Strength sessions you rate also use the rating. Load = heart rate plus your rating; strain is the separate 0–21 number from heart rate only.",
    todo: "See the load-ratio page for whether this week is above or below what you're used to.", caption: "Bars: daily (or weekly) training load." },
  resp: { name: "Breathing rate, sleep", unit: "br/min", c: COL.teal, fn: (d) => d.resp, fmt: f1, ev: "Presentation", pickNight: true,
    what: "Average breaths per minute while asleep. It's very stable for each person, which is what makes it useful.",
    todo: "A jump of 1–2 above your normal often comes a day or two before you feel ill.", caption: "Dots: each night." },
  sHR: { name: "Sleeping heart rate", unit: "bpm", c: DOM.hr, fn: (d) => d.sHR, fmt: f0, ev: "Presentation", good: "down", pickNight: true,
    what: "Your average heart rate across the night while asleep (resting HR is the lowest steady value). It rises with alcohol, late meals, a late hard session, heat and infection.",
    todo: "Several beats above your normal with a low HRV is a classic sign of a heavy night or an infection coming on. It's one of the Health monitor signals.", caption: "Dots: each night." },
  sStress: { name: "Sleep stress", c: COL.amber, fn: (d) => d.sStress, fmt: f0, ev: "Presentation", good: "down", pickNight: true, yMin: 0,
    what: "Garmin's stress score averaged over the night (0–100). It's worked out from your HRV while asleep, so it's an overnight recovery signal rather than how stressed you felt.",
    todo: "Low and steady is good. A night well above your normal usually follows alcohol, a late session or illness. It's one of the Health monitor signals.", caption: "Dots: each night's average sleep stress." },
  debt: { name: "Sleep debt", c: DOM.sleep, fn: (d) => (d.debt7 == null ? null : d.debt7 / 60), fmt: (v) => hmL(v * 60), yfmt: (v) => f0(v) + "h", bars: true, yMin: 0, ev: "Adapted", fid: "SLP-5", good: "down", pickNight: true,
    what: "How far short of your baseline need you've slept recently, with recent nights counting most: last night in full, the night before at 71%, then halving every 2 nights, so a short night fades out over about a week. Your baseline need is your usual sleep plus 30 minutes, at least 7 hours.",
    todo: "Under about 2 hours is fine. Above that, tonight's bedtime target already adds a share of it back. A steady earlier bedtime clears it faster than one long lie-in.", caption: "Bars: each morning's sleep debt (recent nights weighted most)." },
  weight: { name: "Weight", unit: "kg", c: COL.ink, fnD: () => weightAt("kg"), fmt: f1, connect: true, ev: "Presentation", good: "down", what: "From your Index scale. Sparse: only days you weighed in.", caption: "Dots: weigh-ins, joined." },
  bf: { name: "Body fat", unit: "%", c: COL.amber, fnD: () => weightAt("bf"), fmt: f1, connect: true, ev: "Presentation", good: "down", what: "From your Index scale (bioimpedance; the trend matters more than the number). Feeds the lean-mass longevity factor.", caption: "Dots: weigh-ins, joined." },
  muscle: { name: "Muscle mass", unit: "kg", c: COL.green, fnD: () => weightAt("muscleKg"), fmt: f1, connect: true, ev: "Presentation", good: "up", what: "From your Index scale (bioimpedance).", caption: "Dots: weigh-ins, joined." },
};
async function Metric(key) {
  const m = METRICS[key]; if (!m) { NotFound("Ember has no page for that measure."); return; }
  const fn = m.fnD ? m.fnD() : m.fn, nDays = RANGES.find((r) => r[0] === range)[1];
  const endIdx = anchor ? Math.max(0, M.days.findIndex((d) => d.date >= anchor)) : M.days.length - 1;
  const ei = endIdx < 0 ? M.days.length - 1 : endIdx, si = Math.max(0, ei - Math.min(nDays, M.days.length) + 1);
  const ds = M.days.slice(si, ei + 1), weekly = ds.length > 100;
  let x, v, env = null, groups = null;
  const grp = () => { groups = []; for (let i = ds.length; i > 0; i -= 7) groups.unshift(ds.slice(Math.max(0, i - 7), i)); return groups.map((w) => w[0].date); };
  const ser = [];
  if (m.stackMix) {
    x = weekly ? grp() : ds.map((d) => d.date); const pick = (k) => (weekly ? groups.map((g) => mean(g.map((d) => d[k]))) : ds.map((d) => d[k]));
    ser.push({ v: pick("stressHighMin"), c: COL.orange, label: "High", bars: true, stack: true, fmt: hmL }, { v: pick("stressMedMin"), c: COL.amber, label: "Medium", bars: true, stack: true, fmt: hmL }, { v: pick("stressLowMin"), c: COL.blue, label: "Low", bars: true, stack: true, fmt: hmL }); v = ser[0].v;
  } else if (m.rangeBars) {
    x = weekly ? grp() : ds.map((d) => d.date); const lo = weekly ? groups.map((g) => mean(g.map(m.rangeBars[0]))) : ds.map(m.rangeBars[0]), hi = weekly ? groups.map((g) => mean(g.map(m.rangeBars[1]))) : ds.map(m.rangeBars[1]);
    ser.push({ range: [lo, hi], c: m.c, label: "Low–high", fmt: m.fmt, colorFn: (i) => (hi[i] >= 75 ? COL.green : hi[i] >= 50 ? m.c : COL.amber) }); v = hi;
  } else {
    if (!weekly) { x = ds.map((d) => d.date); v = ds.map(fn); if (m.env) env = [ds.map((d) => (m.env(d) ? m.env(d)[0] : null)), ds.map((d) => (m.env(d) ? m.env(d)[1] : null))]; }
    else { x = grp(); v = groups.map((w) => (m.sum ? w.reduce((s, d) => s + (fn(d) || 0), 0) : mean(w.map(fn)))); }
    if (m.bars && (!weekly || m.sum)) ser.push({ v, c: m.c, label: weekly ? "Week" : "Day", bars: true, fmt: m.fmt, op: 0.9 });
    else ser.push({ v, c: m.c, label: weekly ? "Weekly avg" : "Day", dots: true, connect: m.connect, fmt: m.fmt, r: weekly ? 2.4 : ds.length > 40 ? 2.2 : 3, w: 1.4, op: m.connect ? 1 : 0.55 });
  }
  const daily = ds.map(fn), cur = daily.filter((q) => q != null), avg = mean(cur), avgShown = m.sum && weekly ? mean(v) : mean(v.filter((q) => q != null));
  const pickIdx = (i) => { if (weekly) { anchor = addDays(groups[i][0].date, 6) > M.today.date ? M.today.date : addDays(groups[i][0].date, 6); range = "7d"; store.set("range", range); render(); } else if (m.pickNight) go("night/" + x[i]); else if (m.pickDay) go("day/" + x[i]); };
  charts.main = (w) => chart({ w, x, series: ser, env, envC: m.c, bands: m.bands || [], fmt: m.fmt, yfmt: m.yfmt, yMin: m.yMin, yMax: m.yMax, h: 240, unit: m.unit || "", avg: m.stackMix ? null : avgShown, avgFmt: m.fmt,
    you: anchor ? null : v.length - 1, youLabel: weekly ? "this week" : "today", onPick: weekly || m.pickDay || m.pickNight ? pickIdx : null,
    xfmt: (s, full) => (full ? (weekly ? "Week of " + short(s) : dlabel(s)) : ds.length <= 7 ? wday(s) : ds.length > 200 ? monthY(s) : short(s)),
    caption: (weekly ? (m.sum ? "Weekly totals. " : "Weekly averages. ") + "Tap a week to open it day by day. " : "") + (m.caption || "") });
  const prevDs = M.days.slice(Math.max(0, si - ds.length), si).map(fn), pavg = mean(prevDs), chg = avg != null && pavg ? ((avg - pavg) / pavg) * 100 : null;
  const reg = m.sum ? null : linreg(daily), tchg = reg && ds.length >= 28 ? reg.b * (daily.length - 1) : null;
  const goodDir = (dv) => (m.good == null || dv == null || Math.abs(dv) < 1e-9 ? "" : (m.good === "up") === dv > 0 ? "c-green" : "c-amber");
  const unit = m.unit ? `<small>${m.unit}</small>` : "";
  const shift = (k) => { const n2 = Math.min(nDays, M.days.length); let e = addDays(ds[ds.length - 1].date, k * n2); if (e > M.today.date) e = M.today.date; if (e < M.days[0].date) e = M.days[0].date; anchor = e === M.today.date ? null : e; render(); };
  const sc = m.scale ? m.scale(M.today) : null;
  view.innerHTML = back(badge(m.ev)) + `<h1 class="ptitle">${m.name}</h1><div class="cols">
  ${explain({ what: m.what, scale: sc, todo: m.todo, how: m.fid ? { fid: m.fid } : null, F })}
  ${m.top ? `<section class="panel">${sec(m.top === "bb" ? "Last 24 hours" : "Today, through the day", m.top === "stress" ? badge("Heuristic") : more(`<a class="link" data-go="day/${M.today.date}" aria-label="Day detail">›</a>`))}<div data-top><div class="ks">Loading…</div></div></section>` : ""}
  <section class="panel wide">${sec("Trend")}<div class="ctrl"><div class="seg range">${RANGES.map(([k]) => `<button data-range="${k}" class="${range === k ? "on" : ""}">${k}</button>`).join("")}</div>
    <div class="datenav"><button class="btn ghost sm" id="prevP" ${si === 0 ? "disabled" : ""}>‹</button><label class="datepick">${short(ds[0].date)} – ${short(ds[ds.length - 1].date)} ${D(ds[ds.length - 1].date).getUTCFullYear()}<input type="date" id="mpick" value="${ds[ds.length - 1].date}" min="${M.days[0].date}" max="${M.today.date}"></label><button class="btn ghost sm" id="nextP" ${anchor ? "" : "disabled"}>›</button>${anchor ? `<button class="btn ghost sm" id="todayP">Today</button>` : ""}</div></div>
    ${slot("main")}${m.stackMix ? legend([[COL.orange, "high"], [COL.amber, "medium"], [COL.blue, "low"]]) : ""}
    <div class="statgrid tight">
    <div class="stat"><span class="kl">${m.sum ? "Daily average" : "Average"}</span><span class="kv">${m.fmt(avg)}${unit}</span></div>
    <div class="stat"><span class="kl">Low – high</span><span class="kv">${cur.length ? `${m.fmt(Math.min(...cur))}–${m.fmt(Math.max(...cur))}` : "–"}</span></div>
    <div class="stat"><span class="kl">vs previous ${range}</span><span class="kv ${goodDir(chg)}">${chg == null ? "–" : sgn(chg, 1) + "%"}</span></div>
    <div class="stat"><span class="kl">Change over ${range}</span><span class="kv ${goodDir(tchg)}">${tchg == null ? "–" : m.fmt === clock ? sgn(tchg, 0) + " min" : sgn(tchg, Math.abs(tchg) < 10 ? 1 : 0)}${tchg == null || m.fmt === clock ? "" : unit}</span></div></div>
    ${tchg != null && ds.length >= 28 ? `<p class="ks chg-line">Over these ${{ "1M": "4 weeks", "3M": "3 months", "6M": "6 months", "1Y": "12 months", All: "months" }[range] || range}, ${m.name.toLowerCase().startsWith("hrv") ? "HRV" : m.name.toLowerCase()} is <b class="${m.fmt(reg.a) === m.fmt(reg.a + tchg) ? "" : goodDir(tchg)}">${m.fmt(reg.a) === m.fmt(reg.a + tchg) ? "about level" : `${tchg > 0 ? "up" : "down"} ${m.fmt === clock ? f0(Math.abs(tchg)) + " min" : (Math.abs(tchg) < 10 ? f1(Math.abs(tchg)) : f0(Math.abs(tchg))) + (m.unit ? " " + m.unit : "")}`}</b> on the trend line, from ${m.fmt(reg.a)} to ${m.fmt(reg.a + tchg)}.</p>` : ""}</section>
  ${key === "load" ? `<a class="panel tap" data-go="load">${sec("Load ratio", more("›"))}<div class="kv">${f2(M.today.ratio)}×</div></a>` : ""}
  </div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-range]").forEach((b) => (b.onclick = () => { range = b.dataset.range; store.set("range", range); render(); }));
  $("#prevP").onclick = () => shift(-1); const np = $("#nextP"); if (np) np.onclick = () => shift(1); const tp = $("#todayP"); if (tp) tp.onclick = () => { anchor = null; render(); };
  $("#mpick").onchange = (e) => { if (e.target.value) { anchor = e.target.value >= M.today.date ? null : e.target.value; render(); } };
  if (m.top) {
    const host = view.querySelector("[data-top]"), date = M.today.date, w = host.parentElement.clientWidth - 32;
    if (m.top === "bb") { const el = bbChart(date, w, [nowMin() - 1440, nowMin()]); host.replaceWith(el || Object.assign(document.createElement("div"), { className: "ks", textContent: "No Body Battery points yet today." })); }
    else { const I = await intraday(date); if (location.hash.slice(1) !== "m/" + key) return; const lastM = I.hr?.length ? I.hr[I.hr.length - 1][0] : 1440; const el = stressChart(date, I, w, [0, Math.max(60, lastM)]); host.replaceWith(el || Object.assign(document.createElement("div"), { className: "ks", textContent: "Not enough heart-rate data today yet." })); }
  }
}

// ---------- LOAD ratio page ----------
let loadRange = store.get("loadRange", 91);
function Load() {
  const d = M.today, ds = M.days.slice(-loadRange), lo = ds.map((q) => q.chronic * 0.8), hi = ds.map((q) => q.chronic * 1.3);
  const st = (q) => (q.ratio == null ? COL.muted : q.ratio < 0.8 ? COL.blue : q.ratio <= 1.3 ? COL.green : q.ratio <= 1.5 ? COL.amber : COL.red);
  charts.ld = (w) => chart({ w, x: ds.map((q) => q.date), h: 240, fmt: f0, unit: "TRIMP/day", env: [lo, hi], envC: COL.green, yMin: 0,
    series: [{ v: ds.map((q) => q.acute), c: COL.ink, label: "Acute (7-day)", w: 2, fmt: f0 }, { v: ds.map((q) => q.acute), c: COL.ink, label: "", dots: true, r: 2.2, colorFn: (v, i) => st(ds[i]), hideTip: true, w: 0.01 }, { v: ds.map((q) => q.chronic), c: COL.green, label: "Chronic (28-day)", fmt: f0, w: 0.01, op: 0 }, { v: ds.map((q) => q.ratio), c: COL.muted, label: "Ratio", hideTip: false, fmt: (r) => f2(r) + "×", w: 0.01, op: 0 }],
    you: ds.length - 1, youLabel: "now", xfmt: (s, f) => (f ? dlabel(s) : ds.length > 200 ? monthY(s) : short(s)), caption: "Green band: 0.8–1.3× your chronic load, the range you're used to. Line: your acute load. Dots outside the band are coloured: blue = backing off, amber = building, red = sharp ramp." });
  view.innerHTML = back(badge("Adapted")) + `<h1 class="ptitle">Load ratio</h1><div class="cols">
  <section class="panel hero-d"><div class="row" style="gap:16px"><div class="hero-num" style="color:${st(d)}">${f2(d.ratio)}<small>×</small></div><div><div class="hero-w" style="color:${st(d)}">${d.ratio == null ? "–" : d.ratio < 0.8 ? "Backing off" : d.ratio <= 1.3 ? "Your normal" : d.ratio <= 1.5 ? "Building" : "Sharp ramp-up"}</div><div class="ks">acute ${f0(d.acute)} ÷ chronic ${f0(d.chronic)} TRIMP a day</div></div></div></section>
  ${explain({ what: "How your training over roughly the last week (acute) compares with the last month (chronic). Both are daily averages of session load that weight recent days more. 1.0 means you're training exactly like your recent normal.",
    scale: { v: d.ratio, min: 0.4, max: 2, bands: [[0.4, 0.8, "backing off", COL.blue], [0.8, 1.3, "your normal", COL.green], [1.3, 1.5, "building", COL.amber], [1.5, 2, "sharp ramp", COL.red]], fmt: (v) => f2(v) + "×", youLabel: "now" },
    todo: "Spending most weeks in the band is the goal. Short spells above it are how you get fitter; staying above 1.5 for more than a week or two, especially on low-readiness mornings, is when people get run down. Below 0.8 is fine for a deload or holiday.",
    how: { fid: "LOAD-4", inputs: { "Acute (today)": f1(d.acute), "Chronic (today)": f1(d.chronic) } }, F })}
  <section class="panel wide">${sec("Acute load against your normal band", info("Reading the load chart", `<p>Every point is a daily average: the chart shows ${loadRange} days, and each day's values look back about 7 days (acute) and 28 days (chronic).</p><p>The green band is 0.8–1.3× your chronic load, the range you're used to. Short spells above it are how you get fitter; staying above 1.5 for a week or two is when people get run down.</p>`) + `<div class="seg">${[[30, "1M"], [91, "3M"], [182, "6M"], [365, "1Y"]].map(([n, l]) => `<button data-lr="${n}" class="${loadRange === n ? "on" : ""}">${l}</button>`).join("")}</div>`)}${slot("ld")}
    ${legend([[COL.green + "55", "normal band 0.8–1.3×"], [COL.ink, "acute, 7-day"]])}</section>
  <a class="panel tap" data-go="m/load">${sec("Daily load", more("›"))}<div class="ks">See the load from each day and week.</div></a>
  </div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-lr]").forEach((b) => (b.onclick = () => { loadRange = +b.dataset.lr; store.set("loadRange", loadRange); render(); }));
}

// ---------- SLEEP tab, bedtime, consistency ----------
function Sleep() {
  const P = planner(M), d = lastNight(), ds = M.days.slice(-14), need = d.sleepNeedG || P.need;
  const hrs = (k) => ds.map((q) => (q[k] == null ? null : q[k] / 60));
  charts.dur = (w) => chart({ w, x: ds.map((q) => q.date), xfmt: (s, f) => (f ? dlabel(s) : wday(s)), h: 190, yfmt: (v) => f0(v) + "h", fmt: (v) => hm(v * 60), unit: "hours", yMin: 0, ystep: 2,
    series: [{ v: hrs("deep"), c: STG.deep, label: "Deep", bars: true, stack: true }, { v: hrs("light"), c: STG.light, label: "Light", bars: true, stack: true }, { v: hrs("rem"), c: STG.rem, label: "REM", bars: true, stack: true }],
    bands: [{ lo: 7, hi: 9, c: COL.green, label: "7–9 h" }], avg: mean(ds.map((q) => (q.total == null ? null : q.total / 60))), you: ds.length - 1, youLabel: "last night", onPick: (i) => go("night/" + ds[i].date), caption: "Stacked stages per night. Green band = 7–9 h. Tap a night for its detail." });
  view.innerHTML = back() + `<h1 class="ptitle">Sleep</h1><div class="cols">
  <a class="panel tap hero-d sleepc" data-go="night/${d.date}" style="--acc:${DOM.sleep}">${sec("Last night", more("›"))}<div class="row sp"><div><div class="huge">${hmL(d.total)}</div><div class="ks">${clock(d.onset)} → ${clock(d.wake)} · ${f0((d.total / need) * 100)}% of need</div></div><div class="r"><div class="kl">of need</div><div class="kv" style="color:${DOM.sleep}">${f0((d.total / need) * 100)}%</div></div></div>
    <div class="stack tall">${[["deep", STG.deep], ["light", STG.light], ["rem", STG.rem], ["awake", STG.awake]].map(([k, c]) => `<i style="flex:${d[k] || 0};background:${c}"></i>`).join("")}</div>
    <div class="grid4">${[["Duration", d.sQ?.duration], ["Stress", d.sQ?.stress], ["Awakenings", d.sQ?.awake], ["Restless", d.sQ?.restless]].map(([l, v]) => `<div class="mini"><span class="kl">${l}</span><span class="q" style="color:${Q_COL[v] || COL.muted}">${qual(v)}</span></div>`).join("")}</div></a>
  <a class="panel tap sleepc" data-go="bedtime">${sec("Tonight", more("›"))}<div class="row sp"><div><div class="huge">${clock(P.bedtime)}</div><div class="ks">to bed, to wake at ${clock(P.wakeTarget)}</div></div><div class="r"><div class="kl">need</div><div class="kv">${hmL(P.need)}</div></div></div></a>
  <a class="panel wide tap" data-go="consistency">${sec("Consistency · 14 nights", more("›"))}${consistencyBlock(14, true)}</a>
  ${wsCard()}
  <section class="panel wide">${sec("Duration and stages")}${slot("dur")}${legend([[STG.deep, "Deep"], [STG.light, "Light"], [STG.rem, "REM"]])}</section>
  <section class="statgrid">${[["m/sleep", "Duration", hmL(d.sleep7), "7-night avg"], ["m/sri", "Regularity", f0(M.today.sri), "SRI, 7 days"], ["m/debt", "Sleep debt", hmL(DEBT.debt7), "recent nights weighted"], ["m/resp", "Breathing", f1(d.resp), "br/min"]].map(([g, l, v, s]) => `<a class="stat tap" data-go="${g}"><span class="kl">${l}</span><span class="kv">${v}</span><span class="ks">${s} ›</span></a>`).join("")}</section>
  </div>${Footer()}`;
  mount();
}
function Bedtime() {
  const P = planner(M);
  view.innerHTML = back(badge("Adapted")) + `<h1 class="ptitle">Tonight's bedtime</h1><div class="cols">
  <section class="panel hero-d sleepc" style="--acc:${DOM.sleep}"><div class="huge">${clock(P.bedtime)}</div><div class="ks">to bed, to wake at ${clock(P.wakeTarget)} · anchor ${clock(P.anchor)}, nudge −${f0(P.nudge)} min${P.garminNeed ? ` · Garmin's need ${hmL(P.garminNeed)}` : ""}</div></section>
  ${explain({ what: "A suggested time to be in bed tonight: a steady anchor from your usual wake time and your baseline need, minus a small nudge for sleep debt or a big day. It changes slowly on purpose: regular timing is worth as much as length.", todo: "Treat it as a target window, ±15 minutes. Plan your own time below if tonight is different; the bedtime reminder follows your plan, or this suggestion if you don't plan.", how: { fid: "SLP-4" }, F })}
  <section class="panel">${sec("How tonight was worked out")}<table class="kv">
    <tr><td>Anchor bedtime <span class="ks">usual wake ${clock(P.wakeTarget)} − need ${hmL(P.B)} ÷ ${f0(P.SE * 100)}% efficiency; moves ≤ 15 min a week</span></td><td>${clock(P.anchor)}</td></tr>
    <tr><td>Sleep debt nudge <span class="ks">a quarter of your ${hmL(P.shortfall)} debt</span></td><td>−${f0(P.debtPart)} min</td></tr>
    <tr><td>Big day <span class="ks">strain ${PLAN_B.bigStrain}+ today</span></td><td>${P.bigPart ? "−" + P.bigPart + " min" : "no"}</td></tr>
    ${P.naps ? `<tr><td>Nap today</td><td>+${f0(P.naps)} min</td></tr>` : ""}
    <tr><td>Regularity weight <span class="ks">SRI ${P.sri != null ? f0(P.sri) : "–"}; nudges shrink below 80</span></td><td>× ${f2(P.sriW ?? 1)}</td></tr>
    <tr><td>Nudge <span class="ks">capped at ${PLAN_B.nudgeCap} min</span></td><td>−${f0(P.nudge)} min</td></tr>
    <tr><td>Last night's suggestion <span class="ks">tonight moves at most 15 min from it</span></td><td>${P.prev != null ? clock(P.prev) : "–"}${P.held ? ` <span class="ks">(held from ${clock(P.want)})</span>` : ""}</td></tr></table></section>
  ${planPanel(P)}</div>${Footer()}`;
  bindPlan(P);
  // The reminder line needs the push settings (lead, usual bedtime); fetch them once, then redraw just the panel
  if (!PUSH && token() && !isSample()) pushApi("").then((j) => { PUSH = j; rememberLead(); const el = $("#plan"); if (el && location.hash.slice(1) === "bedtime") { el.outerHTML = planPanel(P); bindPlan(P); } }).catch(() => {});
}
let conN = store.get("conN", 14), conWeeks = store.get("conWeeks", 13);
const relM = (m) => (m > 720 ? m - 1440 : m);
function consistencyBlock(n, compact = false) {
  const ds = M.days.slice(-n).filter((q) => q.onset != null && q.wake != null);
  if (!ds.length) return `<div class="ks">No sleep data.</div>`;
  const on = ds.map((q) => q.onset), wk = ds.map((q) => q.wake), mids = ds.map((q) => q.mid);
  const avgOn = relM(circMean(on.map((m) => (m + 1440) % 1440))), avgWk = relM(circMean(wk)), avgMid = relM(circMean(mids.map((m) => (m + 1440) % 1440)));
  const sdMid = circSD(mids.map((m) => (m + 1440) % 1440)), sdOn = circSD(on.map((m) => (m + 1440) % 1440)), sdWk = circSD(wk);
  const lo = Math.floor((Math.min(...on, avgOn) - 30) / 60) * 60, hi = Math.ceil((Math.max(...wk, avgWk) + 30) / 60) * 60, X = (m) => ((m - lo) / (hi - lo)) * 100;
  const rows = ds.map((q) => `<div class="crow"><span class="cl">${compact ? wday(q.date) : short(q.date)}</span><div class="ctrack"><i class="cbar" style="left:${X(q.onset)}%;width:${X(q.wake) - X(q.onset)}%"></i><i class="cmid" style="left:${X(q.mid)}%"></i></div></div>`).join("");
  const grid = []; for (let m = lo; m <= hi; m += (hi - lo > 720 ? 180 : 120)) grid.push(m);
  return `<div class="cons ${compact ? "" : "big"}"><div class="cplot"><div class="cover">${grid.map((m) => `<i class="cgrid" style="left:${X(m)}%"></i>`).join("")}<div class="cavg" style="left:${X(avgOn)}%;width:${X(avgWk) - X(avgOn)}%"><span>avg ${clock(avgOn)}–${clock(avgWk)}</span></div><div class="cmidline" style="left:${X(avgMid)}%"><span>avg midpoint ${clock(avgMid)}</span></div></div>${rows}</div>
    <div class="caxis">${grid.map((m) => `<span style="left:${X(m)}%">${clock(m)}</span>`).join("")}</div>
    <div class="legend"><span><i style="background:${DOM.sleep}"></i>asleep</span><span><i style="background:#fff"></i>that night's midpoint</span><span><i class="lg-avg"></i>your average window</span></div>
    ${compact ? "" : `<div class="statgrid tight">
      <div class="stat"><span class="kl">Avg bedtime</span><span class="kv">${clock(avgOn)}</span><span class="ks">± ${f0(sdOn)} min</span></div>
      <div class="stat"><span class="kl">Avg wake</span><span class="kv">${clock(avgWk)}</span><span class="ks">± ${f0(sdWk)} min</span></div>
      <div class="stat"><span class="kl">Avg midpoint</span><span class="kv">${clock(avgMid)}</span><span class="ks">± ${f0(sdMid)} min</span></div>
      <div class="stat"><span class="kl">Regularity</span><span class="kv">${f0(M.today.sri)}</span><span class="ks">SRI, 7 days</span></div></div>`}</div>`;
}
function Consistency() {
  // v16.8 (Steven 21 Nov: "what my body is attuned to, not what I've been doing"): the body-clock window, week by week,
  // from the bedtime planner's own anchor (SLP-4) replayed over the period. No actual nights here (the chart above has them).
  const AH = anchorHistory(M.days, conWeeks), ahB = AH.map((q) => q.anchor), ahW = AH.map((q) => q.wake), ahNow = AH[AH.length - 1] || {};
  const ahFirst = AH.findIndex((q) => q.anchor != null && q.wake != null), ahAway = M.days.slice(-conWeeks * 7).filter((q) => q.away).length;
  const mv = (a, b) => { const d = Math.round(b - a); return Math.abs(d) < 3 ? "about the same" : `${Math.abs(d)} min ${d < 0 ? "earlier" : "later"}`; };
  const ahCap = ahFirst < 0 || ahNow.anchor == null ? "Not enough nights yet: the window needs 5 recorded nights in 4 weeks." : `Shaded: the window your body is set to each week, from Ember's anchor bedtime (bottom line) to your usual wake (top line). It's the planner's steady window, not your actual nights: recalculated each Sunday and moving at most 15 min a week${ahAway ? `, with ${ahAway} illness/travel day${ahAway === 1 ? "" : "s"} left out` : ""}. Ringed: now, ${clock(ahNow.anchor)}–${clock(ahNow.wake)}. Since ${short(AH[ahFirst].from)}: bedtime ${mv(AH[ahFirst].anchor, ahNow.anchor)}, wake ${mv(AH[ahFirst].wake, ahNow.wake)}.`;
  charts.wkw = (w) => chart({ w, x: AH.map((q) => q.from), h: 230, fmt: clock, unit: "clock", ystep: 60, env: [ahB, ahW], envC: DOM.sleep, xticks: w < 420 ? 3 : 4,
    series: [{ v: ahW, c: DOM.sleep, label: "Usual wake", w: 1.8, dots: true, fmt: clock }, { v: ahB, c: COL.ink, label: "Anchor bedtime", w: 1.8, dots: true, fmt: clock }],
    you: AH.length - 1, youText: ahNow.anchor != null ? `now ${clock(ahNow.anchor)}–${clock(ahNow.wake)}` : "now", xfmt: (s, f) => (f ? "Week of " + short(s) : short(s)), caption: ahCap });
  const sri = M.today.sri;
  view.innerHTML = back(badge("Established")) + `<h1 class="ptitle">Sleep consistency</h1><div class="cols">
  <section class="panel wide">${sec("Night by night", info("Reading the consistency chart", "<p>Each row is one night, from falling asleep to waking; the white tick is its midpoint. The outlined column is your average window over these nights and the labelled line is your average midpoint. The tighter the ticks sit on that line, the more regular your sleep.</p>") + `<div class="seg">${[7, 14, 28].map((k) => `<button data-n="${k}" class="${conN === k ? "on" : ""}">${k}</button>`).join("")}</div>`)}${consistencyBlock(conN)}</section>
  <section class="panel wide">${sec("How your window is shifting", info("Your body-clock window", "<p>This is the sleep window your body is <b>set to</b>, not where your nights happened to fall (the night-by-night chart above shows those).</p><p>Each week it is Ember's <b>anchor bedtime</b>, the steady time behind Tonight's bedtime, to your <b>usual wake time</b> (the middle of your last 4 weeks' wake times). The anchor is your usual wake minus the sleep you need, and by the planner's rules it is recalculated each Sunday, moves at most 15 minutes a week, and leaves out illness and travel days. So the band only drifts as fast as a body clock can follow.</p><p>A band moving steadily earlier or later means your rhythm is shifting; a flat band means it is steady. The ringed point is this week, labelled with today's window.</p><p><a class=\"link\" data-go=\"formulas\">SLP-4, SLP-2</a></p>") + `<div class="seg">${[[13, "3M"], [26, "6M"]].map(([k, l]) => `<button data-wk="${k}" class="${conWeeks === k ? "on" : ""}">${l}</button>`).join("")}</div>`)}${slot("wkw")}${legend([[DOM.sleep + "55", "body-clock window"], [DOM.sleep, "usual wake"], [COL.ink, "anchor bedtime"]])}</section>
  ${explain({ title: "Regularity (SRI)", what: F["SLP-3"].plain, scale: { v: sri, min: 40, max: 100, bands: [[40, 72, "higher risk", COL.red], [72, 87, "typical", COL.teal], [87, 100, "top fifth", COL.green]], fmt: f0, youLabel: "you" },
    todo: `In the UK Biobank study, people below about 72 had higher mortality risk and the top fifth were above about 87. ${sri >= 87 ? "You're in the top fifth: keep doing what you're doing." : sri >= 72 ? "You're in the typical range: steadier weekend wake times move it most." : "Below 72: the quickest fix is the same wake time every day, weekends included."}`, how: { fid: "SLP-3" }, F })}
  </div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { conN = +b.dataset.n; store.set("conN", conN); render(); }));
  view.querySelectorAll("[data-wk]").forEach((b) => (b.onclick = () => { conWeeks = +b.dataset.wk; store.set("conWeeks", conWeeks); render(); }));
}

// ---------- TRAINING ----------
let actFilter = "all";
function Training() {
  const d = M.today, l90 = M.days.slice(-91);
  const st = (q) => (q.ratio == null ? COL.muted : q.ratio < 0.8 ? COL.blue : q.ratio <= 1.3 ? COL.green : q.ratio <= 1.5 ? COL.amber : COL.red);
  charts.ac = (w) => chart({ w, x: l90.map((q) => q.date), h: 170, fmt: f0, unit: "TRIMP/day", yMin: 0, env: [l90.map((q) => q.chronic * 0.8), l90.map((q) => q.chronic * 1.3)], envC: COL.green, series: [{ v: l90.map((q) => q.acute), c: COL.ink, label: "Acute", w: 1.8, fmt: f0 }], you: l90.length - 1, youLabel: "now", caption: "Line: this week's daily load. Green band: your normal." });
  const weeks = []; const w84 = M.days.slice(-84); for (let i = w84.length; i > 0; i -= 7) weeks.unshift(w84.slice(Math.max(0, i - 7), i));
  const cats = Object.keys(CATS).filter((c) => M.acts.some((a) => a.cat === c)), wkTot = weeks.map((w) => w.flatMap((q) => q.acts).reduce((s, a) => s + a.load, 0));
  charts.wk = (w) => chart({ w, x: weeks.map((w) => w[0].date), h: 180, unit: "TRIMP/week", series: cats.map((c) => ({ v: weeks.map((w) => w.flatMap((q) => q.acts).filter((a) => a.cat === c).reduce((s, a) => s + a.load, 0)), c: CAT_COL[c], label: CATS[c], bars: true, stack: true, fmt: f0 })), fmt: f0, avg: mean(wkTot), you: weeks.length - 1, youLabel: "this week", xfmt: (s, f) => (f ? "Week of " + short(s) : short(s)), caption: "Weekly load, stacked by sport." });
  const z = [0, 0, 0, 0, 0]; M.days.slice(-28).flatMap((q) => q.acts).forEach((a) => a.zones.forEach((s, k) => (z[k] += s / 60)));
  const zt = z.reduce((s, q) => s + q, 0) || 1, zc = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const recent = M.acts.slice(-RECENT_N).reverse(), SS = strengthSummary(), RB = recordBook();
  view.innerHTML = `<h1 class="ptitle">Training</h1><div class="cols">
  ${last7Card()}
  ${trainWeekCard()}
  <section class="pair wide">
    <a class="panel tap half" data-go="strength"><div class="row sp"><span class="clbl">Strength</span><span class="more">›</span></div><span class="hv">${SS.nSes}<small> session${SS.nSes === 1 ? "" : "s"} · ${f0(SS.sets)} sets</small></span>${SS.chips}<div class="ks">last 7 days · ${SS.inR} of ${MUSCLES.length} muscles in range</div></a>
    <a class="panel tap half" data-go="records"><div class="row sp"><span class="clbl">Records</span><span class="more">›</span></div>${RB.newOnes.length ? `<span class="hv">${RB.newOnes.length}<small>new</small></span><div class="ks">in the last 30 days · latest: ${esc(recLatest(RB))}</div>` : `<span class="hv sm">${esc(recLatest(RB) || "–")}</span><div class="ks">your most recent record</div>`}</a>
  </section>
  <a class="panel tap" data-go="load">${sec("Load ratio", `<span class="row" style="gap:8px">${info("Load ratio", "<p>This week's load against your last month: 1.0× is the same as usual. The green band, 0.8–1.3×, is your normal. Below it you're backing off; above 1.3× you're building faster than usual, and above 1.5× it's a sharp ramp-up.</p><p>Load is TRIMP, from heart rate in each session (plus your rating for lifting). The Load page has the detail.</p>")}${more("›")}</span>`)}<div class="row" style="gap:14px;align-items:baseline"><div class="hero-num sm" style="color:${st(d)}">${f2(d.ratio)}<small>×</small></div><div class="hv sm" style="color:${st(d)}">${d.ratio == null ? "" : d.ratio < 0.8 ? "Backing off" : d.ratio <= 1.3 ? "Normal" : d.ratio <= 1.5 ? "Building" : "Sharp ramp"}</div></div>${slot("ac")}</a>
  <a class="panel tap" data-go="m/load">${sec("Weekly load by sport", more("›"))}${slot("wk")}${legend(cats.map((c) => [CAT_COL[c], CATS[c]]))}</a>
  ${vo2Card()}
  <section class="panel">${sec("Time in zones · 28 days", `<span class="row" style="gap:8px">${more(`${f0(zt)} min`)}${info("Time in zones", "<p>Zones 1–3 build your aerobic base, and most of your time should be there. Zones 4–5 are hard efforts. These are Garmin's zones for you" + (M.Z.method === "LACTATE_THRESHOLD" ? ", set from your lactate threshold" : "") + ".</p>")}</span>`)}<div class="stack tall">${z.map((q, k) => `<i style="flex:${q};background:${zc[k]}"></i>`).join("")}</div>
    <div class="legend">${z.map((q, k) => `<span><i style="background:${zc[k]}"></i>Z${k + 1} ${f0(q)}′</span>`).join("")}</div><div class="ks">Zone floors: ${M.Z.floors.join(" / ")} bpm</div></section>
  ${sportCats().length ? `<section class="panel wide">${sec("Your activities", info("Your activities", `<p>One overview page per activity you've done at least ${SPORT_MIN} times: how often, your typical session, the trend over the year, evening vs daytime and what it costs your sleep and next morning.</p>`))}<div class="sptiles">${sportCats().map((c) => { const L = sportActs(c); return `<a class="sptile tap" data-go="sport/${c}" style="--c:${CAT_COL[c]}"><span class="cat" style="--c:${CAT_COL[c]}">${CAT_AB[c]}</span><b>${CATS[c]}</b><span class="ks">${L.length} sessions · ${f1(sportRate(L, 84, 7).v)} a week</span><span class="more">›</span></a>`; }).join("")}</div></section>` : ""}
  ${/* v18.5 (Steven 23 Nov): only the latest few here; the full history is its own page */ ""}<section class="panel wide">${sec("Recent sessions")}<div class="list">${recent.map(actRow).join("") || '<div class="ks">No sessions yet.</div>'}<a class="act tap allrow" data-go="sessions"><div class="grow"><div class="an">All sessions</div><div class="ks">${M.acts.length} in Ember's history, by month</div></div><span class="more">›</span></a></div></section>
  </div>${Footer()}`;
  mount();
}
// ---------- WEEKLY HARD SETS PER MUSCLE (round 17) ----------
// ---------- MUSCLE MAP (v15.0, round 65) ----------
// One body map, two readings (Steven 20 Nov, decision 1B): Recovery (fresh / recovering / still loaded) and Hypertrophy
// (sets in the last 7 days on one scale for every muscle, v16.8). The Recovery | Hypertrophy switch is the one in-place view
// control in the app besides the date (principle 1). Only sets logged in Ember count.
const MUS_WEEKS = 12;
const REC_UI = { loaded: { c: COL.orange, t: "Still loaded", d: "worked hard recently; give it more time before training it hard again" }, recovering: { c: COL.amber, t: "Recovering", d: "in the second half of its recovery window" }, fresh: { c: COL.green, t: "Fresh", d: "recovered, or not trained lately" } };
// v16.7 (Steven 21 Nov: "they are all similar colours"; "'building' … not sure how it links to the others"): one scale in
// order, five clearly different colours (different lightness as well as hue, so they stay apart for colour-blind eyes;
// checked with a protan / deutan / tritan simulation, closest pair ΔE ≈ 21 against 4 before). c = map fill, tc = text.
const VOL_UI = {
  under: { c: "#5f5953", tc: "#b0a69d", t: "Little or none", lm: "under 4", d: "under 4 sets: too few to grow it measurably; roughly maintenance" },
  building: { c: "#9ad0ff", tc: "#9ad0ff", t: "Some growth", lm: "4–10", d: "4 to 10 sets: real growth, but less than you'd get with a few more sets" },
  in: { c: "#23b26d", tc: "#3fd08a", t: "Productive", lm: "10–20", d: "10 to 20 sets: where most of the week's growth comes from; the target" },
  high: { c: "#f5d742", tc: "#f5d742", t: "Diminishing returns", lm: "20–30", d: "20 to 30 sets: still a little more growth, but each extra set adds little and costs recovery" },
  over: { c: "#f0602c", tc: "#ff7a4d", t: "Very high", lm: "over 30", d: "over 30 sets: few studies go this high; more fatigue than growth is likely" },
};
const VOL_AIM = "Aim for Productive (10–20 sets a week). Some growth (4–10) still grows the muscle, just less per week; past 20 each extra set adds little, so keep it for muscles you're prioritising.";
const VOL_DIFF = "<b>Some growth vs Productive</b>: both grow the muscle. From 4 to 10 sets the growth is real but smaller than you'd get with more sets. From 10 to 20 is where most of the week's growth comes from, so that's the target band. Beyond 20 each extra set adds little.";
// The five zones as one labelled strip, in order, the same numbers for every muscle (v16.8: one scale, Pelland 2026).
const volScale = () => `<div class="vstrip" role="img" aria-label="Scale, low to high, sets in 7 days: ${Object.values(VOL_UI).map((u) => `${u.t} ${u.lm}`).join(", ")}">${Object.values(VOL_UI).map((u) => `<span><i style="background:${u.c}"></i><b style="color:${u.tc}">${u.t}</b><em>${u.lm}</em></span>`).join("")}</div>`;
const MUS_GROUPS = [{ k: "push", t: "Push · chest, shoulders, triceps", c: COL.blue, ms: ["chest", "front-delts", "side-delts", "triceps"] }, { k: "pull", t: "Pull · back, arms, grip", c: COL.violet, ms: ["back", "traps", "rear-delts", "biceps", "forearms"] }, { k: "legs", t: "Legs and core", c: COL.soft, ms: ["quads", "hamstrings", "glutes", "calves", "abs"] }];
const musView = () => (store.get("musView", "recovery") === "hyper" ? "hyper" : "recovery");
const nowLocalMs = () => { const t = new Date(); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes()); };
const actEndMs = (a) => Date.parse(a.date + "T00:00:00Z") + ((a.start || 0) + (a.dur || 0)) * 6e4;
const whenTxt = (ms) => { const d = new Date(ms), ds = d.toISOString().slice(0, 10), t = clock(d.getUTCHours() * 60 + d.getUTCMinutes()); const dd = Math.round((Date.parse(ds) - Date.parse(M.today.date)) / 864e5);
  return `${dd === 0 ? "today" : dd === 1 ? "tomorrow" : dd === -1 ? "yesterday" : D(ds).toLocaleDateString("en-GB", { weekday: "short" }) + " " + short(ds)} ${t}`; };
function muscleData() {
  const L = LI(), EX = exList(L), now = nowLocalMs(), t = M.today;
  const sessions = Object.keys(L.sets || {}).map((id) => { const a = M.acts.find((q) => q.id === id) || manualAct(id); return a ? { id, a, end: actEndMs(a), date: a.date, S: sessionLift(L.sets[id], EX) } : null; }).filter((x) => x && x.S).sort((x, y) => x.end - y.end);
  const rec = recovery(L, EX, sessions, now, L.sore, t.date);
  const wk = {}; for (const x of sessions) if (x.end <= now && x.end > now - 7 * 864e5) for (const [m, v] of Object.entries(x.S.byM)) wk[m] = (wk[m] || 0) + v;
  const n0 = t.n - t.dow, weeks = []; for (let k = MUS_WEEKS - 1; k >= 0; k--) weeks.push({ from: iso(n0 - 7 * k), to: iso(n0 - 7 * k + 6) });
  const W = weeklyHard(L, EX, {}, actDateOf, weeks);
  return { L, EX, sessions, rec, wk, W, n7: sessions.filter((x) => x.end <= now && x.end > now - 7 * 864e5).length };
}
// The body map (v15.2 redraw): an anatomical front and back figure, hand-drawn SVG (Ember's own paths, no third-party
// art). Each muscle is a path drawn on the left half and mirrored to the right; 14 tappable regions over a body outline.
// col(m) = fill colour for that muscle.
const BODY_OUT = "M100 12C86 12 77 23 77 38C77 50 82 59 89 63L89 72C80 77 69 80 58 84C46 88 40 98 39 112C37 128 36 146 34 162C32 178 28 196 26 214C25 226 22 240 21 250C20 258 26 262 30 256C33 250 34 242 36 232C40 214 46 196 50 178C53 164 55 148 57 136L60 124C62 142 63 160 64 178C65 196 63 210 61 224C58 252 58 282 62 310C64 322 63 334 61 348C59 368 61 386 64 400C65 408 62 414 64 420L88 420C89 412 87 404 88 396C90 380 91 362 91 346C91 332 92 320 94 308C96 284 97 262 98 244L100 238",
  mir = (d) => d, BODY_PATH = BODY_OUT + "L102 244C103 262 104 284 106 308C108 320 109 332 109 346C109 362 110 380 112 396C113 404 111 412 112 420L136 420C138 414 135 408 136 400C139 386 141 368 139 348C137 334 136 322 138 310C142 282 142 252 139 224C137 210 135 196 136 178C137 160 138 142 140 124L143 136C145 148 147 164 150 178C154 196 160 214 164 232C166 242 167 250 170 256C174 262 180 258 179 250C178 240 175 226 174 214C172 196 168 178 166 162C164 146 163 128 161 112C160 98 154 88 142 84C131 80 120 77 111 72L111 63C118 59 123 50 123 38C123 23 114 12 100 12Z";
const FRONT = {
  "side-delts": "M60 86C50 89 43 97 41 110C40 118 42 124 46 126C47 114 51 102 58 94Z",
  "front-delts": "M62 86C70 84 76 86 78 92C76 102 68 112 58 120C52 124 47 126 46 126C47 112 52 98 62 86Z",
  chest: "M80 92C88 88 96 88 99 90L99 124C93 130 84 132 76 130C68 128 62 124 59 120C66 112 74 102 80 92Z",
  biceps: "M46 128C51 126 56 124 59 126C60 138 58 152 54 164C51 168 47 168 45 164C42 152 42 138 46 128Z",
  forearms: "M44 170C48 168 52 168 54 170C52 186 46 204 40 222C37 226 33 226 32 222C34 204 38 186 44 170Z",
  abs: "M88 134L99 134L99 150L88 150C87 142 87 142 88 134ZM88 153L99 153L99 169L88 169C87 161 87 161 88 153ZM88 172L99 172L99 188L88 188C87 180 87 180 88 172ZM88 191L99 191L99 214C94 216 90 214 88 210C87 202 87 196 88 191ZM66 136C72 136 78 136 84 138C82 160 82 186 84 206C78 202 72 194 68 182C65 168 64 150 66 136Z",
  quads: "M66 228C74 230 86 236 96 246C96 270 94 290 90 308C84 316 74 316 68 308C62 288 62 256 66 228Z",
  calves: "M66 332C70 328 74 328 76 332C76 350 74 370 70 388C68 392 65 390 64 386C62 368 63 348 66 332Z",
};
const BACK = {
  traps: "M100 66C96 72 90 78 80 82C72 85 66 86 62 87C72 92 84 102 92 118C96 126 99 134 100 140Z",
  "rear-delts": "M60 87C50 90 43 98 41 110C40 118 42 124 46 126C50 116 58 104 70 94Z",
  triceps: "M46 128C51 126 56 124 59 126C60 140 58 154 54 166C51 170 47 170 45 166C42 154 42 140 46 128Z",
  forearms: "M44 172C48 170 52 170 54 172C52 188 46 206 40 222C37 226 33 226 32 222C34 206 38 188 44 172Z",
  back: "M72 96C80 104 88 116 94 130C97 140 99 150 99 160L99 196C92 200 84 202 76 198C70 186 66 168 64 150C62 132 64 114 72 96Z",
  glutes: "M68 214C76 208 90 208 99 214L99 250C92 258 78 258 70 250C64 240 64 224 68 214Z",
  hamstrings: "M66 258C76 264 88 264 97 260C97 280 95 298 91 312C85 318 75 318 69 312C64 296 63 276 66 258Z",
  calves: "M67 322C72 316 80 316 86 320C90 336 90 354 86 370C82 380 74 382 70 374C64 360 63 340 67 322Z",
};
function bodyMap(col, label = (m) => muscleOf(m).name) {
  const flip = (d) => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 200 0)"/>`;
  const fig = (set, dx, name) => `<g transform="translate(${dx} 0)"><path class="mbody" d="${BODY_PATH}"/>${Object.entries(set).map(([m, d]) => `<g class="mreg" data-go="muscle/${m}" role="link" aria-label="${esc(label(m))}" fill="${col(m)}"><title>${esc(label(m))}</title>${flip(d)}</g>`).join("")}<text x="100" y="440" class="mlbl">${name}</text></g>`;
  return `<svg class="bodymap" viewBox="0 0 420 450" role="img" aria-label="Body map, front and back">${fig(FRONT, 0, "Front")}${fig(BACK, 220, "Back")}</svg>`;
}
const recPill = (st) => `<span class="ppill" style="color:${REC_UI[st].c};border-color:${REC_UI[st].c}">${REC_UI[st].t}</span>`;
const volPill = (z) => `<span class="ppill" style="color:${VOL_UI[z].tc};border-color:${VOL_UI[z].c}">${VOL_UI[z].t}</span>`;
const recLine = (o) => o.sore ? "You marked it sore today." : !o.last ? "No logged session has loaded it lately." : o.state === "fresh" ? `Fresh since ${whenTxt(o.until)}.` : o.state === "loaded" ? `Recovering by ${whenTxt(o.half)} · fresh by ${whenTxt(o.until)}.` : `Fresh by ${whenTxt(o.until)}.`;
const rngTxt = (r) => (r[0] === r[1] ? `${r[0]}` : `${r[0]}–${r[1]}`);
// A muscle's sets on the one scale: the track is tinted by zone (the same five colours as the map), the productive band
// (10–20) outlined, ticks at 4 and 20 (v16.8), the bar coloured by its zone.
function volBar(mi, v) {
  const [a, b, c, d] = VOL_EDGES, top = Math.max(d * 1.15, v * 1.05), x = (q) => `${Math.min(100, (q / top) * 100)}%`, z = volZone(mi, v);
  const seg = [["under", 0, a], ["building", a, b], ["in", b, c], ["high", c, d], ["over", d, top]].map(([k, p, q]) => `<u style="left:${x(p)};width:calc(${x(q)} - ${x(p)});background:${VOL_UI[k].c}"></u>`).join("");
  return `<div class="vbar">${seg}<b class="vband" style="left:${x(b)};width:calc(${x(c)} - ${x(b)})"></b><s style="left:${x(a)}" title="4 sets"></s><s class="mrv" style="left:${x(c)}" title="20 sets"></s><i style="width:${x(Math.max(v, 0.15))};background:${z === "under" ? VOL_UI[z].tc : VOL_UI[z].c}"></i></div>
  <div class="vscale"><span style="left:${x(b)}">10</span><span style="left:${x(c)}">20</span></div>`;
}
const musInfo = () => info("Muscle map", `<p><b>Two readings of one map.</b> Switch between them at the top; nothing else changes on the page.</p><p><b>Recovery</b>: each muscle is <b>still loaded</b>, <b>recovering</b> or <b>fresh</b>. A logged session that gave it at least ${MIN_LOAD} counted sets starts a window of ${WIN_BIG} h for big muscles (chest, back, quads, hamstrings, glutes) or ${WIN_SMALL} h for the rest, +${WIN_EXTRA} h if your effort on it reached 9–10 or it got more than 8 sets. The first half is still loaded, the second recovering. Mark a muscle sore on its page and it shows still loaded today. No percentages: there's no validated way to say "63% recovered".</p><p><b>Hypertrophy</b>: hard sets each muscle got in the last 7 days, on <b>one scale for every muscle</b> (v16.8), from the largest analysis of training volume so far (Pelland et al. 2026: 67 studies, 2,058 people). Growth keeps rising with more sets, but each extra set adds less:</p><ul><li><b>Little or none</b> (under 4): too few to measure growth; roughly maintenance. No sets at all always reads here.</li><li><b>Some growth</b> (4–10): real growth, less than you'd get with a few more sets.</li><li><b>Productive</b> (10–20): where most of the week's growth comes from. <b>This is the target.</b></li><li><b>Diminishing returns</b> (20–30): a little more growth, but each extra set adds little and costs recovery.</li><li><b>Very high</b> (over 30): few studies go this high; more fatigue than growth is likely.</li></ul><p>${VOL_DIFF}</p><p>Sets are counted as the study counted them: 1 for a main muscle, ½ for a supporting one. Most people in the studies were young men, and the upper bands rest on fewer studies, so treat the edges as soft. (Until v16.7 Ember used Renaissance Periodization's per-muscle MEV/MAV/MRV coaching numbers; they were never tested muscle by muscle and assume direct sets only, so they flagged pressing-heavy weeks as too much.)</p><p><b>How sets count</b>: a main muscle gets 1 per set, a supporting muscle ½, credited by your muscle-effort tap (8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, 4 or less = 0.5; no tap = full credit). <b>Short sets are pooled by reps</b>: a set of 6+ reps is one set, but sets of ${SHORT_REPS} or fewer add up their reps and every ${POOL_REPS} reps = 1 set, so 7 single presses ≈ 1.2 sets, not 7. In a complex each muscle gets the reps of the parts that train it most (an ABC round of 2 cleans + 1 press + 3 squats = 5 glute reps ≈ ⅚ set). This is a heuristic: guidance for what's being hit, not a measurement. Kettlebell timed blocks count the same way. At most ${SESSION_CAP} per muscle per session. Only sets you log in Ember count, never Garmin's.</p><p><a class="link" data-go="formulas">MUSCLE-1, MUSCLE-2</a></p>`);
function Muscles() {
  const V = musView(), { rec, wk, n7, sessions } = muscleData();
  const col = V === "recovery" ? (m) => REC_UI[rec[m].state].c : (m) => VOL_UI[volZone(m, wk[m] || 0)].c;
  const lab = V === "recovery" ? (m) => `${muscleOf(m).name}: ${REC_UI[rec[m].state].t}` : (m) => `${muscleOf(m).name}: ${f1(wk[m] || 0)} sets, ${VOL_UI[volZone(m, wk[m] || 0)].t}`;
  const UI = V === "recovery" ? REC_UI : VOL_UI;
  const legendH = V === "recovery" ? `<div class="mleg">${Object.entries(UI).map(([, u]) => `<span><i style="background:${u.c}"></i>${u.t}</span>`).join("")}</div>` : volScale();
  const recTile = (m) => { const o = rec[m], mi = muscleOf(m); return `<a class="ptile tap" data-go="muscle/${m}" style="--sc:${REC_UI[o.state].c}"><div class="row sp"><span class="pt">${mi.name}</span>${recPill(o.state)}</div><div class="pa">${esc(recLine(o))}</div>${o.last ? `<div class="ks">Last loaded ${whenTxt(o.last.end)}: ${f1(o.last.sets)} sets, effort ${effLabel(o.last.eff)} · ${o.hrs} h window</div>` : ""}</a>`; };
  const volTile = (m) => { const mi = muscleOf(m), v = wk[m] || 0, z = volZone(mi, v); return `<a class="ptile tap" data-go="muscle/${m}" style="--sc:${VOL_UI[z].c}"><div class="row sp"><span class="pt">${mi.name}</span>${volPill(z)}</div><div class="pnow"><b>${f1(v)}</b> sets in 7 days · target 10–20</div>${volBar(mi, v)}</a>`; };
  const recSecs = ["loaded", "recovering", "fresh"].map((st) => { const ms = MUSCLES.filter((m) => rec[m].state === st); return ms.length ? `<section class="panel psec" style="--sc:${REC_UI[st].c}"><div class="psec-h"><span class="psec-ic"><i class="mdot" style="background:${REC_UI[st].c}"></i></span><div class="psec-t"><b>${REC_UI[st].t}</b><div class="ks">${REC_UI[st].d}</div></div><span class="psec-n">${ms.length}</span></div>${ms.map(recTile).join("")}</section>` : ""; }).join("");
  const volSecs = MUS_GROUPS.map((g) => `<section class="panel psec" style="--sc:${g.c}"><div class="psec-h"><span class="psec-ic"><i class="mdot" style="background:${g.c}"></i></span><div class="psec-t"><b>${g.t}</b><div class="ks">${g.ms.filter((m) => volZone(m, wk[m] || 0) === "in").length} of ${g.ms.length} in their productive range</div></div></div>${g.ms.map(volTile).join("")}</section>`).join("");
  view.innerHTML = back() + `<h1 class="ptitle">Muscle map ${musInfo()}</h1>
  <div class="seg win mview" role="tablist" aria-label="Map reading">${[["recovery", "Recovery"], ["hyper", "Hypertrophy"]].map(([k, t]) => `<button role="tab" data-mv="${k}" class="${V === k ? "on" : ""}" aria-selected="${V === k}">${t}</button>`).join("")}</div>
  <section class="panel wide mapp"><div class="ks" style="margin-bottom:6px">${V === "recovery" ? "How recovered each muscle is now, from the sets you logged." : `Sets per muscle in the last 7 days (${n7} logged session${n7 === 1 ? "" : "s"}), on one scale for every muscle.`}</div>${bodyMap(col, lab)}${legendH}
  <p class="ks">${V === "recovery" ? "Colours: still loaded, recovering, fresh. Tap a muscle for its page." : `Sets in 7 days, low to high, left to right; the same scale for every muscle. ${VOL_AIM} Tap a muscle for its page.`}${sessions.length ? "" : " No logged sets yet: log a lift from its session page (Training → the session → Log sets)."}</p></section>
  <div class="cols">${V === "recovery" ? recSecs : volSecs}</div>${Footer()}`;
  view.querySelectorAll("[data-mv]").forEach((b) => (b.onclick = () => { store.set("musView", b.dataset.mv); const y = scrollY; render(); scrollTo(0, y); }));
}
function MuscleWeek(m) {
  const mi = muscleOf(m); if (!mi) { NotFound("Ember has no page for that muscle."); return; }
  const { L, EX, rec, wk, W, sessions } = muscleData(), o = rec[m], v7 = wk[m] || 0, z = volZone(mi, v7);
  const vals = W.map((w) => w.byM[m] || 0), first = W.findIndex((w) => w.n > 0);
  charts.mw = (w) => chart({ w, x: W.map((q) => q.from), h: 190, fmt: f1, unit: "sets", yMin: 0, yMax: Math.max(VOL_EDGES[2] + 4, ...vals) * 1.08, series: [{ v: vals, c: COL.violet, label: mi.name, bars: true, fmt: f1 }], bands: [{ lo: VOL_EDGES[1], hi: VOL_EDGES[2], c: VOL_UI.in.c, op: 0.2, label: "productive 10–20" }], you: W.length - 1, youLabel: "this week", xfmt: (s, f) => (f ? "Week of " + short(s) : short(s)),
    caption: `Bars: counted sets per week (Sun–Sat); the ringed bar is this week so far. Green band: Productive, 10–20 sets a week, the target (the same for every muscle). Under 4 is too little to grow it measurably; past 20 each extra set adds little.${first < 0 ? " No logged sets in these 12 weeks." : ""}` });
  const trains = Object.entries(EX).map(([k, e]) => ({ k, e, mm: exMuscles(e) })), mainEx = trains.filter((x) => x.mm.main.includes(m)), supEx = trains.filter((x) => x.mm.sup.includes(m));
  const hits = sessions.filter((x) => (x.S.byM[m] || 0) > 0 && x.end > nowLocalMs() - 28 * 864e5).reverse();
  const sore = !!o.sore, soreLbl = sore ? "Sore today ✓ (tap to undo)" : "Sore today";
  view.innerHTML = back() + `<h1 class="ptitle">${mi.name} ${info(mi.name, `<p>${mi.name} is a ${mi.big ? `big muscle: its recovery window is ${WIN_BIG} h` : `smaller muscle: its recovery window is ${WIN_SMALL} h`}, +${WIN_EXTRA} h after effort 9–10 or more than 8 sets in a session.</p><p><b>Hard sets a week</b>, the same scale as every muscle (Pelland 2026): <b>Little or none</b> under 4 · <b>Some growth</b> 4–10 · <b>Productive</b> 10–20, <b>the target</b> · <b>Diminishing returns</b> 20–30 · <b>Very high</b> over 30.</p><p>${VOL_DIFF}</p><p>${VOL_AIM} If it's below 10, add a set or two a week while you recover well. The edges are soft: most people in the studies were young men, and the upper bands rest on fewer studies.</p><p>A set counts 1 here when ${mi.name.toLowerCase()} is a main muscle of the exercise, ½ when it's supporting, credited by your effort tap. At most ${SESSION_CAP} per session.</p>`)}</h1>
  <div class="psub">${recPill(o.state)}${volPill(z)}</div>
  <section class="panel psec wide" style="--sc:${REC_UI[o.state].c}"><div class="psec-h"><span class="psec-ic"><i class="mdot" style="background:${REC_UI[o.state].c}"></i></span><div class="psec-t"><b>Recovery: ${REC_UI[o.state].t.toLowerCase()}</b><div class="ks">${esc(recLine(o))}</div></div></div>
  ${o.last ? `<p class="ks">Last loaded ${whenTxt(o.last.end)}: ${f1(o.last.sets)} counted sets, effort ${effLabel(o.last.eff)}, so a ${o.hrs} h window (${mi.big ? "big" : "smaller"} muscle${o.last.extra ? ", +24 h for the effort or volume" : ""}). Still loaded to ${whenTxt(o.half)}, recovering to ${whenTxt(o.until)}.</p>` : ""}
  <div class="row wrap" style="gap:8px"><button class="btn ${sore ? "" : "ghost"} sm" id="ms-sore">${soreLbl}</button><span class="ks">Sore overrides the map to still loaded for today.</span></div></section>
  <section class="panel psec wide" style="--sc:${VOL_UI[z].c}"><div class="psec-h"><span class="psec-ic"><i class="mdot" style="background:${VOL_UI[z].c}"></i></span><div class="psec-t"><b>Hypertrophy: ${f1(v7)} sets in 7 days</b><div class="ks">${VOL_UI[z].t}: ${VOL_UI[z].d}. Target 10–20 a week.</div></div></div>${volBar(mi, v7)}${volScale()}
  ${sec("Per week", "")}${slot("mw")}</section>
  <section class="panel">${sec("Exercises that train it")}${mainEx.length ? `<div class="ks">Main (1 per set)</div><div class="pmini">${mainEx.map((x) => `<span>${esc(x.e.name)}</span>`).join("")}</div>` : ""}${supEx.length ? `<div class="ks" style="margin-top:8px">Supporting (½ per set)</div><div class="pmini">${supEx.map((x) => `<span>${esc(x.e.name)}</span>`).join("")}</div>` : ""}<div class="ks" style="margin-top:8px"><a class="link" data-go="exercises">Exercise list ›</a></div></section>
  <section class="panel">${sec("Sessions in the last 4 weeks")}${hits.map((x) => `<a class="kvrow tap" data-go="${isManual(x.id) ? "log" : "act"}/${x.id}"><span>${dlong(x.date)}<div class="ks">${x.S.items.filter((i) => i.main.includes(m) || i.sup.includes(m)).map((i) => `${exName(EX, i.ex)}${i.main.includes(m) ? "" : " (½)"}`).join(" · ")}</div></span><span class="num"><b>${f1(x.S.byM[m])}</b><div class="ks">sets ›</div></span></a>`).join("") || '<div class="ks">None logged.</div>'}</section>${Footer()}`;
  mount();
  $("#ms-sore").onclick = () => { const cur = (L.sore[M.today.date]?.m || []).filter((q) => q !== m); saveInput("sore", M.today.date, { m: sore ? cur : [...cur, m] }); render(); };
}
// ---------- RECORDS (v16.0, r66; Steven 20 Nov 20:14: "The 'records' section is odd and very very limited") ----------
// Its own page: a "new in the last 30 days" strip, then one section per sport he has done (CATS order), each with the
// measures that suit it, best plus 2nd and 3rd. Strength adds the best estimated 1-rep max per lift (the Maxes code).
// The sessions filter on Training no longer touches it. Pace uses the whole-session average (Garmin gives no splits).
const NOUN = { strength: "strength session", padel: "padel", run: "run", ride: "ride", walk: "walk", other: "session" };
const kmF = (v) => (v >= 10 ? f1(v) : v.toFixed(2)) + " km", minF0 = (v) => cdur(v), bpmF = (v) => f0(v) + " bpm";
const REC_M = {
  dist: { l: "Longest distance", fn: (a) => a.dist, fmt: kmF, pill: (c) => `Longest ${NOUN[c]}` },
  dur: { l: "Longest", fn: (a) => a.dur, fmt: minF0, pill: (c) => (["run", "ride", "walk"].includes(c) ? `Longest ${NOUN[c]} by time` : `Longest ${NOUN[c]}`) },
  durT: { l: "Longest time", fn: (a) => a.dur, fmt: minF0, pill: (c) => `Longest ${NOUN[c]} by time` },
  pace5: { l: "Fastest pace, 5 km+", fn: (a) => (a.dist >= 5 && a.dur > 0 ? a.dur / a.dist : null), fmt: (v) => paceFmt(v) + " /km", low: true, pill: () => "Fastest 5 km+ run" },
  paceW: { l: "Fastest pace, 3 km+", fn: (a) => (a.dist >= 3 && a.dur > 0 ? a.dur / a.dist : null), fmt: (v) => paceFmt(v) + " /km", low: true, pill: () => "Fastest walk" },
  speed: { l: "Highest avg speed", fn: (a) => (a.dist > 1 && a.dur > 0 ? a.dist / (a.dur / 60) : null), fmt: (v) => f1(v) + " km/h", pill: () => "Fastest ride" },
  strain: { l: "Highest strain", fn: (a) => a.wStrain, fmt: f1, pill: (c) => `Highest-strain ${NOUN[c]}` },
  load: { l: "Highest load", fn: (a) => a.load, fmt: (v) => f0(v) + " TRIMP", pill: (c) => `Highest-load ${NOUN[c]}` },
  z45: { l: "Most zone 4–5", fn: (a) => a.z45, fmt: minF0, pill: (c) => `Most zone 4–5 · ${NOUN[c]}` },
  hr: { l: "Highest avg HR", fn: (a) => a.avgHR, fmt: bpmF, pill: (c) => `Highest avg HR · ${NOUN[c]}` },
  hard: { l: "Most hard sets in a session", fn: (a) => a.lift?.hard, fmt: (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : f1(v)), pill: () => "Most hard sets" },
};
const REC_FOR = { run: ["dist", "durT", "pace5", "strain"], ride: ["dist", "durT", "speed", "strain"], walk: ["dist", "durT", "paceW", "strain"], padel: ["dur", "strain", "z45", "hr"], other: ["dur", "strain", "z45", "hr"], strength: ["hard", "dur", "load"] };
let recMemo = null;
function recordBook() {
  const sig = JSON.stringify(manualActs().map((a) => [a.id, a.date, a.dur, LI().sets[a.id]?.at])); // manual logs change without a new model
  if (recMemo && recMemo.M === M && recMemo.sig === sig) return recMemo.R;
  const from30 = addDays(M.today.date, -30), R = { cats: [], newOnes: [], byAct: {} };
  for (const c of Object.keys(CATS)) {
    const as = M.acts.filter((a) => a.cat === c);
    if (c === "strength") { const EX = exList(LI()); as.push(...manualActs().filter((a) => a.date <= M.today.date).map((a) => ({ ...a, lift: sessionLift(LI().sets[a.id], EX) }))); as.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.start ?? 0) - (y.start ?? 0))); }
    if (!as.length) continue;
    const ms = (REC_FOR[c] || REC_FOR.other).map((k) => {
      const m = REC_M[k], vs = as.map((a) => ({ a, v: m.fn(a) })).filter((x) => x.v != null && Number.isFinite(x.v) && x.v > 0);
      if (!vs.length) return null; // no data for this measure (e.g. no distance on padel): skip it
      vs.sort((x, y) => (m.low ? x.v - y.v : y.v - x.v) || (x.a.date < y.a.date ? -1 : 1)); // ties: the first to set it holds it
      const top = vs.slice(0, 3), r = { k, m, top, pill: m.pill(c), isNew: top[0].a.date >= from30 };
      (R.byAct[top[0].a.id] ||= []).push(r.pill); if (r.isNew) R.newOnes.push({ c, r });
      return r;
    }).filter(Boolean);
    R.cats.push({ c, n: as.length, ms });
  }
  // strength: best estimated 1-rep max per lift, from the Maxes code (training max, rep-max test or logged sets)
  try {
    const L = LI(), EX = exList(L), MX = maxes(L, actDateOf, M.today.date);
    R.lifts = Object.keys(MX).filter((k) => MX[k].used).map((k) => ({ k, name: exName(EX, k), kg: MX[k].used, o: MX[k], date: MX[k].source === "test" ? MX[k].test?.date : MX[k].source === "training max" ? null : MX[k].logDate })).sort((x, y) => y.kg - x.kg);
    for (const x of R.lifts) if (x.date && x.date >= from30) R.newOnes.push({ c: "strength", lift: x });
  } catch { R.lifts = []; }
  recMemo = { M, sig, R }; return R;
}
// the most recent record held (by date), as "Longest run 12.4 km"
const recLatest = (R) => { let b = null; for (const S of R.cats) for (const r of S.ms) if (!b || r.top[0].a.date > b.top[0].a.date) b = r; return b ? `${b.pill} ${b.m.fmt(b.top[0].v)}` : ""; };
// v18.5: every session, newest first, grouped by month (opened from Training's "All sessions ›"). The sport chips filter the list
const RECENT_N = 5;
function Sessions() {
  const cats = Object.keys(CATS).filter((c) => M.acts.some((a) => a.cat === c));
  if (actFilter !== "all" && !cats.includes(actFilter)) actFilter = "all";
  const list = M.acts.slice().reverse().filter((a) => actFilter === "all" || a.cat === actFilter), groups = [];
  for (const a of list) { const k = a.date.slice(0, 7); if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, as: [] }); groups[groups.length - 1].as.push(a); }
  view.innerHTML = back() + `<h1 class="ptitle">All sessions</h1><div class="cols">
  <section class="panel wide"><div class="seg chips" id="af">${["all", ...cats].map((c) => `<button data-c="${c}" class="${actFilter === c ? "on" : ""}">${c === "all" ? "All" : CATS[c]}</button>`).join("")}</div><div class="ks">${list.length} session${list.length === 1 ? "" : "s"}${actFilter === "all" ? "" : " of " + CATS[actFilter].toLowerCase()} since ${list.length ? short(list[list.length - 1].date) + " " + list[list.length - 1].date.slice(0, 4) : "–"} · tap one to open it</div></section>
  ${groups.map((g) => `<section class="panel wide">${sec(new Date(g.k + "-15T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }), `<span class="ks">${g.as.length} session${g.as.length === 1 ? "" : "s"}</span>`)}<div class="list">${g.as.map(actRow).join("")}</div></section>`).join("") || '<section class="panel wide"><div class="ks">No sessions yet.</div></section>'}
  </div>${Footer()}`;
  $("#af").onclick = (e) => { const b = e.target.closest("button"); if (b) { actFilter = b.dataset.c; render(); } };
}
function Records(sel) {
  const R = recordBook(), first = M.days[0].date;
  const val = (x, m, best) => `<a class="rv tap ${best ? "best" : ""}" data-go="${actHref(x.a)}"><b>${esc(m.fmt(x.v))}</b>${best ? `<span class="ks">${short(x.a.date)}${x.a.date.slice(0, 4) !== M.today.date.slice(0, 4) ? " " + x.a.date.slice(0, 4) : ""}</span>` : ""}</a>`;
  const row = (r) => `<div class="recrow"><div class="rl">${esc(r.m.l)}${r.isNew ? ` <span class="rnew">New</span>` : ""}</div><div class="rvs">${val(r.top[0], r.m, true)}${r.top.slice(1).map((x, i) => `<span class="ks rk">${i ? "3rd" : "2nd"}</span>${val(x, r.m, false)}`).join("")}</div></div>`;
  const strip = R.newOnes.length ? `<section class="panel wide">${sec("New in the last 30 days")}<div class="rstrip">${R.newOnes.map((x) => x.lift
    ? `<a class="rchip tap" data-go="maxes"><span class="cat" style="--c:${CAT_COL.strength}">${CAT_AB.strength}</span><span><b>${x.lift.name}</b><span class="ks"> est. 1-rep ${f0(x.lift.kg)} kg</span></span><span class="rnew">New</span></a>`
    : `<a class="rchip tap" data-go="${actHref(x.r.top[0].a)}"><span class="cat" style="--c:${CAT_COL[x.c]}">${CAT_AB[x.c]}</span><span><b>${esc(x.r.pill)}</b><span class="ks"> ${esc(x.r.m.fmt(x.r.top[0].v))} · ${short(x.r.top[0].a.date)}</span></span><span class="rnew">New</span></a>`).join("")}</div></section>`
    : `<section class="panel wide">${sec("New in the last 30 days")}<div class="ks">No new records in the last 30 days.</div></section>`;
  const sport = (S) => `<section class="panel recsec" id="rec-${S.c}" style="--sc:${CAT_COL[S.c]}"><div class="psec-h"><span class="cat" style="--c:${CAT_COL[S.c]}">${CAT_AB[S.c]}</span><div class="psec-t"><b>${CATS[S.c]}</b><div class="ks">${S.n} session${S.n === 1 ? "" : "s"}${S.c === "strength" ? `, ${Object.keys(LI().sets || {}).length} logged` : ""}</div></div></div>
    ${S.c === "strength" && R.lifts.length ? `<div class="recrow"><div class="rl">Best est. 1-rep, per lift</div><div class="rlifts">${R.lifts.slice(0, 8).map((x) => `<a class="kvrow tap" data-go="maxes"><span>${x.name}</span><span class="num"><b>${f0(x.kg)} kg</b>${x.date ? ` <span class="ks">${short(x.date)}</span>` : ""}</span></a>`).join("")}</div></div>` : ""}
    ${S.ms.map(row).join("") || `<div class="ks">Not enough data for records yet.</div>`}</section>`;
  info("Records", `<p>Your best sessions in each sport since ${short(first)} ${first.slice(0, 4)}, from Garmin and the sets you log in Ember (lifts logged without a watch session count too, for hard sets and length; they have no load): the best, then 2nd and 3rd. Tap any value to open that session. <b>New</b> means the record was set in the last 30 days.</p><p>Each sport gets the measures that suit it: distance, time and pace for runs, walks and rides (pace is the whole-session average, as Garmin's API gives no per-km splits; runs count from 5 km, walks from 3 km); length, strain, zone 4–5 minutes and average heart rate for padel; hard sets, length and load for strength, plus the best estimated 1-rep max for each lift (from Maxes).</p><p>Garmin's limit: records only cover what's in Ember's history, and the watch was worn sparsely before September 2025.</p>`, true);
  view.innerHTML = back() + `<h1 class="ptitle">Records</h1><div class="cols">${strip}${R.cats.map(sport).join("")}</div>${Footer()}`;
  const to = sel && $("#rec-" + sel); if (to) requestAnimationFrame(() => to.scrollIntoView({ block: "start" }));
}

// ---------- STRENGTH (v16.0, r66; Steven: "Training just seems to have a growing list of buttons at the top, give them a
// proper place"). Every lifting page in one place, each tile showing a value. Later lifting pages go here too.
function strengthSummary() {
  // v16.1: the tile counts sets actually done (sessions in the last 7 days), never the per-muscle credits summed
  const { rec, wk, sessions } = muscleData(), now = nowLocalMs(), last7 = (sessions || []).filter((x) => x.end <= now && x.end > now - 7 * 864e5);
  const nSes = last7.length, sets = last7.reduce((s, x) => s + (x.S.rounds ?? x.S.sets ?? 0), 0), inR = MUSCLES.filter((m) => volZone(m, wk[m] || 0) === "in").length;
  return { rec, wk, nSes, sets, inR, chips: `<div class="mchips14" role="img" aria-label="Recovery of 14 muscles">${MUSCLES.map((m) => `<i style="background:${REC_UI[rec[m].state].c}" title="${esc(muscleOf(m).name)}"></i>`).join("")}</div>` };
}
function Strength() {
  const L = LI(), EX = exList(L), S = strengthSummary(), R = recordBook();
  const MX = maxes(L, actDateOf, M.today.date), top = Object.keys(MX).filter((k) => MX[k].used).sort((x, y) => MX[y].used - MX[x].used)[0];
  const rts = Object.entries(L.routine || {}).filter(([, r]) => !r.archived), last = rts.map(([k, r]) => ({ r, x: lastLog(L, actDateOf, "9999", k) })).filter((q) => q.x).sort((a, b) => (a.x.d < b.x.d ? 1 : -1))[0];
  const nStr = R.newOnes.filter((x) => x.c === "strength").length, strRec = R.cats.find((c) => c.c === "strength");
  const manRows = manualActs();
  const lifts = [...M.acts.filter((a) => a.cat === "strength").slice(-5), ...manRows].sort((x, y) => actEndMs(x) - actEndMs(y)).slice(-6).reverse();
  const liftRow = sesRow;
  const tile = (go, l, v, sub, extra = "") => `<a class="panel tap half" data-go="${go}"><div class="row sp"><span class="clbl">${l}</span><span class="more">›</span></div><span class="hv">${v}</span>${extra}<div class="ks">${sub}</div></a>`;
  info("Strength", "<p>Everything about lifting in one place: the muscle map (how recovered each muscle is, and its sets this week against the guideline ranges), your estimated maxes, routines, the exercise list and your lifting records. Only sets you log in Ember count; Garmin's own set data isn't used.</p>", true);
  view.innerHTML = back() + `<h1 class="ptitle">Strength</h1>
  <a class="panel tap wide mtile" data-go="muscles"><div class="row sp"><span class="clbl">Muscle map</span><span class="more">›</span></div><div class="row" style="gap:14px;align-items:baseline"><span class="hv">${S.nSes}<small> session${S.nSes === 1 ? "" : "s"} · ${f0(S.sets)} sets</small></span><span class="ks">last 7 days · ${S.inR} of ${MUSCLES.length} muscles in their productive range</span></div>${S.chips}<div class="mleg sm">${Object.values(REC_UI).map((u) => `<span><i style="background:${u.c}"></i>${u.t}</span>`).join("")}</div></a>
  <section class="pair">
    ${tile("maxes", "Maxes", top ? `${f0(MX[top].used)}<small>kg</small>` : "–", top ? `${exName(EX, top)}, est. 1-rep` : "none yet")}
    ${tile("records/strength", "Lifting records", nStr ? `${nStr}<small>new</small>` : strRec?.ms[0] ? esc(strRec.ms[0].m.fmt(strRec.ms[0].top[0].v)) : "–", nStr ? "in the last 30 days" : strRec?.ms[0] ? esc(strRec.ms[0].m.l.toLowerCase()) : "no lifts yet")}
  </section>
  <section class="pair">
    ${tile("routines", "Routines", `${rts.length}`, last ? `last: ${esc(last.r.name)}, ${short(last.x.d)}` : rts.length ? "not used yet" : "none yet")}
    ${tile("exercises", "Exercises", `${Object.keys(EX).length}`, "in your list")}
  </section>
  <a class="panel tap wide" data-go="log/new"><div class="row sp"><span class="clbl">Log a lift without a watch session</span><span class="more">›</span></div><div class="ks">Forgot to start the watch, or lifted somewhere else? Log the sets here: they count on the muscle map, not in strain.</div></a>
  ${sec("Recent strength sessions", sportCats().includes("strength") ? `<a class="more link" data-go="sport/strength">Overview ›</a>` : "")}<div class="panel list">${lifts.map(liftRow).join("") || '<div class="ks">No strength sessions yet.</div>'}</div>${Footer()}`;
}

// ---------- ACTIVITY OVERVIEWS (v17.1, v5.0 item 12) ----------
// Steven 20 Nov 21:53 ("why not for every type of activity?") and 23:29 ("include it in v5.0"): one page per activity type,
// the same design for each, shown for types with SPORT_MIN+ sessions. Trend over months, the typical session, how often,
// evening vs daytime, and what it costs that night's sleep and the next morning. Averages only (not a tested effect: the
// Patterns page has those); illness/travel days are left out of the comparisons.
const SPORT_MIN = 8, SPORT_ORDER = ["padel", "strength", "walk", "run", "ride", "other"], EVE_MIN = 19 * 60;
const sportActs = (c) => M.acts.filter((a) => a.cat === c);
const sportCats = () => SPORT_ORDER.filter((c) => sportActs(c).length >= SPORT_MIN);
// v17.2 (Steven 22 Nov 11:01: "no point waiting 12 months for this to be useful"): a rate over the last `days` counts
// from the first session of that activity, or the window start if that's later. per: 7 (a week) or 30.44 (a month).
// The span is at least one `per`, so 8 sessions in 10 days reads 8 a month, not 24. A first session less than one `per`
// into the window keeps the whole window.
function sportRate(L, days, per) {
  const t = M.today.date, from = addDays(t, -days + 1), start = L.length && L[0].date > addDays(from, Math.round(per)) ? L[0].date : from; // a few days short of the window: keep the window
  const span = Math.round((Date.parse(t) - Date.parse(start)) / 864e5) + 1, n = L.filter((a) => a.date >= start).length;
  return { v: n / Math.max(1, span / per), start, full: start === from, sub: start === from ? null : `since ${short(start)}` };
}
const q4 = (a, p) => { const b = a.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y); if (!b.length) return null; const i = (b.length - 1) * p, lo = Math.floor(i); return b[lo] + (b[Math.min(b.length - 1, lo + 1)] - b[lo]) * (i - lo); };
function sportCost(c) {
  const idx = Object.fromEntries(M.days.map((q, i) => [q.date, i])), out = { eve: [], day: [], none: [] };
  const withC = new Set(sportActs(c).map((a) => a.date));
  for (const a of sportActs(c)) { const i = idx[a.date], nx = M.days[i + 1]; if (i == null || !nx || M.days[i].away || nx.away) continue; (a.start >= EVE_MIN ? out.eve : out.day).push(nx); }
  for (let i = Math.max(0, M.days.length - 366); i < M.days.length - 1; i++) { const q = M.days[i]; if (!withC.has(q.date) && !q.away && !M.days[i + 1].away) out.none.push(M.days[i + 1]); }
  // one night per date (two sessions on one day count once)
  for (const k of ["eve", "day"]) out[k] = [...new Map(out[k].map((n) => [n.date, n])).values()];
  return out;
}
function Sport(c) {
  if (!CATS[c] || sportActs(c).length < SPORT_MIN) { NotFound(CATS[c] ? `Only ${sportActs(c).length} ${CATS[c].toLowerCase()} sessions so far: an overview needs ${SPORT_MIN}.` : "That activity isn't in Ember."); return; }
  const all = sportActs(c), nm = CATS[c], lc = nm.toLowerCase(), col = CAT_COL[c], since = addDays(M.today.date, -365), yr = all.filter((a) => a.date > since);
  const last = all[all.length - 1], st = (a) => a.wStrain, typ = { dur: median(yr.map((a) => a.dur)), strain: median(yr.map(st)), hr: median(yr.map((a) => a.avgHR)), z45: median(yr.map((a) => a.z45)), dist: median(yr.map((a) => a.dist)) };
  const band = [q4(yr.map(st), 0.25), q4(yr.map(st), 0.75)];
  // how often: sessions per week over the last 12 weeks, and per month over the last 12 months, each counted from the
  // first session if that's later (v17.2); the monthly chart starts at the month of the first session too
  const RW = sportRate(all, 84, 7), RM = sportRate(all, 365, 30.44), w12 = RW.v, avgM = RM.v;
  const months = []; for (let k = 11; k >= 0; k--) { const d = new Date(Date.parse(M.today.date.slice(0, 7) + "-01T00:00:00Z")); d.setUTCMonth(d.getUTCMonth() - k); const m = d.toISOString().slice(0, 7); if (m >= all[0].date.slice(0, 7) || k < 3) months.push(m); }
  const perM = months.map((m) => all.filter((a) => a.date.slice(0, 7) === m).length);
  // the trend: first 3 months of the year against the last 3, in strain per session and minutes
  const early = yr.filter((a) => a.date <= addDays(since, 91)), late = yr.filter((a) => a.date > addDays(M.today.date, -91));
  const dS = early.length >= 3 && late.length >= 3 ? median(late.map(st)) - median(early.map(st)) : null, dD = early.length >= 3 && late.length >= 3 ? median(late.map((a) => a.dur)) - median(early.map((a) => a.dur)) : null;
  const trendTxt = dS == null ? "Not enough sessions a year ago to compare yet." : `Over the year your ${lc} sessions got ${Math.abs(dS) < 0.5 ? "about as hard" : dS > 0 ? "harder" : "easier"} (strain ${f1(median(early.map(st)))} → ${f1(median(late.map(st)))} a session) and ${Math.abs(dD) < 5 ? "about as long" : dD > 0 ? "longer" : "shorter"} (${f0(median(early.map((a) => a.dur)))} → ${f0(median(late.map((a) => a.dur)))} min), comparing their first and last three months.`;
  // evening vs daytime and the cost
  const K = sportCost(c), mm = (L, f) => mean(L.map(f)), rows = [["Next morning's readiness", (n) => n.ready?.score, f0, "", true], ["That night's sleep", (n) => n.total, hmL, "", true], ["That night's HRV", (n) => n.hrv, f0, " ms", true], ["Next morning's resting HR", (n) => n.rhr, f0, " bpm", false]];
  const cell = (L, f, fmt, u, up, ref) => { const v = mm(L, f); if (v == null || L.length < 3) return `<td class="ks">${L.length ? "too few" : "–"}</td>`; const d = ref == null ? null : v - ref, bad = d != null && Math.abs(d) >= (fmt === hmL ? 15 : 1) && (d > 0) !== up;
    return `<td><b>${fmt(v)}${u}</b>${d != null ? `<div class="ks ${bad ? "c-amber" : Math.abs(d) >= (fmt === hmL ? 15 : 1) ? "c-green" : ""}">${Math.abs(d) < (fmt === hmL ? 15 : 1) ? "same" : (d > 0 ? "+" : "−") + (fmt === hmL ? hmL(Math.abs(d)) : f0(Math.abs(d)) + u)}</div>` : ""}</td>`; };
  const costTbl = `<table class="sptab"><tr><th></th><th>Evening<div class="ks">from 19:00 · ${K.eve.length}</div></th><th>Daytime<div class="ks">before 19:00 · ${K.day.length}</div></th><th>Days without<div class="ks">${K.none.length}</div></th></tr>${rows.map(([l, f, fmt, u, up]) => { const ref = mm(K.none, f); return `<tr><td>${l}</td>${cell(K.eve, f, fmt, u, up, ref)}${cell(K.day, f, fmt, u, up, ref)}<td><b>${ref == null ? "–" : fmt(ref) + u}</b></td></tr>`; }).join("")}</table>`;
  const rd = (L) => mm(L, (n) => n.ready?.score), rNone = rd(K.none), costLine = (() => { const e = K.eve.length >= 3 ? rd(K.eve) - rNone : null, d = K.day.length >= 3 ? rd(K.day) - rNone : null, word = (x) => (Math.abs(x) < 3 ? "about the same as" : `${f0(Math.abs(x))} points ${x < 0 ? "lower than" : "higher than"}`);
    if (e == null && d == null) return "Too few sessions with a night after them to compare yet.";
    const one = (k, x) => `after ${k} ${lc} session your next-morning readiness is usually ${word(x)} on days without one`;
    const t = d != null && e != null ? `${one("a daytime", d)}; after an evening one it's ${word(e).replace(/ (than|as)$/, "")}` : d != null ? `${one("a daytime", d)}. Too few evening sessions to compare` : `${one("an evening", e)}. Too few daytime sessions to compare`;
    return t[0].toUpperCase() + t.slice(1) + "."; })();
  const pat = (runPatternsCached().findings || []).find((f) => f.beh === "cat:" + c || (c === "padel" && f.beh === "strain" && /padel/i.test(f.note || "")));
  const pageInfo = `<p class="ex-what">Everything Ember knows about your ${lc} sessions on one page: how often you do it, what a typical session looks like, how that's changing, and what it costs your sleep and the next morning.</p><div class="ex-h">How it's worked out</div><p>Your typical session is the median of the last 12 months (half your sessions were above it, half below). The shaded band on the chart is the middle half of your sessions (25th to 75th percentile), so it's your usual range. Evening means the session started at 19:00 or later. The night after a session is the sleep that starts that evening; next morning's readiness and resting HR are worked out from it. "Days without" are your days with no ${lc} session in the last year. Illness and travel days are left out.</p><p>These are averages, not a tested effect: a busy day, a late meal or the session itself could each be the reason. The Patterns page tests effects against a fluke guard.</p>`;
  charts.spS = (w) => chart({ w, x: yr.map((a) => a.date), h: 190, unit: "strain", yMin: Math.max(0, Math.floor((q4(yr.map(st), 0) ?? 2) - 2)), fmt: f1, bands: band[0] != null ? [{ lo: band[0], hi: band[1], c: col, op: 0.18, label: "usual" }] : [],
    series: [{ v: yr.map(st), c: col, label: "Strain", dots: true, r: 3.6, w: 0.01, op: 0, fmt: f1 }], you: yr.length - 1, youLabel: "last", xfmt: (s, f) => (f ? dlabel(s) : monthY(s)), xticks: 4,
    onPick: (i) => go("act/" + yr[i].id), caption: `Dots: each ${lc} session's strain. Band: your usual range (middle half of the year). Tap a dot for that session.` });
  charts.spM = (w) => chart({ w, x: months.map((m) => m + "-01"), h: 150, unit: "sessions", yMin: 0, fmt: f0, avg: avgM, series: [{ v: perM, c: col, label: "Sessions", bars: true, fmt: f0 }], you: months.length - 1, youLabel: "this month", xfmt: (s, f) => (f ? monthY(s) : monthY(s)), xticks: 4,
    caption: `Bars: ${lc} sessions each month${RM.full ? "" : `, from your first session (${short(all[0].date)})`}. Dashed: your monthly average (${f1(avgM)}${RM.full ? ", last 12 months" : `, ${RM.sub}`}; a part month counts as part of one).` });
  const fig = (v, l, sub = "") => `<div class="fig"><span class="kv sm">${v}</span><span class="kl">${l}</span>${sub ? `<span class="ks">${sub}</span>` : ""}</div>`;
  const vsTyp = (v, t, fmt, up = true) => (v == null || t == null ? "" : `<span class="ks">last ${fmt(v)}</span>`);
  const ttl = c === "strength" ? "Strength sessions" : nm; // "Strength" alone is the lifting hub's title
  view.innerHTML = back() + `<h1 class="ptitle">${ttl} ${info(ttl + " overview", pageInfo, true)}</h1><div class="cols">
  <section class="panel hero-d" style="--acc:${col}"><div class="row sp"><div><div class="kl">Your ${lc}</div><div class="huge">${all.length}<small> sessions</small></div><div class="ks">since ${dlong(all[0].date)} · ${yr.length} in the last 12 months</div></div><span class="cat big" style="--c:${col}">${CAT_AB[c]}</span></div>
    <div class="figs">${fig(f1(w12), "a week", RW.sub || "last 12 weeks")}${fig(f1(avgM), "a month", RM.sub || "last 12 months")}${fig(short(last.date), "last session", (() => { const n = Math.round((Date.parse(M.today.date) - Date.parse(last.date)) / 864e5); return n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`; })())}</div></section>
  <section class="panel">${sec("Your typical session", info("Your typical session", "<p>The median of each measure over your last 12 months of " + lc + " (half your sessions were above it, half below), with your latest session beside it.</p>"))}
    <div class="figs g2">${fig(f0(typ.dur) + "<small>min</small>", "long", vsTyp(last.dur, typ.dur, (v) => f0(v) + " min"))}${fig(f1(typ.strain), "strain", vsTyp(last.wStrain, typ.strain, f1))}${typ.hr != null ? fig(f0(typ.hr) + "<small>bpm</small>", "average HR", vsTyp(last.avgHR, typ.hr, (v) => f0(v))) : ""}${typ.dist ? fig(f1(typ.dist) + "<small>km</small>", "distance", vsTyp(last.dist, typ.dist, (v) => f1(v) + " km")) : fig(f0(typ.z45) + "<small>min</small>", "zones 4–5", vsTyp(last.z45, typ.z45, (v) => f0(v) + " min"))}</div>
    ${band[0] != null ? `<div class="ks">Your usual range is strain ${f1(band[0])}–${f1(band[1])} (the middle half of this year's sessions); the latest, ${f1(last.wStrain)}, was ${last.wStrain < band[0] ? "lighter than usual" : last.wStrain > band[1] ? "harder than usual" : "inside it"}.</div>` : ""}
    <a class="howto tap" data-go="act/${last.id}"><span>Latest: ${dlabel(last.date)} · ${f0(last.dur)} min · strain ${f1(last.wStrain)}</span><span class="more">›</span></a></section>
  <section class="panel wide">${sec("Trend over the year")}${slot("spS")}<p class="ks">${esc(trendTxt)}</p></section>
  <section class="panel">${sec("How often")}${slot("spM")}</section>
  <section class="panel wide">${sec("Evening vs daytime, and what it costs", info("What it costs", `<p>For each kind of day: the average of that night's sleep and HRV, and the next morning's readiness and resting HR. Under each figure, the difference from your days without ${lc}. Columns with fewer than 3 nights say "too few".</p><p>These are averages, not a tested effect. Ember's Patterns page tests effects against a fluke guard; ${pat ? "it has one for this activity, shown below." : `it hasn't found one for ${lc} yet.`}</p>`))}
    ${costTbl}<p class="ks">${esc(costLine)}</p>${pat ? `<a class="howto tap" data-go="patterns"><span>Tested on your data: ${esc(pat.soft || pat.text)}</span><span class="more">›</span></a>` : ""}</section>
  <section class="panel wide">${sec("Recent sessions")}<div class="list">${all.slice(-6).reverse().map(actRow).join("")}</div></section>
  </div>${Footer()}`;
  mount();
}
// ---------- ACTIVITY ----------
let cmpN = 5, cmpWith = "avg";
const paceFmt = (v) => (v == null ? "–" : `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}`);
function strip(label, fmt, v, others, betterUp = true) {
  const all = others.concat(v).filter((q) => q != null); if (v == null || all.length < 2) return "";
  const lo = Math.min(...all), hi = Math.max(...all), P = (q) => (hi === lo ? 50 : 4 + ((q - lo) / (hi - lo)) * 92), m = mean(others), rank = (betterUp ? others.filter((q) => q > v) : others.filter((q) => q < v)).length + 1;
  return `<div class="strip"><div class="row sp"><span>${label}</span><span><b>${fmt(v)}</b> <span class="ks">avg ${fmt(m)} · ${ord(rank)} of ${others.length + 1}</span></span></div>
    <div class="st-track">${others.map((q) => `<i style="left:${P(q)}%"></i>`).join("")}<em style="left:${P(m)}%"><span>avg</span></em><b style="left:${P(v)}%"><span>you</span></b></div><div class="row sp ks"><span>${fmt(lo)}</span><span>${fmt(hi)}</span></div></div>`;
}
function routeSvg(poly, color) {
  if (!poly || poly.length < 5) return "";
  const lat0 = mean(poly.map((p) => p[0])), k = Math.cos((lat0 * Math.PI) / 180), xs = poly.map((p) => p[1] * k), ys = poly.map((p) => -p[0]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), W = 400, H = 260, s = Math.min((W - 30) / (x1 - x0 || 1e-6), (H - 30) / (y1 - y0 || 1e-6));
  const P = (i) => [15 + (xs[i] - x0) * s + (W - 30 - (x1 - x0) * s) / 2, 15 + (ys[i] - y0) * s + (H - 30 - (y1 - y0) * s) / 2];
  const d = poly.map((_, i) => (i ? "L" : "M") + P(i).map((q) => q.toFixed(1)).join(",")).join("");
  const kmPx = s / 111.32, bar = kmPx * (kmPx > 300 ? 0.25 : kmPx > 120 ? 0.5 : 1), barKm = kmPx > 300 ? 0.25 : kmPx > 120 ? 0.5 : 1, [sx, sy] = P(0), [ex, ey] = P(poly.length - 1);
  return `<svg class="route" viewBox="0 0 ${W} ${H}" width="100%"><rect width="${W}" height="${H}" rx="8" fill="#0b0e12"/>${Array.from({ length: 9 }, (_, i) => `<line x1="${(i * W) / 8}" x2="${(i * W) / 8}" y1="0" y2="${H}" stroke="#ffffff08"/>`).join("")}${Array.from({ length: 6 }, (_, i) => `<line y1="${(i * H) / 5}" y2="${(i * H) / 5}" x1="0" x2="${W}" stroke="#ffffff08"/>`).join("")}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="7" stroke-opacity=".18" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${sx}" cy="${sy}" r="6" fill="${COL.green}" stroke="#0b0e12" stroke-width="2"/><circle cx="${ex}" cy="${ey}" r="6" fill="${COL.red}" stroke="#0b0e12" stroke-width="2"/>
    <line x1="${W - 16 - bar}" x2="${W - 16}" y1="${H - 14}" y2="${H - 14}" stroke="${COL.ink}" stroke-width="2"/><text x="${W - 16 - bar / 2}" y="${H - 20}" text-anchor="middle" class="ax" style="fill:${COL.ink}">${barKm} km</text><text x="12" y="${H - 10}" class="ax">N ↑</text></svg>`;
}
// Real map (round 5): MapLibre from cdnjs with OpenFreeMap's dark style (free, no key, OpenStreetMap data), loaded only when
// a session has GPS. Falls back to the plain SVG track if the library or tiles can't load (offline, or no WebGL).
const MLB = "https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/";
let mlP = null;
const loadMapLib = () => mlP || (mlP = new Promise((ok, no) => {
  if (window.maplibregl) return ok(window.maplibregl);
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = MLB + "maplibre-gl.min.css"; css.crossOrigin = "anonymous"; css.integrity = "sha384-K282sW/zFjTkrjR/+yr1H+gCukuy4OEYrkXRybV88g7pk+kZZYpNV6SAV59NcgFg"; document.head.appendChild(css);
  const js = document.createElement("script"); js.src = MLB + "maplibre-gl.min.js"; js.crossOrigin = "anonymous"; js.integrity = "sha384-KKgyz2mG25bKJ1O2PyqTJPlAF8Kw2BpDmsLTNBXslICOBvhTAyF5F0XhLWF2ZovY";
  js.onload = () => ok(window.maplibregl); js.onerror = () => { mlP = null; no(new Error("maplibre")); }; document.head.appendChild(js);
}));
async function routeMap(host, poly, color) {
  const fallback = (why) => { host.innerHTML = routeSvg(poly, color) + `<p class="ks">The map couldn't load (${why}), so this is the GPS track on its own. Green = start, red = finish.</p>`; };
  let ml; try { ml = await Promise.race([loadMapLib(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 10000))]); } catch { return fallback("offline?"); }
  if (!host.isConnected) return;
  if (ml.supported && !ml.supported()) return fallback("no WebGL");
  host.innerHTML = `<div class="map"></div><p class="ks">Green = start, red = finish. ${matchMedia("(pointer: coarse)").matches ? "Two fingers to move and zoom." : "Drag to move, + / − to zoom."}</p>`;
  const ll = poly.map(([la, lo]) => [lo, la]), bb = ll.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
  const map = new ml.Map({ container: host.querySelector(".map"), style: "https://tiles.openfreemap.org/styles/dark", bounds: [[bb[0], bb[1]], [bb[2], bb[3]]], fitBoundsOptions: { padding: { top: 28, left: 28, right: 48, bottom: 52 } }, attributionControl: { compact: true }, cooperativeGestures: matchMedia("(pointer: coarse)").matches, dragRotate: false, pitchWithRotate: false });
  map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
  map.on("error", () => {});
  map.on("load", () => {
    map.addSource("route", { type: "geojson", data: { type: "Feature", geometry: { type: "LineString", coordinates: ll } } });
    map.addLayer({ id: "route-glow", type: "line", source: "route", paint: { "line-color": color, "line-width": 9, "line-opacity": 0.25 }, layout: { "line-join": "round", "line-cap": "round" } });
    map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 3.5 }, layout: { "line-join": "round", "line-cap": "round" } });
    map.addSource("ends", { type: "geojson", data: { type: "FeatureCollection", features: [[ll[0], COL.green], [ll[ll.length - 1], COL.red]].map(([c, k]) => ({ type: "Feature", properties: { k }, geometry: { type: "Point", coordinates: c } })) } });
    map.addLayer({ id: "ends", type: "circle", source: "ends", paint: { "circle-radius": 7, "circle-color": ["get", "k"], "circle-stroke-color": "#0b0e12", "circle-stroke-width": 2 } });
  });
}
const normCurve = (S, n = 50) => { if (!S || !S.t || S.t.length < 10) return null; const T = S.t[S.t.length - 1] || 1; return Array.from({ length: n + 1 }, (_, k) => { const t0 = (k / n) * T, w = T / n; const v = S.t.map((t, i) => (Math.abs(t - t0) <= w ? S.hr[i] : null)).filter((q) => q != null); return v.length ? mean(v) : null; }); };
async function Activity(id) {
  const a = M.acts.find((q) => q.id === id); if (!a) { NotFound("That session isn't in Ember's history."); return; }
  const same = M.acts.filter((q) => q.cat === a.cat && q.id !== a.id), prev = M.acts.filter((q) => q.cat === a.cat && q.n < a.n).slice(-cmpN), rest = M.byDate[a.date]?.rhrBase || M.Z.rest;
  const pace = (q) => (q.speed ? 1000 / q.speed / 60 : null), eff = (q) => (q.speed && q.avgHR ? (q.speed * 60) / (q.avgHR - rest) : null);
  const pm = mean(prev.map((q) => q.dur)), ph = mean(prev.map((q) => q.avgHR)), pl = mean(prev.map((q) => q.load / q.dur));
  let effort = "First session of this type: nothing to compare yet.";
  if (prev.length) {
    if (a.dist && a.speed && a.avgHR) { const e = eff(a), pe = mean(prev.map(eff)); effort = pe ? `You covered ${f0(Math.abs((e / pe - 1) * 100))}% ${e >= pe ? "more" : "less"} ground per heartbeat above resting than your average ${CATS[a.cat].toLowerCase()} (${f1(e)} vs ${f1(pe)} m/min per bpm). ${e >= pe ? "More efficient than usual: fitter, fresher or flatter." : "Less efficient than usual: tired, hot, hillier or just a harder day."}` : effort; }
    else { const lpm = a.load / a.dur; effort = `${a.dur > pm * 1.1 ? "Longer" : a.dur < pm * 0.9 ? "Shorter" : "About as long"} than your usual ${CATS[a.cat].toLowerCase()} (${f0(a.dur)} vs ${f0(pm)} min). Load per minute ${f1(lpm)} against your usual ${f1(pl)}: ${lpm > pl * 1.1 ? "a harder session than usual" : lpm < pl * 0.9 ? "an easier session than usual" : "a typical intensity"}${a.avgHR && ph ? `, average HR ${f0(a.avgHR)} vs ${f0(ph)}` : ""}.`; }
  }
  const zt = a.zones.reduce((s, q) => s + q, 0) || 1, typZ = [0, 1, 2, 3, 4].map((k) => mean(prev.map((q) => q.zones[k] / (q.zones.reduce((s, z) => s + z, 0) || 1)))), zc = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const fig = (v, l, c) => `<div class="fig"><span class="kv" style="color:${c || COL.ink}">${v}</span><span class="kl">${l}</span></div>`;
  const strips = [strip("Duration", (v) => f0(v) + " min", a.dur, prev.map((q) => q.dur)), a.dist ? strip("Distance", (v) => f2(v) + " km", a.dist, prev.map((q) => q.dist)) : "", a.speed ? strip("Pace (min/km)", paceFmt, pace(a), prev.map(pace), false) : "",
    strip("Avg HR", (v) => f0(v) + " bpm", a.avgHR, prev.map((q) => q.avgHR)), strip("Max HR", (v) => f0(v) + " bpm", a.maxHR, prev.map((q) => q.maxHR)), strip("Load", f0, a.load, prev.map((q) => q.load)), strip("Zone 4–5", (v) => f1(v) + " min", a.z45, prev.map((q) => q.z45))].join("");
  view.innerHTML = back(`<span class="row" style="gap:6px">${sportCats().includes(a.cat) ? `<a class="btn ghost sm" data-go="sport/${a.cat}">All ${CATS[a.cat].toLowerCase()} ›</a>` : ""}<a class="btn ghost sm" data-go="day/${a.date}">Day ›</a></span>`) + `
  <h1 class="ptitle"><span class="cat" style="--c:${CAT_COL[a.cat]}">${CAT_AB[a.cat]}</span> ${esc(a.name || CATS[a.cat])}</h1><div class="ks" style="margin:-6px 0 12px">${dlong(a.date)} · ${clock(a.start)} · ${Math.round(a.dur)} min${a.teLabel ? " · " + qual(a.teLabel) : ""}</div>${(() => { const ps = recordBook().byAct[a.id]; return ps ? `<div class="rpills">${ps.map((t) => `<a class="rpill tap" data-go="records/${a.cat}"><span aria-hidden="true">★</span> ${esc(t)}</a>`).join("")}</div>` : ""; })()}
  <div class="cols"><section class="panel"><div class="figs">${fig(a.wStrain != null ? f1(a.wStrain) : "–", "strain", DOM.strain)}${fig(a.added != null ? "+" + f1(a.added) : "–", "added to day", DOM.strain)}${fig(f0(a.load), "load", COL.green)}${fig(f0(a.avgHR), "avg bpm", DOM.hr)}${a.dist ? fig(f2(a.dist), "km") : a.aeTE != null ? fig(a.aeTE.toFixed(1), "aerobic TE") : ""}${a.bbImpact != null ? fig((a.bbImpact > 0 ? "+" : "") + a.bbImpact, "Body Battery", a.bbImpact < 0 ? COL.amber : COL.green) : ""}</div>
    <div class="ex-h">Strain and load ${info("Workout strain and load", `<p><b>Strain</b> (0–21) is this session's own heart-rate recording plus, when you've logged sets, a muscle part: the same scale as your day strain. <b>Added to day</b> is how much higher the day is with this session than without it; on a busy day the same session adds less, because the scale is a log.</p><p><b>Load</b> is heart rate plus your rating: TRIMP from the recording, and for strength the higher of that and your rating × minutes × ${STRENGTH_K}. It feeds weekly load and the load ratio.</p><p>Lifting sets barely raise heart rate, so for strength the muscle part does most of the work: your logged sets as hard sets, × ${HS_UNITS} units each (a heuristic). See the Sets panel for each exercise's share.</p>${a.fromRec ? "" : "<p>This session has no recording yet, so strain is estimated from Garmin's time in each zone.</p>"}<p><a class="link" data-go="formulas">STRAIN-3 · LOAD-2</a></p>`)}</div>
    <p class="ks">${a.mT > 0 ? `Strain = heart rate ${f1(a.wStrainHr)} + muscle part from your sets → <b>${f1(a.wStrain)}</b> (${f0(a.hT)} + ${f0(a.mT)} units).` : isLift(a) ? "Strain = heart rate only until you log sets." : "Strain = heart rate only."}${a.fromRec ? "" : " Heart rate estimated from zones until the recording syncs."} Load = heart rate plus your rating.</p>
    <div class="ex-h">Effort vs similar sessions</div><p>${effort}</p>
    <div class="ks">${a.hrWeak ? (a.rpe == null ? "Wrist HR under-reads this kind of session. Rate it to correct the load:" : `You rated it ${a.rpe}; load uses the higher of TRIMP and RPE × min × ${STRENGTH_K}.`) : "How hard did it feel? (optional)"}</div>
    <div class="rpe" data-rpe="${a.id}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button data-v="${v}" class="${a.rpe === v ? "on" : ""}">${v}</button>`).join("")}</div></section>
  <section class="panel wide">${sec("Heart rate through the session")}<div class="row wrap" style="gap:8px;margin-bottom:8px"><span class="ks">Compare with</span><select id="cmpSel"><option value="avg" ${cmpWith === "avg" ? "selected" : ""}>average of last ${cmpN}</option><option value="none" ${cmpWith === "none" ? "selected" : ""}>nothing</option>${same.slice(-30).reverse().map((q) => `<option value="${q.id}" ${cmpWith === q.id ? "selected" : ""}>${short(q.date)} · ${Math.round(q.dur)} min</option>`).join("")}</select></div><div data-hrc><div class="ks">Loading heart rate…</div></div></section>
  ${SetsPanel(a)}
  <section class="panel wide" data-map hidden>${sec("Map")}<div data-mapin></div></section>
  <section class="panel wide">${sec(`Against your last ${prev.length || cmpN}`, info("Reading the comparison", `<p>Grey ticks: your previous ${CATS[a.cat].toLowerCase()} sessions. White line: their average. Ring: this session. Rank 1st = highest${a.speed ? " (fastest for pace)" : ""}.</p>`) + `<div class="seg" id="cmp">${[5, 10].map((k) => `<button data-n="${k}" class="${cmpN === k ? "on" : ""}">${k}</button>`).join("")}</div>`)}${strips || '<div class="ks">No earlier sessions of this type yet.</div>'}</section>
  <section class="panel">${sec("Time in zones", more("tick = your typical"))}${a.zones.map((z, k) => `<div class="zrow"><span>Z${k + 1}</span><div class="bar"><i style="width:${(z / zt) * 100}%;background:${zc[k]}"></i>${typZ[k] != null ? `<b style="left:${typZ[k] * 100}%"></b>` : ""}</div><span class="num">${f1(z / 60)}′ ${f0((z / zt) * 100)}%</span></div>`).join("")}</section>
  </div>${Footer()}`;
  bindRpe();
  $("#cmp").onclick = (e) => { const b = e.target.closest("button"); if (b) { cmpN = +b.dataset.n; render(); } };
  $("#cmpSel").onchange = (e) => { cmpWith = e.target.value; render(); };
  const S = await actStream(a); if (location.hash.slice(1) !== "act/" + id) return;
  const host = view.querySelector("[data-hrc]"), w = host.parentElement.clientWidth - 32;
  if (S.poly && S.poly.length >= 5) { view.querySelector("[data-map]").hidden = false; routeMap(view.querySelector("[data-mapin]"), S.poly, CAT_COL[a.cat]); }
  if (!S.t || S.t.length < 10) { host.innerHTML = `<div class="ks">No heart-rate stream for this session.</div>`; return; }
  const T = S.t[S.t.length - 1], mins = S.t.map((t) => t / 60), series = [{ v: S.hr, c: DOM.hr, label: "This session", w: 1.8, fmt: (v) => f0(v) + " bpm" }];
  let cmpLabel = "", cmpVals = null;
  if (cmpWith !== "none") {
    const others = cmpWith === "avg" ? prev : same.filter((q) => q.id === cmpWith);
    const curves = (await Promise.all(others.map(actStream))).map((s) => normCurve(s)).filter(Boolean); if (location.hash.slice(1) !== "act/" + id) return;
    if (curves.length) { const avgC = Array.from({ length: 51 }, (_, k) => mean(curves.map((c) => c[k]))); cmpVals = S.t.map((t) => avgC[Math.round((t / T) * 50)]); cmpLabel = cmpWith === "avg" ? `avg of ${curves.length}` : short(others[0].date);
      series.unshift({ v: cmpVals, c: COL.muted, label: cmpLabel, dash: true, w: 1.6, fmt: (v) => f0(v) + " bpm" }); }
  }
  const Zb = M.Z.floors, zcol = [COL.blue, COL.green, COL.amber, COL.orange, COL.red];
  const el = chart({ w, x: mins, xd: [0, T / 60], xticks: timeTicks(0, T / 60).map((q) => q), xfmt: (v) => f0(v) + "′", h: 220, fmt: f0, unit: "bpm", ystep: 20,
    bands: Zb.map((f, k) => ({ lo: f, hi: Zb[k + 1] ?? M.Z.max, c: zcol[k], op: 0.07, label: "Z" + (k + 1) })), series, avg: a.avgHR, avgFmt: (v) => f0(v) + " bpm",
    caption: `Minutes into the session. Faint bands are your HR zones. ${a.top && a.top.share > 0 ? `The work: ${f0(a.top.from / 60)}–${f0(Math.max(a.top.from / 60 + 1, a.top.to / 60))} min gave ${f0(a.top.share * 100)}% of this session's strain. ` : ""}${cmpLabel ? `Dashed: ${cmpLabel}, stretched to the same length so the shapes line up.` : ""}` });
  host.replaceWith(el);
}

// ---------- LIFTING LOGS (round 15, v8.2): log sets afterwards, routines, exercise list, training maxes ----------
// Data lives in D1 `input` rows (kinds sets / routine / exercise / tm) via saveInput; sample mode keeps it in memory only.
const LI = () => liftInputs(SRC.inputs);
// v17.1 (v4.0 gap, Steven's v5.0 item 10): a lift logged without a watch session. Its sets log (input kind "sets", key
// "m-<base36 time>") carries manual: { date, start (min after midnight), dur }. It counts on the muscle map, recovery and
// maxes like any logged session, but never in strain: strain is heart rate, and model.js only adds sets to a Garmin session.
const isManual = (id) => /^m-[a-z0-9]+$/.test(String(id || ""));
const manualOf = (id) => (isManual(id) ? drafts[id]?.manual || SRC?.inputs?.sets?.[id]?.manual || null : null);
const manualAct = (id) => { const m = manualOf(id); return m ? { id, manual: true, cat: "strength", name: "Lift (no watch)", date: m.date, start: m.start, dur: m.dur, acts: [] } : null; };
const actDateOf = (id) => M.acts.find((q) => q.id === id)?.date || manualOf(id)?.date || null;
// v17.2 (Steven 22 Nov 11:01, "they should"): manual lifts show on their day (at the date and start he entered) and in Records
const manualActs = () => Object.keys(LI().sets || {}).filter(isManual).map(manualAct).filter(Boolean);
const actHref = (a) => (a.manual ? "log/" : "act/") + a.id;
const manRow = (a) => { const x = sessionLift(LI().sets[a.id], exList(LI())); return `<a class="act tap" data-go="log/${a.id}"><span class="cat" style="--c:${CAT_COL.strength}">${CAT_AB.strength}</span><div class="grow"><div class="an">Lift (no watch)</div><div class="ks">${dlabel(a.date)}${a.start != null ? " · " + clock(a.start) : ""} · ${Math.round(a.dur || 0)} min · ${x ? `${x.rounds ?? x.sets} sets` : "no sets"}</div></div><div class="num r"><b>–</b><div class="ks">no strain</div></div></a>`; };
const sesRow = (a) => (a.manual ? manRow(a) : actRow(a));
const daySessions = (d) => [...d.acts, ...manualActs().filter((a) => a.date === d.date)].sort((x, y) => (x.start ?? 0) - (y.start ?? 0));
const isLift = (a) => a.cat === "strength" || a.hrWeak;
const kgStep = (t) => (t === "barbell" ? 2.5 : t === "bodyweight" ? 1 : 2);
const exName = (EX, id) => esc(EX[id]?.name || id);
const lines = (sets) => { const out = []; for (const s of sets || []) { const l = out[out.length - 1]; if (l && l.kg === +s.kg && l.reps === +s.reps) l.n++; else out.push({ n: 1, kg: +s.kg, reps: +s.reps }); } return out; };
const unlines = (ls) => ls.flatMap((l) => Array.from({ length: Math.max(0, l.n) }, () => ({ kg: l.kg, reps: l.reps })));
const setTxt = (it, EX) => lines(it.sets).map((l) => `${l.n}×${l.reps}${l.kg ? ` @ ${it.bells > 1 ? it.bells + "×" : ""}${f1(l.kg).replace(/\.0$/, "")} kg` : ""}`).join(", ");
// v16.6: under each exercise on the session page: what it counted, short sets pooled, and "no effort tap" when missing.
const itemNote = (i, nx) => { if (!i) return ""; const last = i.cx == null || nx?.cx !== i.cx, bits = [];
  if (last) bits.push(`counts ${f1(i.counted)} set${Math.abs(i.counted - 1) < 0.05 ? "" : "s"}${i.cx != null ? ` (${i.n} rounds)` : ""}${i.short ? ", short sets pooled by reps" : ""}`);
  if (i.noTap) bits.push("no effort tap, so full credit");
  return bits.length ? `<div class="ks">${bits.join(" · ")}</div>` : ""; };
const effTxt = (it) => { const e = effOf(it); return e == null ? "" : ` · effort ${effLabel(e)}`; };
const liftSummary = (S, LS = null) => !S ? "" : `<div class="figs">${[[f0(S.vol), "kg moved"], [f1(S.hard), "sets counted"], [S.sets, "sets done"], ...(LS ? [["+" + f0(LS.units), "strain units"]] : [])].map(([v, l]) => `<div class="fig"><span class="kv">${v}</span><span class="kl">${l}</span></div>`).join("")}</div>
  <a class="ex-h tap" data-go="muscles">Sets per muscle, this session ${more("›")}</a>${Object.entries(S.byM).sort((a, b) => b[1] - a[1]).map(([m, v]) => `<a class="zrow tap" data-go="muscle/${m}"><span style="width:104px">${muscleOf(m)?.name || cap(m)}</span><div class="bar"><i style="width:${Math.min(100, (v / SESSION_CAP) * 100)}%;background:${COL.green}"></i></div><span class="num">${f1(v)}</span></a>`).join("") || '<div class="ks">No sets with reps yet.</div>'}
  <p class="ks">Main muscles count 1 per set, supporting ½, credited by your effort tap (no tap = full credit); sets of ${SHORT_REPS} reps or fewer are pooled, every ${POOL_REPS} reps = 1 set (an estimate); a complex counts once per muscle per round; at most ${SESSION_CAP} per muscle per session${S.capped?.length ? ` (capped here: ${S.capped.map((m) => muscleOf(m)?.name || m).join(", ")})` : ""}.${S.noTap?.length ? ` No effort tap on: ${S.noTap.map((x) => exName(exList(LI()), x)).join(", ")}.` : ""}</p>
  ${LS ? `<div class="ex-h">What counted in strain ${info("How your sets count in strain", liftStrainInfo())}</div><div class="tbl">${LS.items.map((i) => `<div class="kvrow"><span>${exName(exList(LI()), i.ex)}<div class="ks">${i.n} sets × ${f2(i.eff)} (effort ${effLabel(i.e)})${i.hs < i.n * i.eff - 1e-9 ? ` capped at ${SESSION_CAP}` : ""}${i.size < 1 ? " × 0.5 isolation" : ""}${i.disc < 1 ? ` × ${f1(i.disc)} ballistic` : ""}${i.nov > 1.001 ? ` × ${f2(i.nov)} above your normal` : ""}</div></span><span class="num nw"><b>${f1(i.shs * i.nov)}</b><div class="ks">${f0(i.units)} units</div></span></div>`).join("")}</div>
  <p class="ks">Each counted set is ${HS_UNITS} strain units (heuristic). ${Object.values(LS.nov).some((v) => v > 1.001) ? "" : "No novelty boost: it needs 3 earlier logged sessions per muscle. "}</p>` : ""}`;
const liftStrainInfo = () => `<p>For strain, each exercise counts the <b>sets you did × an effort share</b>: effort 9–10 = 1.0, 7–8 = 0.75, 5–6 = 0.4, 4 or less = 0.15 (no tap counts as ${DEFAULT_EFF}), at most ${SESSION_CAP} per exercise. Since v15.0 <b>kettlebells count the same way</b>: the old "kg moved against a reference set" undercounted autoregulated density work (your 17 Nov session counted as 7.2).</p><p>Isolation moves count half; <b>swings, cleans, snatches and clean & press lose ${f0(KB_HR_SHARE * 100)}%</b>, the share heart rate already counts; a session above your 6-month normal for a muscle counts up to ${NOVELTY_CAP}×.</p><p>Each counted set = <b>${HS_UNITS} units</b>, the same units as the heart-rate part, so both go through one 0–21 scale.</p><p><b>Heuristics</b>: the ${HS_UNITS} units, the ${f0(KB_HR_SHARE * 100)}% kettlebell discount and the caps are judgement calls, not published values. The muscle map is separate and doesn't feed strain.</p><p><a class="link" data-go="formulas">STRAIN-4</a></p>`;
const liftInfo = () => info("How your sets count", `<p><b>kg moved</b> = weight × reps (× bells for kettlebells), added load only for bodyweight moves.</p><p><b>Sets counted</b>: the sets you did, credited by your muscle-effort tap (8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, 4 or less = 0.5; no tap = full credit). A set of 6+ reps is one set. <b>Sets of ${SHORT_REPS} reps or fewer are pooled by reps: every ${POOL_REPS} reps = 1 set</b> (a single = ⅙, a set of 4 = ⅔). That's a heuristic, an estimate: set counting is backed for about 6–20+ reps, and heavy low-rep sets need more of them for the same growth. Each main muscle of the exercise gets them, each supporting muscle half, at most ${SESSION_CAP} per muscle per session. Kettlebell timed blocks count the same way.</p><p>They feed the <a class="link" data-go="muscles">muscle map</a> and, separately, the muscle part of strain (STRAIN-4).</p>`);
const MXnow = (L, EX) => maxes(L, actDateOf, M.today.date);
function SetsPanel(a) {
  if (!isLift(a)) return "";
  const L = LI(), EX = exList(L), log = L.sets[a.id], S = sessionLift(log, EX, MXnow(L, EX));
  return `<section class="panel wide">${sec("Sets", liftInfo() + (log ? `<a class="btn ghost sm" data-go="log/${a.id}">Edit sets ›</a>` : ""))}
  ${log ? `${log.routine && L.routine[log.routine] ? `<div class="ks">${esc(L.routine[log.routine].name)}</div>` : ""}${log.items.map((it, k) => `<div class="kvrow"><span>${exName(EX, it.ex)}${S?.items[k]?.cx != null ? ` <span class="ks">· complex</span>` : ""}${itemNote(S?.items[k], S?.items[k + 1])}</span><span class="num">${it.block ? `${it.block.min} min block: ` : ""}${setTxt(it, EX)}${effTxt(it)}</span></div>`).join("")}${liftSummary(S, a.lift)}`
  : `<p class="ks">Garmin records the session but not the exercises. Add what you did to see kg moved and the sets each muscle got.</p><a class="btn" data-go="log/${a.id}">Log sets</a>`}</section>`;
}
const drafts = {};
const TYPE_LABEL = { barbell: "Barbell", dumbbell: "Dumbbell", kb: "Kettlebell", bodyweight: "Bodyweight", cable: "Cable", machine: "Machine" };
const cap = (s) => String(s || "").replace(/^./, (c) => c.toUpperCase());
const exOptions = (EX, sel = "") => TYPES.map((t) => `<optgroup label="${TYPE_LABEL[t]}">${Object.entries(EX).filter(([, e]) => e.type === t).map(([k, e]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(e.name)}</option>`).join("")}</optgroup>`).join("");
// v15.0: muscles shown as "main · supporting ½"; kettlebell timed block = minutes + sets done + reps per set + weight.
const musTxt = (e) => { const mm = exMuscles(e), nm = (k) => muscleOf(k)?.name || k; return [mm.main.map(nm).join(", "), mm.sup.length ? `${mm.sup.map(nm).join(", ")} ½` : ""].filter(Boolean).join(" · ") || "no muscles set"; };
const blockOf = (it) => { const s0 = it.sets[0] || { kg: 24, reps: 5 }; return { min: +it.block?.min || 20, n: it.sets.length, reps: +s0.reps || 0, kg: +s0.kg || 0 }; };
const setBlock = (it, B) => { it.block = { min: B.min }; it.sets = Array.from({ length: Math.max(0, Math.round(B.n)) }, () => ({ kg: B.kg, reps: B.reps })); };
const blockForm = (it) => { const B = blockOf(it), f = (k, v, u, mode = "decimal") => `<label class="f lg-bf"><span>${u}</span><input inputmode="${mode}" data-b="${k}" value="${v}"></label>`;
  return `<div class="lg-block">${f("min", B.min, "Minutes", "numeric")}${f("n", B.n, "Sets done", "numeric")}${f("reps", B.reps, "Reps per set", "numeric")}${f("kg", B.kg, (it.bells || 1) > 1 ? "kg each bell" : "kg")}</div><p class="ks">A density block (e.g. 20 minutes of clean & press, as many sets as feel right): every set you did counts, rated once by how your muscles felt in the last 5 minutes.</p>`; };
// Log sets (v8.3 redesign): one card per exercise with a set table (set · kg · reps), muscle effort (v15.0), add/remove set.
// −/+ update the field and the totals in place (no page redraw, so nothing jumps); structure changes redraw and keep scroll.
function LogSets(id) {
  if (id === "new") { // a lift without a watch session: a fresh id, today, ending about now
    const nid = "m-" + Date.now().toString(36), nm = Math.max(0, Math.floor((nowMin() - 45) / 5) * 5);
    drafts[nid] = { routine: null, items: [], manual: { date: M.today.date, start: nm, dur: 45 } }; go("log/" + nid, { replace: true }); return; }
  const a = M.acts.find((q) => q.id === id) || manualAct(id); if (!a) { NotFound("That session isn't in Ember's history."); return; }
  const man = !!a.manual;
  const L = LI(), EX = exList(L), routines = Object.entries(L.routine).filter(([, r]) => !r.archived);
  const last = lastLog(L, actDateOf, a.date + "T", null);
  let D = drafts[id];
  if (D && man && !D.items.length && !D.prefilled && last) { D.prefilled = true; Object.assign(D, last.log.routine && L.routine[last.log.routine] ? prefill(L, actDateOf, a.date + "T", last.log.routine) : { routine: null, from: last.d, items: last.log.items.map((it) => ({ ...it, rir: undefined, eff: null, sets: it.sets.map((s) => ({ ...s })) })) }); }
  if (!D) D = drafts[id] = L.sets[id] ? { ...JSON.parse(JSON.stringify(L.sets[id])), from: "saved" } : last ? (last.log.routine && L.routine[last.log.routine] ? prefill(L, actDateOf, a.date + "T", last.log.routine) : { routine: null, from: last.d, items: last.log.items.map((it) => ({ ...it, rir: undefined, eff: null, sets: it.sets.map((s) => ({ ...s })) })) }) : { routine: null, items: [] };
  const redraw = () => { const y = scrollY; render(); scrollTo(0, y); };
  const inCx = (i) => { const it = D.items[i]; return it.cx === true || (it.cx == null && autoComplex(D.items[i - 1], it, EX)); };
  const startLbl = D.from === "saved" ? "What you saved" : D.from ? `Same as last time (${short(D.from)})` : D.routine ? "Routine defaults" : "Blank";
  const rName = D.routine && L.routine[D.routine] ? L.routine[D.routine].name : null;
  const card = (it, i) => { const e = EX[it.ex] || { name: it.ex, type: "dumbbell", muscles: [] }, kb = e.type === "kb", st = kgStep(e.type);
    return `<section class="panel lg-card" data-i="${i}">
    <div class="lg-head"><div><h3>${esc(e.name)}</h3><div class="ks">${TYPE_LABEL[e.type] || cap(e.type)} · ${musTxt(e)}</div></div><button class="btn ghost sm" data-act="rm" aria-label="Remove ${esc(e.name)}">Remove</button></div>
    ${kb ? `<div class="lg-bells"><span>Bells</span><div class="seg big">${[1, 2].map((b) => `<button data-act="bells" data-v="${b}" class="${(it.bells || 1) === b ? "on" : ""}">${b === 1 ? "Single" : "Double"}</button>`).join("")}</div></div>` : ""}
    ${i > 0 ? `<label class="lg-cx"><input type="checkbox" data-act="cx" ${inCx(i) ? "checked" : ""}> Done as one complex with ${esc(EX[D.items[i - 1].ex]?.name || "the exercise above")} (each round counts once per muscle)</label>` : ""}
    ${kb ? `<div class="lg-bells"><span>How you did it</span><div class="seg big">${[["sets", "Straight sets"], ["block", "Timed block"]].map(([k, t]) => `<button data-act="mode" data-v="${k}" class="${(it.block ? "block" : "sets") === k ? "on" : ""}">${t}</button>`).join("")}</div></div>` : ""}
    ${it.block ? blockForm(it) : `    <div class="lg-table"><div class="lg-th"><span>Set</span><span>${kb && (it.bells || 1) > 1 ? "kg each" : "kg"}</span><span>Reps</span><span></span></div>
    ${it.sets.map((s, j) => `<div class="lg-tr" data-j="${j}"><span class="lg-n">${j + 1}</span>
      <span class="stp"><button data-act="dec" data-f="kg" data-s="${st}" aria-label="Less weight">−</button><input inputmode="decimal" data-f="kg" value="${+s.kg}" aria-label="Set ${j + 1} kg"><button data-act="inc" data-f="kg" data-s="${st}" aria-label="More weight">+</button></span>
      <span class="stp"><button data-act="dec" data-f="reps" data-s="1" aria-label="Fewer reps">−</button><input inputmode="numeric" data-f="reps" value="${+s.reps}" aria-label="Set ${j + 1} reps"><button data-act="inc" data-f="reps" data-s="1" aria-label="More reps">+</button></span>
      <button class="lg-x" data-act="rmset" aria-label="Remove set ${j + 1}">×</button></div>`).join("") || '<div class="ks">No sets. Add one below.</div>'}</div>
    <button class="btn ghost lg-addset" data-act="addset">+ Add set</button>`}
    <div class="lg-rir"><span>Muscle effort ${it.block ? "in the last 5 minutes of the block" : "on the last set"}</span><div class="ks">How hard did the working muscles get, ignoring breathing and heart rate?</div><div class="seg big eff">${EFFORT.map((r) => `<button data-act="eff" data-v="${r.v}" class="${effOf(it) === r.v ? "on" : ""}" aria-label="Effort ${r.label}: ${r.txt}">${r.label}</button>`).join("")}</div><div class="ks efft">${effOf(it) != null ? `${effLabel(effOf(it))}: ${EFFORT.find((q) => q.v === effOf(it))?.txt || ""}` : `No tap: full credit on the muscle map.`}</div></div></section>`; };
  view.innerHTML = back() + `<h1 class="ptitle">Log sets ${info("Logging sets", `<p>Pick where to start: what you did last time, one of your routines, or blank. Then change only what was different.</p><p><b>Muscle effort</b> (1–10, replaces reps left): how hard the working muscles got on the last set, ignoring breathing and heart rate. 10 = couldn't do another rep, 9 = 1 left, 8 = 2 left, 7 = 3 left, 5–6 = working but could keep going, 3–4 = light, 1–2 = barely any effort. It sets how much the sets count on the muscle map (8–10 = 1.0, 7 = 0.9, 5–6 = 0.7, 4 or less = 0.5) and sharpens your estimated max. Older logs with reps left were converted (0–1 → 9, 2–3 → 8, 4–5 → 6, 6+ → 4).</p><p><b>Kettlebells</b>: choose Single or Double; weights are per bell, and totals count both. For density work pick <b>Timed block</b>: minutes, sets done, reps per set and weight, then rate the last 5 minutes.</p><p><b>Save sets</b> stores this session. <b>Save as routine</b> keeps the exercise list and today's sets as defaults for next time.</p>`)}</h1>
  ${man ? `<section class="panel"><div class="sec"><span>Lift without a watch session</span></div><div class="ks">Counts on the muscle map, recovery and your maxes. It doesn't add to strain: strain comes from the heart rate your watch records.</div>
    <label class="f"><span>Date</span><input type="date" id="lg-md" value="${a.date}" min="${M.days[0].date}" max="${M.today.date}"></label><label class="f"><span>Started</span><input type="time" id="lg-mt" value="${clock(a.start)}" step="300"></label><label class="f"><span>Minutes</span><input inputmode="numeric" id="lg-mm" value="${Math.round(a.dur)}" aria-label="Minutes"></label></section>`
    : `<div class="ks" style="margin:-6px 0 14px">${esc(a.name || CATS[a.cat])} · ${dlong(a.date)} · ${clock(a.start)} · ${Math.round(a.dur)} min</div>`}
  <section class="panel"><label class="f"><span>Start from</span><select id="lg-from"><option value="">${startLbl}</option>${routines.map(([k, r]) => `<option value="r:${k}">Routine: ${esc(r.name)}</option>`).join("")}<option value="blank">Blank</option></select></label>
  ${rName ? `<div class="ks">Routine <b>${esc(rName)}</b>${D.from && D.from !== "saved" ? `, pre-filled from ${short(D.from)}` : ""}</div>` : ""}</section>
  ${D.items.map(card).join("") || `<section class="panel"><p class="ks">No exercises yet. Pick a routine above, or add exercises below.</p></section>`}
  <section class="panel"><label class="f"><span>Add exercise</span><select id="lg-add"><option value="">Choose…</option>${exOptions(EX)}</select></label><div class="ks">Missing one? <a class="link" data-go="exercises">Add it to the exercise list</a>.</div></section>
  <section class="panel" id="lg-sum"></section>
  <section class="panel lg-routine"><h3>Routine</h3>
  ${rName ? `<p class="ks">This session uses <b>${esc(rName)}</b>. Update it to make today's exercises and weights its new defaults.</p><button class="btn ghost wide" id="lg-rupd">Update “${esc(rName)}”</button><div class="ks" style="margin:12px 0 4px">Or save as a new routine</div>` : `<p class="ks">Save today's exercises and weights as a routine, so next time it's one tap to start from.</p>`}
  <div class="lg-rnew"><input id="lg-rname" placeholder="Routine name" aria-label="Routine name"><button class="btn ghost" id="lg-rsave">Save as routine</button></div><div class="ks" id="lg-rmsg"></div></section>
  <button class="btn lg-save" id="lg-save">Save sets</button>
  ${isSample() ? '<p class="ks">Sample mode: saves stay on this screen only.</p>' : ""}${Footer()}`;
  const sum = () => { const S = sessionLift(D, EX); $("#lg-sum").innerHTML = sec("This session", liftInfo()) + (liftSummary(S) || '<div class="ks">Nothing logged yet.</div>'); };
  sum();
  $("#lg-from").onchange = (e) => { const v = e.target.value; if (!v) return; drafts[id] = v === "blank" ? { routine: null, items: [] } : prefill(L, actDateOf, a.date + "T", v.slice(2)); redraw(); };
  $("#lg-add").onchange = (e) => { const ex = e.target.value; if (!ex) return; const p = [...D.items].reverse().find((q) => q.ex === ex) || lastLog(L, actDateOf, a.date + "T", null)?.log.items.find((q) => q.ex === ex); D.items.push({ ex, bells: p?.bells || 1, eff: null, ...(p?.block ? { block: { ...p.block } } : {}), sets: p ? p.sets.map((s) => ({ ...s })) : [{ kg: 0, reps: 8 }, { kg: 0, reps: 8 }, { kg: 0, reps: 8 }] }); redraw(); };
  view.querySelectorAll(".lg-card").forEach((box) => {
    const i = +box.dataset.i, it = D.items[i];
    box.onclick = (e) => { const b = e.target.closest("button[data-act]"); if (!b) return; const act = b.dataset.act, row = b.closest(".lg-tr"), j = row ? +row.dataset.j : -1;
      if (act === "inc" || act === "dec") { const f = b.dataset.f, inp = row.querySelector(`input[data-f="${f}"]`), v = Math.max(0, Math.round(((+it.sets[j][f] || 0) + (act === "inc" ? 1 : -1) * +b.dataset.s) * 100) / 100); it.sets[j][f] = v; inp.value = v; sum(); return; }
      if (act === "eff") { const v = +b.dataset.v; it.eff = effOf(it) === v ? null : v; delete it.rir; b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b && it.eff != null)); const t = box.querySelector(".efft"); if (t) t.textContent = it.eff != null ? `${effLabel(it.eff)}: ${EFFORT.find((q) => q.v === it.eff)?.txt || ""}` : `No tap: full credit on the muscle map.`; sum(); return; }
      if (act === "mode") { if (b.dataset.v === "block" && !it.block) { const l = it.sets[it.sets.length - 1] || { kg: 24, reps: 5 }; it.block = { min: 20 }; it.sets = Array.from({ length: Math.max(1, it.sets.length) }, () => ({ kg: l.kg, reps: l.reps })); } else if (b.dataset.v === "sets" && it.block) delete it.block; redraw(); return; }
      if (act === "rm") D.items.splice(i, 1);
      else if (act === "bells") it.bells = +b.dataset.v;
      else if (act === "addset") { const l = it.sets[it.sets.length - 1] || { kg: 0, reps: 8 }; it.sets.push({ kg: l.kg, reps: l.reps }); }
      else if (act === "rmset") it.sets.splice(j, 1);
      redraw(); };
    box.querySelectorAll("input[data-f]").forEach((inp) => (inp.oninput = () => { const v = parseFloat(inp.value.replace(",", ".")); if (Number.isFinite(v) && v >= 0) { it.sets[+inp.closest(".lg-tr").dataset.j][inp.dataset.f] = v; sum(); } }));
    const cxb = box.querySelector('input[data-act="cx"]'); if (cxb) cxb.onchange = (e) => { e.stopPropagation(); it.cx = cxb.checked; sum(); };
    box.querySelectorAll("input[data-b]").forEach((inp) => (inp.oninput = () => { const v = parseFloat(inp.value.replace(",", ".")); if (!Number.isFinite(v) || v < 0) return; const B = blockOf(it); B[inp.dataset.b] = v; setBlock(it, B); sum(); }));
  });
  const clean = () => D.items.map((it) => ({ ex: it.ex, bells: it.bells || 1, eff: effOf(it), ...(typeof it.cx === "boolean" ? { cx: it.cx } : {}), ...(it.block ? { block: { min: +it.block.min || 0 } } : {}), sets: it.sets.filter((s) => +s.reps > 0).map((s) => ({ kg: +s.kg || 0, reps: +s.reps })) })).filter((it) => it.sets.length);
  const asRoutine = (nm) => ({ name: nm, archived: false, items: clean().map((it) => ({ ex: it.ex, sets: it.sets.length, reps: it.sets[0].reps, kg: it.sets[0].kg, bells: it.bells })) });
  $("#lg-rsave").onclick = () => { const nm = $("#lg-rname").value.trim(); if (!nm) { $("#lg-rmsg").textContent = "Give the routine a name first."; return; } if (!clean().length) { $("#lg-rmsg").textContent = "Add at least one exercise with reps first."; return; } let k = slug(nm); while (L.routine[k]) k += "-2"; saveInput("routine", k, asRoutine(nm)); D.routine = k; redraw(); $("#lg-rmsg").textContent = `Saved routine “${nm}”.`; };
  const up = $("#lg-rupd"); if (up) up.onclick = () => { saveInput("routine", D.routine, { ...asRoutine(rName), name: rName }); $("#lg-rmsg").textContent = `Updated “${rName}”.`; };
  if (man) { const mm = () => (D.manual ||= { ...manualOf(id) });
    $("#lg-md").onchange = (e) => { if (e.target.value) mm().date = e.target.value; };
    $("#lg-mt").onchange = (e) => { if (/^\d\d:\d\d$/.test(e.target.value)) mm().start = +e.target.value.slice(0, 2) * 60 + +e.target.value.slice(3); };
    $("#lg-mm").oninput = (e) => { const v = parseInt(e.target.value, 10); if (v > 0 && v < 600) mm().dur = v; }; }
  $("#lg-save").onclick = () => {
    if (man && !clean().length) { $("#lg-sum").insertAdjacentHTML("afterbegin", `<div class="notice">Add at least one exercise with reps first.</div>`); return; }
    saveInput("sets", id, { routine: D.routine || null, items: clean(), at: new Date().toISOString(), ...(man ? { manual: { ...(D.manual || manualOf(id)) } } : {}) }); delete drafts[id]; done(man ? "strength" : "act/" + id); };
}
function Routines() {
  const L = LI(), EX = exList(L), all = Object.entries(L.routine), act = all.filter(([, r]) => !r.archived), arch = all.filter(([, r]) => r.archived);
  const lastDone = (k) => { const x = lastLog(L, actDateOf, "9999", k); return x ? "last done " + short(x.d) : "not done yet"; };
  const row = ([k, r]) => `<a class="kvrow" data-go="routine/${k}"><span>${esc(r.name)}<div class="ks">${r.items.map((it) => exName(EX, it.ex)).join(" · ")}</div></span><span class="ks">${r.items.length} exercise${r.items.length === 1 ? "" : "s"} · ${lastDone(k)} ›</span></a>`;
  view.innerHTML = back() + `<h1 class="ptitle">Routines ${info("Routines", "<p>A routine is an ordered list of exercises with default sets, reps and weight. When you log a session from a routine, Ember fills in what you did the last time you ran it (or the defaults the first time); you only change what's different.</p><p>Routines are archived, never deleted, so old sessions keep their names.</p>")}</h1>
  <section class="panel">${act.map(row).join("") || '<div class="ks">No routines yet. Make one here, or save one from a logged session.</div>'}
  <div class="row wrap" style="gap:8px;margin-top:12px"><input id="rt-name" placeholder="New routine name"><button class="btn" id="rt-new">Create</button></div></section>
  ${arch.length ? `<section class="panel">${sec("Archived")}${arch.map(row).join("")}</section>` : ""}
  <div class="row wrap" style="gap:8px"><a class="btn ghost" data-go="exercises">Exercise list</a><a class="btn ghost" data-go="maxes">Maxes</a></div>${Footer()}`;
  $("#rt-new").onclick = () => { const nm = $("#rt-name").value.trim(); if (!nm) return; let k = slug(nm); while (L.routine[k]) k += "-2"; saveInput("routine", k, { name: nm, archived: false, items: [] }); go("routine/" + k); };
}
function RoutineEdit(k) {
  const L = LI(), EX = exList(L), r0 = L.routine[k]; if (!r0) { NotFound("That routine isn't in Ember."); return; }
  const R = drafts["r:" + k] ||= JSON.parse(JSON.stringify(r0));
  const exOpts = (sel) => exOptions(EX, sel);
  view.innerHTML = back() + `<h1 class="ptitle">Edit routine</h1><section class="panel"><label class="f"><span>Name</span><input id="re-name" value="${esc(R.name)}"></label></section>
  ${R.items.map((it, i) => `<section class="panel re-it" data-i="${i}"><div class="row wrap" style="gap:8px"><select data-f="ex">${exOpts(it.ex)}</select><button class="btn ghost sm" data-act="up">↑</button><button class="btn ghost sm" data-act="down">↓</button><button class="btn ghost sm" data-act="rm">Remove</button></div>
    <div class="lg-line">${[["sets", it.sets || 3, "Sets"], ["reps", it.reps || 8, "Reps"], ["kg", it.kg ?? 0, "kg"], ...(EX[it.ex]?.type === "kb" ? [["bells", it.bells || 1, "Bells"]] : [])].map(([f, v, u]) => `<span class="stp"><input inputmode="decimal" data-f="${f}" value="${v}"><small>${u}</small></span>`).join("")}</div></section>`).join("")}
  <section class="panel"><select id="re-add"><option value="">Add exercise…</option>${exOpts("")}</select>
  <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn" id="re-save">Save routine</button><button class="btn ghost" id="re-arch">${r0.archived ? "Restore" : "Archive"}</button></div></section>${Footer()}`;
  view.querySelectorAll(".re-it").forEach((box) => { const i = +box.dataset.i, it = R.items[i];
    box.querySelector('select[data-f="ex"]').onchange = (e) => { it.ex = e.target.value; render(); };
    box.querySelectorAll("input[data-f]").forEach((inp) => (inp.onchange = () => { const v = parseFloat(inp.value.replace(",", ".")); if (Number.isFinite(v)) it[inp.dataset.f] = v; }));
    box.onclick = (e) => { const b = e.target.closest("button[data-act]"); if (!b) return; const a = b.dataset.act; if (a === "rm") R.items.splice(i, 1); else { const j = a === "up" ? i - 1 : i + 1; if (j >= 0 && j < R.items.length) [R.items[i], R.items[j]] = [R.items[j], R.items[i]]; } render(); }; });
  $("#re-name").onchange = (e) => (R.name = e.target.value.trim() || R.name);
  $("#re-add").onchange = (e) => { if (e.target.value) { R.items.push({ ex: e.target.value, sets: 3, reps: 8, kg: 0, bells: 1 }); render(); } };
  $("#re-save").onclick = () => { saveInput("routine", k, { ...R, name: $("#re-name").value.trim() || R.name }); delete drafts["r:" + k]; done("routines"); };
  $("#re-arch").onclick = () => { saveInput("routine", k, { ...r0, archived: !r0.archived }); delete drafts["r:" + k]; done("routines"); };
}
// v16.6: the built-in muscles are Ember's estimate from several sources (docs/research/exercise-muscles.md; not quoted in
// the app). v15.3: every exercise opens its own page where he can change its
// main and supporting muscles (built-ins too: saved as his own `exercise` input under the same key, edited: true).
const mChips = (cls, on = []) => `<div class="row wrap mchips" style="gap:8px">${MUSCLE_INFO.map((m) => `<label class="mchip"><input type="checkbox" value="${m.k}" class="${cls}" ${on.includes(m.k) ? "checked" : ""}> ${m.name}</label>`).join("")}</div>`;
const exTag = (k, e, L) => (EXERCISES[k] ? (L.exercise[k] ? "edited by you" : "Ember's estimate") : "yours");
function Exercises() {
  const L = LI(), EX = exList(L);
  view.innerHTML = back() + `<h1 class="ptitle">Exercise list ${info("Exercise list", `<p>Each exercise names its <b>main</b> muscles (1 set per set done on the muscle map) and <b>supporting</b> muscles (½), from RP's 14.</p><p><b>Where the muscles come from:</b> Ember's estimate for each built-in exercise, a consensus of several exercise references and muscle-activity studies (updated 21 Nov 2026; the list grew to ${Object.keys(EXERCISES).length} built-in exercises on 23 Nov). Use <b>Search</b> to find one by name or muscle. Main = the muscles that do most of the work; supporting = a real but smaller share. Lower back and adductors aren't among the 14, so they don't count; obliques count as abs. It's guidance: if you feel a lift differently, change it.</p><p><b>Tap any exercise to change its muscles</b> for how you do it. Your change applies to all your logged sessions, past and future.</p>`)}</h1>
  <section class="panel"><label class="f"><span>Search</span><input id="ex-q" enterkeyhint="search" autocomplete="off" placeholder="Name or muscle, e.g. calf, lunge, glutes"></label><div class="ks" id="ex-none" hidden>Nothing matches. Add it below.</div></section>
  ${TYPES.map((t) => `<section class="panel ex-grp">${sec(TYPE_LABEL[t])}${Object.entries(EX).filter(([, e]) => e.type === t).map(([k, e]) => `<a class="kvrow tap" data-go="exercise/${k}" data-s="${esc((e.name + " " + musTxt(e) + " " + TYPE_LABEL[t]).toLowerCase())}"><span>${esc(e.name)} <span class="ks">· ${exTag(k, e, L)}</span><div class="ks">${esc(musTxt(e))}</div></span><span class="ks">${cap(e.size)} ›</span></a>`).join("")}</section>`).join("")}
  <section class="panel">${sec("Add your own")}<label class="f"><span>Name</span><input id="ex-name" placeholder="e.g. KB windmill"></label>
  <label class="f">Type <select id="ex-type">${TYPES.map((t) => `<option value="${t}">${TYPE_LABEL[t]}</option>`).join("")}</select></label><label class="f">Size <select id="ex-size"><option value="compound">Compound</option><option value="isolation">Isolation</option></select></label>
  <div class="ks" style="margin:10px 0 6px"><b>Main muscles</b> (count 1 per set)</div>${mChips("ex-m")}
  <div class="ks" style="margin:12px 0 6px"><b>Supporting muscles</b> (count ½)</div>${mChips("ex-s")}
  <div class="ks" id="ex-msg"></div><div class="row" style="margin-top:12px"><button class="btn" id="ex-add">Add exercise</button></div></section>${Footer()}`;
  // v18.7: the list is ~110 long, so a filter: rows whose name, muscles or type contain the text stay; empty groups hide.
  $("#ex-q").oninput = (ev) => { const q = ev.target.value.trim().toLowerCase(); let any = false;
    view.querySelectorAll(".ex-grp").forEach((g) => { let n = 0; g.querySelectorAll("a[data-s]").forEach((r) => { const ok = !q || r.dataset.s.includes(q); r.hidden = !ok; n += ok; }); g.hidden = !n; any ||= n > 0; });
    $("#ex-none").hidden = any; };
  $("#ex-add").onclick = () => { const nm = $("#ex-name").value.trim(), ms = [...view.querySelectorAll(".ex-m:checked")].map((c) => c.value), sup = [...view.querySelectorAll(".ex-s:checked")].map((c) => c.value).filter((m) => !ms.includes(m)); if (!nm || !ms.length) { $("#ex-msg").textContent = "Give it a name and at least one main muscle."; return; } let k = "my-" + slug(nm); while (EX[k]) k += "-2"; saveInput("exercise", k, { name: nm, main: ms, sup, size: $("#ex-size").value, type: $("#ex-type").value }); render(); };
}
function ExerciseEdit(k) {
  const L = LI(), EX = exList(L), e = EX[k]; if (!e) { location.hash = "exercises"; return; }
  const base = EXERCISES[k], mm = exMuscles(e), edited = !!(base && L.exercise[k]);
  const srcTxt = base ? `Ember's estimate: <b>${esc(musTxt(base))}</b>.${base.why ? ` ${esc(base.why)}` : ""}` : "Your own exercise.";
  view.innerHTML = back() + `<h1 class="ptitle">${esc(e.name)}</h1><div class="psub"><span class="ks">${TYPE_LABEL[e.type] || cap(e.type)} · ${cap(e.size)} · ${exTag(k, e, L)}</span></div>
  <section class="panel wide"><p class="ks">${srcTxt}</p>${edited ? `<p class="ks">You changed this one. Now: <b>${esc(musTxt(e))}</b>.</p>` : ""}
  <div class="ks" style="margin:10px 0 6px"><b>Main muscles</b> (count 1 per set)</div>${mChips("ee-m", mm.main)}
  <div class="ks" style="margin:12px 0 6px"><b>Supporting muscles</b> (count ½)</div>${mChips("ee-s", mm.sup)}
  <div class="ks" id="ee-msg" style="margin-top:8px"></div>
  <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn" id="ee-save">Save muscles</button>${edited ? `<button class="btn ghost" id="ee-reset">Back to Ember's estimate</button>` : ""}</div>
  <p class="ks">A change applies to every session you've logged with ${esc(e.name)}, past and future, on the muscle map.${isSample() ? " Sample mode: changes stay on this screen only." : ""}</p></section>${Footer()}`;
  $("#ee-save").onclick = () => { const ms = [...view.querySelectorAll(".ee-m:checked")].map((c) => c.value), sup = [...view.querySelectorAll(".ee-s:checked")].map((c) => c.value).filter((m) => !ms.includes(m)); if (!ms.length) { $("#ee-msg").textContent = "Pick at least one main muscle."; return; } saveInput("exercise", k, { ...(L.exercise[k] || base || e), name: e.name, main: ms, sup, size: e.size, type: e.type, ...(base ? { edited: true } : {}) }); $("#ee-msg").textContent = "Saved."; render(); };
  const r = $("#ee-reset"); if (r) r.onclick = () => { saveInput("exercise", k, null); render(); };
}
function Maxes() {
  const L = LI(), EX = exList(L), MX = maxes(L, actDateOf, M.today.date);
  const have = Object.keys(MX).filter((k) => MX[k].used).sort((x, y) => (EX[x]?.name || x).localeCompare(EX[y]?.name || y));
  const src = (k, o) => o.source === "test" ? `from your ${o.test.bells > 1 ? o.test.bells + " × " : ""}${f1(o.test.kg).replace(/\.0$/, "")} kg × ${o.test.reps} test${o.test.date ? ` (${short(o.test.date)})` : ""}` : o.source === "training max" ? `from your ${f1(o.tm).replace(/\.0$/, "")} kg training max` : `from your logged sets (${short(o.logDate)})`;
  const f = drafts.maxForm ||= { ex: "", kind: "tm", kg: "", reps: "", bells: 1 };
  const isKb = EX[f.ex]?.type === "kb";
  view.innerHTML = back() + `<h1 class="ptitle">Maxes ${info("How Ember estimates your max", `<p>Your estimated 1-rep max per exercise comes from whichever of these is highest:</p><p><b>Training max</b> (optional): the conservative max you train from, counted as ${f0(TM_SHARE * 100)}% of your 1-rep max, so 90 kg means about 100 kg.</p><p><b>Rep-max test</b>: a weight you lift for as many reps as you can, e.g. a 24 kg kettlebell press. Estimated with Epley: weight × (1 + reps ÷ 30). Reps above ${TEST_CAP} count as ${TEST_CAP}, because past that the test says more about endurance than strength and the formula runs high.</p><p><b>Logged sets</b>: your best set in the last 6 months (12 reps or fewer), using your reps-left tap.</p><p>Lifts without any of these simply have no max yet. Nothing else needs one.</p>`)}</h1>
  <section class="panel">${sec("Your maxes")}${have.map((k) => { const o = MX[k]; return `<div class="kvrow"><span>${exName(EX, k)}<div class="ks">${src(k, o)}</div></span><span class="num"><b>${f0(o.used)} kg</b></span></div>`; }).join("") || '<p class="ks">No maxes yet, and that\'s fine. Ember works them out from your logged sets; add a training max or a rep-max test below only for lifts where you have one.</p>'}</section>
  <section class="panel lg-maxform">${sec("Add a training max or test")}
  <label class="f"><span>Exercise</span><select id="mx-ex"><option value="">Choose…</option>${exOptions(EX, f.ex)}</select></label>
  <div class="seg big" id="mx-kind"><button data-v="tm" class="${f.kind === "tm" ? "on" : ""}">Training max</button><button data-v="test" class="${f.kind === "test" ? "on" : ""}">Rep-max test</button></div>
  ${isKb ? `<div class="lg-bells" style="margin-top:12px"><span>Bells</span><div class="seg big" id="mx-bells">${[1, 2].map((b) => `<button data-v="${b}" class="${f.bells === b ? "on" : ""}">${b === 1 ? "Single" : "Double"}</button>`).join("")}</div></div>` : ""}
  <div class="lg-rnew" style="margin-top:12px"><label class="f"><span>${isKb && f.bells > 1 ? "kg per bell" : "kg"}</span><input id="mx-kg" inputmode="decimal" value="${f.kg}"></label>${f.kind === "test" ? `<label class="f"><span>Max reps</span><input id="mx-reps" inputmode="numeric" value="${f.reps}"></label>` : ""}</div>
  <div class="ks" id="mx-prev"></div><button class="btn wide" id="mx-save" style="margin-top:10px">Save</button></section>${Footer()}`;
  const prev = () => { const kg = parseFloat(String(f.kg).replace(",", ".")), reps = +f.reps, v = f.kind === "tm" ? (kg > 0 ? (kg * (isKb ? f.bells : 1)) / TM_SHARE : null) : testE1rm({ kg, reps, bells: isKb ? f.bells : 1 }); $("#mx-prev").textContent = v ? `≈ ${f0(v)} kg estimated 1-rep max${f.kind === "test" && reps > TEST_CAP ? ` (reps counted as ${TEST_CAP})` : ""}` : ""; };
  prev();
  $("#mx-ex").onchange = (e) => { f.ex = e.target.value; render(); };
  $("#mx-kind").onclick = (e) => { const b = e.target.closest("button"); if (b) { f.kind = b.dataset.v; render(); } };
  const mb = $("#mx-bells"); if (mb) mb.onclick = (e) => { const b = e.target.closest("button"); if (b) { f.bells = +b.dataset.v; render(); } };
  $("#mx-kg").oninput = (e) => { f.kg = e.target.value; prev(); }; const r = $("#mx-reps"); if (r) r.oninput = (e) => { f.reps = e.target.value; prev(); };
  $("#mx-save").onclick = () => { const kg = parseFloat(String(f.kg).replace(",", ".")); if (!f.ex || !(kg > 0)) { $("#mx-prev").textContent = "Choose an exercise and enter a weight."; return; }
    if (f.kind === "tm") saveInput("tm", f.ex, kg * (isKb ? f.bells : 1)); else { if (!(+f.reps > 0)) { $("#mx-prev").textContent = "Enter the reps you managed."; return; } saveInput("rmtest", f.ex, { kg, reps: +f.reps, bells: isKb ? f.bells : 1, date: M.today.date }); }
    drafts.maxForm = null; render(); };
}

// ---------- LONGEVITY (was "Healthspan"; round 6) ----------
// Weekly, not live: scored from data up to the last complete week (Sun–Sat, so it lands on Sunday), compared with the week before.
// Main page: one headline, one lever, one ledger of factors (value · direction · years), one trend chart. Detail per factor.
const TGT = { sleepDur: 7, sri: 71.6, steps: 8000, z13: 75, z45: 10, strength: 40, rhr: 60, lean: 80 };
const tgtOf = (f, H) => (f.id === "vo2" ? vo2Target(H.age, M.cfg.sex) : TGT[f.id]);
const lowerBetter = (f) => f.scale[0] > f.scale[1];
const yrs = (x, d = 2) => (x == null ? "–" : (Math.abs(x) < 0.005 ? "0.00" : sgn(x, d)) + " yr");
const yrCls = (x) => (x == null ? "ks" : x < -0.05 ? "c-green" : x > 0.05 ? "c-amber" : "ks");
const DIR = { better: ["↗", "improving", "c-green"], worse: ["↘", "slipping", "c-amber"], steady: ["→", "steady", "ks"], none: ["", "", "ks"] };
const dirTag = (dir) => { const [a, w, c] = DIR[dir]; return a ? `<span class="dir ${c}">${a} ${w}</span>` : ""; };
const weekLbl = (H) => `${short(H.start)}–${short(H.end)}`;
// Plain-words explainers per factor: what it is · why it matters (the evidence in plain words) · how it's measured here
const FX = {
  sleepDur: { what: "Your average hours asleep a night, from Garmin's sleep tracking (naps not included).", why: "Across pooled studies of over a million adults, people who usually sleep under 7 hours die earlier than those sleeping 7–9: roughly 12% higher risk at 6 hours and about 30% at 5. Short sleep pushes up blood pressure, blunts blood-sugar control, increases appetite and weakens immune responses, so it touches heart disease, diabetes and infection risk at once.", how: "Target 7 h, the point worth 0 years. Between 7 and 9 h the curve is flat, so sleeping longer than 7 earns nothing extra. It is weighted at 65% because short sleep overlaps with sleep regularity and with activity.", lim: "Observational: some short sleepers sleep badly because they're already unwell. Wrist sleep tracking can be off by 20–40 minutes a night, but the 6-month average is steadier than any one night." },
  sri: { what: "Sleep Regularity Index: how likely you are to be in the same state (asleep or awake) at the same minute on consecutive days, on a 0–100 scale.", why: "In a UK Biobank study of about 60,000 people wearing activity trackers, the least regular sleepers had roughly 20–50% higher risk of dying over the next 7 years than the most regular, even after allowing for how long they slept. Regular timing keeps the body clock in step, which affects blood pressure, metabolism and mood.", how: "Target 71.6, roughly where risk stopped rising in that study. Above it you earn years until about 90. Weighted 85% because it overlaps a little with sleep duration.", lim: "One large study so far, and observational. Your 87–90 is already in the top fifth." },
  steps: { what: "Your average daily steps from the watch.", why: "Pooling 15 studies of about 47,000 adults: the most active quarter (around 11,000 steps a day) had 40–53% lower risk of death than the least active (around 3,500). For adults under 60 the benefit levelled off at roughly 8,000–10,000 steps.", how: "Target 8,000 (0 years). More steps earn years until about 10,000, then the curve is flat. Weighted 65% because steps overlap heavily with zone-time minutes and resting heart rate.", lim: "Observational, and step counts include padel and runs that are already counted as zone time, which is why the weight is lower." },
  z13: { what: "Minutes a week with your heart rate in zones 1–3 (easy to moderate) during recorded sessions.", why: "In two big US cohorts followed for 30 years (over 116,000 adults), people doing 150–300 minutes a week of moderate activity had about 20–25% lower risk of death, and more kept helping up to about 600 minutes. Moderate exercise improves heart and blood-vessel health, insulin sensitivity and fitness.", how: "Target 75 min a week (0 years); years build up to about 600. Taken from your Garmin HR-zone time in each activity, so walking around outside sessions doesn't count here (that's what steps covers).", lim: "The study used self-reported exercise, not heart-rate zones; I've mapped its minutes onto zone time. Weighted 100%." },
  z45: { what: "Minutes a week with your heart rate in zones 4–5 (hard) during recorded sessions.", why: "In UK Biobank wrist-tracker data (about 70,000 people), even 15–20 minutes a week of vigorous activity was linked with roughly 16–40% lower risk of death, with more benefit up to about 50–60 minutes. Hard efforts are the quickest way to raise VO₂ max, which is the single strongest fitness predictor of lifespan.", how: "Target 10 min a week (0 years); years build up to about 55. From Garmin HR-zone time.", lim: "Observational. Wrist HR lags in short sprints, so padel intervals may be under-counted." },
  strength: { what: "Minutes a week of strength training (sessions Garmin logs as strength).", why: "A 2022 review of 16 studies found 30–60 minutes a week of muscle-strengthening activity was linked with about 10–20% lower risk of death, independent of aerobic exercise. Benefit flattened beyond about an hour and was unclear past 2–2.5 hours. Muscle and strength protect against falls, frailty and diabetes as you age.", how: "Target 40 min a week; 40–120 min is flat at the best value. Below 40 it costs years.", lim: "Only sessions logged as strength count, so lifting logged as another activity type is missed." },
  vo2: { what: "VO₂ max: the most oxygen your body can use in hard exercise, in ml per kg per minute.", why: "The strongest single fitness predictor of lifespan. A pooled analysis of 33 studies (over 100,000 people) found each 3.5 ml/kg/min higher (1 MET) came with about 13% lower risk of death. Large clinic studies show the least fit fifth have several times the risk of the fittest.", how: "Target is an age-adjusted value (45 for men at 30, minus 0.3 per year after). Pulled automatically from Garmin once a day (its latest estimate, from your outdoor runs or rides). A value under Settings is only used if Garmin has none.", lim: "Garmin estimates VO₂ max from outdoor runs or rides with heart rate, typically within about 5–10% of a lab test." },
  rhr: { what: "Your average resting heart rate, from Garmin's daily value.", why: "In a pooled analysis of 46 studies (over 1.2 million people), every 10 bpm higher resting heart rate came with about 9% higher risk of death, and the rise is steady across the range rather than starting at a threshold. A lower resting heart rate usually reflects a fitter heart and a calmer nervous system.", how: "60 bpm is the 0-year point. Below it you earn years, at 9% lower risk per 10 bpm, down to 50 bpm, where the credit stops: very low rates in trained people mostly reflect fitness that VO₂ max and zone time already count. Weighted 80% for that same overlap.", lim: "Until round 6, the curve was flat below 60, so it could only ever cost years. Your 47 bpm now earns about 0.7 years." },
  lean: { what: "Lean mass as a share of body weight, i.e. 100 minus your body-fat %, from your Index scale (or Settings).", why: "A 2022 review across about 50 studies found risk of death rose about 11% for every 10 points more body fat. Fat around the organs drives insulin resistance, inflammation and blood pressure. Body fat tells you more than BMI, especially for someone carrying muscle.", how: "Target 80% lean (20% fat). Every 10 points of extra fat costs about 0.8 years here.", lim: "Bathroom-scale body fat (bioimpedance) can be several points out and swings with hydration; your last reading is from June. A fresh weigh-in, or a waist measurement, would make this fairer." },
};
const hrPlain = (h) => (h == null ? "–" : Math.abs(h - 1) < 0.005 ? "same risk as someone at target" : `${f0(Math.abs(h - 1) * 100)}% ${h > 1 ? "higher" : "lower"} risk than someone at target`);
const factorInfo = (f) => { const x = FX[f.id] || {}; return `<p class="ex-what">${x.what || ""}</p><div class="ex-h">Why it matters</div><p>${x.why || ""}</p><div class="ex-h">How it counts here</div><p>${x.how || ""}</p>${x.lim ? `<div class="ex-h">Limits</div><p class="ks">${x.lim}</p>` : ""}<p class="note">Curve source: ${f.src} · ${f.ev}</p>`; };
const HR_INFO = `<p><b>Hazard ratio</b> is how studies compare risk. It is your chance of dying in any given year divided by the chance for an otherwise similar person who sits at the target. 1.00 means the same risk; 1.06 means 6% higher; 0.90 means 10% lower.</p><p><b>Turning it into years.</b> Adult risk of death rises about 10% for every year you age (it roughly doubles every 7–8 years). So a 10% higher risk is like being about one year older. In the app: years = 10 × ln(hazard ratio), so 1.00 is exactly 0 years, 1.06 ≈ +0.6 years and 0.90 ≈ −1.1 years, before the overlap weight.</p>`;
const OV_INFO = `<p>Each curve comes from a separate study, and the things they measure overlap. Someone who walks a lot also tends to have more zone-time minutes and a lower resting heart rate. Each study already picks up part of the others' effect, so adding all nine at full strength would count the same benefit twice.</p><p>The <b>overlap weight</b> shrinks each factor's years by how much it overlaps the rest: ×1.0 counts in full, ×0.65 counts 65%. Steps and sleep duration overlap most (×0.65), resting HR ×0.8, sleep regularity ×0.85, the rest count in full. The weights are my judgement, not from a study.</p>`;
const WEEK_INFO = `<p>The score updates once a week, on Sunday morning, from data up to the end of Saturday (weeks run Sunday to Saturday). That way it doesn't wobble day to day, and you can compare it with last week.</p><p><b>Two time windows.</b> Your <b>longevity age</b> uses your 6-month averages: that's the slow, honest picture. The <b>30-day</b> figures show where your current habits are taking it. If the 30-day value is better than the 6-month one, the factor is <span class="c-green">improving</span> and the 6-month figure will follow.</p>`;
const LEVER_INFO = `<p>The lever is the <b>one realistic change</b> worth the most years, starting from what you've done in the last 30 days. Each factor has a set step (e.g. +10 min of zone 4–5 a week, +20 min of sleep a night), and the app reads the gain off that factor's curve, after the overlap weight.</p><div class="ex-h">Short or long term?</div><p><b>Long term.</b> The years are what the change is worth once it is your 6-month average. Make the change today and the 30-day figure shows it within about a month, but the headline only moves gradually: about a sixth of the gain after one month, half after three, all of it after six.</p><p><b>Will it stay the lever?</b> Until you reach that factor's target, usually yes, because the curves are steepest below target. Once you're past it the curve flattens and another factor takes over. It's re-ranked every week.</p>`;

// v15.1 Longevity "Make this my plan" (v4.0): the biggest lever becomes habit pieces (never an outcome like VO₂ max or
// resting HR as a piece), opened in the plan builder with the lever as "Aiming at". Nothing is saved until Start (or
// Review and replace → confirm). With a plan running, the lever's pieces are added to it (same piece = new value).
const r5 = (v, st) => Math.round(v / st) * st;
function leverPieces(top) {
  const C = pctx(), s = (t, extra) => suggestPiece(t, C, extra), to = top.to;
  const P = { sleepDur: () => [s("sleepAvg", { x: r5(to * 60, 5) }), s("asleepBy", { n: 5 })], sri: () => [s("sri", { x: Math.round(to) }), s("asleepBy", { n: 5 })],
    steps: () => [s("steps", { x: r5(to, 500) })], z13: () => [s("z13", { x: r5(to, 10) })], z45: () => [s("z45", { x: r5(to, 5) })],
    strength: () => [s("strengthMin", { x: r5(to, 5) }), { ...s("act", { cat: "strength" }), v: { cat: "strength", n: 2 } }],
    vo2: () => [stepUp(s("z45")), s("z13")], rhr: () => [s("z13"), s("steps")], lean: () => [{ ...s("act", { cat: "strength" }), v: { cat: "strength", n: 2 } }, stepUp(s("strengthMin"))] }[top.f.id];
  return P ? P() : [];
}
function leverPlanHtml(top) {
  if (!top || !leverPieces(top).length) return "";
  const P = thePlan(), keys = new Set(leverPieces(top).map(pieceKey)), inPlan = P?.pieces.filter((p) => keys.has(pieceKey(p))) || [];
  let prog = "";
  if (inPlan.length) { const W = evalWeek(P, weekStartOf(M.today.date), pctx()), xs = W.pieces.filter((x) => keys.has(pieceKey(x.p)));
    prog = `<div class="lvplan">${xs.map((x) => `<a class="tap" data-go="piece/${x.i}"><span>In your plan: <b>${esc(pTitle(x.p))}</b></span>${stPill(x.r.state)}</a>`).join("")}</div>`; }
  return `${prog}<div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn sm" id="lv-plan">${inPlan.length ? "Update my plan with this" : P ? "Add this to my plan" : "Make this my plan"}</button><span class="ks">Opens the plan builder with ${leverPieces(top).map((p) => esc(pTitle(p).toLowerCase())).join(" and ")}. Nothing is saved until you start it.</span></div>`;
}
function leverToPlan(top) {
  const add = cleanPlan(leverPieces(top), pctx()), cur = thePlan(), keys = new Set(add.map(pieceKey));
  const base = (cur?.pieces || []).filter((p) => !keys.has(pieceKey(p))).map((p) => ({ ...p, v: { ...p.v } }));
  planDraft = { pieces: cleanPlan([...base, ...add], pctx()), goal: `Longevity: ${top.f.leverTxt}`, source: "longevity" };
  go("planedit");
}
// v17.0 (Steven 19 Nov: "the new styling has lost a little bit of its focus"): one hero number (the ring), the years
// younger/older and the lever title one size down so they don't compete with it, and the score's own story (lever, then
// what's adding and taking years, then the trend) before the plan and weekly-review links.
function Healthspan(pushed = false) {
  const H = healthspan(M), L = healthspan(M, weekEndIdx(M, 1)), lv = levers(M, H), younger = H.hsAge <= H.age, dWk = H.hsAge - L.hsAge;
  const pts = []; for (let w = 51; w >= 0; w--) { const idx = weekEndIdx(M, w); if (idx < 60) continue; const h = healthspan(M, idx); pts.push({ date: M.days[idx].date, hs: h.hsAge, age: h.age }); }
  charts.hsl = (w) => chart({ w, x: pts.map((p) => p.date), h: 170, unit: "years", xfmt: (s, f) => (f ? "Week to " + short(s) : monthY(s)), series: [{ v: pts.map((p) => p.hs), c: COL.green, label: "Longevity age", area: true, fmt: f1 }, { v: pts.map((p) => p.age), c: COL.muted, label: "Actual age", dash: true, fmt: f1 }], fmt: f1, you: pts.length - 1, youLabel: "this week", caption: "Solid: your longevity age each week (6-month averages). Dashed: your actual age. Below the dashed line is good." });
  const nextMon = addDays(H.end, 8);
  const row = (f) => { const p = H.s6.parts[f.id], dir = direction(H, f.id).dir;
    return `<a class="lrow tap" data-go="factor/${f.id}"><div class="ln"><b>${f.name}</b><span class="ks">${p.v == null ? "not entered" : f.fmt(p.v)}${f.id === "vo2" && M.cfg.vo2Src ? ` (${M.cfg.vo2Src === "garmin" ? "Garmin" + (M.cfg.vo2Date ? ", " + short(M.cfg.vo2Date) : "") : "manual"})` : ""} · target ${f.fmt(tgtOf(f, H))}</span></div><div class="lr"><span class="num ${yrCls(p.adjDt)}">${p.v == null ? "–" : yrs(p.adjDt, 1)}</span>${dirTag(dir)}</div><span class="chev">›</span></a>`; };
  const fa = SRC.fitage, top = lv[0];
  const pageInfo = `<p class="ex-what">An estimate of how your habits shift your long-term health, shown as an age. Nine things your Garmin measures (sleep, activity, fitness and body composition) are each read off a large published study of how they relate to risk of death, turned into years, and added to your real age. Below your real age is good.</p>${WEEK_INFO}<div class="ex-h">What the years mean</div>${HR_INFO}<div class="ex-h">Overlap weight</div>${OV_INFO}<div class="ex-h">Why "Longevity"</div><p class="ks">Renamed from "Healthspan" (WHOOP's term) in round 6. Other names considered: "Vitality age" and "Long game". Say if you'd prefer one.</p><div class="ex-h">How it's calculated ${badge("Adapted")}</div><p class="ks">${F["HS-2"].plain}</p><pre class="formula">${esc(F["HS-2"].tex)}\n${esc(F["HS-3"].tex)}</pre><p class="note">${esc(F["HS-2"].src)} · ${MODEL.healthspan}</p>`;
  view.innerHTML = back(badge("Adapted")) + `<h1 class="ptitle">Longevity ${info(null, pageInfo, true)}</h1><div class="cols">
  <section class="panel"><div class="row" style="gap:18px">${ring(Math.max(0.04, Math.min(1, 0.5 + (H.age - H.hsAge) / 20)), younger ? COL.green : COL.amber, 116, 9, `<div class="rv">${f1(H.hsAge)}</div><div class="rl">years</div>`)}
    <div><div class="kl">Longevity age</div><div class="hv sm hs-d ${younger ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} yrs ${younger ? "younger" : "older"}</div><div class="ks">than your age, ${f0(H.age)}</div><div class="ks wk">Week ${weekLbl(H)} · next update Mon ${short(nextMon)}</div></div></div>
    <div class="figs hsf"><div class="fig"><span class="kl">vs last week</span><span class="kv sm ${yrCls(dWk)}">${yrs(dWk)}</span><span class="ks">${dirTag(dWk < -0.05 ? "better" : dWk > 0.05 ? "worse" : "steady")} · was ${f1(L.hsAge)}</span></div>
    <div class="fig"><span class="kl">Heading for ${info("Heading for", WEEK_INFO + `<p>“Heading for” is the same score worked out on your last 30 days instead of 6 months: where the headline will drift if the last month is your new normal. <b>Pace of ageing</b> says the same thing as a speed: 1.0× means ageing one year per year; below 1 means your recent habits are pulling the number down. ${esc(F["HS-3"].plain)}</p>`)}</span><span class="kv sm ${H.hsAge30 < H.hsAge - 0.05 ? "c-green" : H.hsAge30 > H.hsAge + 0.05 ? "c-amber" : ""}">${f1(H.hsAge30)}</span><span class="ks">on your last 30 days · pace ${f2(H.pace)}×</span></div></div>
    ${!H.enough ? `<div class="ks c-amber">Only ${M.days.length} days of data; the score wants 6 months.</div>` : ""}</section>
  ${top ? `<section class="panel lever">${sec(`Biggest lever ${badge("Heuristic")}`, info("Biggest lever", `<p>${top.f.name}: from your last 30 days' ${top.f.fmt(top.from)} to ${top.f.fmt(top.to)} is worth <b class="c-green">${yrs(top.gain, 1)}</b> once it's your 6-month average. Long-term: about half of it shows after 3 months.</p>` + LEVER_INFO))}<div class="hv sm lv-t">${top.f.leverTxt}</div><div class="ks">${top.f.name} · <b class="c-green">${yrs(top.gain, 1)}</b></div>
    ${lv.length > 1 ? `<div class="ks nexts">Next: ${lv.slice(1, 3).map((l) => `${l.f.leverTxt} (${yrs(l.gain, 1)})`).join(" · ")}</div>` : ""}${leverPlanHtml(top)}</section>` : ""}
  <section class="panel ledger">${sec("What's adding and taking years", info("Reading the list", `<p>Each row is one factor. The number is the years it adds (<span class="c-amber">+</span>) or takes off (<span class="c-green">−</span>) your age, from your 6-month average, after the overlap weight. 0 means you're at its target.</p><p>The arrow is the <b>direction of travel</b>: your last 30 days against your 6-month average. <span class="c-green">↗ improving</span> means the recent month is worth at least 0.1 years more than the 6-month figure, so the number will get better; <span class="c-amber">↘ slipping</span> means the opposite. Tap a row for its charts and the evidence.</p>${OV_INFO}`))}
    ${["Sleep", "Activity", "Fitness"].map((g) => `<div class="lgrp">${g}</div>` + HS_FACTORS.filter((f) => f.group === g).map(row).join("")).join("")}
    <div class="lsum first"><span>Your age</span><span class="num">${f1(H.age)}</span></div><div class="lsum"><span>Sum of the rows</span><span class="num ${yrCls(H.s6.adj)}">${yrs(H.s6.adj, 1)}</span></div><div class="lsum tot"><span>Longevity age</span><span class="num">${f1(H.hsAge)}</span></div></section>
  <section class="panel">${sec("12-month trend", more("weekly"))}${slot("hsl")}</section>
  <section class="pair"><a class="panel tap half" data-go="plan"><div class="row sp"><span class="clbl">Weekly plan</span><span class="more">›</span></div><span class="hv sm">${thePlan() ? "Your plan" : "Start a plan"}</span><div class="ks">${thePlan() ? "this week's pieces" : "a few habits for the week"}</div></a><a class="panel tap half" data-go="lweek"><div class="row sp"><span class="clbl">Lifestyle week</span><span class="more">›</span></div><span class="hv sm">Last week</span><div class="ks">against the week before</div></a></section>
  ${fa ? `<section class="panel">${sec("Garmin fitness age", info("Garmin fitness age", `<p>Garmin's own estimate, from VO₂ max (when it has one), resting heart rate, body fat or BMI, and vigorous-activity days and minutes. It overlaps most of the factors here, so it's shown as a cross-check rather than added in.</p><p>Achievable: what Garmin thinks you'd reach by hitting its targets (body fat ${fa.comps?.bodyFat?.target ?? "–"}%, ${fa.comps?.vigorousDaysAvg?.target ?? "–"} vigorous days and ${fa.comps?.vigorousMinutesAvg?.target ?? "–"} vigorous minutes a week).</p>`))}<div class="figs"><div class="fig"><span class="kv">${f1(fa.fitnessAge)}</span><span class="kl">Garmin</span></div><div class="fig"><span class="kv">${f1(fa.achievable)}</span><span class="kl">achievable</span></div><div class="fig"><span class="kv">${f1(H.hsAge)}</span><span class="kl">longevity</span></div></div></section>` : ""}
  </div>${Footer()}`;
  mount();
  const lb = $("#lv-plan"); if (lb) lb.onclick = () => leverToPlan(top);
}
function Factor(id) {
  const H = healthspan(M), L = healthspan(M, weekEndIdx(M, 1)), f = HS_FACTORS.find((q) => q.id === id); if (!f) { NotFound("Ember has no Longevity factor by that name."); return; }
  const p6 = H.s6.parts[id], p30 = H.s30.parts[id], t = tgtOf(f, H), p7v = H.w7[id], dir = direction(H, id), lw = L.s6.parts[id], lb = lowerBetter(f);
  const [a, b] = f.scale, lo = Math.min(a, b), hi = Math.max(a, b), big = hi >= 1000, xf = (v) => (big ? Math.round(v / 1000) + "k" : String(+v.toFixed(1)));
  const yOf = (x) => f.adj * 10 * Math.log(factorHR(f, x, H.age, M.cfg.sex));
  const xs = Array.from({ length: 81 }, (_, i) => lo + ((hi - lo) * i) / 80), ys = xs.map(yOf);
  const wk = factorWeekly(M, id, 26);
  if (wk.some((q) => q.v6 != null)) charts.fh = (w) => chart({ w, x: wk.map((q) => q.date), h: 180, unit: f.fmt(t).replace(/^[\d.,−-]+\s*/, ""), xfmt: (s, full) => (full ? "Week to " + short(s) : monthY(s)), xticks: 3,
    series: [{ v: wk.map((q) => q.v6), c: COL.ink, label: "6-month avg", fmt: f.fmt, w: 2.2 }, { v: wk.map((q) => q.v30), c: COL.blue, label: "30-day avg", dots: true, r: 2.4, fmt: f.fmt, w: 1.4 }],
    bands: [lb ? { lo: null, hi: t, c: COL.green, label: "at target or better" } : { lo: t, hi: null, c: COL.green, label: "at target or better" }], fmt: f.fmt, yfmt: big ? (v) => f1(v / 1000) + "k" : (v) => String(+v.toFixed(2)), you: wk.length - 1, youLabel: "now",
    caption: "Each point is a week. White: your 6-month average, which sets the score. Blue: your last 30 days, where it's heading. Green: at target or better." });
  charts.fc = (w) => chart({ w, x: xs, xd: [lo, hi], xticks: [lo, (lo + hi) / 2, hi], xfmt: (v, full) => (full ? f.fmt(v) : xf(v)), h: 180, unit: "years", fmt: (v) => sgn(v, 1), ystep: (() => { const r = Math.max(...ys) - Math.min(...ys); return r > 12 ? 4 : r > 6 ? 2 : r > 3 ? 1 : 0.5; })(),
    series: [{ v: ys, c: COL.ink, label: "Years", fmt: (v) => sgn(v, 2) + " yr", w: 1.8 }], refs: [{ y: 0, label: "0 = at target", c: COL.green }],
    marks: [...(p6.v != null ? [{ x: Math.max(lo, Math.min(hi, p6.v)), label: "6 mo", c: COL.ink }] : []), ...(p30.v != null ? [{ x: Math.max(lo, Math.min(hi, p30.v)), label: "30 d", c: COL.blue, row: 1 }] : [])],
    caption: `What each ${f.name.toLowerCase()} value is worth, after the ×${f.adj} overlap weight. Above 0 adds years, below 0 takes them off. Markers: your 6-month and 30-day averages.` });
  const lv = levers(M, H).find((l) => l.f.id === id);
  view.innerHTML = back(badge(f.ev)) + `<h1 class="ptitle">${f.name}${info(null, factorInfo(f), true)}</h1><div class="cols">
  <section class="statgrid"><div class="stat"><span class="kl">6 months</span><span class="kv">${p6.v == null ? "–" : f.fmt(p6.v)}</span><span class="ks">${id === "vo2" && M.cfg.vo2Src ? (M.cfg.vo2Src === "garmin" ? "from Garmin" + (M.cfg.vo2Date ? ", " + short(M.cfg.vo2Date) : "") : "entered by you") : "sets the score"}</span></div><div class="stat"><span class="kl">Last 30 days</span><span class="kv c-blue">${p30.v == null ? "–" : f.fmt(p30.v)}</span><span class="ks">${dirTag(dir.dir) || "–"}</span></div><div class="stat"><span class="kl">Week ${weekLbl(H)}</span><span class="kv">${p7v == null ? "–" : f.fmt(p7v)}</span></div><div class="stat"><span class="kl">Target (0 years)</span><span class="kv c-green">${f.fmt(t)}</span></div></section>
  <section class="panel">${sec("What it's worth", info("Hazard ratio and overlap", HR_INFO + OV_INFO))}
    ${p6.v == null ? `<div class="ks">Not entered, so it counts 0 years. ${f.manual ? "Add it under Settings (⚙︎)." : ""}</div>` : `<div class="huge ${yrCls(p6.adjDt)}">${yrs(p6.adjDt)}</div><div class="ks">on your 6-month average · ${hrPlain(p6.hr)} (hazard ratio ${f2(p6.hr)}), counted at ${Math.round(f.adj * 100)}% for overlap</div>
    <table class="kv" style="margin-top:10px"><tr><td>On your last 30 days</td><td class="${yrCls(p30.adjDt)}">${yrs(p30.adjDt)} ${dirTag(dir.dir)}</td></tr><tr><td>Last week's score</td><td class="${yrCls(lw.adjDt)}">${yrs(lw.adjDt)} <span class="ks">(change ${yrs(p6.adjDt - lw.adjDt)})</span></td></tr>
    <tr><td>Lever: ${f.leverTxt}</td><td class="${lv ? "c-green" : "ks"}">${lv ? yrs(lv.gain) : "no gain: past the flat part"}</td></tr></table>`}</section>
  ${id === "vo2" ? `<a class="panel tap" data-go="vo2">${sec("VO₂ max trend", more("›"))}<div class="ks">Every value Garmin has estimated, back to ${SRC.vo2Hist?.[0] ? short(SRC.vo2Hist[0].date) + " " + SRC.vo2Hist[0].date.slice(0, 4) : "–"}.</div></a>` : ""}
  <section class="panel">${sec("6 months vs last 30 days", more("weekly"))}${charts.fh ? slot("fh") : `<div class="ks">No data yet.</div>`}</section>
  <section class="panel">${sec("The curve: what each value is worth", info("The curve", `<p>The line shows how many years this factor adds or takes off at each value, after its overlap weight. It crosses 0 at the target: at target, it adds nothing. Where the line goes flat, more of it earns nothing extra.</p><p>Your two markers are your <b>6-month</b> average (white, what counts now) and your <b>last 30 days</b> (blue, where you're heading).</p>${HR_INFO}`))}${slot("fc")}</section>
  </div>${Footer()}`;
  mount();
}

// ---------- HEALTH MONITOR (round 8) ----------
// Overnight signals against your own normal, WHOOP Health Monitor / Garmin Health Status style. F-HM-1 in model.js.
const HM_GO = { hrv: "m/hrv", rhr: "m/rhr", sHR: "m/sHR", resp: "m/resp", sStress: "m/sStress", spo2: "health" };
const hmFmt = (S, v) => (v == null ? "–" : S.k === "hrv" ? f0(v) : S.d ? f1(v) : f0(v));
function hmRow(q) {
  const S = HM_SIGNALS.find((x) => x.k === q.k);
  if (q.state === "none" || q.lo == null) return `<div class="hmrow"><div class="row sp"><b>${S.name}</b><span class="ks">${q.v == null ? "no reading" : hmFmt(S, q.v) + " " + S.unit + " · building baseline"}</span></div></div>`;
  const lo = Math.min(q.lo, q.v ?? q.lo), hi = Math.max(q.hi, q.v ?? q.hi), pad = (hi - lo) * 0.25 || 1, a = lo - pad, b = hi + pad, X = (v) => ((v - a) / (b - a)) * 100, c = HM_DOT(q);
  const word = q.state === "in" ? "in range" : q.off ? (q.state === "high" ? "high" : "low") + ": out of range" : (q.state === "high" ? "above" : "below") + " range (the good side)";
  return `<a class="hmrow tap" data-go="${HM_GO[q.k]}"><div class="row sp"><b>${S.name}</b><span><b style="color:${c}">${hmFmt(S, q.v)}</b> <span class="ks">${S.unit}</span></span></div>
    <div class="hmbar"><i class="hmn" style="left:${X(q.lo)}%;width:${X(q.hi) - X(q.lo)}%"></i><i class="hmb" style="left:${X(q.base)}%"></i><b style="left:${X(q.v)}%;background:${c}"></b></div>
    <div class="row sp ks"><span>your normal ${hmFmt(S, q.lo)}–${hmFmt(S, q.hi)}</span><span style="color:${q.state === "in" ? "" : c}">${word}</span></div></a>`;
}
// v17.0 (Steven 18 Nov): opened from a past day on Today (#health/<date>), it shows that night and the 14 nights up to it
function Health(date) {
  const di = date ? M.days.findIndex((q) => q.date === date) : -1, end = di >= 0 ? di : M.days.length - 1;
  const d = di >= 0 || M.today.health?.counted ? M.days[end] : M.days[end - 1], H = d.health, HS = healthSummary(d), ds = M.days.slice(Math.max(0, end - 13), end + 1), last90 = M.days.slice(Math.max(0, end - 89), end + 1);
  const sig = HM_SIGNALS.filter((S) => S.k !== "spo2" || M.days.slice(-30).some((q) => q.spo2 != null));
  const grid = `<div class="hmgrid" style="grid-template-columns:96px repeat(${ds.length},1fr)"><span></span>${ds.map((q) => `<span class="hmh">${wday(q.date)}</span>`).join("")}
    ${sig.map((S) => `<span class="hml">${S.name}</span>` + ds.map((q) => { const x = q.health?.signals.find((z) => z.k === S.k); return `<a class="hmc tap" data-go="night/${q.date}"><i style="background:${HM_DOT(x)};opacity:${x?.state === "in" ? 0.55 : 1}"></i></a>`; }).join("")).join("")}
    <span class="hml">Overall</span>${ds.map((q) => `<a class="hmc tap" data-go="night/${q.date}"><i class="sq" style="background:${HM_COL[q.health?.level || "none"]}"></i></a>`).join("")}</div>`;
  const nRed = last90.filter((q) => q.health?.level === "red").length, nAmb = last90.filter((q) => q.health?.level === "amber").length;
  view.innerHTML = back(badge("Adapted")) + `<h1 class="ptitle">Health monitor</h1><div class="cols">
  <section class="panel hero-d" style="--acc:${HM_COL[HS.level]}"><div class="row" style="gap:16px">${hmDots(d)}<div><div class="hero-w" style="color:${HM_COL[HS.level]}">${HS.word}</div><div class="ks">${esc(HS.sub)}</div><div class="ks">Night ending ${dlong(d.date)}</div></div></div></section>
  ${explain({ what: "The overnight signals that change when you're getting ill, each shown against <i>your own</i> last 60 nights rather than population norms. It repeats some numbers from elsewhere in the app on purpose: here they're read only as \"inside or outside your normal\".",
    todo: HS.level === "red" ? "Several signals are outside your normal at once. That's what an infection coming on usually looks like, but a heavy night (alcohol, a late hard session, a late big meal) can do it too. Rest or keep it very easy today; the strain target is held at Recover." : HS.level === "amber" ? "One or two signals are off. On their own these usually follow a hard day, a late session or alcohol. Don't push past today's target, and check again tomorrow: if more signals join in, take it easy." : "Everything is inside your normal. Nothing to act on.",
    how: { fid: "HM-1", inputs: { "Signals counted": H?.counted ?? 0, "Outside normal (illness direction)": H?.off ?? 0, "Resting HR +2 SD two mornings": H?.rhrTwo ? "yes" : "no" } }, F,
    extra: `<div class="ex-h">What Garmin gives, and what it doesn't</div><p>Used: HRV, resting HR, sleeping HR, breathing rate while asleep and Garmin's sleep stress (its overnight HRV-based stress score). <b>Blood oxygen (Pulse Ox)</b>: Garmin's API returns no readings for you, which usually means sleep Pulse Ox is switched off on the watch. If you turn it on (watch settings → Health &amp; wellness → Pulse Ox → During sleep), it appears here by itself after 14 nights. It costs some battery. <b>Skin temperature</b> isn't in the Personal API at all, so it can't be shown.</p>` })}
  <section class="panel">${sec("Signals")}${(H?.signals || []).filter((q) => q.k !== "spo2" || q.state !== "none").map(hmRow).join("")}
    <div class="legend"><span><i style="background:${COL.green}"></i>in range</span><span><i style="background:${COL.red}"></i>out of range</span><span><i style="background:${COL.blue}"></i>outside, on the good side</span></div></section>
  <section class="panel wide">${sec(di >= 0 && end < M.days.length - 1 ? "14 nights to " + short(d.date) : "Last 14 nights", info("Reading the grid", "<p>Each column is a night; each dot is one signal. Green: inside your normal. Red: outside it in the direction illness pushes it. Blue: outside it on the good side (e.g. HRV unusually high). The bottom row is the overall result: green all in range, amber one or two off, red three or more (or resting HR high two mornings running). Tap a night to open it.</p>"))}${grid}
    <div class="ks" style="margin-top:8px">${di >= 0 && end < M.days.length - 1 ? "90 days to " + short(d.date) : "Last 90 days"}: ${nRed} red ${nRed === 1 ? "night" : "nights"}, ${nAmb} amber.</div></section>
  </div>${Footer()}`;
}

// ---------- WEEKLY REVIEW (round 8) ----------
let wkBack = 0;

// ---------- VO₂ MAX TREND (round 8) ----------
let vo2Range = store.get("vo2Range", 365);
function Vo2() {
  const all = SRC.vo2Hist || [], t0 = addDays(M.today.date, -vo2Range), pts = all.filter((q) => q.date >= t0), tgt = vo2Target(M.cfg.age, M.cfg.sex);
  const last = all[all.length - 1], ago = (n) => all.filter((q) => q.date <= addDays(M.today.date, -n)).pop();
  const a6 = ago(182), a12 = ago(365);
  if (pts.length >= 2) charts.v2 = (w) => chart({ w, x: pts.map((q) => q.date), h: 210, unit: "ml/kg/min", fmt: f1, yfmt: f0, series: [{ v: pts.map((q) => q.v), c: COL.green, label: "VO₂ max", dots: true, r: 3, w: 1.6, fmt: f1 }],
    refs: [{ y: tgt, label: `longevity target ${f1(tgt)}`, c: COL.amber }], yMin: Math.floor(Math.min(tgt, ...pts.map((q) => q.v)) - 1), yMax: Math.ceil(Math.max(tgt, ...pts.map((q) => q.v)) + 1),
    you: pts.length - 1, youLabel: "latest", xfmt: (s, f) => (f ? dlabel(s) : monthY(s)), xticks: 4, caption: "Each dot is a day Garmin updated your estimate (it only does after outdoor runs or rides with heart rate). Amber line: the longevity target for your age." });
  view.innerHTML = back(badge("Presentation")) + `<h1 class="ptitle">VO₂ max</h1><div class="cols">
  <section class="statgrid"><div class="stat"><span class="kl">Latest</span><span class="kv">${last ? f1(last.v) : "–"}</span><span class="ks">${last ? short(last.date) : "no value"}</span></div>
    <div class="stat"><span class="kl">vs 6 months ago</span><span class="kv sm ${a6 && last ? (last.v >= a6.v ? "c-green" : "c-amber") : ""}">${a6 && last ? sgn(last.v - a6.v) : "–"}</span><span class="ks">${a6 ? "was " + f1(a6.v) : ""}</span></div>
    <div class="stat"><span class="kl">vs a year ago</span><span class="kv sm ${a12 && last ? (last.v >= a12.v ? "c-green" : "c-amber") : ""}">${a12 && last ? sgn(last.v - a12.v) : "–"}</span><span class="ks">${a12 ? "was " + f1(a12.v) : ""}</span></div>
    <div class="stat"><span class="kl">Longevity target</span><span class="kv">${f1(tgt)}</span><span class="ks">for ${f0(M.cfg.age)}</span></div></section>
  ${explain({ what: "Garmin's estimate of the most oxygen your body can use in hard exercise, in ml per kg per minute. It's the best single sign of whether your training is making you fitter, and the strongest fitness link to lifespan.", todo: "It moves slowly: look at months, not days. Garmin only re-estimates it after an outdoor run or ride of 10+ minutes with heart rate, so a gap means no such session, not a change. Hard intervals (zone 4–5) and steady zone 2 volume both move it.", how: { fid: "HS-2" }, F })}
  <section class="panel wide">${sec("Trend", `<div class="seg">${[[182, "6M"], [365, "1Y"], [730, "2Y"]].map(([n, l]) => `<button data-vr="${n}" class="${vo2Range === n ? "on" : ""}">${l}</button>`).join("")}</div>`)}${pts.length >= 2 ? slot("v2") : `<div class="ks">Not enough readings in this window.</div>`}</section>
  <a class="panel tap" data-go="factor/vo2">${sec("In Longevity", more("›"))}<div class="ks">Longevity uses the latest value for now.</div></a>
  </div>${Footer()}`;
  mount();
  view.querySelectorAll("[data-vr]").forEach((b) => (b.onclick = () => { vo2Range = +b.dataset.vr; store.set("vo2Range", vo2Range); render(); }));
}

// ---------- CHECK-IN (moved off Today in round 8; nobody had used it) ----------
function Checkin() {
  const n = M.days.slice(-60).filter((q) => q.checkin).length;
  view.innerHTML = back() + `<h1 class="ptitle">Morning check-in</h1><div class="cols">
  <section class="panel wide"><p class="ks">Optional. Two taps, energy and soreness, feed the readiness 7-day status: they catch days when HRV looks fine but you're worn out. ${n ? `${n} logged in the last 60 days.` : "None logged yet, so it's off the Today screen."}</p></section>
  ${M.today.checkin ? `<section class="panel wide"><b>Done today.</b> <span class="ks">Energy ${M.today.checkin.energy}, soreness ${M.today.checkin.soreness}.</span></section>` : CheckinCard()}
  </div>${Footer()}`;
  bindCheckin();
}

// ---------- ABOUT: how to read this app ----------
function About(sel) {
  view.innerHTML = back() + `<h1 class="ptitle">How to read Ember</h1><div class="cols">
  <a class="panel wide tap" data-go="howto">${sec("How to use it", more("›"))}<div class="ks">What to look at, and when.</div></a>
  <section class="panel wide"><div class="ex-h">Three rules the whole app follows</div>
    <ol class="rules"><li><b>One navigation rule.</b> The tabs (Today, Training, Lifestyle) are places; Lifestyle is a short hub whose rows (Longevity, Sleep, Movement, Heart &amp; health, Stress &amp; recharge, Body, Habits, Lifestyle week) each open their own page. Tapping any number, tile or chart opens that thing's own page, with Back to return. Nothing switches tab or expands in place. Two controls change a page in place. The date: the ‹ › arrows at the top of Today (and on day, night and metric pages) step through dates like a date picker, in place. And a view switch, only where one picture has two readings: the muscle map's Recovery | Hypertrophy switch recolours the same map. Pop-up sheets are used for three things only: Settings, the <span class="info static">i</span> explainers, and the coach (✦): a sheet you drag between peek, half and full height to see and use the page underneath. It holds only the coach's words and the chat. A push opens its own page with the coach on top. Links inside it open pages as usual. Back returns to the page you came from; from a push or a link, to that page's tab.</li>
    <li><b>Explanations on tap.</b> Your values, targets, normal bands and charts are always on the page, with your value placed on a good / ok / poor scale. The explanation (what it is, what to do about it, how it's calculated) sits behind the <span class="info static">i</span> next to a title, so pages stay light.</li>
    <li><b>Readable charts.</b> Every chart has a labelled axis with units, gridlines you can follow across, a ring on today and a caption saying how to read it. Each chart has one reference: where there's a shaded band (your normal or a good range), that band is it, with no average line on top. Charts without a band get a dashed "avg" line instead. Any other line has its own colour and is named in the caption.</li></ol></section>
  <section class="panel wide" id="about-coach"><div class="ex-h">The coach ✦</div><p class="ks">On Today, the ✦ chip in the date row follows your day: from waking until two hours after, your recovery and last night; then your day so far; and from your bedtime reminder, winding down and tonight's sleep need. Tap it to open the coach. Elsewhere the ✦ button stays small and nothing is worked out until you tap it, except on a workout, the first time you open Longevity after its weekly refresh, and the Health monitor when a signal is off, where it shows a one-line prompt. The weekly and monthly reports have their own summary. The coach is a sheet over the page: drag its bar between one line (peek), half and full height, and the page behind stays usable at peek and half. A push opens its page (Today, the session, tonight's bedtime) with the coach on top. The sheet holds only words and the chat; the numbers stay on the pages. Without AI, Ember's own code writes them from your numbers against your 30-day normal: the likely why, what it means for tonight, tomorrow and this week, and one thing worth considering, from a small set of research notes and the patterns in your own data, ending with a question you can answer in the ask box. None of that needs AI. With AI on (your own Anthropic key on the Worker; Sonnet 5.5, Opus 5.5 for the reports), the coach writes its own take with wider knowledge: any number it gives about you is checked against your data, and research figures are allowed only as general statements, attributed to the research. For the morning, your day so far, the evening and each workout it first looks through your history itself (recent days, sessions of the same kind, days that stood like today, and comparisons it asks Ember's code to run, which go through the same fluke guard as Patterns), and each of those is written once and stored. Anything that fails the check, times out or hits the $20 monthly cap falls back to Ember's own notes. Chat is the one part that only works with AI; it can run the same comparisons when you ask ("does padel after 8pm cost me sleep?"). Coaching, not diagnosis.</p></section>
  <section class="panel"><div class="ex-h">Colours</div><table class="kv"><tr><td><i class="sw" style="background:${COL.green}"></i>Readiness good</td><td>67+</td></tr><tr><td><i class="sw" style="background:${COL.amber}"></i>Readiness moderate</td><td>34–66</td></tr><tr><td><i class="sw" style="background:${COL.red}"></i>Readiness poor</td><td>below 34</td></tr><tr><td><i class="sw" style="background:${DOM.strain}"></i>Strain</td><td></td></tr><tr><td><i class="sw" style="background:${DOM.sleep}"></i>Sleep</td><td></td></tr><tr><td><i class="sw" style="background:${DOM.hr}"></i>Heart rate</td><td></td></tr><tr><td><i class="sw" style="background:${DOM.hrv}"></i>HRV</td><td></td></tr><tr><td><i class="sw" style="background:${DOM.bb}"></i>Body Battery</td><td></td></tr></table></section>
  <section class="panel"><div class="ex-h">Evidence badges</div><p>${badge("Established")} a published method used as published.</p><p>${badge("Adapted")} a published method with our inputs or thresholds.</p><p>${badge("Heuristic")} my own construction, no published validation: treat as a guide.</p><p>${badge("Presentation")} Garmin's number shown as is.</p><p class="ks">Every formula is in the <a class="link" data-go="formulas">formula log</a>.</p></section>
  <section class="panel wide"><div class="ex-h">Where the data comes from</div><p class="ks">Your Garmin data is pulled every 15 minutes, and again when you open the app if the last pull is over 10 minutes old. Garmin only has what your watch has synced to your phone, so "data up to" can lag by a few minutes to an hour. Heart rate outside workouts is every 2 minutes; Body Battery comes as about six turning points a day; Garmin shares no stress or sleep-stage timeline.</p></section>
  </div>${Footer()}`;
  const to = sel && $("#about-" + sel); if (to) requestAnimationFrame(() => to.scrollIntoView({ block: "start" }));
}

// ---------- NOTIFICATIONS (v10.0, v3 round 1) ----------
// Ember's own code decides and words every push (src/push.js); nothing here depends on AI. Settings live on the Worker so
// the cron can read them; the subscription is this phone's. The delivery log tells an Ember delay (sent late) from a phone
// delay (shown late): "sent" is when the Worker handed it to Google's push service, "shown" when this phone displayed it.
const PUSH_TXT = {
  morning: "Once last night's sleep lands in the morning sync (until 13:00). Opens this morning's brief: your numbers against your normal, the likely why and one move.",
  workout: "When a session lands, within 4 hours of it ending. Opens that session's brief; lifts get a Log sets button.",
  bedtime: "Every night, before your plan for tonight or, if you haven't planned, Ember's suggested bedtime. Opens tonight's brief with the bedtime card.",
  sunday: "Sunday from 09:00. Opens the Training week: last week's sessions, hard minutes and lifting against the week before.",
  sundayEve: "Sunday from 18:00, once this week's Longevity score has updated. Opens the Lifestyle week, with a Longevity button.",
  monthly: "The 1st of each month from 09:00. Opens the report for the month just ended.",
  nudge: "Off unless you turn it on. Rare by design: at most one a day and two a week. In the afternoon (15:30–19:00) only when you're close enough to today's strain window that a walk or short session would close it, a usual evening wouldn't, and you don't normally train later that day; or if you go past the window on a recovery day. Never within two hours of an after-workout notification, never in illness or travel mode, never in quiet hours. Opens your day so far.",
  weighin: "After the number of days you pick below without a new weight reading from Garmin (your scale or the Connect app), at the time you pick. Then once in each further stretch of that many days until a reading arrives. Opens Weight.",
};
const PUSH_NAME = { morning: "Morning", workout: "Workout", bedtime: "Bedtime", sunday: "Training week", sundayEve: "Lifestyle week", monthly: "Monthly", nudge: "Strain nudge", weighin: "Weigh-in", test: "Test" };
const WEIGH_DAYS = [3, 5, 7, 10, 14, 21, 30]; // v17.1: the same choices as src/push.js
const PUSH_DEFAULT = { cfg: { on: { morning: true, workout: true, bedtime: true, sunday: true, sundayEve: true, monthly: true, nudge: false, weighin: true }, lead: 90, quiet: { from: "23:00", to: "07:00" }, weigh: { days: 7, at: "08:00" } }, leads: [60, 90, 120], types: { morning: { name: "Morning: recovery ready", ready: true }, workout: { name: "After a workout", ready: true }, bedtime: { name: "Bedtime reminder", ready: true }, sunday: { name: "Sunday review + Longevity", ready: true }, monthly: { name: "Monthly report", ready: true }, nudge: { name: "Live strain nudge", ready: true }, weighin: { name: "Weigh-in reminder", ready: true } }, phones: [], log: [], key: null };
let PUSH = null;
const pushApi = async (path, body) => { const r = await fetch("/api/push" + path, body ? { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: { "x-view-token": token() } }); if (!r.ok) throw new Error("push " + r.status); return r.json(); };
const b64uToU8 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const deviceName = () => { const u = navigator.userAgent; const os = /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iOS" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : "Linux"; const br = /EdgA?\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : "Safari"; return `${os} · ${br}${matchMedia("(display-mode: standalone)").matches ? " · app" : ""}`; };
async function mySub() { if (!pushSupported()) return null; const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
// "Tonight" is the evening's date; planning after midnight (before 05:00) still means the night you're in
const eveDate = () => { const n = new Date(); return n.getHours() < 5 ? addDays(M.today.date, -1) : M.today.date; };
const planFor = (date) => SRC?.inputs?.bedplan?.[date]?.bed || null;
function savePlan(date, bed) {
  (SRC.inputs.bedplan ||= {})[date] = { bed, at: new Date().toISOString() };
  if (token() && !isSample()) fetch("/api/input", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ kind: "bedplan", key: date, value: { bed, at: new Date().toISOString() } }) }).catch(() => {});
}
const minOf = (s) => (s ? +s.slice(0, 2) * 60 + +s.slice(3, 5) : null);
const round5 = (m) => clock(Math.round(m / 5) * 5);
function planPanel(P) {
  const eve = eveDate(), plan = planFor(eve), sug = round5(P.bedtime), lead = PUSH?.cfg?.lead || 90;
  const rem = clock(minOf(plan || sug) - lead);
  return `<section class="panel" id="plan">${sec("Your plan for tonight", info("Planning tonight", `<p>The suggestion above is Ember's. <b>Your plan</b> is the time you mean to be in bed tonight; the bedtime reminder counts back from it (${lead} min before, set under Notifications).</p><p>Nights you don't plan use Ember's suggested bedtime, so the reminder comes every night either way.</p><p>Plans are kept in your data, one per night, so the reminder works with the app closed. Times before noon count as after midnight.</p>`))}
  <div class="row wrap planrow"><input type="time" id="pl-t" value="${plan || sug}" step="300" aria-label="Planned bedtime"><button class="btn" id="pl-save">${plan ? "Update plan" : "Plan this time"}</button><button class="btn ghost" id="pl-sug">Use suggested ${sug}</button></div>
  <div class="ks" id="pl-msg">${plan ? `Planned: bed at <b>${plan}</b>.` : `Not planned: the suggested ${sug} is used.`} Reminder around ${rem}${PUSH?.cfg?.on?.bedtime === false ? " (bedtime reminder is off)" : ""}. <a class="link" data-go="notify">Notifications ›</a> · <a class="link" data-go="journal">Evening journal ›</a></div></section>`;
}
function bindPlan(P) {
  const t = $("#pl-t"); if (!t) return; const eve = eveDate();
  const done = (bed) => { savePlan(eve, bed); Bedtime(); };
  $("#pl-save").onclick = () => { if (/^\d\d:\d\d$/.test(t.value)) done(t.value); };
  $("#pl-sug").onclick = () => done(round5(P.bedtime));
}
const tAgo = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? s + " s" : s < 3600 ? Math.round(s / 60) + " min" : (s / 3600).toFixed(1) + " h"; };
const tWhen = (ts) => { const d = new Date(ts), today = new Date().toDateString() === d.toDateString(); return (today ? "" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + " ") + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); };
function logRows(log) {
  if (!log.length) return `<div class="ks">Nothing sent yet. The first push goes when something is due, or tap “Send a test”.</div>`;
  return `<table class="kv plog"><tr class="lh"><td>Sent</td><td>Type</td><td>Result</td><td>Shown</td><td>Tapped</td></tr>${log.map((r) => {
    const late = r.due_at && r.sent_at - r.due_at > 20 * 60e3 ? ` <span class="ks">(due ${tWhen(r.due_at)})</span>` : "";
    const res = r.status === "sent" ? `<span class="c-green">sent</span>` : r.status === "skipped" ? `<span class="ks">skipped</span>` : r.status === "sending" ? `<span class="ks">sending</span>` : `<span class="c-bad">failed${r.code ? " " + r.code : ""}</span>`;
    return `<tr><td>${tWhen(r.sent_at)}${late}</td><td>${PUSH_NAME[r.type] || esc(r.type)}${r.detail ? `<div class="ks">${esc(r.detail).slice(0, 80)}</div>` : ""}</td><td>${res}</td><td>${r.shown_at ? `+${tAgo(r.shown_at - r.sent_at)}` : r.status === "sent" ? "–" : ""}</td><td>${r.clicked_at ? "✓" : ""}</td></tr>`; }).join("")}</table>`;
}
const SAMPLE_LOG = () => { const t = Date.now(), h = 3600e3; return [{ type: "workout", status: "sent", sent_at: t - 2 * h, due_at: t - 2 * h, shown_at: t - 2 * h + 4e3, clicked_at: t - 2 * h + 60e3 }, { type: "morning", status: "sent", sent_at: t - 9 * h, due_at: t - 9 * h, shown_at: t - 9 * h + 41 * 60e3 }, { type: "bedtime", status: "skipped", detail: "quiet hours", sent_at: t - 20 * h, due_at: t - 20 * h }, { type: "test", status: "failed", code: 410, detail: "subscription expired", sent_at: t - 30 * h }]; };
async function Notify() {
  const sample = isSample() || !token();
  view.innerHTML = back() + `<h1 class="ptitle">Notifications</h1><div class="loading">Loading…</div>`;
  if (!sample) { try { PUSH = await pushApi(""); rememberLead(); } catch (e) { PUSH = { ...PUSH_DEFAULT, err: String(e.message) }; } } else PUSH = { ...PUSH_DEFAULT, log: SAMPLE_LOG() };
  if (location.hash.slice(1) !== "notify") return;
  const C = PUSH.cfg, sub = await mySub().catch(() => null), perm = "Notification" in window ? Notification.permission : "unsupported";
  const installed = matchMedia("(display-mode: standalone)").matches;
  const phoneTxt = !pushSupported() ? "This browser can't receive web push. On Android use Chrome, and add Ember to the home screen."
    : sample ? "Sample mode: open your private link on this phone first, then come back here to switch notifications on."
    : !PUSH.key ? "The server's push keys aren't set yet, so nothing can be sent."
    : perm === "denied" ? "Notifications are blocked for Ember. Android Settings → Apps → Ember (or Chrome) → Notifications → Allow, then come back."
    : sub ? "On for this phone." : "Off for this phone.";
  info("Notifications", `<p><b>What they are.</b> Short prompts that open the right page: your recovery in the morning, a session after it lands, a bedtime reminder, and the Sunday review. The figures stay in the app.</p><p><b>No AI needed.</b> Ember's own code decides when each one is due, writes it and picks the page. A later version may add an AI line; if that fails or is switched off, the same push still goes out.</p><p><b>Timing.</b> Ember checks every 15 minutes, so a push can arrive up to about 15 minutes after its moment (bedtime reminders go at the first check within 7 minutes of their time). Quiet hours hold a push back; if its moment has passed by the time they end, it's skipped and logged.</p><p><b>Delivery log.</b> <i>Sent</i> is when Ember handed it to Google's push service. <i>Shown</i> is how long after that this phone displayed it: if it's minutes, the phone (battery saving) held it back; if a push is missing or late in <i>Sent</i>, it's Ember.</p><p><b>Xiaomi / HyperOS.</b> If pushes arrive late: Settings → Apps → Chrome → Battery saver → No restrictions, and Autostart on.</p>`, true);
  const sw = (k) => { const t = PUSH.types[k]; return `<label class="f tgl"><span><b>${esc(t.name)}</b><span class="ks">${t.ready ? PUSH_TXT[k] || "" : "Not yet: " + esc(t.later || "")}</span></span><input type="checkbox" data-pt="${k}" ${C.on[k] && t.ready ? "checked" : ""} ${t.ready && !sample ? "" : "disabled"}></label>`; };
  view.innerHTML = back() + `<h1 class="ptitle">Notifications</h1><div class="cols">
  <section class="panel"><div class="sec"><span>This phone</span></div><div class="notice ${sub && !sample ? "ok" : ""}">${phoneTxt}${!installed && pushSupported() && !sample ? " Tip: install Ember (Chrome ⋮ → Add to home screen) so taps open the app." : ""}</div>
    <div class="row wrap" style="gap:8px">${sub && !sample ? `<button class="btn" id="pn-test">Send a test</button><button class="btn ghost" id="pn-off">Turn off on this phone</button>` : `<button class="btn" id="pn-on" ${!pushSupported() || sample || !PUSH.key || perm === "denied" ? "disabled" : ""}>Turn on notifications</button>`}</div><div class="ks" id="pn-msg"></div>
    ${PUSH.phones?.length ? `<div class="ks" style="margin-top:8px">Phones with notifications: ${PUSH.phones.filter((p) => !p.off && !p.gone).map((p) => esc(p.device || p.id)).join(", ") || "none"}</div>` : ""}</section>
  <section class="panel"><div class="sec"><span>What to send</span></div>${Object.keys(PUSH.types).map(sw).join("")}</section>
  <section class="panel"><div class="sec"><span>Bedtime reminder</span></div>
    <div class="f"><span>How long before bed</span><div class="seg" id="pn-lead">${PUSH.leads.map((l) => `<button data-l="${l}" class="${C.lead === l ? "on" : ""}" ${sample ? "disabled" : ""}>${l} min</button>`).join("")}</div></div>
    <a class="howto tap" data-go="bedtime"><span>Plan tonight's bedtime</span><span class="more">›</span></a></section>
  <section class="panel"><div class="sec"><span>Weigh-in reminder</span></div>${(() => { const lw = (SRC?.weight || []).slice(-1)[0]; return `<div class="ks">${lw ? `Your last weigh-in: ${dlong(lw.date)} (${Math.round((Date.parse(M.today.date) - Date.parse(lw.date)) / 864e5)} days ago).` : "No weigh-in from Garmin yet."}</div>`; })()}
    <div class="f"><span>After how many days without one</span><div class="seg" id="pn-wd">${WEIGH_DAYS.map((x) => `<button data-x="${x}" class="${(C.weigh?.days ?? 7) === x ? "on" : ""}" ${sample ? "disabled" : ""}>${x}</button>`).join("")}</div></div>
    <div class="f"><span>Time it shows</span><input type="time" id="pn-wt" value="${C.weigh?.at || "08:00"}" step="300" ${sample ? "disabled" : ""}></div>
    <div class="ks">Switch it on or off under What to send.</div></section>
  <section class="panel"><div class="sec"><span>Quiet hours</span></div><div class="ks">Nothing is sent between these times; a push that falls inside waits until they end, or is skipped if its moment has passed.</div>
    <div class="f"><span>From</span><input type="time" id="pn-qf" value="${C.quiet.from}" step="300" ${sample ? "disabled" : ""}></div><div class="f"><span>To</span><input type="time" id="pn-qt" value="${C.quiet.to}" step="300" ${sample ? "disabled" : ""}></div></section>
  <section class="panel wide"><div class="sec"><span>Delivery log</span>${sample ? `<span class="more">example rows (sample mode)</span>` : ""}</div>${logRows(PUSH.log)}
    <p class="ks">Newest first. <b>Sent</b>: when Ember sent it (“due” shows if it went over 20 min late). <b>Shown</b>: how long after sending this phone displayed it; minutes here mean the phone held it back. <b>Tapped</b>: you opened it.${PUSH.err ? " Couldn't load: " + esc(PUSH.err) : ""}</p></section>
  </div>${Footer()}`;
  if (sample) return;
  const msg = (t) => { const m = $("#pn-msg"); if (m) m.textContent = t; };
  const saveCfg = async (patch) => { PUSH.cfg = { ...PUSH.cfg, ...patch, on: { ...PUSH.cfg.on, ...(patch.on || {}) }, quiet: { ...PUSH.cfg.quiet, ...(patch.quiet || {}) } }; try { PUSH.cfg = (await pushApi("/cfg", { cfg: PUSH.cfg })).cfg; } catch { msg("Couldn't save: no connection?"); } };
  view.querySelectorAll("[data-pt]").forEach((el) => (el.onchange = () => saveCfg({ on: { [el.dataset.pt]: el.checked } })));
  view.querySelectorAll("#pn-lead button").forEach((b) => (b.onclick = () => { saveCfg({ lead: +b.dataset.l }); view.querySelectorAll("#pn-lead button").forEach((x) => x.classList.toggle("on", x === b)); }));
  view.querySelectorAll("#pn-wd button").forEach((b) => (b.onclick = () => { saveCfg({ weigh: { ...(PUSH.cfg.weigh || {}), days: +b.dataset.x } }); view.querySelectorAll("#pn-wd button").forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#pn-wt").onchange = (e) => e.target.value && saveCfg({ weigh: { ...(PUSH.cfg.weigh || {}), at: e.target.value } });
  $("#pn-qf").onchange = (e) => e.target.value && saveCfg({ quiet: { from: e.target.value } });
  $("#pn-qt").onchange = (e) => e.target.value && saveCfg({ quiet: { to: e.target.value } });
  const on = $("#pn-on"); if (on) on.onclick = async () => {
    try {
      msg("Asking for permission…"); const p = await Notification.requestPermission(); if (p !== "granted") { msg("Permission not given, so nothing can be shown."); return; }
      const reg = await navigator.serviceWorker.ready;
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(PUSH.key) });
      await pushApi("/sub", { sub: s.toJSON(), device: deviceName() }); msg("On. Sending a test…");
      await pushApi("/test", {}); Notify();
    } catch (e) { msg("Couldn't switch on: " + e.message); }
  };
  const off = $("#pn-off"); if (off) off.onclick = async () => { try { const s = await mySub(); if (s) { await pushApi("/unsub", { endpoint: s.endpoint }); await s.unsubscribe(); } } catch {} Notify(); };
  const tb = $("#pn-test"); if (tb) tb.onclick = async () => { tb.disabled = true; msg("Sending…"); try { const r = await pushApi("/test", {}); msg(r.results?.every((x) => x.ok) ? "Sent. It should appear within a few seconds." : "Failed: " + (r.results?.map((x) => x.code || x.detail).join(", ") || r.error)); } catch (e) { msg("Failed: " + e.message); } setTimeout(Notify, 4000); };
}

// ---------- WEEKLY PLANS (v14.0, v4 round 1) ----------
// The engine is public/plan.js (pure; the Worker uses it from round 2). A plan is configuration: D1 input kind "plan", one
// row per plan, never deleted (a replaced plan is kept with end + endHow). Sample mode keeps everything in memory.
// Pages: #plan (this week + weeks met), #piece/<i> (one piece, its own chart), #planedit (the builder), #planedit/confirm
// (replace step), #planedit/end (end step). The Today card and the weekly review's Plan section link here.
const PLAN_COL = COL.teal;
const planInp = () => SRC?.inputs?.plan || {};
const pctx = () => planCtx(M, SRC?.inputs?.journal || {}, jconf().custom);
const thePlan = () => currentPlan(planInp());
const ST_TXT = { met: "Met", on: "On track", todo: "To do", behind: "Behind", missed: "Missed", replaced: "Replaced", ended: "Ended", paused: "Paused", off: "–" };
const ST_C = { met: COL.green, on: COL.green, todo: COL.blue, behind: COL.amber, out: COL.amber, missed: COL.amber, replaced: COL.muted, ended: COL.muted, paused: COL.muted, off: COL.muted };
const stPill = (st, txt) => `<span class="ppill" style="color:${ST_C[st] || COL.muted};border-color:${ST_C[st] || COL.muted}">${txt || ST_TXT[st] || PIECE_STATE[st] || st}</span>`;
const secName = (k) => SECTIONS.find((s) => s.k === k)?.name || k;
const wkLbl = (ws) => `${short(ws)}–${short(addDays(ws, 6))}`;
// v14.2 (Steven 20 Nov 18:04: "all a brown/grey list, needs a bit more visual separation … and clearer titles"): each section
// has its own colour and icon from Ember's palette, every piece is its own tile with a plain name, its aim, then the week's
// value and your usual as secondary lines.
const SEC_UI = { metrics: { c: COL.blue, ic: '<path d="M3 20h18M6 16v-5M11 16V6M16 16v-8M21 16v-3"/>' }, behaviours: { c: COL.violet, ic: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>' }, activities: { c: COL.soft, ic: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>' } };
const secIcon = (k, sz = 16) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SEC_UI[k]?.ic || ""}</svg>`;
const secOpen = (k, cls = "") => `<section class="panel psec ${cls}" style="--sc:${SEC_UI[k]?.c || COL.muted}">`;
const secHead = (k, right = "", sub = "") => `<div class="psec-h"><span class="psec-ic">${secIcon(k, 18)}</span><div class="psec-t"><b>${esc(secName(k))}</b>${sub ? `<div class="ks">${sub}</div>` : ""}</div>${right}</div>`;
const secTag = (k) => `<span class="ptag" style="--sc:${SEC_UI[k]?.c || COL.muted}">${secIcon(k, 12)}${esc(secName(k))}</span>`;
const cj = () => ({ custom: jconf().custom });
const pTitle = (p) => pieceTitle(p, cj());
const usualTxt = (p, C, wk = true) => { const D = pieceDef(p.type), UI = usualInfo(p, C), u = UI.med; if (u == null) return D.journal ? "not logged yet" : "no data yet";
  if (u === 0 && UI.withAny && !D.restLike) return wk ? `none most weeks (some in ${UI.withAny} of the last ${UI.weeks})` : `some in ${UI.withAny} of ${UI.weeks} weeks`;
  if (u === 0 && !D.journal) return wk ? `none in the last ${UI.weeks} weeks` : "none lately";
  const num = f1(u).replace(/\.0$/, ""), pw = wk ? " a week" : "";
  return D.kind === "count" ? `${num} ${u === 1 ? D.unit.replace(/s$/, "") : D.unit}${pw}` : p.type === "act" ? `${num}${pw}` : D.kind === "total" ? `${f0(u)} min${pw}` : D.kind === "avg" ? `${D.fmt(u)}${wk ? (p.type === "steps" ? " a day" : " a night") : ""}` : D.fmt(u); };
// A piece as a tile: name + state, aim, progress bar, this week's line, your usual. tap = opens its page.
const pTile = (x, C, tap = true) => `<${tap ? `a class="ptile tap" data-go="piece/${x.i}"` : `div class="ptile"`}><div class="row sp"><span class="pt">${esc(pTitle(x.p))}</span>${stPill(x.r.state)}</div>
  <div class="pa">Aim: ${esc(aimTxt(x.p))}</div>${pBar(x.r)}<div class="pnow">${esc(paceLine(x, C))}</div><div class="ks">Your usual: ${esc(usualTxt(x.p, C))}</div></${tap ? "a" : "div"}>`;
// progress of one piece as a bar: what you have against the (scaled) target
const pBar = (r) => { const D = pieceDef(r.type); if (r.has == null || !r.target) return "";
  const fr = D.kind === "count" || D.kind === "total" ? r.has / r.target : Math.min(1.2, r.has / r.target);
  return `<div class="lbar pl"><i style="width:${Math.max(3, Math.min(100, fr * 100))}%;background:${ST_C[r.state] || PLAN_COL}"></i></div>`; };
function planCard(live) {
  const P = thePlan();
  if (!live) return "";
  if (!P) return "";
  const W = evalWeek(P, weekStartOf(M.today.date), pctx());
  // v18.0 (mock-up): only today's pieces, the ones today can still count towards; the whole week is on the Plan page
  const TP = todayPieces(W), pace = W.status === "behind" ? "behind pace" : "on pace";
  const head = W.status === "paused" ? "Paused (illness/travel mode)" : W.status === "met" ? `All ${W.n} done this week` : TP.length ? `${TP.length}<small>to do today · ${pace}</small>` : `Nothing left for today<small>${W.onTrack} of ${W.n} on track</small>`;
  return `<a class="panel tap planc" data-go="plan"><div class="row sp"><span class="clbl">Plan, today's pieces</span>${more("›")}</div>
    <div class="row sp"><span class="hv sm">${head}</span>${stPill(W.status)}</div>
    <div class="pmini">${TP.map((x) => `<span style="--sc:${SEC_UI[x.p.sec]?.c}"><i style="background:${ST_C[x.r.state]}"></i>${esc(pieceDef(x.p.type).short(x.p.v, cj()))}</span>`).join("")}</div></a>`;
}
function Plan() {
  const P = thePlan(), C = pctx(), H = planHistory(planInp(), C);
  info("Weekly plan", `<p><b>What it is.</b> A few habits you pick for the week, each measured on its own from what Ember already records (the evening journal is the only thing you enter). The week is met when every piece is met. It's guidance: nothing nags you.</p>
    <p><b>Three kinds of piece.</b> <b>Metrics</b>: numbers you drive directly (sleep, steps, training minutes). <b>Behaviours</b>: from your evening journal (e.g. no alcohol on 5 evenings). <b>Activities</b>: recorded sessions by type (e.g. 2 padel sessions). Results like HRV, resting HR or VO₂ max aren't pieces: they're what the habits aim to move.</p>
    <p><b>Weeks.</b> Sunday to Saturday. Sleep pieces count the nights that end Sunday to Saturday morning, so the week is complete at the end of Saturday. Starting mid-week makes a part week: day counts and weekly totals scale to the days left. Averages don't scale.</p>
    <p><b>On track</b> means one thing everywhere (the header, each section and each piece): you're at or ahead of an even pace for the days gone. A piece you haven't started yet is on track while nothing is due yet; for an average (sleep hours, steps) it's on track while the average so far meets the aim. <b>Behind</b> means you can still make it. <b>Out of reach</b> means not enough days are left for that piece.</p>
    <p><b>Illness / travel mode</b> pauses the plan: those days leave the week and the targets scale down with them. Replacing or ending a plan mid-week closes that week as "replaced", never "missed".</p>`);
  if (!P) {
    view.innerHTML = back() + `<h1 class="ptitle">Weekly plan</h1><div class="cols">
    <section class="panel wide"><div class="kv sm">No plan yet.</div><p class="ks">Pick up to ${MAX_PIECES} habits for the week from three sections: Metrics (sleep, steps, training minutes), Behaviours (your journal) and Activities (sessions by type). Each is measured from your data; the week is met when all are.</p>
      <button class="btn wide" id="pl-new">Create a plan</button></section>
    ${H.weeks.length ? planWeeksPanel(H) : ""}</div>${Footer()}`;
    $("#pl-new").onclick = () => { planDraft = null; go("planedit"); };
    return;
  }
  const ws = weekStartOf(M.today.date), W = evalWeek(P, ws, C), recent = H.scored.slice(0, 8);
  const head = W.status === "paused" ? "Paused" : W.status === "met" ? `All ${W.n} done` : `${W.onTrack} of ${W.n} on track`;
  const bySec = SECTIONS.map((s) => [s, W.pieces.map((x, i) => ({ ...x, i })).filter((x) => x.p.sec === s.k)]).filter(([, l]) => l.length);
  view.innerHTML = back() + `<h1 class="ptitle">Weekly plan</h1><div class="cols">
  <section class="panel hero-d" style="--acc:${PLAN_COL}"><div class="row sp"><div><div class="kl">This week · ${wkLbl(ws)}</div><div class="huge">${head}</div>
      <div class="ks">${W.part ? "Part week: targets scaled to the days in the plan. " : ""}${W.pieces.some((x) => x.r.rows.some((r) => r.away)) ? "Illness/travel days are left out. " : ""}Plan since ${dlong(P.start)}.</div>${P.goal ? `<div class="pgoal">Aiming at: <b>${esc(P.goal)}</b></div>` : ""}</div>${stPill(W.status)}</div></section>
  ${bySec.map(([s, l]) => `${secOpen(s.k)}${secHead(s.k, `<span class="psec-n">${l.filter((x) => x.r.state === "met" || x.r.state === "on").length} of ${l.length} on track</span>`)}${l.map((x) => pTile(x, C)).join("")}</section>`).join("")}
  <section class="panel">${sec("Weeks met", info("Weeks met", "<p>Full Sun–Sat weeks where every piece was met. Weeks you replaced or ended the plan, and weeks paused by illness/travel mode, aren't counted either way.</p>"))}<div class="kv sm">${recent.length ? `${recent.filter((w) => w.status === "met").length}<small> of the last ${recent.length}</small>` : "–"}</div>
    <div class="ks">${recent.length ? "Full weeks scored met or missed. Replaced, ended and paused weeks aren't counted." : "Your first week is scored at the end of Saturday."}</div></section>
  ${H.weeks.length ? planWeeksPanel(H) : ""}
  <section class="panel wide"><div class="row wrap" style="gap:8px"><button class="btn" id="pl-edit">Edit or replace plan</button><button class="btn ghost" id="pl-end">End plan</button></div>
    <div class="ks" style="margin-top:8px">Any change starts a new plan from today and keeps this one in your history; you confirm it first.</div></section>
  </div>${Footer()}`;
  $("#pl-edit").onclick = () => { planDraft = null; go("planedit"); };
  $("#pl-end").onclick = () => { go("planedit/end"); };
}
function planWeeksPanel(H) {
  return `<section class="panel wide">${sec("Past weeks")}<table class="kv ptab">${H.weeks.slice(0, 8).map((w) => `<tr><td>${wkLbl(w.ws)}${w.part ? ` <span class="ks">part</span>` : ""}</td><td>${w.status === "paused" || w.status === "off" ? "" : `${w.met} of ${w.n} pieces`}</td><td>${stPill(w.status)}</td></tr>`).join("")}</table></section>`;
}
// One piece: this week day by day, and its weekly value over 12 weeks against the target (the target zone is the chart's one band).
function PlanPiece(arg) {
  const P = thePlan(), i = +arg, p = P?.pieces?.[i]; if (!p) { NotFound("That plan piece isn't in your current plan."); return; }
  const D = pieceDef(p.type), C = pctx(), ws0 = weekStartOf(M.today.date), x = { p, r: evalWeek(P, ws0, C).pieces[i].r };
  const weeks = Array.from({ length: 12 }, (_, k) => addDays(ws0, -7 * (11 - k))).filter((w) => w >= weekStartOf(M.days[0].date));
  const vals = weeks.map((w) => weekValue(p, w, C)), tgt = D.kind === "count" ? p.v.n : p.type === "act" ? p.v.n : p.v.x, u = usual(p, C);
  const fmtW = D.kind === "count" ? (v) => f0(v) : D.fmt, unit = D.kind === "count" ? D.unit : D.type === "sleepAvg" ? "h" : D.type === "act" ? "sessions" : D.unit;
  const yv = D.type === "sleepAvg" ? (v) => (v == null ? null : v / 60) : (v) => v;
  const hi = Math.max(tgt, ...vals.filter((v) => v != null)) * (D.kind === "count" ? 1 : 1.15);
  charts.pp = (w) => chart({ w, x: weeks, h: 210, yMin: D.kind === "end" ? Math.min(60, ...vals.filter((v) => v != null)) : 0, yMax: D.kind === "count" ? 7 : undefined, fmt: D.type === "sleepAvg" ? f1 : f0, unit,
    bands: [{ lo: yv(tgt), hi: yv(D.kind === "count" ? 7 : hi), c: COL.green, op: 0.14 }],
    series: [{ v: vals.map(yv), bars: true, c: PLAN_COL, label: D.kind === "count" ? D.unit : "all days", fmt: (v) => (D.type === "sleepAvg" ? hmL(v * 60) : fmtW(v)), colorFn: (v, k) => (weeks[k] < P.start ? COL.muted : v != null && v >= yv(tgt) - 1e-9 ? COL.green : PLAN_COL) }],
    you: weeks.length - 1, youLabel: "week so far, all days", xticks: Math.min(3, weeks.length - 1), xfmt: (s, f) => (f ? "Week of " + dlabel(s) : short(s)),
    caption: `Each bar is one week (Sun–Sat), counting every day of that week whether or not a plan was running; the ring is this week so far, all days. The plan's own count (only the days since it started) is at the top. The green band is the target (${esc(D.label(p.v, C))}) and up. Green bars met it; grey bars are before this plan started.` });
  const rows = x.r.rows.map((r) => { const d = r.d, v = r.val;
    const shown = D.journal ? "" : D.kind === "count" ? (d && !r.future ? (D.fmtDay ? D.fmtDay(d) : "") : "") : v != null ? D.fmt(v) : r.future ? "" : "–";
    const mark = !r.covered ? `<span class="ks">not in plan</span>` : r.away ? `<span class="ks">paused</span>` : r.future ? `<span class="ks">to come</span>` : D.kind === "count" ? (v === true ? `<b class="c-green">✓</b>` : v === false ? `<span class="ks">✗</span>` : `<span class="ks">${D.journal ? "not logged" : "no data"}</span>`) : "";
    return `<tr${d ? ` class="tap" data-go="${D.journal ? "journal/" + r.date : "day/" + r.date}"` : ""}><td>${wday(r.date)} ${short(r.date)}</td><td>${shown}</td><td>${r.isToday && !mark.includes("✓") ? `<span class="ks">today</span> ` : ""}${mark}</td></tr>`; }).join("");
  view.innerHTML = back() + `<h1 class="ptitle">${esc(pTitle(p))}</h1><div class="ks psub">${secTag(p.sec)} Aim: ${esc(aimTxt(p))}</div><div class="cols">
  <section class="panel hero-d" style="--acc:${SEC_UI[p.sec]?.c || PLAN_COL}"><div class="row sp"><div><div class="kl">This week · ${wkLbl(ws0)}</div><div class="huge">${x.r.has == null ? (x.r.sofar != null ? `${D.fmt(x.r.sofar)}<small> today so far</small>` : "–") : D.kind === "count" ? `${x.r.has}<small> of ${x.r.target}</small>` : D.kind === "total" ? `${fmtW(x.r.has)}<small> of ${fmtW(x.r.target)}</small>` : D.fmt(x.r.has)}</div>
    <div class="ks">${esc(paceLine(x, C))}</div></div>${stPill(x.r.state)}</div>${pBar(x.r)}</section>
  ${explain({ what: `${esc(D.label(p.v, C))}. ${esc(D.from)}`, todo: D.kind === "count" ? "Each day or evening that meets it is a tick; the week is met at the target. Behind just means fewer ticks than an even pace so far." : "The week is met when the total (or the average) reaches the target by the end of Saturday.", how: { inputs: { "Your usual (median of the last 8 full weeks)": usualTxt(p, C), "Target this week": fmtW(x.r.target), "Days in the plan this week": x.r.nAct } } })}
  <section class="panel wide">${sec("Last 12 weeks")}${slot("pp")}<div class="ks">Your usual: <b>${esc(usualTxt(p, C))}</b> (median of the last 8 full weeks).</div></section>
  <section class="panel">${sec("This week, day by day")}<table class="kv ptab">${rows}</table></section>
  <a class="panel tap" data-go="${D.go}">${sec("Where it comes from", more("›"))}<div class="ks">${esc(D.from)}</div></a>
  </div>${Footer()}`;
  mount();
}
// The builder. planDraft holds the pieces being edited (memory only) until he starts or confirms the plan.
let planDraft = null;
const draftNew = () => ({ pieces: (thePlan()?.pieces || []).map((p) => ({ ...p, v: { ...p.v } })), goal: thePlan()?.goal || null, source: "picked" });
function QUICK(C) {
  const s = (t, extra) => suggestPiece(t, C, extra), up = (t, extra) => stepUp(s(t, extra));
  return [
    ["Better sleep", "A little more sleep, a regular bedtime, caffeine cut-off.", () => [up("sleepAvg"), s("asleepBy", { n: 5 }), s("jno", { k: "caffeine", n: 5 })]],
    ["Fitness", "One step more hard work, sessions as usual.", () => [up("z45"), s("act", { cat: "any" }), s("steps")]],
    ["Stronger", "Two strength sessions and a bit more lifting time.", () => [{ ...s("act", { cat: "strength" }), v: { cat: "strength", n: Math.max(2, s("act", { cat: "strength" }).v.n) } }, up("strengthMin")]],
    ["Recover week", "Rest days, more sleep, no alcohol.", () => [s("restDays", { n: 2 }), up("sleepAvg"), s("jno", { k: "alcohol", n: 6 })]],
  ];
}
function PlanEdit(step) {
  const cur = thePlan(), C = pctx();
  if (step === "end") return PlanEnd(cur);
  if (!planDraft) planDraft = draftNew();
  if (step === "confirm") return PlanConfirm(cur, C);
  const D0 = planDraft.pieces, full = D0.length >= MAX_PIECES, have = new Set(D0.map(pieceKey)), J = jconf();
  const cats = Object.keys(ACT_CATS).filter((k) => k === "any" || M.days.slice(-180).some((d) => d.acts.some((a) => a.cat === k)));
  const jItems = [...JOURNAL_CATALOG, ...J.custom];
  const opt = (f, val) => {
    if (f.journal) return JOURNAL_SECTIONS.map(([sk, sn]) => [sn, jItems.filter((j) => j.s === sk)]).filter(([, l]) => l.length).map(([sn, l]) => `<optgroup label="${esc(sn)}">${l.map((j) => `<option value="${j.k}" ${j.k === val ? "selected" : ""}>${esc(j.name)}</option>`).join("")}</optgroup>`).join("") + (J.custom.length ? `<optgroup label="Your own">${J.custom.map((j) => `<option value="${j.k}" ${j.k === val ? "selected" : ""}>${esc(j.name)}</option>`).join("")}</optgroup>` : "");
    if (f.cats) return cats.map((k) => `<option value="${k}" ${k === val ? "selected" : ""}>${ACT_CATS[k][2]}</option>`).join("");
    const o = []; for (let v = f.min; v <= f.max + 1e-9; v += f.step) o.push(`<option value="${v}" ${Math.abs(v - val) < 1e-9 ? "selected" : ""}>${esc(f.fmt(v))}</option>`); return o.join("");
  };
  const row = (p, i) => { const D = pieceDef(p.type);
    return `<div class="ptile pedit" style="--sc:${SEC_UI[p.sec]?.c}"><div class="row sp"><span>${secTag(p.sec)}</span><button class="btn ghost sm" data-rm="${i}" aria-label="Remove ${esc(pTitle(p))}">Remove</button></div>
      <div class="pt">${esc(pTitle(p))}</div><div class="pa">Aim: ${esc(aimTxt(p))}</div><div class="ks">Your usual: ${esc(usualTxt(p, C))}</div>
      <div class="row wrap pfields">${D.fields.map((f) => `<label class="pf"><span>${f.label}</span><select data-pi="${i}" data-pk="${f.k}">${opt(f, p.v[f.k])}</select></label>`).join("")}</div></div>`; };
  const pickBtn = (D) => { const sample = suggestPiece(D.type, C), dup = !D.journal && D.type !== "act" && have.has(pieceKey(sample));
    return `<button class="btn ghost pick" data-add="${D.type}" ${full || dup ? "disabled" : ""}><span class="padd" aria-hidden="true">${dup ? "✓" : "+"}</span><span>${esc(D.pick)}</span><span class="ks">${dup ? "in your plan" : D.journal ? "from your journal" : "usual " + esc(usualTxt(sample, C, false))}</span></button>`; };
  const W = planWarnings(D0, C, M), newJ = D0.filter((p) => pieceDef(p.type).journal && !J.tracked.includes(p.v.k)).map((p) => journalItem(p.v.k, J.custom).name);
  const same = cur && JSON.stringify(cur.pieces) === JSON.stringify(cleanPlan(D0, C));
  info("Building a plan", `<p>Pick up to ${MAX_PIECES} pieces. Each starts at your usual (the median of your last 8 full weeks); change the value with its picker. A piece above your usual is a new habit: one at a time sticks best, and Ember says so, but never stops you.</p><p>Nothing is saved until you press Start (or Review and replace, then confirm).</p>`);
  view.innerHTML = back() + `<h1 class="ptitle">${cur ? "Edit your plan" : "Build your plan"}</h1><div class="cols">
  <section class="panel wide pyours" style="--acc:${PLAN_COL}">${sec(`Your plan · ${D0.length} of ${MAX_PIECES} pieces`)}${planDraft.goal ? `<div class="pgoal">Aiming at: <b>${esc(planDraft.goal)}</b>${planDraft.source === "ai" ? " · drafted by the coach" : planDraft.source === "longevity" ? " · from your biggest longevity lever" : ""}</div>` : ""}${D0.length ? D0.map(row).join("") : `<div class="ks">Nothing picked yet. Add pieces below, or start from one of the quick starts.</div>`}
    ${W.length ? `<div class="notice" style="margin-top:10px">${W.map(esc).join("<br>")}</div>` : ""}
    ${newJ.length ? `<div class="ks" style="margin-top:8px">Adds to your evening journal: ${newJ.map(esc).join(", ")}. It stays tracked after the plan ends.</div>` : ""}
    <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn" id="pe-go" ${!D0.length || same ? "disabled" : ""}>${cur ? "Review and replace" : "Start this plan"}</button>${D0.length ? `<button class="btn ghost" id="pe-clear">Clear</button>` : ""}</div>
    <div class="ks">${same ? "No changes yet." : cur ? "You'll see both plans before anything changes." : `Starts today (${dlong(M.today.date)}): this week is a part week.`}</div></section>
  ${!D0.length ? `<section class="panel wide">${sec("Quick starts")}${QUICK(C).map(([n, t], k) => `<button class="btn ghost pick qs" data-q="${k}"><span>${n}</span><span class="ks">${t}</span></button>`).join("")}<div class="ks">Built from your own last 8 weeks. You can change every piece before starting.</div></section>` : ""}
  ${D0.length < MAX_PIECES ? `<h2 class="psec-title">Add a piece</h2>` : ""}
  ${SECTIONS.map((s) => `${secOpen(s.k)}${secHead(s.k, "", esc(s.txt))}${[...new Set(CATALOG.filter((D) => D.sec === s.k).map((D) => D.grp))].map((g) => `${s.k === "metrics" ? `<div class="jsec">${g}</div>` : ""}${CATALOG.filter((D) => D.sec === s.k && D.grp === g).map(pickBtn).join("")}`).join("")}</section>`).join("")}
  </div>${Footer()}`;
  const redraw = () => PlanEdit();
  view.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { planDraft.pieces.splice(+b.dataset.rm, 1); redraw(); }));
  view.querySelectorAll("[data-pi]").forEach((s) => (s.onchange = () => { const p = planDraft.pieces[+s.dataset.pi], f = pieceDef(p.type).fields.find((q) => q.k === s.dataset.pk); p.v[s.dataset.pk] = f.journal || f.cats ? s.value : +s.value; redraw(); }));
  view.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => { if (planDraft.pieces.length >= MAX_PIECES) return; const t = b.dataset.add, D = pieceDef(t);
    let extra = {}; if (D.journal) { const taken = new Set(planDraft.pieces.filter((p) => pieceDef(p.type).journal).map((p) => p.v.k)); const pool = t === "jno" ? [...J.tracked.filter((k) => AVOID.has(k)), ...AVOID] : [...J.tracked.filter((k) => !AVOID.has(k) && k !== "ill" && k !== "travel"), "stretch", "reading", "winddown", "meditation"]; extra.k = pool.find((k) => !taken.has(k)) || pool[0]; }
    if (t === "act") { const taken = new Set(planDraft.pieces.filter((p) => p.type === "act").map((p) => p.v.cat)); extra.cat = cats.find((k) => !taken.has(k)) || "any"; }
    planDraft.pieces.push(suggestPiece(t, C, extra)); redraw(); }));
  view.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { planDraft.pieces = cleanPlan(QUICK(C)[+b.dataset.q][2](), C); redraw(); }));
  const go = $("#pe-go"); if (go) go.onclick = () => { if (cur) go("planedit/confirm"); else commitPlan(); };
  const cl = $("#pe-clear"); if (cl) cl.onclick = () => { planDraft.pieces = []; redraw(); };
}
// Writes the new plan (and closes the old one as replaced), adds journal behaviours it needs to My journal.
function commitPlan() {
  const C = pctx(), pieces = cleanPlan(planDraft?.pieces, C); if (!pieces.length) return;
  for (const [k, v] of startPlan(planInp(), pieces, M.today.date, new Date().toISOString(), { source: planDraft?.source || "picked", goal: planDraft?.goal })) saveIn("plan", k, v);
  const J = jconf(), add = pieces.filter((p) => pieceDef(p.type).journal && !J.tracked.includes(p.v.k)).map((p) => p.v.k);
  if (add.length) saveConf({ tracked: [...J.tracked, ...new Set(add)], custom: J.custom });
  planDraft = null; done("plan");
}
function PlanConfirm(cur, C) {
  const next = cleanPlan(planDraft.pieces, C); if (!cur || !next.length) { go("planedit", { replace: true }); return; }
  const list = (ps) => ps.map((p) => `<li>${secTag(p.sec)}<span><b>${esc(pTitle(p))}</b><span class="ks"> · ${esc(aimTxt(p))}</span></span></li>`).join("");
  view.innerHTML = back() + `<h1 class="ptitle">Replace your plan?</h1><div class="cols">
  <section class="panel">${sec("Current plan · since " + short(cur.start))}<ul class="plist">${list(cur.pieces)}</ul></section>
  <section class="panel" style="--acc:${PLAN_COL}">${sec("New plan · from today")}<ul class="plist">${list(next)}</ul></section>
  <section class="panel wide"><p class="ks">The new plan starts today, ${dlong(M.today.date)}, as a part week. This week closes for the old plan as <b>replaced</b>, never missed. The old plan stays in your history.</p>
    <div class="row wrap" style="gap:8px"><button class="btn" id="pc-yes">Replace plan</button><button class="btn ghost" id="pc-no">Back to editing</button></div></section></div>${Footer()}`;
  $("#pc-yes").onclick = commitPlan; $("#pc-no").onclick = goBack;
}
function PlanEnd(cur) {
  if (!cur) { go("plan", { replace: true }); return; }
  view.innerHTML = back() + `<h1 class="ptitle">End your plan?</h1><div class="cols">
  <section class="panel wide"><ul class="plist">${cur.pieces.map((p) => `<li>${secTag(p.sec)}<span><b>${esc(pTitle(p))}</b><span class="ks"> · ${esc(aimTxt(p))}</span></span></li>`).join("")}</ul>
    <p class="ks">It ends today. This week is marked <b>ended</b>, never missed, and the plan stays in your history. Journal behaviours it added stay tracked.</p>
    <div class="row wrap" style="gap:8px"><button class="btn" id="pn-yes">End plan</button><button class="btn ghost" id="pn-no">Keep it</button></div></section></div>${Footer()}`;
  $("#pn-yes").onclick = () => { saveIn("plan", cur.id, { ...cur, end: M.today.date, endHow: "ended", endAt: new Date().toISOString() }); done("plan"); };
  $("#pn-no").onclick = goBack;
}
// The weekly review's Plan section: the reviewed week's result, then Keep / Step up / Edit for the plan that's running.
function weekPlanSection(ws) {
  const we = addDays(ws, 6), C = pctx(), plans = planList(planInp()).filter((p) => p.start <= we && (!p.end || p.end > ws));
  const P = plans[plans.length - 1], cur = thePlan();
  if (!P) return cur ? "" : `<a class="panel tap wide" data-go="plan">${sec("Plan", more("›"))}<div class="ks">No plan that week. A weekly plan is a few habits you pick, measured from your data.</div></a>`;
  const W = evalWeek(P, ws, C), canAct = cur && cur.id === P.id && wkBack === 0, kept = store.get("planKept", null) === ws;
  const head = W.status === "paused" ? "Paused" : W.status === "replaced" || W.status === "ended" ? `${W.status === "replaced" ? "Replaced" : "Ended"} mid-week` : `${W.met} of ${W.n} pieces met`;
  return `<section class="panel wide">${sec("Plan", stPill(W.status))}<div class="kv sm">${head}</div>
    <div class="prev">${W.pieces.map((x, i) => `<div class="prev-r${cur && cur.id === P.id ? " tap" : ""}" style="--sc:${SEC_UI[x.p.sec]?.c}"${cur && cur.id === P.id ? ` data-go="piece/${i}"` : ""}><span class="psec-ic sm">${secIcon(x.p.sec, 14)}</span><span class="prev-t"><b>${esc(pTitle(x.p))}</b><span class="ks">${esc(aimTxt(x.p))}</span></span>${stPill(x.r.state)}</div>`).join("")}</div>
    ${canAct ? `<div class="ks" style="margin:8px 0 6px">For this week: Keep it as it is, step up the pieces you met${W.met ? "" : " (none were met, so there's nothing to step up)"}, or edit it.</div><div class="row wrap" style="gap:8px"><button class="btn ${kept ? "ghost" : ""}" id="wp-keep">${kept ? "Kept ✓" : "Keep"}</button><button class="btn ghost" id="wp-up" ${W.met ? "" : "disabled"}>Step up</button><button class="btn ghost" id="wp-edit">Edit</button></div>` : ""}</section>`;
}
function bindWeekPlan(ws) {
  const k = $("#wp-keep"); if (!k) return;
  k.onclick = () => { store.set("planKept", ws); render(); };
  $("#wp-edit").onclick = () => { planDraft = null; go("planedit"); };
  // Step up: the met pieces go up one step; the others stay as they are. Goes through the same confirm.
  $("#wp-up").onclick = () => { const W = evalWeek(thePlan(), ws, pctx()); planDraft = { pieces: W.pieces.map((x) => (x.r.state === "met" ? stepUp(x.p) : { ...x.p, v: { ...x.p.v } })) }; go("planedit/confirm"); };
}

// ---------- JOURNAL, ILLNESS / TRAVEL, PATTERNS (v11.0, v3 round 2) ----------
// All three are Ember's own code (no AI). Journal entries and mode periods are his inputs (input kinds "journal", "mode");
// in sample mode they stay in memory only.
const journalFor = (date) => SRC?.inputs?.journal?.[date] || null;
function saveIn(kind, key, value) {
  (SRC.inputs[kind] ||= {})[key] = value;
  if (token() && !isSample()) fetch("/api/input", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ kind, key, value }) }).catch(() => {});
  rebuild();
}
const tagName = (k) => journalItem(k, jconf().custom).name;
// "My journal": the behaviours he tracks (input kind "jconf", key "me"). Defaults to the v11.0 seven.
const jconf = () => { const c = SRC?.inputs?.jconf?.me; return { tracked: Array.isArray(c?.tracked) ? c.tracked : DEFAULT_TRACKED, custom: Array.isArray(c?.custom) ? c.custom : [] }; };
const saveConf = (c) => saveIn("jconf", "me", { ...c, at: new Date().toISOString() });
function Journal(date) {
  const today = eveDate(), eve = date && /^\d{4}-\d\d-\d\d$/.test(date) && date <= today ? date : today, e = journalFor(eve), C = jconf();
  const tracked = [...new Set([...C.tracked, ...(e?.tags || [])])].map((k) => journalItem(k, C.custom));
  const yes = new Set(e?.tags || []), amt = { ...(e?.amt || {}) }, tm = { ...(e?.time || {}) };
  const prevD = addDays(eve, -1), nextD = eve < today ? addDays(eve, 1) : null;
  const recent = Object.entries(SRC.inputs.journal || {}).filter(([k]) => k !== eve).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 10);
  info("Evening journal", `<p><b>What it is.</b> About ten seconds a night: tap <b>Yes</b> on whatever applied this evening, add an amount or time where asked, then <b>Save</b>. Everything you didn't tap counts as a no for that evening, which is what each behaviour gets compared against.</p><p><b>Your journal</b> is the list of behaviours you track. Change it under “Edit my journal”: pick from about 50 in sections, or add your own. Only tracked ones show here, so the nightly entry stays short.</p><p><b>Past evenings</b>: use ‹ › to go back up to two weeks and fix an entry.</p><p><b>When it pays off.</b> Each behaviour needs 6+ evenings with it and 6+ without in the last 90 days before Patterns can test it, so expect the first journal findings after 3–4 weeks.</p><p>Plans (v4.0) will add the behaviours they need to your journal automatically.</p>`, true);
  const bySec = JOURNAL_SECTIONS.map(([s, nm]) => [nm, tracked.filter((t) => (t.s || "custom") === s)]).concat([["Your own", tracked.filter((t) => !JOURNAL_SECTIONS.some(([s]) => s === t.s))]]).filter(([, l]) => l.length);
  const row = (t) => `<div class="jrow${yes.has(t.k) ? " on" : ""}" data-k="${esc(t.k)}"><button class="jyes" aria-pressed="${yes.has(t.k)}"><span>${esc(t.name)}</span><b>${yes.has(t.k) ? "Yes" : "No"}</b></button>
    ${t.type === "amount" ? `<div class="jx" ${yes.has(t.k) ? "" : "hidden"}><button class="btn ghost sm" data-step="-1">−</button><span class="jn">${amt[t.k] ?? 1}</span> ${esc(t.unit || "")}<button class="btn ghost sm" data-step="1">+</button></div>` : ""}
    ${t.type === "time" ? `<div class="jx" ${yes.has(t.k) ? "" : "hidden"}><span class="ks">last at</span> <input type="time" class="jt" value="${tm[t.k] || "15:00"}" step="900"></div>` : ""}</div>`;
  view.innerHTML = back() + `<h1 class="ptitle">Evening journal</h1>
  <div class="dayhead"><button class="btn ghost sm" data-go="journal/${prevD}" ${prevD < addDays(today, -14) ? "disabled" : ""} aria-label="Previous evening">‹</button><span class="datepick">${eve === today ? "Tonight" : dlabel(eve)}<span class="ks"> · ${dlong(eve)}</span></span><button class="btn ghost sm" ${nextD ? `data-go="journal/${nextD === today ? "" : nextD}"` : "disabled"} aria-label="Next evening">›</button></div>
  <div class="cols">
  <section class="panel"><div class="sec"><span>${e ? "Saved ✓" : "Not saved yet"}</span><a class="more link" data-go="myjournal">Edit my journal ›</a></div>
    ${bySec.map(([nm, l]) => `<div class="jsec">${esc(nm)}</div>${l.map(row).join("")}`).join("") || `<div class="ks">You're not tracking anything yet. <a class="link" data-go="myjournal">Pick behaviours ›</a></div>`}
    <div class="row wrap jsave"><button class="btn" id="j-save">Save evening</button><span class="ks" id="j-msg">${e ? `Saved ${e.at ? new Date(e.at).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : ""}: ${e.tags?.length ? e.tags.map((k) => esc(tagName(k))).join(", ") : "nothing"}` : `${tracked.length} tracked · untapped counts as no`}</span></div></section>
  <section class="panel"><div class="sec"><span>Recent evenings</span></div>${recent.length ? `<table class="kv">${recent.map(([d, x]) => `<tr class="tap" data-go="journal/${d}"><td>${dlabel(d)}</td><td>${x?.tags?.length ? x.tags.map((t) => esc(tagName(t)) + (x.amt?.[t] ? ` ${x.amt[t]}` : "")).join(", ") : `<span class="ks">nothing</span>`} ›</td></tr>`).join("")}</table>` : `<div class="ks">No other evenings yet.</div>`}</section>
  <a class="panel tap" data-go="patterns">${sec("Patterns", more("›"))}<div class="ks">Your top 5 positive and negative behaviours for sleep and readiness, from the last ${PAT_WINDOW} days.</div></a>
  </div>${Footer()}`;
  view.querySelectorAll(".jrow").forEach((r) => {
    const k = r.dataset.k, b = r.querySelector(".jyes"), x = r.querySelector(".jx");
    b.onclick = () => { const on = !yes.has(k); on ? yes.add(k) : yes.delete(k); r.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.querySelector("b").textContent = on ? "Yes" : "No"; if (x) x.hidden = !on; $("#j-msg").textContent = "Not saved yet"; };
    r.querySelectorAll("[data-step]").forEach((s) => (s.onclick = () => { amt[k] = Math.max(1, Math.min(20, (amt[k] ?? 1) + +s.dataset.step)); r.querySelector(".jn").textContent = amt[k]; }));
    const ti = r.querySelector(".jt"); if (ti) ti.onchange = () => (tm[k] = ti.value);
  });
  $("#j-save").onclick = () => {
    const tags = [...yes], A = {}, T = {};
    for (const k of tags) { const it = journalItem(k, C.custom); if (it.type === "amount") A[k] = amt[k] ?? 1; if (it.type === "time") T[k] = tm[k] || "15:00"; }
    saveIn("journal", eve, { tags, amt: A, time: T, tracked: tracked.map((t) => t.k), at: new Date().toISOString() }); PAT = null; Journal(eve === today ? null : eve);
  };
}
// Edit my journal: the catalogue in sections; tick to track. Own behaviours can be added (never deleted, only untracked).
function MyJournal() {
  const C = jconf(), on = new Set(C.tracked);
  info("Your journal", `<p>Tick the behaviours you want to log each evening. Only ticked ones appear in the nightly entry. Untick any time: what you logged before is kept and still counts in Patterns.</p><p>Tracking more gives Patterns more to test, but each one needs a tap (or a deliberate no) every evening, so 6–12 is a good number.</p>`, true);
  const sec2 = [...JOURNAL_SECTIONS, ["custom", "Your own"]];
  view.innerHTML = back() + `<h1 class="ptitle">Edit my journal</h1><div class="cols">
  <section class="panel wide"><div class="ks">${on.size} tracked. Tick to add to your nightly journal, untick to remove.</div></section>
  ${sec2.map(([s, nm]) => { const l = s === "custom" ? C.custom : JOURNAL_CATALOG.filter((t) => t.s === s); return `<section class="panel"><div class="sec"><span>${esc(nm)}</span></div>${l.map((t) => `<label class="f tgl"><span>${esc(t.name)}${t.type === "amount" ? ` <span class="ks">+ ${esc(t.unit)}</span>` : t.type === "time" ? ` <span class="ks">+ time</span>` : ""}</span><input type="checkbox" data-k="${esc(t.k)}" ${on.has(t.k) ? "checked" : ""}></label>`).join("") || `<div class="ks">None yet.</div>`}
    ${s === "custom" ? `<div class="row wrap" style="gap:8px;margin-top:10px"><input id="mj-name" placeholder="e.g. late screen work" maxlength="40" aria-label="New behaviour"><button class="btn" id="mj-add">Add</button></div>` : ""}</section>`; }).join("")}
  <a class="panel tap wide" data-go="journal">${sec("Back to tonight's journal", more("›"))}</a></div>${Footer()}`;
  view.querySelectorAll("input[data-k]").forEach((cb) => (cb.onchange = () => { cb.checked ? on.add(cb.dataset.k) : on.delete(cb.dataset.k); saveConf({ tracked: [...on], custom: C.custom }); view.querySelector(".panel.wide .ks").textContent = `${on.size} tracked. Saved.`; }));
  $("#mj-add").onclick = () => { const nm = $("#mj-name").value.trim().slice(0, 40); if (!nm) return; let k = "c-" + slug(nm); while (C.custom.some((x) => x.k === k) || JOURNAL_CATALOG.some((x) => x.k === k)) k += "-2";
    saveConf({ tracked: [...on, k], custom: [...C.custom, { k, s: "custom", name: nm, txt: `Days with ${nm.toLowerCase()}`, type: "yn" }] }); MyJournal(); };
}
// Illness / travel mode
const modeNow = (date) => modeOn(modePeriods(SRC?.inputs?.mode), date || M.today.date);
const activePeriod = () => { const t = M.today.date; return Object.entries(SRC.inputs.mode || {}).find(([, p]) => p && !p.cancelled && p.from <= t && (!p.to || t <= p.to)) || null; };
function modeBanner(d, live) {
  if (!live) return d.away ? `<div class="notice">${d.away === "ill" ? "Illness" : "Travel"} mode was on this day.</div>` : "";
  if (d.away) return `<a class="notice tap modeban" data-go="mode">${d.away === "ill" ? "Illness" : "Travel"} mode is on: strain target paused, and these days stay out of your normals and patterns. <b>Change ›</b></a>`;
  if (d.illness) return `<a class="notice tap modeban" data-go="mode">Your overnight signals look like illness (${d.health?.rhrTwo ? "resting HR high two nights running" : d.health?.off + " outside your normal"}). If you're ill, turn on illness mode. <b>Illness / travel ›</b></a>`;
  return "";
}
function Mode() {
  const t = M.today.date, A = activePeriod(), past = Object.entries(SRC.inputs.mode || {}).filter(([, p]) => p && !p.cancelled && p !== A?.[1]).sort((a, b) => (a[1].from < b[1].from ? 1 : -1)).slice(0, 8);
  const sug = !A && M.today.illness;
  info("Illness / travel mode", `<p><b>What it does.</b> While it's on: the strain target is paused (no Recover / Maintain / Build, and those days don't count for or against “target hit”), the bedtime planner adds no debt nudge on travel days, and those days are kept out of every “your normal” (HRV, resting HR, the health monitor, readiness) and out of the patterns.</p><p><b>Why.</b> A cold or jet lag pushes HRV down and resting HR up for days. Left in, it drags your normals and makes the weeks after look better than they are, and it would teach the patterns that, say, padel ruins sleep when it was the flu.</p><p><b>Suggested by Ember</b> when the health monitor shows 3+ overnight signals in the illness direction, or resting HR above +2 SD two nights running. It never switches itself on.</p><p>Bedtime reminders and the morning push still come: sleep matters most when you're ill.</p>`, true);
  view.innerHTML = back() + `<h1 class="ptitle">Illness / travel</h1><div class="cols">
  <section class="panel">${sug ? `<div class="notice">Your overnight signals look like illness this morning (${M.today.health?.rhrTwo ? "resting HR high two nights running" : M.today.health?.off + " signals outside your normal"}). <a class="link" data-go="health">Health monitor ›</a></div>` : ""}
    ${A ? `<div class="notice ok"><b>${A[1].kind === "ill" ? "Illness" : "Travel"} mode is on</b> since ${dlong(A[1].from)}.</div><div class="row wrap" style="gap:8px"><button class="btn" id="m-end">${A[1].kind === "ill" ? "I'm better" : "I'm back home"} (end today)</button><button class="btn ghost" id="m-undo">Turn off: started by mistake</button></div>`
      : `<div class="ks" style="margin-bottom:10px">Off. Turn one on from today, or from an earlier day if it started before.</div><label class="f"><span>Starting</span><input type="date" id="m-from" value="${t}" max="${t}"></label><div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn" data-k="ill" id="m-ill">I'm ill</button><button class="btn ghost" data-k="travel" id="m-tr">I'm travelling</button></div>`}
    <div class="ks" id="m-msg"></div></section>
  <section class="panel"><div class="sec"><span>Earlier periods</span></div>${past.length ? `<table class="kv">${past.map(([, p]) => `<tr><td>${p.kind === "ill" ? "Illness" : "Travel"}</td><td>${short(p.from)}–${p.to ? short(p.to) : "now"}</td></tr>`).join("")}</table>` : `<div class="ks">None yet.</div>`}</section>
  </div>${Footer()}`;
  const start = (k) => { const from = $("#m-from").value || t; saveIn("mode", from + "-" + k, { kind: k, from: from > t ? t : from, to: null, at: new Date().toISOString() }); PAT = null; render(); };
  const a = $("#m-ill"); if (a) { a.onclick = () => start("ill"); $("#m-tr").onclick = () => start("travel"); }
  const e = $("#m-end"); if (e) { e.onclick = () => { saveIn("mode", A[0], { ...A[1], to: t }); PAT = null; render(); }; $("#m-undo").onclick = () => { saveIn("mode", A[0], { ...A[1], cancelled: true }); PAT = null; render(); }; }
}
// Patterns: run on the phone (the Worker's free CPU budget is too small for ~500 checks), once per day of data, and
// stored in D1 so the AI round can read them (findings get first-seen / last-seen dates there).
let PAT = null;
function runPatternsCached() { if (!PAT || PAT.date !== M.today.date || PAT.n !== M.days.length) PAT = { ...runPatterns(M.days, SRC.inputs.journal || {}, { custom: jconf().custom, extra: libBehaviours(SRC.inputs?.libcheck) }), n: M.days.length }; return PAT; }
function storePatterns() {
  if (isSample() || !token()) return; const P = runPatternsCached(), key = P.v + "|" + P.date + "|" + P.findings.length + "|" + Object.keys(SRC.inputs.journal || {}).length;
  if (store.get("patSent", "") === key) return;
  fetch("/api/patterns", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ v: P.v, date: P.date, tests: P.tests, window: P.window, findings: P.findings }) }).then((r) => r.ok && store.set("patSent", key)).catch(() => {});
}
function Patterns() {
  const P = runPatternsCached();
  info("Patterns", `<p><b>What this shows.</b> The things you do that moved your sleep and readiness most over the last ${P.window} days: up to five for the better, five for the worse.</p><p><b>Timing, exactly.</b> A behaviour belongs to a day or that evening. <i>That night</i> means the sleep that starts that evening. <i>Next morning's readiness</i> (and resting HR) are the ones worked out from that sleep. Nothing looks further ahead.</p><p><b>One line per behaviour.</b> The headline is next morning's readiness if it moved, otherwise that night's sleep score. HRV, resting HR, REM and the rest usually move together, so they're folded into the “Also” line instead of repeated.</p><p><b>What counts as a behaviour</b>: your journal entries, activity types (padel, strength, runs…), high-strain days (your top quarter), training timing (evening, morning), hard or long sessions, rest days, very active or low-movement days, and bedtime timing. Bedtime timing is never tested against sleep length.</p><p><b>Strain or the activity?</b> When high strain and an activity (say padel) show the same effect, Ember checks high-strain days without that activity. If the effect holds there too, it's the strain, and you see one strain line. If not, it's specific to the activity, and you see the activity. Weightlifting is kept on its own (never folded into strain), and shows only if it has a pattern.</p><p><b>Lasting effects.</b> Where an effect is still there one step later (the following night, or readiness the morning after next) and passes the same guard on its own, the line says “Lasts”. Days where you did the same thing again the next day are left out of that check, so it's not just a repeat.</p><p><b>The fluke guard.</b> A line only shows if it passes a test after correcting for all ${P.tests} comparisons (false-discovery rate 10%), is at least a moderate effect and big enough to matter. Ranked by size × confidence. Illness/travel days are left out. <b>New</b> = didn't show in the 90 days before; <b>stronger</b> = grew a lot.</p><p>These are associations: “padel days” also means late finishes. Where two behaviours fall on mostly the same days, they're shown as one.</p>`, true);
  const card = (f) => `<div class="pf ${f.good ? "good" : "bad"}"><i aria-hidden="true"></i><div><div class="pt">${esc(f.soft || f.text)}${f.emerging ? ` <span class="tag">${f.emerging}</span>` : ""}</div>${f.lasts ? `<div class="ks plast">${esc(f.lasts)}</div>` : ""}${f.note ? `<div class="ks">${esc(f.note)}</div>` : ""}${f.also ? `<div class="ks">${esc(f.also)}</div>` : ""}<div class="ks pn">${esc(f.n)}</div></div></div>`;
  const why = (n, good) => n >= 5 ? "" : `<div class="ks">${n ? `Only ${n}` : "None"} ${good ? "for the better" : "for the worse"} passed the fluke guard. ${P.tested} of ${P.behaviours} behaviours had enough nights to test (6+ with and 6+ without); journal behaviours join once you've logged them for a few weeks.</div>`;
  view.innerHTML = back() + `<h1 class="ptitle">Patterns</h1><div class="cols">
  <section class="panel wide"><div class="ks">Last ${P.window} days${isSample() ? " (sample data)" : ""}. Each line: something you did, what usually follows in that night's sleep or next morning's readiness, and your average on those days against other days.</div></section>
  <section class="panel"><div class="sec"><span>Top 5 for the better</span></div>${P.positive.map(card).join("")}${why(P.positive.length, true)}</section>
  <section class="panel"><div class="sec"><span>Top 5 for the worse</span></div>${P.negative.map(card).join("")}${why(P.negative.length, false)}</section>
  <section class="panel wide"><div class="sec"><span>New or emerging</span></div>${P.emerging.map(card).join("") || `<div class="ks">Nothing new compared with the 90 days before.</div>`}</section>
  ${libPanel(P)}
  <a class="panel tap wide" data-go="journal">${sec("Evening journal", more("›"))}<div class="ks">Log alcohol, caffeine, stress, sauna and more so Patterns can test them too.</div></a>
  </div>${Footer()}`;
}
// v13.5: the checks the library has grown (src/library.js). Each is tested like every built-in behaviour and shows in the
// lists above only when it passes the fluke guard; this panel just says what was added, when and why.
function libPanel(P) {
  const L = Object.entries(SRC.inputs?.libcheck || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.added || "").localeCompare(a.added || ""));
  const showing = new Set((P.findings || []).map((f) => f.beh)), st = (x) => x.status === "retired" ? `retired ${x.retired ? short(x.retired) : ""}` : showing.has("x:" + x.id) ? "showing above" : x.status === "trial" ? "on trial: not passing yet" : "tested: not passing now";
  const src = (x) => x.source === "opus" ? `Proposed by Opus (${short(x.added)})` : `Promoted from the coach's own checks (${short(x.added)})`;
  return `<section class="panel wide">${sec("Checks the library has added")}${L.length ? L.map((x) => `<div class="pf ${x.status === "retired" ? "" : "good"} lib"><i aria-hidden="true"></i><div><div class="pt">${esc(x.label)} <span class="tag">${esc(st(x))}</span></div><div class="ks">${esc(src(x))}. ${esc(x.why || "")}</div></div></div>`).join("")
    : `<div class="ks">None yet. A check the coach runs that comes out as a finding on two separate days joins the library here, and once a month Opus may propose up to three new ones. Each is tested like the built-in behaviours and shows above only when it passes the fluke guard.</div>`}</section>`;
}


// ---------- THE COACH (v12.0, v3 round 3) ----------
// Ember's own code writes everything the coach says (public/coach.js). AI is optional: when it's on, it may re-word a
// code-written text using only the numbers in it (checked on the Worker); if anything goes wrong the code text stays.
// The coach opens as a sheet you can minimise to check the page underneath and bring back (rule 1, v12.0).
let AI = null; // { active, why, spent, cap } from /api/ai; null in sample mode or before it loads
const aiOn = () => !!(AI && AI.active && token() && !isSample());
async function aiLoad() { if (!token() || isSample()) { AI = null; return; } try { const r = await fetch("/api/ai", { headers: { "x-view-token": token() } }); AI = r.ok ? await r.json() : null; } catch { AI = null; } }
const hashS = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
// Swap a code-written text for the AI's wording, if AI is on and the Worker passes it. el keeps the code text otherwise.
// v12.4 (Steven 23:50: "don't load the static text then have it replaced"): with o.wait, the slot shows a loading
// animation (and the code notes stay hidden) until the AI text arrives. If AI fails, is refused by a check, or takes
// longer than AI_WAIT, Ember's own text appears instead, so nothing depends on AI. Reports keep their own slot.
const AI_WAIT = 15000;
const dotsHtml = `<span class="aidots" role="status" aria-label="The coach is writing"><i></i><i></i><i></i></span>`;
function aiFill(el, kind, text, facts = "", o = {}) {
  if (!el || !aiOn()) return;
  const mode = o.mode || "insight", plainHtml = el.innerHTML; let done = false;
  const fallback = () => { if (done || !el.isConnected) return; done = true; if (o.wait) { el.innerHTML = plainHtml; el.classList.remove("waiting"); if (o.hide) o.hide.hidden = false; } };
  if (o.wait) { el.innerHTML = dotsHtml; el.classList.add("waiting"); if (o.hide) o.hide.hidden = true; }
  const ac = new AbortController(), timer = setTimeout(() => { ac.abort(); fallback(); }, AI_WAIT);
  fetch("/api/ai/enrich", { method: "POST", signal: ac.signal, headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ kind, key: "v4|" + M.today.date + "|" + hashS(text + facts), text, facts, words: o.words || 90, report: !!o.report, mode }) })
    .then((r) => (r.ok ? r.json() : null)).then((r) => {
      clearTimeout(timer); if (done) return;
      // v12.1: report paragraphs are written in the background; the slot says so until the next open
      if (r && r.why === "pending" && o.show && el.isConnected) { done = true; el.textContent = "The coach is writing this summary now. It appears here the next time you open this page."; el.classList.add("ks"); o.show.hidden = false; return; }
      if (!r || !r.ai || !el.isConnected) return fallback();
      done = true; el.classList.remove("waiting");
      if (o.paras) el.innerHTML = r.text.split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join(""); else el.textContent = r.text;
      el.classList.add("by-ai"); if (o.hide) o.hide.hidden = true; if (o.show) o.show.hidden = false; const m = el.parentElement?.querySelector(".ai-mark"); if (m) m.hidden = false; }).catch(() => { clearTimeout(timer); fallback(); });
}
const CC = () => { const lv = levers(M)[0]; return { nowMin: isSample() && PH_TEST ? (AT_TEST ?? null) : nowMin(), M, P: planner(M), DEBT, PAT: runPatternsCached(), journal: SRC.inputs.journal || {}, custom: jconf().custom, plan: planFor(eveDate()), seen: store.get("coachSeen", {}), hrvPlan: (() => { try { const f = SRC?.inputs?.plan ? planFact(planInp(), pctx(), "morning", 420) : null; return f?.kind === "hrv" ? f.line : null; } catch { return null; } })(), lever: lv ? { name: lv.f.name, txt: `${lv.f.name} is the one realistic change worth the most years on your longevity age right now. The Longevity page shows the step and what it's worth.` } : null }; };
const TONE_COL = { good: COL.green, ok: COL.amber, poor: COL.red, "": COL.muted };
const factsOf = (o) => [o.lead, ...(o.rows || []).map((r) => `${r.l}: ${r.v}${r.ref ? " (" + r.ref + ")" : ""}`), ...(o.why || []), o.move?.txt || ""].join("\n");
const rowFacts = (o) => (o.rows || []).map((r) => `${r.l}: ${r.v}${r.ref ? " (" + r.ref + ")" : ""}`).join("\n") || o.lead;

// The Ask button: small when the page has nothing to say, a one-line note when it has (WHOOP reference, 19 Nov 13:11)
// v12.1 (Steven 22:43: "Every page gives the same information"): the coach opened from a page leads with that page's own
// brief (public/coach.js pageBrief); the Daily outlook is Today's. page = the hash it was opened from ("sleep", "act/123").
const routeOf = (page) => { const [r, arg] = String(page || "").replace(/^#/, "").split("/"); return { r: r || "", arg }; };
// v12.3: Today's coach follows the time of day (homePhase in coach.js): recovery from waking, the day so far from wake + 2 h,
// wind down from the bedtime push (tonight's plan or the suggested bedtime, minus the push lead).
const rememberLead = () => { if (PUSH?.cfg?.lead) store.set("pushLead", PUSH.cfg.lead); };
const leadMin = () => PUSH?.cfg?.lead || store.get("pushLead", 90);
const AT_TEST = (() => { try { const v = new URLSearchParams(location.search).get("at"); return /^\d\d:\d\d$/.test(v || "") ? +v.slice(0, 2) * 60 + +v.slice(3) : null; } catch { return null; } })(); // sample-mode shots: the clock for "bed has passed"
const PH_TEST = (() => { try { const v = new URLSearchParams(location.search).get("ph"); return ["recovery", "day", "winddown"].includes(v) ? v : null; } catch { return null; } })(); // sample-mode screenshots only
function phaseNow() {
  if (PH_TEST && isSample()) return PH_TEST;
  const t = new Date(), d = M.today, wake = d.wake != null && d.total != null ? d.wake : null;
  return homePhase({ now: t.getHours() * 60 + t.getMinutes(), wake, bed: planFor(eveDate()) || planner(M).bedtime, lead: leadMin() });
}
const briefFor = (page, C = CC()) => { const { r, arg } = routeOf(page), k = r === "log" && isManual(arg) ? "training" : pageKind(r, arg); if (!k) return { k, B: null }; try { return { k, B: k === "today" ? homeBrief(phaseNow(), C) : pageBrief(k, C, arg) }; } catch (e) { return { k, B: null }; } };
// Longevity prompts its analysis once per weekly refresh: the first time it's opened after the refresh (kept for that visit)
let hsPromptFor = null;
const hsRefresh = () => { try { return M.days[weekEndIdx(M, 0)]?.date || null; } catch { return null; } };
// The ✦ button (Steven 23:18: "keep the button, but don't force any analysis"): small on every page; it carries a
// one-line prompt only where coach.js autoPrompt says so. Nothing is worked out or sent to AI until it's tapped.
function askButton(r) {
  let b = $("#askBtn"); if (!b) { b = document.createElement("button"); b.id = "askBtn"; b.className = "askb"; document.body.appendChild(b); b.onclick = () => openCoach(b.dataset.page || ""); }
  if (!M || r === "brief" || !r) { b.hidden = true; return; } // Today has its own chip
  const page = location.hash.slice(1), ref = hsRefresh();
  if ((r === "hs" || r === "healthspan") && ref && store.get("hsCoachSeen", null) !== ref) { hsPromptFor = ref; store.set("hsCoachSeen", ref); }
  const prompt = !(r === "log" && isManual(page.split("/")[1])) && autoPrompt(r, { hsRefresh: ref, hsSeen: hsPromptFor === ref ? null : store.get("hsCoachSeen", null), health: M.today.health?.level || null });
  const B = prompt ? briefFor(page).B : null;
  b.hidden = !!(coachState.open); b.dataset.page = page;
  b.className = "askb" + (B ? " has" : "");
  b.innerHTML = B ? `<span class="cspark" aria-hidden="true">✦</span><span class="al">${esc(B.line || B.title)}</span>` : `<span class="cspark" aria-hidden="true">✦</span><span class="vh">Ask the coach</span>`;
  b.setAttribute("aria-label", B ? "Coach: " + (B.line || B.title) : "Ask the coach");
}
// ---------- the coach sheet (v16.0, r66) ----------
// Steven 20 Nov 20:10: "a proper slide up/slide down window over the main content, it should be possible for me to drag it
// smaller to see what is behind ... Only the ai text". A bottom sheet with three resting heights: peek (handle, ✦ Coach and
// one line of its text, docked above the tab bar), half (the default) and full. Drag the handle or the header and it settles
// on the nearest height (a quick flick goes on to the next one); a flick down from peek closes it; a tap on the handle swaps
// peek ↔ half. At peek and half nothing dims and the page behind scrolls and taps as usual; at full a light backdrop, and
// tapping it drops to half. It holds only the coach's words, the chat (with any plan drafts the chat makes) and the ask box.
// A push opens its own page with the sheet at half, carrying that push's brief (o.brief: morning | workout | bedtime | day).
const coachState = { open: false, snap: "half", page: "", brief: null, chat: [] };
const SNAP_ORDER = ["peek", "half", "full"], PEEK_H = 72;
const coachBottom = () => (innerWidth >= 1000 ? 0 : $("#tabs")?.getBoundingClientRect().height || 0); // the tab bar already holds the safe area
const snapH = (k) => { const room = innerHeight - coachBottom() - 8; return k === "peek" ? PEEK_H : Math.max(PEEK_H + 40, Math.min(room, Math.round(innerHeight * (k === "half" ? 0.55 : 0.92)))); };
const coachInfo = () => `<p>The coach is Ember's words on your own numbers, for the page you opened it from (on Today, for the time of day). A push opens its page with the coach on top: the morning one on Today, a session's on that session, the bedtime one on tonight's bedtime page.</p>
  <p><b>Moving it.</b> Drag the bar at the top between three heights: one line (peek), half and full. At peek and half the page behind works as normal. Tap the bar to switch between peek and half; flick down from peek to close it. A link the coach gives opens that page and drops the coach to peek.</p>
  <p><b>Who writes it.</b> Without AI, Ember's own code writes it from your data and a small set of research notes, so it always works. ${aiOn() ? "AI is on: the coach writes its own take (Sonnet 5.5), and any number it gives about you is checked against your data." : "With AI on (your Anthropic key on the Worker), the coach writes its own take (Sonnet 5.5), and any number it gives about you is checked against your data."}</p>
  <p><b>Chat.</b> ${aiOn() ? "Chat uses AI (Sonnet 5.5) on your numbers, and can look through your history and run its own comparisons. Ask it for a plan (e.g. \"a plan to raise my VO₂ max\") and Opus 5.5 drafts the habits for you to start, edit or set aside." : "Chat needs AI turned on. Everything else in the coach is Ember's own code and works without it."}</p>
  <p>The numbers themselves are on the pages, not in the coach. <a class="link" data-go="about">How the coach works ›</a></p>`;
function coachEl() {
  let s = $("#coach"); if (s) return s;
  document.body.insertAdjacentHTML("beforeend", `<div class="coach-bg" id="coachBg" hidden></div><section class="csheet" id="coach" hidden role="dialog" aria-label="Coach" data-snap="half">
    <div class="c-top" id="cTop"><button class="c-grab" id="cGrab" aria-label="Coach height: switch between peek and half"><i></i></button>
    <div class="c-head"><h3><span class="cspark" aria-hidden="true">✦</span> Coach</h3><span class="c-peek" id="cPeek"></span><button class="info" id="cInfo" aria-label="About the coach">i</button><button class="btn ghost sm" id="cX" aria-label="Close the coach">✕</button></div></div>
    <div class="c-body" id="cBody"></div></section>`);
  s = $("#coach");
  $("#coachBg").onclick = () => snapCoach("half");
  $("#cX").onclick = closeCoach;
  $("#cInfo").onclick = (e) => { e.stopPropagation(); sheet(`<div class="sh-h"><h3>The coach</h3><button class="btn ghost sm" id="shX">Close</button></div><div class="ex-body">${coachInfo()}</div>`); $("#shX").onclick = closeSheet; };
  $("#cBody").addEventListener("click", (e) => { if (e.target.closest("[data-go]")) setTimeout(() => snapCoach("peek"), 0); }); // a link opens its page; the coach waits at peek
  new MutationObserver(() => { if (coachState.snap === "peek") $("#cPeek").textContent = peekLine(); }).observe($("#cBody"), { childList: true, subtree: true, characterData: true });
  bindCoachDrag(s);
  addEventListener("resize", () => { if (coachState.open) snapCoach(coachState.snap, { instant: true }); });
  return s;
}
const peekLine = () => { const el = $("#cLead"); if (!el) return ""; if (el.classList.contains("waiting")) return "The coach is writing…"; return el.textContent.replace(/\s+/g, " ").trim().slice(0, 200); };
function snapCoach(k, o = {}) {
  const s = $("#coach"); if (!s || !coachState.open) return;
  if (!SNAP_ORDER.includes(k)) k = "half";
  coachState.snap = k; s.dataset.snap = k;
  if (o.instant) s.classList.add("drag");
  s.style.bottom = coachBottom() + "px"; s.style.height = snapH(k) + "px";
  if (o.instant) requestAnimationFrame(() => s.classList.remove("drag"));
  $("#coachBg").hidden = k !== "full";
  document.body.classList.add("coach-on"); document.body.style.setProperty("--coachH", (k === "full" ? 0 : snapH(k)) + "px");
  $("#cPeek").textContent = k === "peek" ? peekLine() : "";
  $("#cGrab").setAttribute("aria-label", k === "peek" ? "Coach: show more (half height)" : "Coach: shrink to one line");
}
function bindCoachDrag(s) {
  const top = $("#cTop"); let y0 = null, h0 = 0, moved = false, lastY = 0, lastT = 0, vy = 0, eatClick = false, downOn = null;
  top.addEventListener("pointerdown", (e) => { eatClick = false; if (e.button > 0 || e.target.closest("button:not(.c-grab)")) return; y0 = lastY = e.clientY; lastT = e.timeStamp; h0 = s.getBoundingClientRect().height; moved = false; vy = 0; downOn = e.target; });
  // moves and the release are followed on the window (no pointer capture, so a plain tap still clicks the handle)
  addEventListener("pointermove", (e) => {
    if (y0 == null) return; const dy = e.clientY - y0; if (!moved && Math.abs(dy) < 6) return;
    if (!moved) { moved = true; s.classList.add("drag"); }
    const dt = e.timeStamp - lastT; if (dt > 0) vy = 0.6 * vy + 0.4 * ((e.clientY - lastY) / dt); lastY = e.clientY; lastT = e.timeStamp;
    s.style.height = Math.max(36, Math.min(snapH("full"), h0 - dy)) + "px"; e.preventDefault();
  });
  const end = (e) => {
    if (y0 == null) return; y0 = null; s.classList.remove("drag");
    if (!moved) { if (!downOn?.closest(".c-grab") && coachState.snap === "peek" && e.type === "pointerup") snapCoach("half"); return; } // a tap on the peek line opens it to half
    eatClick = true; if (e.timeStamp - lastT > 120) vy = 0; // held still before letting go: no flick
    const h = s.getBoundingClientRect().height, hs = SNAP_ORDER.map((k) => [k, snapH(k)]);
    if ((vy > 0.5 && h <= snapH("peek") + 12) || h < PEEK_H * 0.6) return closeCoach(); // flicked down from peek
    let k;
    if (vy < -0.5) k = (hs.find(([, v]) => v > h + 8) || hs[hs.length - 1])[0]; // flick up: the next height up
    else if (vy > 0.5) k = ([...hs].reverse().find(([, v]) => v < h - 8) || hs[0])[0]; // flick down: the next one down
    else k = hs.reduce((a, b) => (Math.abs(b[1] - h) < Math.abs(a[1] - h) ? b : a))[0];
    snapCoach(k);
  };
  addEventListener("pointerup", end); addEventListener("pointercancel", end);
  $("#cGrab").addEventListener("click", (e) => { if (eatClick) { eatClick = false; return; } snapCoach(coachState.snap === "peek" ? "half" : "peek"); });
}
function minCoach() { if (coachState.open) snapCoach("peek"); }
function closeCoach() {
  coachState.open = false; const s = $("#coach"); if (!s) return; s.hidden = true; $("#coachBg").hidden = true;
  document.body.classList.remove("coach-on"); document.body.style.removeProperty("--coachH");
  askButton(location.hash.slice(1).split("/")[0]);
}
// A push's brief (moved here from the old #brief page): the same kinds Brief() used. v13.0: the morning one leads with
// Ember's story checks (what's different about this morning, from his own history)
function pushBrief(kind, arg, C) {
  const B = kind === "day" ? homeBrief("day", C) : coachBrief(kind === "workout" || kind === "bedtime" ? kind : "morning", C, arg);
  const morning = kind !== "workout" && kind !== "bedtime" && kind !== "day";
  if (morning && !B.missing && M.today.ready?.score != null) { const S = morningStories(M, C.PAT, { journal: C.journal, custom: C.custom }); B.lead = S[0].line; B.why = S.slice(1, 3).map((s) => s.line); B.later = C.hrvPlan ? [{ when: "Your plan", txt: C.hrvPlan }] : []; B.consider = []; }
  return B;
}
// The code-written notes as plain paragraphs, no headings (they're what the AI is given; its take replaces them)
const notesParas = (X) => [...(X.why || []).map((w) => esc(w)), ...(X.later || []).map((l) => `<b>${esc(l.when)}.</b> ${esc(l.txt)}`), ...(X.consider || []).map((c) => esc(c))].map((t) => `<p>${t}</p>`).join("");
const takeText = (X) => [X.lead, ...(X.why || []), ...(X.later || []).map((l) => `${l.when}: ${l.txt}`), ...(X.consider || []), X.move?.txt ? "Move: " + X.move.txt : ""].filter(Boolean).join("\n");
function openCoach(page = "", o = {}) {
  if (!M) return; const s = coachEl(), was = coachState.open;
  coachState.open = true; coachState.page = page; coachState.brief = o.brief ? { kind: o.brief, arg: o.arg } : null;
  if (o.ask) coachState.chat.push({ role: "assistant", content: o.ask });
  const C = CC(), pb = coachState.brief;
  let k = null, home = false, X;
  if (pb) X = pushBrief(pb.kind, pb.arg, C);
  else { let B; ({ k, B } = briefFor(page, C)); home = k === "today" || !page; if (!B) { home = true; B = homeBrief(phaseNow(), C); } X = B; }
  $("#cBody").innerHTML = `<div class="c-text"><div class="olead" id="cLead"><p>${esc(X.lead)}</p></div><div class="c-notes" id="cNotes">${X.missing ? "" : notesParas(X)}</div>${X.question && !X.missing ? `<p class="c-q">${esc(X.question)}</p>` : ""}</div>
  <div class="chat" id="cChat">${coachState.chat.map((m, i) => `<div class="msg ${m.role}">${esc(m.content)}</div>${m.draft ? draftCard(m.draft, i) : ""}`).join("")}</div>
  <form class="askrow" id="cAsk"><input id="cQ" placeholder="Ask a question…" autocomplete="off" aria-label="Ask the coach a question"><button class="btn sm">Ask</button></form>`;
  s.hidden = false; const b = $("#askBtn"); if (b) b.hidden = true;
  $("#cBody").scrollTop = 0;
  snapCoach(o.snap || (was && coachState.snap === "full" ? "full" : "half"));
  bindDrafts();
  $("#cAsk").onsubmit = (e) => { e.preventDefault(); const q = $("#cQ").value.trim(); if (q) askCoach(q, X); };
  store.set("coachSeen", markSeen(C.seen, (X.look || []).map((l) => l.x), M.today.date));
  // the one AI call, only now that he's tapped (no call on page open). v13.2: each push's brief and Today's coach (the chip)
  // are the coach's own take, looked up in his history on the Worker; other pages get a single-call take on their brief
  const el = $("#cLead"), notes = $("#cNotes");
  if (X.missing || !aiOn()) return;
  if (pb) {
    const old = () => aiFill(el, "brief-" + pb.kind, takeText(X), rowFacts(X), { words: 100, paras: true, wait: true, hide: notes });
    if (pb.kind === "bedtime") return coachTake("evening", null, el, notes);
    if (pb.kind === "day") return coachTake("day", null, el, notes);
    if (pb.kind === "workout") return X.act && daysApart(X.act.date, M.today.date) <= 3 ? coachTake("workout", String(X.act.id), el, notes) : old();
    return coachTake("morning", null, el, notes, old);
  }
  const fill = () => aiFill(el, "page-" + (home ? X.kind || "today" : k), takeText(X), rowFacts(X), { words: 100, paras: true, wait: true, hide: notes });
  if (home) { const sf = X.kind === "day" ? "day" : X.kind === "bedtime" ? "evening" : X.kind === "morning" ? "morning" : null; if (sf && coachTake(sf, null, el, notes, sf === "morning" ? fill : null)) return; }
  fill();
}
async function askCoach(q, O) {
  coachState.chat.push({ role: "user", content: q }); const box = $("#cChat"); const add = (role, t) => { box.insertAdjacentHTML("beforeend", `<div class="msg ${role}">${esc(t)}</div>`); };
  add("user", q); $("#cQ").value = "";
  let ans;
  if (!aiOn()) ans = isSample() ? "Chat needs AI turned on, and this is sample data. Everything above is Ember's own code and works without it." : AI?.why === "budget" ? "Chat is paused: this month's AI budget ($20) is used up. Everything else works as normal." : AI?.why === "off" ? "Chat needs AI, which is switched off in Settings. Everything else in Ember works without it." : "Chat needs AI turned on (your Anthropic key on the Worker). Everything else in Ember works without it.";
  let draft = null;
  if (!aiOn() && isSample() && /\bplan\b/i.test(q)) { draft = sampleDraft(q); ans = draft.summary; }
  else if (!aiOn()) { /* ans set above */ }
  else { add("assistant pending", "…"); try { const r = await fetch("/api/ai/chat", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ messages: coachState.chat.slice(-12).map((m) => ({ role: m.role, content: m.content })), facts: factsOf(O), context: location.hash }) }); const j = r.ok ? await r.json() : null; ans = j?.text || "The coach couldn't answer just now."; if (j?.unchecked) ans += "\n(Some figures in this answer aren't from your data: treat them as general guidance.)"; if (j?.draft?.pieces?.length) draft = j.draft; } catch { ans = "The coach couldn't answer just now."; } box.querySelector(".pending")?.remove(); }
  coachState.chat.push({ role: "assistant", content: ans, ...(draft ? { draft } : {}) }); add("assistant", ans);
  if (draft) { box.insertAdjacentHTML("beforeend", draftCard(draft, coachState.chat.length - 1)); bindDrafts(); }
}
// v14.3 (v4 round 2): a plan the coach drafted, as a card in the chat. Its pieces went through cleanPlan on the Worker and go
// through it again here; nothing is saved until Start (then it's an ordinary plan, source "ai", with its goal). Start with a
// plan already running goes through the replace confirm. Edit opens the builder with the draft. Not now saves nothing.
function draftCard(dr, k) {
  const C = pctx(), pieces = cleanPlan(dr.pieces || [], C), why = Object.fromEntries((dr.pieces || []).map((p) => [pieceKey(p), p.why || ""]));
  if (dr.state === "no") return `<div class="dcard done" data-dk="${k}"><span class="ks">Not now: the draft for "${esc(dr.aim || dr.goal)}" wasn't saved.</span></div>`;
  if (dr.state === "started") return `<div class="dcard done" data-dk="${k}"><span class="ks">Started ✓ <a class="link" data-go="plan">Your plan ›</a></span></div>`;
  return `<div class="dcard" data-dk="${k}"><div class="eyebrow">Suggested plan${dr.sample ? " · sample example" : ""}</div><div class="dc-aim">${esc(dr.aim || dr.goal)}</div>
    ${pieces.map((p) => `<div class="dc-p" style="--sc:${SEC_UI[p.sec]?.c}">${secTag(p.sec)}<div class="pt">${esc(pTitle(p))}</div><div class="pa">Aim: ${esc(aimTxt(p))} · your usual ${esc(usualTxt(p, C))}</div>${why[pieceKey(p)] ? `<div class="ks">${esc(why[pieceKey(p)])}</div>` : ""}</div>`).join("")}
    ${dr.dropped ? `<div class="ks">${dr.dropped} suggested ${dr.dropped === 1 ? "piece wasn't" : "pieces weren't"} in Ember's catalogue, so ${dr.dropped === 1 ? "it was" : "they were"} left out.</div>` : ""}
    <div class="row wrap" style="gap:8px;margin-top:6px"><button class="btn sm" data-dact="start">${thePlan() ? "Review and replace" : "Start"}</button><button class="btn ghost sm" data-dact="edit">Edit</button><button class="btn ghost sm" data-dact="no">Not now</button></div>
    <div class="ks">${thePlan() ? "You'll see both plans before anything changes." : "Nothing is saved until you press Start."}</div></div>`;
}
function bindDrafts() {
  document.querySelectorAll("#cChat [data-dact]").forEach((b) => (b.onclick = () => {
    const box = b.closest(".dcard"), k = +box.dataset.dk, m = coachState.chat[k], dr = m?.draft; if (!dr) return;
    const act = b.dataset.dact;
    if (act === "no") { dr.state = "no"; box.outerHTML = draftCard(dr, k); return; }
    planDraft = { pieces: cleanPlan(dr.pieces, pctx()).map((p) => ({ ...p, v: { ...p.v } })), goal: dr.aim || dr.goal, source: dr.sample ? "picked" : "ai" };
    if (act === "edit") { minCoach(); go("planedit"); return; }
    if (thePlan()) { minCoach(); go("planedit/confirm"); return; }
    dr.state = "started"; box.outerHTML = draftCard(dr, k); minCoach(); commitPlan();
  }));
}
// Sample mode has no AI: asking for a plan shows a code-built example, clearly labelled, so the card can be seen.
function sampleDraft(q) {
  const C = pctx(), s = (t, e) => suggestPiece(t, C, e), pieces = cleanPlan([stepUp(s("z45")), s("z13"), s("act", { cat: "any" })], C);
  return { sample: true, goal: q.slice(0, 80), aim: "Example: raise VO₂ max", summary: "Sample mode has no AI, so this is a code-built example of the card. With AI on, the coach drafts the habits for your goal (Opus 5.5), starting from your own last 8 weeks, and you start, edit or set it aside.", pieces: pieces.map((p) => ({ ...p, why: "" })) };
}

// v13.2: the coach's own take for the day so far, the evening or a session (the same tool loop as the morning coach, run on
// the Worker: stored once, so a repeat open costs nothing). Dots while it's written; Ember's own text if AI is off, late
// or fails a check. surface: "day" | "evening" | "workout" (id) | "morning" (reads this morning's stored take only).
const TAKE_WAIT = 32000;
function coachTake(surface, id, el, notes, orElse) {
  if (!el || !aiOn()) return false;
  const plain = el.innerHTML; let done = false; el.innerHTML = dotsHtml; el.classList.add("waiting"); if (notes) notes.hidden = true;
  const back = () => { if (done || !el.isConnected) return; done = true; el.innerHTML = plain; el.classList.remove("waiting"); if (notes) notes.hidden = false; if (orElse) orElse(); };
  const ac = new AbortController(), t = setTimeout(() => { ac.abort(); back(); }, surface === "morning" ? 6000 : TAKE_WAIT), h = { "x-view-token": token(), "content-type": "application/json" };
  (surface === "morning" ? fetch("/api/ai/coach", { signal: ac.signal, headers: h }) : fetch("/api/ai/coach/take", { method: "POST", signal: ac.signal, headers: h, body: JSON.stringify({ surface, id }) }))
    .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => {
      clearTimeout(t); if (done || !el.isConnected) return;
      if (!(v && v.take?.ai && v.take.brief && (surface !== "morning" || v.date === M.today.date))) return back();
      done = true; el.classList.remove("waiting"); el.innerHTML = v.take.brief.split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join(""); el.classList.add("by-ai");
      const m = el.parentElement?.querySelector(".ai-mark"); if (m) { m.textContent = surface === "morning" ? "✦ The morning coach (AI, Sonnet 5.5) looked through your history when last night's sleep landed; the table below is Ember's own." : "✦ The coach (AI, Sonnet 5.5) looked through your history for this; the table below is Ember's own."; m.hidden = false; }
      if (notes) notes.hidden = true;
      // v13.4: the take brings its own "one move", so Ember's code line under it can't disagree; an older take without one hides it
      const mv = (el.closest("#coach") || el.closest(".cols"))?.querySelector(".cmove");
      if (mv) { if (v.take.move) { mv.querySelector("b").textContent = v.take.move; mv.classList.add("by-ai"); } else mv.hidden = true; }
    });
  return true;
}

// Today's coach chip (v12.3, replaces the always-on Daily outlook block): one slim line whose label follows the time of day
// and what's available. Nothing is worked out beyond the label, and no AI is called, until it's tapped.
function homeChip() {
  let c, ph; try { ph = phaseNow(); c = chipFor(ph, CC()); } catch (e) { return ""; }
  return `<button class="hchip ph-${ph}" id="hchip" aria-label="Open the coach: ${esc(c.label)}, ${esc(c.sub)}"><span class="cspark" aria-hidden="true">✦</span><b>${esc(c.label)}</b><span class="hsub">${esc(c.sub)}</span><span class="more">›</span></button>`;
}

const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// ---------- monthly deep dive (v12.0) ----------
function Month(ym) {
  const last = prevMonth(monthOf(M.today.date)), first = monthOf(M.days[0].date), cur = ym && /^\d{4}-\d\d$/.test(ym) ? ym : last;
  const R = monthly(M, cur, { vo2Hist: SRC.vo2Hist || [], PAT: cur === last ? runPatternsCached() : null });
  const nav = `<div class="seg"><button data-go="month/${prevMonth(cur)}" ${prevMonth(cur) < first ? "disabled" : ""} aria-label="Previous month">‹</button><button data-go="month/${nextMonth(cur)}" ${nextMonth(cur) > last ? "disabled" : ""} aria-label="Next month">›</button></div>`;
  if (!R) { view.innerHTML = back() + `<h1 class="ptitle">Monthly report</h1><section class="panel"><div class="row sp"><div class="huge">${monthName(cur)}</div>${nav}</div><div class="ks">Not enough data in this month.</div></section>${Footer()}`; return; }
  const a = R.a, b = R.b, pm = monthName(prevMonth(cur)).split(" ")[0];
  const ch = (x, y, f, good) => (x == null || y == null ? `<span class="ks">–</span>` : /^[0.]*$|^0 min$|^00:00$/.test(f(Math.abs(x - y))) ? `<span class="ks">same</span>` : `<span class="${(x > y) === (good === "up") ? "c-green" : "c-amber"}">${x > y ? "▲" : "▼"} ${f(Math.abs(x - y))}</span>`);
  const row = (go, l, x, y, f, good, fd = f) => `<tr ${go ? `class="tap" data-go="${go}"` : ""}><td>${l}</td><td>${x == null ? "–" : f(x)}</td><td class="ks">${y == null ? "–" : f(y)}</td><td>${ch(x, y, fd, good)}</td></tr>`;
  const rb = (v) => (v == null ? null : relM(v)), minF = (v) => f0(v) + " min";
  const hd = `<tr class="ks"><td></td><td>${monthName(cur).split(" ")[0].slice(0, 3)}</td><td>${pm.slice(0, 3)}</td><td>change</td></tr>`;
  const cats = Object.entries(a.byCat).sort((x, y) => y[1].min - x[1].min);
  const [yy, mm] = cur.split("-"), yaYm = `${+yy - 1}-${mm}`, yaName = monthName(yaYm), ya = monthly(M, yaYm, { vo2Hist: SRC.vo2Hist || [] })?.a || null, vo2Ya = (SRC.vo2Hist || []).filter((q) => q.date <= yaYm + "-31").pop() || null;
  const summary = [`${R.name}: ${a.sessions} sessions, ${cdur(a.train)} of training, ${cdur(a.z45)} in zones 4–5.`, `Sleep averaged ${cdur(a.sleep)} a night; HRV ${f0(a.hrv)} ms; resting HR ${f1(a.rhr)} bpm.`, a.bed != null ? `Average bedtime ${cclk(a.bed)} (± ${f0(a.bedSd)} min).` : "", ...R.trends.map((t) => t.txt)].filter(Boolean).join(" ");
  info("Monthly report", `<p>The month just ended, built from your data in the same layout every month, against the month before. A push arrives on the 1st. Longevity isn't here: it has its own page and updates weekly.</p><p><b>Trends noticed</b> are the measures that moved by at least half their usual day-to-day spread compared with the month before. <b>Strongest patterns</b> are the top lines from Patterns (last 90 days). Illness/travel days are left out of HRV, resting HR and readiness.</p><p>When AI is on, Opus 5.5 adds a short written summary at the top from these numbers only. Without it, the report is complete as it is.</p>`, true);
  view.innerHTML = back() + `<h1 class="ptitle">Monthly report</h1><div class="cols">
  <section class="panel hero-d wide"><div class="row sp"><div><div class="kl">Month</div><div class="huge">${R.name}</div><div class="ks">${R.days} days${a.away ? `, ${a.away} in illness/travel mode` : ""} · against ${pm}</div></div>${nav}</div></section>
  <section class="panel wide" id="mAiP" hidden>${sec("The coach's summary")}<p class="olead" id="mAi"></p><div class="ks">✦ Written by AI (Opus 5.5) from the numbers on this page.</div></section>
  ${/* v18.0 (v6.0): the same numbers as before, in a Training half then a Lifestyle half, plus the same month a year ago */ ""}
  <div class="mhalf wide"><span class="clbl">Training</span></div>
  <section class="panel">${sec("Sessions and load")}<table class="kv wk4">${hd}${row("training", "Sessions", a.sessions, b?.sessions, f0, "up")}${row("training", "Training time", a.train, b?.train, cdur, "up")}${row("training", "Zones 4–5", a.z45, b?.z45, cdur, "up")}${row("load", "Load (TRIMP)", a.load, b?.load, f0, "up")}${row("muscles", "Hard sets", a.hard, b?.hard, f1, "up")}${row("target", "Days in strain target", a.inTarget, b?.inTarget, f0, "up")}
    <tr class="tap" data-go="vo2"><td>VO₂ max</td><td>${R.vo2 ? f1(R.vo2.v) : "–"}</td><td class="ks">${R.vo2 && !R.vo2.stale ? f1(R.vo2.from) : "–"}</td><td>${R.vo2 && !R.vo2.stale ? ch(R.vo2.v, R.vo2.from, f1, "up") : `<span class="ks">${R.vo2 ? "no new reading" : "–"}</span>`}</td></tr></table></section>
  <section class="panel">${sec("Your activities")}${cats.length ? `<table class="kv">${cats.map(([c, v]) => `<tr><td><span class="cat" style="--c:${CAT_COL[c]}">${CAT_AB[c]}</span> ${CATS[c] || c}</td><td>&nbsp;${v.n}×</td><td class="ks">${cdur(v.min)}${v.strain.length ? ` · strain ${f1(mean(v.strain))}` : ""}</td></tr>`).join("")}</table>` : `<div class="ks">No sessions.</div>`}</section>
  <div class="mhalf wide"><span class="clbl">Lifestyle</span></div>
  <section class="panel">${sec("Sleep")}<table class="kv wk4">${hd}${row("m/sleep", "Sleep a night", a.sleep, b?.sleep, cdur, "up")}${row("m/deep", "Deep", a.deep, b?.deep, cdur, "up")}${row("m/rem", "REM", a.rem, b?.rem, cdur, "up")}${row("consistency", "Regularity (SRI)", a.sri, b?.sri, f0, "up")}</table></section>
  <section class="panel">${sec("Bedtimes")}<table class="kv wk4">${hd}${row("consistency", "Average bedtime", rb(a.bed), rb(b?.bed), cclk, "down", minF)}${row("consistency", "Varied by (±)", a.bedSd, b?.bedSd, (v) => f0(v) + " min", "down")}${row("consistency", "Asleep after midnight", a.late, b?.late, f0, "down")}</table><div class="ks">Bedtime = when you fell asleep. ${a.nights} nights.</div></section>
  <section class="panel">${sec("Movement and heart")}<table class="kv wk4">${hd}${row("m/steps", "Steps a day", a.steps, b?.steps, f0, "up")}${row("m/rhr", "Resting HR, avg", a.rhr, b?.rhr, f1, "down")}${row("m/hrv", "HRV, avg", a.hrv, b?.hrv, f0, "up")}${row("readiness", "Readiness, avg", a.ready, b?.ready, f0, "up")}</table>
    <div class="ks">HRV through the month: ${a.hrvSlope == null ? "not enough nights" : `${a.hrvSlope > 0 ? "rising" : "falling"}, about ${f0(Math.abs(a.hrvSlope * a.n))} ms start to end`}.</div></section>
  <section class="panel">${sec("A year ago", info("A year ago", "<p>The same month last year against this one. Blank where Garmin has no data then: overnight data is mostly missing from Dec 2025 to Feb 2026, and before Sep 2025 the watch was worn sparsely.</p>"))}<table class="kv wk4"><tr class="ks"><td></td><td>${monthName(cur).split(" ")[0].slice(0, 3)} ${cur.slice(2, 4)}</td><td>${yaName.slice(0, 3)} ${yaYm.slice(2, 4)}</td><td>change</td></tr>${row("m/steps", "Steps a day", a.steps, ya?.steps, f0, "up")}${row("m/rhr", "Resting HR, avg", a.rhr, ya?.rhr, f1, "down")}${row("m/sleep", "Sleep a night", a.sleep, ya?.sleep, cdur, "up")}${row("vo2", "VO₂ max", R.vo2?.v, vo2Ya?.v, f1, "up")}</table></section>
  <section class="panel">${sec("Trends noticed")}${R.trends.length ? R.trends.map((t) => `<div class="pf ${t.good ? "good" : "bad"}"><i aria-hidden="true"></i><div class="pt">${esc(t.txt)}</div></div>`).join("") : `<div class="ks">Nothing moved more than its usual spread against ${pm}.</div>`}</section>
  <section class="panel">${sec("Strongest patterns", `<a class="more link" data-go="patterns">all ›</a>`)}${R.patterns.length ? R.patterns.map((f) => `<div class="pf ${f.good ? "good" : "bad"}"><i aria-hidden="true"></i><div class="pt">${esc(f.text)}</div></div>`).join("") : `<div class="ks">${cur === last ? "None passed the fluke guard yet." : "Patterns are worked out for the latest 90 days, so they show on the latest month only."}</div>`}</section>
  </div>${Footer()}`;
  if (aiOn()) { const el = $("#mAi"); el.textContent = ""; aiFill(el, "monthly", summary, "", { report: true, words: 120, show: $("#mAiP") }); }
}

// ---------- settings (a sheet: allowed by rule 1) ----------
function sheet(html) { const s = $("#sheet"); s.innerHTML = `<div class="grab"></div>${html}`; s.hidden = false; $("#sheetBg").hidden = false; s.scrollTop = 0; }
function closeSheet() { $("#sheet").hidden = true; $("#sheetBg").hidden = true; }
$("#sheetBg").onclick = closeSheet;
function Inputs() {
  const k = token(), sy = SRC.sync;
  sheet(`<div class="sh-h"><h3>Settings</h3></div>
  <div class="notice ${isSample() ? "" : "ok"}">${isSample() ? `Showing <b>sample data</b>.${loadState.msg ? " " + esc(loadState.msg) + "." : ""} Open your private link once on this device to load your Garmin data.` : `Live Garmin data: ${M.days.length} days, ${M.acts.length} activities. Synced every 15 minutes${sy?.last ? `; last ${new Date(sy.last.at).toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}` : ""}${upTo() ? `; heart rate up to ${upTo()}` : ""}.`}</div>
  <label class="f"><span>Birth year <span class="ks">${SRC.age ? `Garmin age ${SRC.age}` : ""}</span></span><input type="number" id="i-by" value="${cfg.birthYear ?? ""}" placeholder="auto"></label>
  <label class="f">Sex <select id="i-sex"><option ${cfg.sex !== "female" ? "selected" : ""}>male</option><option ${cfg.sex === "female" ? "selected" : ""}>female</option></select></label>
  <label class="f"><span>VO₂ max <span class="ks">not in the Garmin API</span></span><input type="number" id="i-vo2" value="${cfg.vo2 ?? ""}" placeholder="none"></label>
  <label class="f"><span>Body fat % <span class="ks">${SRC.bodyFat ? `scale ${SRC.bodyFat}%` : ""}</span></span><input type="number" id="i-bf" value="${cfg.bodyFat ?? ""}" placeholder="${SRC.bodyFat ?? "none"}"></label>
  <div class="row wrap" style="margin-top:14px;gap:8px"><button class="btn" id="i-save">Save</button>${k ? `<button class="btn ghost" id="i-sync">Sync now</button>` : ""}<button class="btn ghost" data-go="notify">Notifications</button><button class="btn ghost" data-go="journal">Journal</button><button class="btn ghost" data-go="mode">Illness / travel</button><button class="btn ghost" data-go="patterns">Patterns</button><button class="btn ghost" data-go="month">Monthly report</button><button class="btn ghost" data-go="maxes">Maxes</button><button class="btn ghost" data-go="routines">Routines</button><button class="btn ghost" id="i-reset">Reset settings</button></div>
  <div class="ex-h" style="margin-top:16px">Guides</div><div class="guides">${[["howto", "How to use Ember", "morning, before and after training"], ["about", "How to read Ember", "the three rules, colours and badges"], ["formulas", "Formulas", "every calculation and its source"], ["about/coach", "How the coach works", "what it reads, and when AI is used"]].map(([go, t, sub]) => `<a class="kvrow tap" data-go="${go}"><span>${t}<div class="ks">${sub}</div></span><span class="more">›</span></a>`).join("")}</div>`);
  // Coach AI (v12.0): status, this month's spend against the $20 cap, and the off switch. Nothing else depends on it.
  const aiTxt = () => !token() || isSample() ? "Sample mode: no AI." : !AI ? "Checking…" : !AI.key ? "Not set up. Ember works fully without it; add your Anthropic key to the Worker to turn on AI wording and chat." : `${!AI.on ? "Off" : AI.why === "budget" ? "Paused: this month's budget is used" : "On"} · $${(AI.spent || 0).toFixed(2)} of $${AI.cap} this month (${AI.calls || 0} calls).`;
  $("#sheet").insertAdjacentHTML("beforeend", `<div class="ex-h" style="margin-top:16px">Coach AI</div><div class="ks" id="aiS">${aiTxt()}</div>${AI && AI.key ? `<button class="btn ghost sm" id="aiT" style="margin-top:8px">${AI.on ? "Switch AI off" : "Switch AI on"}</button>` : ""}<p class="ks">Without AI everything still works: the coach, briefs, pushes and reports are written by Ember's own code. AI only re-words them and answers chat. Hard cap $20 a month.</p>`);
  const at = $("#aiT"); if (at) at.onclick = async () => { at.disabled = true; try { const r = await fetch("/api/ai/cfg", { method: "POST", headers: { "x-view-token": token(), "content-type": "application/json" }, body: JSON.stringify({ on: !AI.on }) }); if (r.ok) AI = { ...AI, ...(await r.json()) }; } catch {} Inputs(); };
  if (token() && !isSample() && !AI && !Inputs.tried) (Inputs.tried = true), aiLoad().then(() => { if ($("#aiS") && !$("#sheet").hidden) Inputs(); });
  $("#i-save").onclick = () => { const n = (id) => { const v = $(id).value; return v === "" ? null : +v; }; cfg = { ...cfg, birthYear: n("#i-by"), sex: $("#i-sex").value, vo2: n("#i-vo2"), bodyFat: n("#i-bf") }; store.set("cfg", cfg); rebuild(); closeSheet(); render(); };
  $("#i-reset").onclick = () => { cfg = { ...DEFAULT_CONFIG }; store.set("cfg", {}); rebuild(); closeSheet(); render(); };
  const s = $("#i-sync"); if (s) s.onclick = async () => { s.textContent = "Syncing…"; try { await fetch("/api/sync?force=1", { method: "POST", headers: { "x-view-token": token() } }); } catch {} closeSheet(); loadData({ fresh: false }); };
}
$("#inputsBtn").onclick = () => { if (M) Inputs(); };
function Formulas() { view.innerHTML = back() + `<h1 class="ptitle">Formula log</h1><p class="ks">Established: published method as published · Adapted: our inputs or thresholds · Heuristic: no published basis.</p><div class="cols">` + Object.entries(F).map(([id, f]) => `<section class="panel"><div class="sh-h"><b>${f.name}</b>${badge(f.ev)}</div><div class="eyebrow">${id} · ${f.v}</div><p class="ks">${f.plain || ""}</p><pre class="formula">${esc(f.tex)}</pre><div class="ks">${esc(f.src)}</div></section>`).join("") + `</div>` + Footer(); }
// v16.0: the guides live under ⚙︎ Settings → Guides (Steven 20 Nov, choice 3A); the footer keeps the build stamp
const Footer = () => `<footer class="build">${BUILD} · ${isSample() ? "sample data" : "Garmin data" + (upTo() ? " to " + upTo() : "")}</footer>`;

// ---------- v18.0 (v6.0, Steven 22 Nov, option A): Today · Training · Lifestyle ----------
// Lifestyle = always on (Longevity, sleep, movement, heart, stress, body, habits); Training = in and around sessions. Lifestyle
// is a short hub: the Longevity hero, then one row per section, each opening its own page (principle 1). One number = one
// calculation and one target wherever it shows: Today gives today's value, the tab gives its trend.
const STEP_TARGET = 8000; // Longevity's steps target (Paluch 2022), used everywhere since v18.0 (Garmin's daily goal is not shown)
const TONE_TXT = { good: "good", ok: "ok", poor: "poor" };
const toneTag = (t, txt = TONE_TXT[t]) => (t ? `<b class="${t === "good" ? "c-green" : t === "ok" ? "c-amber" : "c-bad"}">${txt}</b>` : "");
const avgOf = (ds, f) => mean(ds.map(f).filter((v) => v != null));
// the same window a year earlier (null where Garmin has nothing then)
const yearAgo = (n, f) => { const t = addDays(M.today.date, -365), ds = M.days.filter((q) => q.date <= t && q.date > addDays(t, -n)); return ds.length ? avgOf(ds, f) : null; };
const hubRow = (go, label, value, sub, extra = "") => `<a class="panel tap hubrow" data-go="${go}"><div class="row sp"><span class="clbl">${label}</span>${more("›")}</div><span class="hv sm">${value}</span><div class="ks">${sub}</div>${extra}</a>`;
const stepsTone = (v) => (v == null ? "" : v >= STEP_TARGET ? "good" : v >= 5000 ? "ok" : "poor");
const lastWeigh = () => { const w = (SRC.weight || []).filter((q) => q.kg != null); return w[w.length - 1] || null; };
const leanPart = () => { try { const H = healthspan(M), f = HS_FACTORS.find((q) => q.id === "lean"), p = H.s6.parts.lean; return p && p.v != null ? { v: p.v, txt: f.fmt(p.v), tgt: f.fmt(tgtOf(f, H)), adj: p.adjDt } : null; } catch { return null; } };
const tonightN = () => { const done = !!journalFor(eveDate()); return { done, n: jconf().tracked.length }; };
// the 7 days of the review week (Sun–Sat) and the week before, the windows weeklyReview uses
const weekDays = (wb) => { const e = weekEndIdx(M, wb); return { e, wk: M.days.slice(Math.max(0, e - 6), e + 1), pv: M.days.slice(Math.max(0, e - 13), Math.max(0, e - 6)) }; };
const dmark = (x, y, f, good) => (x == null || y == null ? `<span class="ks">–</span>` : /^[0.]*$|^0h 00m$|^0 min$/.test(f(Math.abs(x - y))) ? `<span class="ks">same</span>` : `<span class="${(x > y) === (good === "up") ? "c-green" : "c-amber"}">${x > y ? "▲" : "▼"} ${f(Math.abs(x - y))}</span>`);
const wkRow = (go, l, x, y, f, good) => `<tr class="tap" data-go="${go}"><td>${l}</td><td>${x == null ? "–" : f(x)}</td><td class="ks">${y == null ? "–" : f(y)}</td><td>${dmark(x, y, f, good)}</td></tr>`;
const wkHead = `<tr class="ks"><td></td><td>this</td><td>last</td><td>change</td></tr>`;
const wkNav = (W) => `<section class="panel hero-d"><div class="row sp"><div><div class="kl">Week</div><div class="huge">${short(W.start)}–${short(W.end)}</div><div class="ks">against the week before</div></div>
    <div class="seg"><button data-wb="1" ${wkBack >= 7 ? "disabled" : ""} aria-label="Week before">‹</button><button data-wb="-1" ${wkBack === 0 ? "disabled" : ""} aria-label="Week after">›</button></div></div></section>`;
const bindWkNav = () => view.querySelectorAll("[data-wb]").forEach((x) => (x.onclick = () => { wkBack = Math.max(0, Math.min(7, wkBack + +x.dataset.wb)); render(); }));
const sesByCat = (ds) => { const o = {}; for (const a of ds.flatMap((q) => q.acts || [])) o[a.cat] = (o[a.cat] || 0) + 1; return Object.entries(o).sort((x, y) => y[1] - x[1]); };
const planOfWeek = (W, pred) => { const P = thePlan(); if (!P) return null; const E = evalWeek(P, weekStartOf(W.start), pctx()); return E.pieces.map((x, i) => ({ ...x, i })).filter((x) => pred(x.p) && x.r.state !== "off"); };
const ACT_PIECE = (p) => p.sec === "activities" || pieceDef(p.type)?.grp === "Training";
const pieceLine = (xs) => xs.map((x) => `<a class="hstep tap" data-go="piece/${x.i}"><div><b>${esc(pieceTitle(x.p, cj()))}</b><div class="ks" style="color:${ST_C[x.r.state]}">${PIECE_STATE[x.r.state]}</div></div><span class="more">›</span></a>`).join("");

// Today's plan card (v18.0): only the pieces today can still count towards
function todayPieces(W) {
  return W.pieces.filter((x) => { const r = x.r, t = r.rows?.find((q) => q.isToday); if (!t || !t.active) return false;
    if (r.state === "met" || r.state === "off" || r.state === "paused" || r.state === "out") return false;
    const D = pieceDef(x.p.type); if (D.kind === "count") return t.val !== true && (r.need || 0) > 0; if (D.kind === "total") return (r.need || 0) > 0; return true; });
}

// The Last 7 days card (moved from Today to the top of Training in v18.0; same chart)
function last7Card() {
  const last = M.days.slice(-7), hitDays = last.slice(0, -1), n = hitDays.filter((q) => q.target?.state === "in").length, of = hitDays.filter((q) => q.target?.state).length;
  strainWeekChart("l7", last, last.length - 1);
  return `<a class="panel week tap wide" data-go="target">${sec("Last 7 days", more("›"))}<div class="wk-hit"><span class="hv sm">${n}<small>of ${of} days in the target</small></span></div>${slot("l7")}${legend([[DOM.strain, "day strain"], [COL.muted + "88", "target band"], [COL.ink, "readiness (dots: good / moderate / poor)"]])}</a>`;
}
function strainWeekChart(id, last, you) {
  charts[id] = (w) => chart({ w, x: last.map((q) => q.date), xfmt: (s, full) => (full ? dlabel(s) : wday(s)), h: 150, y2: { min: 0, max: 100, fmt: f0 }, unit: "strain", yMin: 0, you, youLabel: "today",
    series: [{ range: [last.map((q) => q.target?.lo ?? null), last.map((q) => q.target?.hi ?? null)], c: COL.muted, label: "Target", op: 0.22, fmt: f1, colorFn: (i) => TGT_COL[last[i].target?.step ?? 1] },
      { v: last.map((q) => q.strain), c: DOM.strain, label: "Strain", dots: true, r: 4.5, w: 0.01, op: 0, fmt: f1 }, { v: last.map((q) => q.ready.score), c: COL.ink, label: "Readiness", axis2: true, w: 1.2, op: 0.5, dots: true, r: 3.2, colorFn: (v) => scoreCol(v), fmt: (v) => f0(v) + "%" }], fmt: f0,
    caption: "Shaded: each day's target. Dots: your strain (left axis); line: readiness % (right axis)." });
}
function trainWeekCard() {
  const W = weeklyReview(M, 0), X = weekExtras(M, 0), { wk } = weekDays(0), n = wk.reduce((s, q) => s + q.acts.length, 0);
  return `<a class="panel tap" data-go="tweek">${sec("Training week · " + short(W.start) + "–" + short(W.end), more("›"))}<span class="hv sm">${n} session${n === 1 ? "" : "s"} · ${hmL(X.a.train)}</span>
    <div class="ks">zone 4–5 ${f0(X.a.z45)} min · ${f1(X.a.hard)} hard sets · ${W.a.hit} day${W.a.hit === 1 ? "" : "s"} in target</div></a>`;
}
function vo2Card() {
  const v = (SRC?.vo2Hist || []).slice(-1)[0], val = v ? v.v : M.cfg.vo2, tgt = vo2Target(M.cfg.age, M.cfg.sex);
  return `<a class="panel tap" data-go="vo2">${sec("VO₂ max", more("›"))}<span class="hv sm">${val ? f1(val) : "–"}<small>${v ? short(v.date) : M.cfg.vo2Date ? short(M.cfg.vo2Date) : ""}</small></span>
    <div class="ks">Longevity target ${f1(tgt)} for ${f0(M.cfg.age)} · ${val ? toneTag(val >= tgt ? "good" : "ok", val >= tgt ? "above" : "below") : ""}</div></a>`;
}

// Training week (the training half of the old weekly review; Sunday morning push)
function TrainWeek() {
  const W = weeklyReview(M, wkBack), a = W.a, b = W.b, X = weekExtras(M, wkBack), xa = X.a, xb = X.b, { e, wk, pv } = weekDays(wkBack);
  const cats = sesByCat(wk), RB = recordBook(), recs = RB.newOnes.filter((x) => { const dt = x.lift?.date ?? x.r?.top?.[0]?.a?.date; return dt && dt >= W.start && dt <= W.end; });
  const hard = wk.reduce((x, q) => (q.strain != null && (!x || q.strain > x.strain) ? q : x), null), nextOf = (q) => (q ? M.days[M.days.indexOf(q) + 1] : null);
  const pcs = planOfWeek(W, ACT_PIECE), ratio = M.days[e]?.ratio;
  info(null, `<p>Last complete week (Sunday to Saturday) of training against the week before: sessions, time, hard minutes, lifting and how often you landed in your strain target. It's ready on Sunday morning. The lifestyle half (sleep, steps, Longevity) is the Lifestyle week, on Sunday evening.</p>`, true);
  view.innerHTML = back(badge("Heuristic")) + `<h1 class="ptitle">Training week</h1><div class="cols">${wkNav(W)}
  <section class="panel wide" id="twAiP" hidden>${sec("The coach's training summary")}<p class="olead" id="twAi"></p><div class="ks">✦ Written by AI (Opus 5.5) from the numbers on this page.</div></section>
  <a class="panel wide tap" data-go="target">${sec("Strain against target, day by day", more("›"))}${slot("twS")}${legend([[DOM.strain, "day strain"], [COL.muted + "88", "target band"], [COL.ink, "readiness"]])}</a>
  <section class="panel wide">${sec("This week vs last")}<table class="kv wk4">${wkHead}
    ${wkRow("training", `Sessions <span class=ks>${cats.map(([c, n]) => `${CATS[c] || c} ${n}`).join(" · ") || "none"}</span>`, a.sessions, b.sessions, f0, "up")}
    ${wkRow("training", "Training time <span class=ks>walks left out</span>", xa.train, xb.train, hmL, "up")}
    ${wkRow("load", "Zone 4–5 minutes", xa.z45, xb.z45, (v) => f0(v) + " min", "up")}
    ${wkRow("muscles", "Strength hard sets", xa.hard, xb.hard, f1, "up")}
    ${wkRow("target", `Days in strain target <span class=ks>of ${a.hitOf}</span>`, a.hit, b.hit, f0, "up")}
    <tr class="tap" data-go="load"><td>Load ratio at week end <span class=ks>band 0.8–1.3×</span></td><td>${ratio == null ? "–" : f2(ratio) + "×"}</td><td class="ks"></td><td>${ratio == null ? "" : toneTag(ratio < 0.8 ? "ok" : ratio <= 1.3 ? "good" : "ok", ratio < 0.8 ? "backing off" : ratio <= 1.3 ? "normal" : "building")}</td></tr></table></section>
  <section class="panel">${sec("Best day")}${W.best ? `<a class="hstep tap" data-go="day/${W.best.d.date}"><div><b>${dlabel(W.best.d.date)} · readiness ${W.best.d.ready.score}%</b><div class="ks">strain ${f1(W.best.d.strain)} that day</div></div><span class="more">›</span></a>` : `<div class="ks">–</div>`}</section>
  <section class="panel">${sec("Hardest day")}${hard ? `<a class="hstep tap" data-go="day/${hard.date}"><div><b>${dlabel(hard.date)} · strain ${f1(hard.strain)}</b><div class="ks">${nextOf(hard)?.ready?.score != null ? `readiness the next morning ${nextOf(hard).ready.score}%` : ""}</div></div><span class="more">›</span></a>` : `<div class="ks">–</div>`}</section>
  <a class="panel tap" data-go="records">${sec("New records", more("›"))}<span class="hv sm">${recs.length}</span><div class="ks">${recs.length ? esc(recs.slice(0, 3).map((x) => (x.lift ? x.lift.name || "lift" : x.r.pill)).join(" · ")) : "none this week"}</div></a>
  ${pcs ? `<section class="panel">${sec("Plan: activity pieces", `<a class="more link" data-go="plan">plan ›</a>`)}${pcs.length ? pieceLine(pcs) : `<div class="ks">Your plan has no activity pieces.</div>`}</section>` : ""}
  <a class="panel tap" data-go="lweek">${sec("Lifestyle week", more("›"))}<div class="ks">Sleep, bedtimes, steps, heart and Longevity for the same week.</div></a>
  </div>${Footer()}`;
  strainWeekChart("twS", wk, wkBack === 0 ? wk.length - 1 : undefined);
  bindWkNav(); mount();
  if (aiOn()) aiFill($("#twAi"), "training week", [`Week ${short(W.start)}–${short(W.end)}.`, `${a.sessions} sessions (week before ${b.sessions}): ${cats.map(([c, n]) => `${CATS[c] || c} ${n}`).join(", ")}.`, `Training ${hmL(xa.train)} (${hmL(xb.train)}), zone 4–5 ${f0(xa.z45)} min (${f0(xb.z45)}), ${f1(xa.hard)} hard sets (${f1(xb.hard)}).`, `${a.hit} of ${a.hitOf} days in the strain target.`, ratio != null ? `Load ratio at week end ${f2(ratio)}.` : "", hard ? `Hardest day ${dlabel(hard.date)}, strain ${f1(hard.strain)}.` : ""].join(" "), "", { report: true, words: 90, show: $("#twAiP") });
}

// Lifestyle week (the lifestyle half of the old weekly review; Sunday evening push)
function LifeWeek() {
  const W = weeklyReview(M, wkBack), a = W.a, b = W.b, X = weekExtras(M, wkBack), xa = X.a, xb = X.b;
  const dayL = (q, why) => (q ? `<a class="hstep tap" data-go="night/${q.d.date}"><div><b>${dlabel(q.d.date)} · ${q.d.ready.score}%</b><div class="ks">${esc(why)}</div></div><span class="more">›</span></a>` : `<div class="ks">–</div>`);
  info(null, `<p>Last complete week (Sunday to Saturday) of the always-on habits against the week before: Longevity, your plan, sleep and bedtimes, steps, heart and health. It's ready on Sunday evening; the training half is the Training week, on Sunday morning.</p>`, true);
  view.innerHTML = back(badge("Heuristic")) + `<h1 class="ptitle">Lifestyle week</h1><div class="cols">${wkNav(W)}
  <section class="panel wide" id="lwAiP" hidden>${sec("The coach's lifestyle summary")}<p class="olead" id="lwAi"></p><div class="ks">✦ Written by AI (Opus 5.5) from the numbers on this page.</div></section>
  <a class="panel tap" data-go="healthspan">${sec("Longevity age", more("›"))}<span class="hv sm">${X.hs.a == null ? "–" : f1(X.hs.a) + "<small>years</small>"}</span><div class="ks">${X.hs.b == null ? "" : "was " + f1(X.hs.b) + " · "}${dmark(X.hs.a, X.hs.b, (v) => f2(v) + " yr", "down")}</div></a>
  <section class="panel focusp">${sec("One focus for this week")}<a class="tap" data-go="${W.focus.go}"><div class="kv sm">${esc(W.focus.txt)}</div></a></section>
  ${weekPlanSection(weekStartOf(W.start))}
  <section class="panel wide">${sec("This week vs last")}<table class="kv wk4">${wkHead}
    ${wkRow("sleep", "Sleep, average a night", a.sleep, b.sleep, hmL, "up")}
    ${wkRow("m/debt", "Sleep debt <span class=ks>vs your " + hmL(W.need) + " need</span>", a.debt, b.debt, hmL, "down")}
    <tr class="tap" data-go="consistency"><td>Average bedtime <span class=ks>asleep at</span></td><td>${xa.bed == null ? "–" : clock(xa.bed)}</td><td class="ks">${xb.bed == null ? "–" : clock(xb.bed)}</td><td>${dmark(xa.bed == null ? null : relM(xa.bed), xb.bed == null ? null : relM(xb.bed), (v) => f0(v) + " min", "down")}</td></tr>
    ${wkRow("consistency", "Bedtime varied by (±)", xa.bedSd, xb.bedSd, (v) => f0(v) + " min", "down")}
    ${wkRow("consistency", "Regularity (SRI) at week end", a.sri, b.sri, f0, "up")}
    ${(() => { const S = weekendShift(wkBack + 2), x = S[S.length - 1 - wkBack]?.v ?? null, y = S[S.length - 2 - wkBack]?.v ?? null; return wkRow("wshift", "Weekend shift <span class=ks>aim under 1 h</span>", x, y, (v) => f0(Math.abs(v)) + " min", "down"); })()}
    ${wkRow("m/steps", `Steps a day <span class=ks>target ${f0(STEP_TARGET)}</span>`, xa.steps, xb.steps, f0, "up")}
    ${(() => { const E = exWeeks(wkBack + 3), x = E[E.length - 2 - wkBack], y = E[E.length - 3 - wkBack]; return wkRow("move", "Exercise minutes <span class=ks>WHO 150–300</span>", x?.ex, y?.ex, f0, "up"); })()}
    ${(() => { const { wk, pv } = weekDays(wkBack); return wkRow("stressp", "High stress a day <span class=ks>Garmin's estimate</span>", avgOf(wk, hiStress), avgOf(pv, hiStress), (v) => f0(v) + " min", "down") + wkRow("stressp", "Recharge a day <span class=ks>Body Battery</span>", avgOf(wk, bbCharge), avgOf(pv, bbCharge), f0, "up"); })()}
    ${wkRow("m/hrv", "HRV, average", a.hrv, b.hrv, f0, "up")}
    ${wkRow("m/rhr", "Resting HR, average", a.rhr, b.rhr, f1, "down")}
    ${wkRow("health", "Health-monitor days off", a.health, b.health, f0, "down")}</table></section>
  <a class="panel wide tap" data-go="sleep">${sec("Sleep, night by night", more("›"))}${slot("lwS")}</a>
  <a class="panel wide tap" data-go="move">${sec("Steps, day by day", more("›"))}${slot("lwP")}</a>
  <section class="panel">${sec("Best night")}${dayL(W.best, W.whyBest ? "The day before: " + W.whyBest : "")}</section>
  <section class="panel">${sec("Worst night")}${dayL(W.worst, "Likely cause: " + W.whyWorst)}</section>
  <a class="panel tap" data-go="tweek">${sec("Training week", more("›"))}<div class="ks">Sessions, hard minutes, lifting and strain target for the same week.</div></a>
  </div>${Footer()}`;
  const { wk } = weekDays(wkBack);
  charts.lwS = (w) => chart({ w, x: wk.map((q) => q.date), xfmt: (s, f) => (f ? dlabel(s) : wday(s)), h: 160, unit: "hours", yMin: 0, ystep: 2, yfmt: (v) => f0(v) + "h", fmt: (v) => hm(v * 60),
    series: [{ v: wk.map((q) => (q.total == null ? null : q.total / 60)), c: DOM.sleep, label: "Sleep", bars: true }], bands: [{ lo: 7, hi: 9, c: COL.green, label: "7–9 h" }], onPick: (i) => go("night/" + wk[i].date), caption: "Bars: sleep each night of the week (the night ending that morning). Green band: 7–9 h." });
  charts.lwP = (w) => chart({ w, x: wk.map((q) => q.date), xfmt: (s, f) => (f ? dlabel(s) : wday(s)), h: 150, unit: "steps", yMin: 0, fmt: f0, yfmt: (v) => (v >= 1000 ? f0(v / 1000) + "k" : f0(v)),
    series: [{ v: wk.map((q) => q.steps), c: COL.teal, label: "Steps", bars: true, fmt: f0 }], bands: [{ lo: STEP_TARGET, hi: null, c: COL.green, label: "8k+" }], onPick: (i) => go("day/" + wk[i].date), caption: "Bars: steps each day of the week. Green band: 8,000 and up, Longevity's target." });
  bindWkNav(); bindWeekPlan(weekStartOf(W.start)); mount();
  if (aiOn()) aiFill($("#lwAi"), "lifestyle week", [`Week ${short(W.start)}–${short(W.end)}.`, X.hs.a != null ? `Longevity age ${f1(X.hs.a)} (${f1(X.hs.b)}).` : "", `Sleep ${hmL(a.sleep)} a night (week before ${hmL(b.sleep)}), sleep debt ${hmL(a.debt)}.`, xa.bed != null ? `Average bedtime ${clock(xa.bed)} (± ${f0(xa.bedSd)} min).` : "", `Steps ${f0(xa.steps)} a day (${f0(xb.steps)}).`, `HRV ${f0(a.hrv)} ms (${f0(b.hrv)}), resting HR ${f1(a.rhr)} bpm (${f1(b.rhr)}).`, `Focus: ${W.focus.txt}`].join(" "), "", { report: true, words: 90, show: $("#lwAiP") });
}

// Weekend shift (v18.2, r72 idea 2, "social jet lag"): how much later the middle of your sleep sits on Fri and Sat nights
// than on weeknights. Per week (Sunday start): weekend = the nights ending Sat and Sun morning; weeknights = those ending
// Mon–Fri morning. Needs 3+ weeknights and 1+ weekend night. Reference band: under 1 h (Roenneberg 2012: 1 h+ of social jet
// lag goes with worse sleep and metabolic health; Islam 2020 meta-analysis), so no avg line (principle 3).
const midRel = (q) => (q?.mid == null ? null : relM(((q.mid % 1440) + 1440) % 1440));
function weekendShift(nWeeks = 12) {
  const by = M.byDate || Object.fromEntries(M.days.map((q) => [q.date, q])), ws0 = weekStartOf(M.today.date), out = [];
  for (let k = nWeeks; k >= 1; k--) {
    const ws = addDays(ws0, -7 * k), wd = [1, 2, 3, 4, 5].map((i) => midRel(by[addDays(ws, i)])).filter((v) => v != null), we = [6, 7].map((i) => midRel(by[addDays(ws, i)])).filter((v) => v != null);
    out.push({ from: ws, v: wd.length >= 3 && we.length >= 1 ? mean(we) - mean(wd) : null, wd: wd.length ? mean(wd) : null, we: we.length ? mean(we) : null });
  }
  return out;
}
const WS_BAND = [0, 60], wsTone = (v) => (v == null ? "" : Math.abs(v) <= 60 ? "good" : Math.abs(v) <= 120 ? "ok" : "poor");
const wsTxt = (v) => (v == null ? "–" : `${hmL(Math.abs(v))} ${v >= 0 ? "later" : "earlier"}`);
function wsChart(id, S) {
  charts[id] = (w) => chart({ w, x: S.map((q) => q.from), h: 180, unit: "minutes", fmt: (v) => f0(v) + " min", yfmt: f0, yMin: Math.min(0, ...S.map((q) => q.v ?? 0)), xticks: 4, xfmt: (s, f) => (f ? "Weekend after the week of " + short(s) : short(s)),
    series: [{ v: S.map((q) => q.v), c: DOM.sleep, label: "Weekend shift", bars: true, fmt: (v) => wsTxt(v) }], bands: [{ lo: WS_BAND[0], hi: WS_BAND[1], c: COL.green, label: "under 1 h" }], you: S.length - 1, youLabel: "last weekend",
    caption: "Bars: how much later your sleep midpoint was on Fri and Sat nights than on that week's weeknights, last 12 weekends. Green band: under 1 hour. Gaps: weeks without enough nights." });
}
function wsCard(go = "wshift") {
  const S = weekendShift(12), last = [...S].reverse().find((q) => q.v != null), typ = median(S.map((q) => q.v).filter((v) => v != null));
  wsChart("wsC", S);
  return `<a class="panel tap wide" data-go="${go}">${sec("Weekend shift", more("›"))}<span class="hv sm">${last ? hmL(Math.abs(last.v)) : "–"}<small>${last ? (last.v >= 0 ? "later" : "earlier") + " on Fri–Sat nights" : "not enough nights"}</small></span>
    <div class="ks">aim: under 1 h · ${last ? toneTag(wsTone(last.v), Math.abs(last.v) <= 60 ? "good" : Math.abs(last.v) <= 120 ? "a bit high" : "high") : ""}${typ != null ? ` · your usual ${wsTxt(typ)}` : ""}</div>${slot("wsC")}</a>`;
}
function WeekendShift() {
  const S = weekendShift(26), ok = S.filter((q) => q.v != null), last = ok[ok.length - 1], typ = median(ok.map((q) => q.v));
  wsChart("wsP", S.slice(-12));
  view.innerHTML = back(badge("Adapted")) + `<h1 class="ptitle">Weekend shift</h1><div class="cols">
  <section class="panel hero-d"><div class="huge">${last ? hmL(Math.abs(last.v)) : "–"}</div><div class="ks">${last ? `${last.v >= 0 ? "later" : "earlier"} midpoint on Fri and Sat nights, weekend after ${short(last.from)}` : "Not enough nights yet."}${typ != null ? ` · your usual over 26 weeks ${wsTxt(typ)}` : ""}</div></section>
  ${explain({ what: "How far the middle of your sleep moves at the weekend: the average sleep midpoint on Friday and Saturday nights minus the average on that week's weeknights. Researchers call a big gap “social jet lag”: your body clock is pulled to a different time zone every weekend.",
    scale: last ? { v: Math.abs(last.v), min: 0, max: 180, bands: [[0, 60, "under 1 h", COL.green], [60, 120, "1–2 h", COL.amber], [120, 180, "2 h+", COL.red]], fmt: (v) => hmL(v), youLabel: "last weekend" } : null,
    todo: "Keep it under an hour. The quickest fix is the wake time: get up within an hour of your weekday time on Saturday and Sunday, and nap early in the afternoon if you need to. A later bedtime matters less than a long lie-in.",
    how: { fid: "SLP-2", inputs: { "Weeknight midpoint": last?.wd != null ? clock(last.wd) : "–", "Weekend midpoint": last?.we != null ? clock(last.we) : "–" } }, F })}
  <section class="panel wide">${sec("Last 12 weekends")}${slot("wsP")}</section>
  <a class="panel tap" data-go="consistency">${sec("Sleep consistency", more("›"))}<div class="ks">Night by night, and your body-clock window.</div></a>
  </div>${Footer()}`;
  mount();
}

// The Lifestyle tab: the hub
function LifeHub() {
  const H = healthspan(M), L = healthspan(M, weekEndIdx(M, 1)), younger = H.hsAge <= H.age, dWk = H.hsAge - L.hsAge;
  const d = M.today, n = lastNight(), d30 = M.days.slice(-30), d7 = M.days.slice(-7), P = thePlan();
  const PW = P ? evalWeek(P, weekStartOf(d.date), pctx()) : null;
  const slp = n.sleep7, slT = slp == null ? "" : slp >= 420 && slp <= 540 ? "good" : slp >= 360 ? "ok" : "poor";
  const st30 = avgOf(d30, (q) => (q.date === d.date ? null : q.steps)), rhr30 = avgOf(d30, (q) => q.rhr), rhrY = yearAgo(30, (q) => q.rhr), HS = healthSummary(d);
  const hi7 = avgOf(d7, (q) => q.stressHighMin), wgt = lastWeigh(), lean = leanPart(), J = tonightN(), PAT = runPatternsCached(), pat = PAT.negative[0] || PAT.positive[0];
  const W = weeklyReview(M, 0), X = weekExtras(M, 0), l14 = M.days.slice(-14), d90 = M.days.slice(-90), Bh = normalBand(d90.map(hiStress)), WG = (SRC.weight || []).filter((q) => q.kg != null).slice(-12);
  const sp = (id, vals, o) => { charts[id] = (w) => rsEl(rangeSpark(vals, { w: Math.min(w, 320), h: 56, ...o })); return `<div class="rs-slot">${slot(id)}</div>`; };
  const spSl = sp("hbS", l14.map((q) => (q.total == null ? null : q.total / 60)), { band: [7, 9], color: DOM.sleep, fmt: (v) => hm(v * 60), label: "Sleep, last 14 nights, against 7 to 9 hours" });
  const spSt = sp("hbM", d30.map((q) => q.steps), { threshold: STEP_TARGET, color: COL.teal, label: "Steps, last 30 days, against 8,000" });
  const spR = sp("hbH", d90.map((q) => q.rhr), { band: d.rhrBand, color: DOM.hr, label: "Resting HR, last 90 days, against your normal" });
  const spX = sp("hbX", l14.map(hiStress), { band: Bh, color: COL.orange, fmt: (v) => hmL(v), label: "High stress minutes, last 14 days, against your normal" });
  const spB = WG.length >= 2 ? sp("hbB", WG.map((q) => q.kg), { color: COL.ink, fmt: f1, label: "Your last weigh-ins" }) : "";
  view.innerHTML = `<h1 class="ptitle">Lifestyle</h1><div class="cols">
  <a class="panel tap wide" data-go="healthspan"><div class="row sp"><span class="clbl">Longevity age</span>${more("›")}</div><div class="row" style="gap:16px">${ring(Math.max(0.04, Math.min(1, 0.5 + (H.age - H.hsAge) / 20)), younger ? COL.green : COL.amber, 84, 8, `<div class="rv">${f1(H.hsAge)}</div><div class="rl">years</div>`)}
    <div><div class="hv sm ${younger ? "c-green" : "c-amber"}">${f1(Math.abs(H.age - H.hsAge))} yrs ${younger ? "younger" : "older"}</div><div class="ks">than your age, ${f0(H.age)}</div><div class="ks">vs last week <b class="${yrCls(dWk)}">${yrs(dWk)}</b> · heading for ${f1(H.hsAge30)}</div></div></div></a>
  ${planHubRow(P, PW)}
  ${hubRow("sleep", "Sleep", `${hmL(slp)}<small>7-night avg</small>`, `target 7–9 h · ${toneTag(slT)} · debt ${hmL(DEBT.debt7)} · regularity ${f0(d.sri)}`, spSl)}
  ${hubRow("move", "Movement", `${f0(st30)}<small>steps a day, 30 days</small>`, `vs ${f0(STEP_TARGET)} · ${toneTag(stepsTone(st30))} · exercise ${f0(exWeeks(2)[0].ex)} min last week (WHO 150–300) · ${toneTag(exTone(exWeeks(2)[0].ex))}`, spSt)}
  ${hubRow("heart", "Heart & health", `${f0(rhr30)}<small>bpm resting HR, 30 days</small>`, `${rhrY != null ? `a year ago ${f0(rhrY)} · ` : ""}health monitor <b style="color:${HM_COL[HS.level]}">${esc(HS.word.toLowerCase())}</b>`, spR)}
  ${hubRow("stressp", "Stress & recharge", `${hmL(hi7)}<small>high stress a day, 7 days</small>`, `${Bh ? `your normal ${hmL(Bh[0])}–${hmL(Bh[1])} · ${toneTag(bandTone(hi7, Bh, "down"), hi7 > Bh[1] ? "above normal" : hi7 < Bh[0] ? "below normal" : "normal")} · ` : ""}Garmin's estimate, never scored`, spX)}
  ${hubRow("body", "Body", wgt ? `${f1(wgt.kg)}<small>kg · ${short(wgt.date)}</small>` : "No weigh-ins", lean ? `lean mass ${lean.txt}, target ${lean.tgt} · ${toneTag(lean.v >= 80 ? "good" : "ok")}` : "from your Index scale", spB)}
  ${hubRow("habits", "Habits", J.done ? "Done ✓<small>tonight's journal</small>" : `${J.n}<small>to tick tonight</small>`, pat ? `strongest pattern: ${esc(pat.text)}` : "patterns appear once there's enough journal data")}
  ${hubRow("lweek", "Lifestyle week · " + short(W.start) + "–" + short(W.end), `Longevity ${X.hs.a == null ? "–" : f1(X.hs.a)}<small>${X.hs.b == null ? "" : "was " + f1(X.hs.b)}</small>`, `sleep ${hmL(W.a.sleep)} · steps ${f0(X.a.steps)}`)}
  </div>${Footer()}`;
  const nb = $("#lh-newplan"); if (nb) nb.onclick = () => { planDraft = null; go("planedit"); };
  mount();
}
// r77 (Steven 23 Nov 13:27: "If a plan is running it should show me what the plan is. If it's not it should just be a
// button to create a plan"): the hub's plan row is only the weekly plan. Running: its pieces and this week's count, tap opens
// #plan. None: one Create a plan button straight to the builder.
function planHubRow(P, PW) {
  if (!P || !PW) return `<section class="panel hubrow"><div class="row sp"><span class="clbl">Weekly plan</span></div><button class="btn wide" id="lh-newplan" style="margin-top:8px">Create a plan</button></section>`;
  const head = PW.status === "paused" ? "Paused<small>illness/travel mode</small>" : PW.status === "met" ? `All ${PW.n} done<small>this week</small>` : `${PW.onTrack} of ${PW.n}<small>on track this week</small>`;
  return hubRow("plan", "Weekly plan", head, PW.pieces.map((x) => esc(pieceDef(x.p.type).short(x.p.v, cj()))).join(" · "));
}
// Section pages (v18.0). Each card keeps the chart of the thing it opens; new cards follow principle 3: a labelled axis, a
// ring on today (or this week), a caption, and one reference: a band (good range or your normal) or a dashed avg.
const pctl = (xs, p) => { const v = xs.filter((x) => x != null).sort((a, b) => a - b); if (v.length < 8) return null; const i = (v.length - 1) * p, lo = Math.floor(i); return v[lo] + (v[Math.min(v.length - 1, lo + 1)] - v[lo]) * (i - lo); };
const normalBand = (vals) => { const a = pctl(vals, 0.25), b = pctl(vals, 0.75); return a == null ? null : [a, b]; }; // your normal = the middle half of your last 90 days
const rsEl = (html) => { const t = document.createElement("template"); t.innerHTML = html; return t.content.firstChild; };
const bandTone = (v, B, good) => (v == null || !B ? "" : v >= B[0] && v <= B[1] ? "good" : (v > B[1]) === (good === "up") ? "good" : "ok");
// Exercise minutes (idea 1, r72): minutes in heart-rate zones 1–5 during recorded sessions, zone 4–5 minutes counted twice
// (WHO: one vigorous minute = two moderate). Ember's own zones, not Garmin's intensity minutes. Weeks run Sunday to Saturday.
const exMinDay = (d) => (d.acts || []).reduce((s, a) => s + (a.z13 || 0) + 2 * (a.z45 || 0), 0);
const weeksBack = (n) => { const out = [], ws0 = weekStartOf(M.today.date); for (let k = n - 1; k >= 0; k--) { const from = addDays(ws0, -7 * k), days = M.days.filter((q) => q.date >= from && q.date <= addDays(from, 6)); out.push({ from, days }); } return out; };
const exWeeks = (n = 12) => weeksBack(n).map((w) => ({ ...w, ex: w.days.reduce((s, q) => s + exMinDay(q), 0), active: w.days.filter((q) => exMinDay(q) >= 10).length }));
const WHO_BAND = [150, 300], exTone = (v) => (v == null ? "" : v >= WHO_BAND[0] ? "good" : v >= 75 ? "ok" : "poor");
// weekly means over the last n weeks, for the 12-month heart charts
const weeklyMean = (n, f) => weeksBack(n).map((w) => ({ from: w.from, v: avgOf(w.days, f) }));
const hiStress = (q) => (q.stressHighMin ?? null);
// recharge: Garmin's Body Battery "charged" for the day; where it's missing, the morning high minus the previous day's low
const bbCharge = (q) => { if (q.bbCharged != null) return q.bbCharged; const p = M.days[M.days.indexOf(q) - 1]; return p?.bbLow != null && q.bbHigh != null ? Math.max(0, q.bbHigh - p.bbLow) : null; };
const secPage = (title, sub, body, pageInfo) => { if (pageInfo) info(null, pageInfo, true); view.innerHTML = back() + `<h1 class="ptitle">${title}</h1>${sub ? `<p class="ks psub">${sub}</p>` : ""}<div class="cols">${body}</div>${Footer()}`; mount(); };
function Movement() {
  const d = M.today, d30 = M.days.slice(-30), st30 = avgOf(d30, (q) => (q.date === d.date ? null : q.steps)), EW = exWeeks(12), cur = EW[EW.length - 1], prev = EW[EW.length - 2];
  charts.mvSt = (w) => chart({ w, x: d30.map((q) => q.date), h: 170, unit: "steps", fmt: f0, yfmt: (v) => (v >= 1000 ? f0(v / 1000) + "k" : f0(v)), yMin: 0, xticks: 4,
    series: [{ v: d30.map((q) => q.steps), c: COL.teal, label: "Steps", bars: true, fmt: f0 }], bands: [{ lo: STEP_TARGET, hi: null, c: COL.green, label: "8k+" }], you: d30.length - 1, youLabel: "today so far", onPick: (i) => go("day/" + d30[i].date),
    caption: "Bars: steps each day, last 30 days. Green band: 8,000 and up, Longevity's target. Ringed: today so far." });
  charts.mvEx = (w) => chart({ w, x: EW.map((q) => q.from), h: 190, unit: "min/week", fmt: f0, yMin: 0, xticks: 4, xfmt: (s, f) => (f ? "Week of " + short(s) : short(s)),
    series: [{ v: EW.map((q) => q.ex), c: COL.orange, label: "Exercise minutes", bars: true, fmt: f0 }], bands: [{ lo: WHO_BAND[0], hi: WHO_BAND[1], c: COL.green, label: "150–300" }], you: EW.length - 1, youLabel: "so far",
    caption: "Bars: exercise minutes each week (Sunday to Saturday), last 12 weeks. Green band: the WHO guideline, 150–300 min a week. Ringed: this week so far." });
  // v18.3 sitting: Garmin's sedentary time (awake and not moving: sitting, but also standing still), finished days only
  const sd = d30.filter((q) => q.date !== d.date), sed30 = avgOf(sd, (q) => q.sedMin), nSed = sd.filter((q) => q.sedMin != null).length, Bs = normalBand(M.days.slice(-91, -1).map((q) => q.sedMin));
  if (nSed >= 2) charts.mvSd = (w) => chart({ w, x: sd.map((q) => q.date), h: 170, unit: "hours", fmt: (v) => hmL(v), yfmt: (v) => f0(v / 60) + "h", yMin: 0, ystep: 240, xticks: 4,
    series: [{ v: sd.map((q) => q.sedMin), c: COL.muted, label: "Sedentary", bars: true, fmt: (v) => hmL(v) }], bands: Bs ? [{ lo: Bs[0], hi: Bs[1], c: COL.green, label: "your normal" }] : [], avg: Bs ? undefined : sed30, you: sd.length - 1, youLabel: "yesterday", onPick: (i) => go("day/" + sd[i].date),
    caption: `Bars: Garmin's sedentary time (awake and still, not only sitting) each finished day, last 30 days. ${Bs ? "Shaded: your normal, the middle half of your last 90 days." : "Dashed: your average so far (your normal needs a few more weeks of days)."}` });
  const sedCard = `<section class="panel wide">${sec("Sedentary time", info("Sedentary time (Garmin)", "<p><b>What it is:</b> Garmin splits every day into sleeping, sedentary, active and highly active time; they add up to 24 hours. Sedentary is every awake minute your wrist barely moves: sitting at a desk, driving, on the sofa, but also standing still and lying awake in bed. Sleep is not in it (Garmin counts that separately). Short walks around the office count as active, not sedentary.</p><p><b>Is it accurate?</b> As a count of still time, roughly yes. As a count of sitting, no: a wrist can't tell sitting from standing, so it reads higher than your real sitting time. 14–15 hours is normal for an office day (about 17 awake hours minus 2–3 hours on your feet). Compare it with your own normal, not with sitting figures from studies.</p><p><b>What the research says:</b> the 8-hour line is where risk starts rising in self-reported sitting, not a target. Most office workers sit more than that. In over a million adults (Ekelund 2016, Lancet), 60–75 min a day of moderate activity (brisk walking or more) cancelled out the extra risk of sitting over 8 hours. Watch-measured studies (Ekelund 2020) put it at about 30–40 min a day of moderate-to-vigorous activity. Breaking up long sits (a few minutes on your feet every 30–60 minutes) also helps.</p><p><b>So in Ember:</b> the shaded band is your normal (the middle half of your last 90 days), and below it is good. What offsets the still time is moving: the line under the number adds up Garmin's active and highly active time a day, on a scale of under 30 min (poor), 30–60 min (ok) and an hour or more (good), from the studies above. Garmin's active time includes easy walking, so it's a rough guide; exercise minutes above are the stricter WHO count.</p><p>Garmin's sedentary time is read from 22 Nov 2026; older days fill in over about a week (one day per sync).</p>"))}
    ${nSed ? `<span class="hv sm">${hmL(sed30)}<small>a day, ${nSed} day${nSed === 1 ? "" : "s"}</small></span><div class="ks">${Bs ? `your normal ${hmL(Bs[0])}–${hmL(Bs[1])} · ${toneTag(bandTone(sed30, Bs, "down"), sed30 > Bs[1] ? "above normal" : sed30 < Bs[0] ? "below normal" : "normal")} · ` : ""}Garmin's sedentary time</div>${(() => { const mv = avgOf(sd, (q) => (q.activeMin == null && q.hiActiveMin == null ? null : (q.activeMin || 0) + (q.hiActiveMin || 0))); return mv == null ? "" : `<div class="ks">Moving (offsets sitting): ${hmL(mv)} a day · ${toneTag(mv >= 60 ? "good" : mv >= 30 ? "ok" : "bad", mv >= 60 ? "1 h+ a day" : mv >= 30 ? "30–60 min" : "under 30 min")} · active ${hmL(avgOf(sd, (q) => q.activeMin))} + highly active ${hmL(avgOf(sd, (q) => q.hiActiveMin))}</div>`; })()}${nSed >= 2 ? slot("mvSd") : ""}` : `<div class="ks">No days yet: Garmin's sedentary time is read from 22 Nov 2026 and older days fill in over the next week.</div>`}</section>`;
  secPage("Movement", "", `
  <a class="panel tap wide" data-go="m/steps">${sec("Steps", more("›"))}<span class="hv sm">${f0(st30)}<small>a day, 30 days</small></span><div class="ks">target ${f0(STEP_TARGET)} · ${toneTag(stepsTone(st30))} · today ${f0(d.steps)}</div>${slot("mvSt")}</a>
  <section class="panel wide">${sec("Exercise minutes", info("Exercise minutes", `<p>Minutes your heart rate spent in your zones 1–5 during recorded sessions, with zone 4–5 minutes counted twice: the WHO counts one vigorous minute as two moderate ones. The WHO guideline for adults is 150–300 moderate minutes a week (or the vigorous equivalent); more is fine.</p><p>This is Ember's own count from your sessions' heart rate, not Garmin's intensity minutes (which were 0 on most recent days). Walks only count where your heart rate reached zone 1. Your plan's "Session time" piece is a different number: it counts the whole length of each session, warm-up and rests included.</p>`))}
    <span class="hv sm">${f0(prev.ex)}<small>min last week</small></span><div class="ks">WHO 150–300 · ${toneTag(exTone(prev.ex), prev.ex >= WHO_BAND[0] ? (prev.ex > WHO_BAND[1] ? "above the band" : "in the band") : prev.ex >= 75 ? "half way" : "low")} · ${prev.active} active day${prev.active === 1 ? "" : "s"} · this week so far ${f0(cur.ex)}</div>${slot("mvEx")}</section>
  ${sedCard}`,
  `<p>How much you move: steps against Longevity's 8,000 a day (the same target everywhere in Ember), and weekly exercise minutes against the WHO guideline.</p>`);
}
function Heart() {
  const d = M.today, d30 = M.days.slice(-30), HS = healthSummary(d), r30 = avgOf(d30, (q) => q.rhr), h30 = avgOf(d30, (q) => q.hrv), rY = yearAgo(30, (q) => q.rhr), hY = yearAgo(30, (q) => q.hrv);
  const R = weeklyMean(52, (q) => q.rhr), V = weeklyMean(52, (q) => q.hrv), rLo = weeklyMean(52, (q) => q.rhrBand?.[0]), rHi = weeklyMean(52, (q) => q.rhrBand?.[1]), vLo = weeklyMean(52, (q) => q.hrvBand?.[0]), vHi = weeklyMean(52, (q) => q.hrvBand?.[1]);
  const trend = (now, ago, good) => (now == null || ago == null ? "" : Math.abs(now - ago) < 1 ? toneTag("good", "steady") : (now < ago) === (good === "down") ? toneTag("good", "improving") : toneTag("ok", "slipping"));
  const mk = (id, S, lo, hi, c, unit, cap) => (charts[id] = (w) => chart({ w, x: S.map((q) => q.from), h: 180, unit, fmt: f0, xticks: 4, xfmt: (s, f) => (f ? "Week of " + short(s) : monthY(s)),
    series: [{ v: S.map((q) => q.v), c, label: unit === "bpm" ? "Resting HR" : "HRV", w: 1.8, dots: true, r: 2, fmt: f1 }], env: [lo.map((q) => q.v), hi.map((q) => q.v)], envC: COL.green, you: S.length - 1, youLabel: "this week", caption: cap }));
  mk("htR", R, rLo, rHi, DOM.hr, "bpm", "Dots: your weekly average resting HR, last 12 months. Shaded: your normal at the time (60 days). Gaps: weeks with no overnight data.");
  mk("htV", V, vLo, vHi, DOM.hrv, "ms", "Dots: your weekly average overnight HRV, last 12 months. Shaded: your normal at the time. Gaps: weeks with no overnight data.");
  secPage("Heart & health", "", `
  <a class="panel tap wide" data-go="m/rhr">${sec("Resting HR, 12 months", more("›"))}<span class="hv sm">${f0(r30)}<small>bpm · 30-day avg</small></span><div class="ks">${rY != null ? `a year ago ${f0(rY)} · ${trend(r30, rY, "down")}` : "no data a year ago"}${d.rhrBand ? ` · your normal ${f0(d.rhrBand[0])}–${f0(d.rhrBand[1])}` : ""}</div>${slot("htR")}</a>
  <a class="panel tap wide" data-go="m/hrv">${sec("HRV, 12 months", more("›"))}<span class="hv sm">${f0(h30)}<small>ms · 30-day avg</small></span><div class="ks">${hY != null ? `a year ago ${f0(hY)} · ${trend(h30, hY, "up")}` : "no data a year ago"}${d.hrvBand ? ` · your normal ${f0(d.hrvBand[0])}–${f0(d.hrvBand[1])}` : ""} · shown, not scored</div>${slot("htV")}</a>
  <a class="panel tap" data-go="health">${sec("Health monitor", more("›"))}${hmDots(d)}<span class="hv sm" style="color:${HM_COL[HS.level]}">${HS.word}</span><div class="ks">${esc(HS.sub)} · HRV, resting HR, sleeping HR, breathing, sleep stress</div></a>`,
  `<p>Your heart's long view: resting HR and HRV over 12 months against your normal at the time, and the overnight health monitor. Resting HR counts in Longevity; HRV is shown, not scored. Garmin's overnight data has a gap from Dec 2025 to Feb 2026, so those weeks are empty.</p>`);
}
function StressPage() {
  const d30 = M.days.slice(-30), d90 = M.days.slice(-90), d7 = M.days.slice(-7), Bh = normalBand(d90.map(hiStress)), Bc = normalBand(d90.map(bbCharge)), Br = normalBand(d90.map((q) => q.restMin));
  const hi = avgOf(d7, hiStress), rest = avgOf(d7, (q) => q.restMin), ch = avgOf(d7, bbCharge);
  const mk = (id, f, c, unit, B, fmt, cap) => (charts[id] = (w) => chart({ w, x: d30.map((q) => q.date), h: 170, unit, fmt, yfmt: f0, yMin: 0, xticks: 4,
    series: [{ v: d30.map(f), c, label: "", bars: true, fmt }], bands: B ? [{ lo: B[0], hi: B[1], c: COL.green, label: "your normal" }] : [], avg: B ? undefined : avgOf(d30, f), you: d30.length - 1, youLabel: "today so far", onPick: (i) => go("day/" + d30[i].date), caption: cap }));
  mk("srH", hiStress, COL.orange, "min", Bh, hmL, "Bars: Garmin's high-stress minutes each day (exercise excluded), last 30 days. Shaded: your normal, the middle half of your last 90 days.");
  mk("srC", bbCharge, DOM.bb, "Body Battery", Bc, f0, "Bars: how much Body Battery charged each day, mostly overnight, last 30 days. Shaded: your normal, the middle half of your last 90 days.");
  secPage("Stress & recharge", "Garmin's estimate; it never feeds Longevity.", `
  <a class="panel tap wide" data-go="m/stress">${sec("High stress", more("›"))}<span class="hv sm">${hmL(hi)}<small>a day, 7 days</small></span><div class="ks">${Bh ? `your normal ${hmL(Bh[0])}–${hmL(Bh[1])} · ${toneTag(bandTone(hi, Bh, "down"), hi > Bh[1] ? "above normal" : hi < Bh[0] ? "below normal" : "normal")}` : "needs more days"}</div>${slot("srH")}</a>
  <a class="panel tap wide" data-go="m/bb">${sec("Recharge", more("›"))}<span class="hv sm">${ch == null ? "–" : "+" + f0(ch)}<small>Body Battery a day, 7 days</small></span><div class="ks">${Bc ? `your normal +${f0(Bc[0])}–${f0(Bc[1])} · ${toneTag(bandTone(ch, Bc, "up"), ch < Bc[0] ? "below normal" : ch > Bc[1] ? "above normal" : "normal")}` : "needs more days"}</div>${slot("srC")}</a>
  <a class="panel tap" data-go="m/stress">${sec("Rest minutes", more("›"))}<span class="hv sm">${hmL(rest)}<small>a day, 7 days</small></span><div class="ks">${Br ? `your normal ${hmL(Br[0])}–${hmL(Br[1])} · ` : ""}time Garmin reads as rest, sleep included</div></a>`,
  `<p>Garmin's stress score comes from heart-rate variability while you're still (exercise is left out); Body Battery charges with sleep and calm time. Both are Garmin's own estimates, so Ember shows them only against your own normal (the middle half of your last 90 days) and never scores them or feeds them into Longevity.</p>`);
}
function BodyPage() {
  const W = (SRC.weight || []).filter((q) => q.kg != null), w = W[W.length - 1], lean = leanPart();
  if (W.length >= 2) charts.bdW = (cw) => chart({ w: cw, x: W.map((q) => q.date), h: 180, unit: "kg", fmt: f1, xticks: 4, xfmt: (s, f) => (f ? dlabel(s) : monthY(s)),
    series: [{ v: W.map((q) => q.kg), c: COL.ink, label: "Weight", dots: true, r: 3, w: 1.4, fmt: f1 }], avg: mean(W.map((q) => q.kg)), you: W.length - 1, youLabel: "last weigh-in",
    caption: "Dots: each weigh-in on your Index scale, joined. Dashed: your average over them. Ringed: the latest. Long gaps mean no weigh-ins." });
  secPage("Body", `Only as useful as your weigh-ins (${W.length} so far${w ? `, last on ${short(w.date)}` : ""}).`, `
  <a class="panel tap wide" data-go="m/weight">${sec("Weight", more("›"))}<span class="hv sm">${w ? f1(w.kg) : "–"}<small>kg</small></span><div class="ks">${w ? "last weigh-in " + dlong(w.date) : "no weigh-ins yet"}</div>${W.length >= 2 ? slot("bdW") : ""}</a>
  <section class="pair"><a class="panel tap half" data-go="m/bf"><div class="row sp"><span class="clbl">Body fat</span>${more("›")}</div><span class="hv sm">${w?.bf != null ? f1(w.bf) + "<small>%</small>" : "–"}</span><div class="ks">Index scale estimate</div></a>
    <a class="panel tap half" data-go="m/muscle"><div class="row sp"><span class="clbl">Muscle mass</span>${more("›")}</div><span class="hv sm">${w?.muscleKg != null ? f1(w.muscleKg) + "<small>kg</small>" : "–"}</span><div class="ks">Index scale estimate</div></a></section>
  <a class="panel tap" data-go="factor/lean">${sec("Lean mass in Longevity", more("›"))}<span class="hv sm">${lean ? lean.txt : "–"}<small>${lean ? "target " + lean.tgt : ""}</small></span>${lean ? scaleBar({ v: lean.v, min: 60, max: 90, bands: [[60, 75, "low", COL.amber], [75, 80, "close", COL.teal], [80, 90, "target", COL.green]], fmt: (v) => f0(v) + "%", youLabel: "you" }) : ""}<div class="ks">${lean ? yrs(lean.adj, 1) + " on your Longevity age" : "needs a weigh-in"}</div></a>`,
  `<p>Weight and body composition from your Index scale. Lean mass is one of Longevity's factors; the rest is shown for its trend. With few weigh-ins the trend is rough: the weigh-in reminder (Settings → Notifications) helps.</p>`);
}
function Habits() {
  const J = tonightN(), PAT = runPatternsCached(), m = activePeriod(), jr = SRC?.inputs?.journal || {}, d28 = M.days.slice(-28), logged = d28.filter((q) => jr[q.date]).length;
  secPage("Habits", "", `
  <a class="panel tap" data-go="journal">${sec("Tonight's journal", more("›"))}<span class="hv sm">${J.done ? "Done ✓" : `${J.n}<small>to tick</small>`}</span>
    <div class="jstrip" role="img" aria-label="Evenings logged in the last 28 days: ${logged}">${d28.map((q) => `<i class="${jr[q.date] ? "on" : ""}${q.date === M.today.date ? " now" : ""}" title="${short(q.date)}"></i>`).join("")}</div>
    <div class="ks">${logged} of the last 28 evenings logged (filled squares; outlined = today). Patterns need a few weeks of them.</div></a>
  <a class="panel tap" data-go="patterns">${sec("Patterns", more("›"))}<div class="ks">top 5 for better, top 5 for worse · last ${PAT.window} days</div>${[...PAT.positive.slice(0, 2), ...PAT.negative.slice(0, 2)].map((f) => `<div class="pf ${f.good ? "good" : "bad"}"><i aria-hidden="true"></i><div class="pt">${esc(f.text)}</div></div>`).join("") || `<div class="ks">None passed the fluke guard yet.</div>`}</a>
  <a class="panel tap" data-go="myjournal">${sec("My journal", more("›"))}<span class="hv sm">${jconf().tracked.length}<small>things you track each evening</small></span></a>
  <a class="panel tap" data-go="mode">${sec("Illness / travel", more("›"))}<span class="hv sm">${m ? (m[1].kind === "travel" ? "Travel" : "Illness") + " on" : "Off"}</span><div class="ks">pauses the strain target and keeps those days out of your normals</div></a>`,
  `<p>The evening journal and what it shows: the behaviours that moved your sleep and readiness most, and illness or travel mode.</p>`);
}

// ---------- router ----------
// v18.0 (v6.0, option A): three tabs. Sleep and Longevity were tabs; they are now pages under Lifestyle (#sleep and
// #healthspan still open them, so old links and pushes land on the same content, with Back to Lifestyle).
const TABS = [["", "Today"], ["training", "Training"], ["life", "Lifestyle"]];
const TAB_OF = { training: "training", life: "life" };
$("#tabs").innerHTML = TABS.map(([k, l]) => `<button data-go="${k}" data-tab>${l}</button>`).join("");
let tabNow = "";
// v16.0 (r66, Steven 20 Nov: "Back sometimes takes me home, sometimes takes me to a different page"): Ember keeps its own
// trail. Each history entry carries { d: depth }: 0 = arrived from outside Ember (a push, a link, a fresh window, the service
// worker navigating an open window), n = n in-app steps in. Back: d > 0 → the previous entry (an Ember page); d = 0 → the
// page's parent, replacing this entry. Saves, redirects, not-found fallbacks, date arrows and tab taps replace the entry.
// The phone's own back gesture walks the same entries, so it agrees.
let navNext = null; // the state the next entry gets ({ d, t }); null = it came from outside
const depth = () => (history.state && typeof history.state.d === "number" ? history.state.d : 0);
const trail = () => (history.state && Array.isArray(history.state.t) ? history.state.t : []); // the Ember pages behind this one, oldest first
function go(hash, o = {}) {
  hash = String(hash ?? "").replace(/^#/, "");
  if (location.hash.slice(1) === hash) { if (!o.replace) { render(); scrollTo(0, 0); } return; }
  navNext = o.replace ? { d: depth(), t: trail() } : { d: depth() + 1, t: [...trail(), location.hash.slice(1)].slice(-100) };
  if (o.replace) location.replace("#" + hash); else location.hash = hash;
}
// After a save or a finished flow: step back to that page if it's in the trail (so the form isn't left behind Back), else
// replace this entry with it
function done(hash) { const t = trail(), i = t.lastIndexOf(hash); if (i >= 0 && depth() >= t.length - i) history.go(-(t.length - i)); else go(hash, { replace: true }); }
// Where Back goes when there's no Ember page behind this one: the route's tab, or its logical parent
const PARENT = { act: "training", sessions: "training", sport: "training", log: "training", load: "training", strength: "training", records: "training", night: "sleep", consistency: "sleep",
  bedtime: "life", wshift: "sleep", sleep: "life", healthspan: "life", hs: "life", move: "life", heart: "life", stressp: "life", body: "life", habits: "life", lweek: "life", week: "life", plan: "life", tweek: "training",
  health: "heart", journal: "habits", myjournal: "habits", patterns: "habits", mode: "habits",
  factor: "healthspan", vo2: "training", piece: "plan", planedit: "plan", routine: "routines", maxes: "strength", routines: "strength", exercises: "strength", muscles: "strength", muscle: "muscles" };
// v18.0: the body measures (the weigh-in push opens #m/weight) sit under Lifestyle; other metric pages under Today
const parentOf = (r, arg) => (r === "m" && /^(weight|bf|muscle)$/.test(arg || "") ? "life" : PARENT[r] ?? "");
// Old push links (#brief/<kind>[/arg]: earlier notifications, and the Worker until it's redeployed) open the new way
const briefRedirect = (kind, arg) => (kind === "workout" ? (arg ? `act/${arg}?coach=workout` : "training") : kind === "bedtime" ? "bedtime?coach=bedtime" : kind === "day" ? "?coach=day" : "?coach=morning");
let pendingCoach = null; // a push's coach ({ kind, arg, page }), opened once the page underneath has rendered
function render() {
  chip();
  // v16.0: a push opens its page with the coach on top: #<page>?coach=<kind> (workout: #act/<id>?coach=workout). The ?coach part
  // is taken off the entry (no hashchange) so Back, a refresh or a re-render doesn't open it again.
  const qi = location.hash.indexOf("?");
  if (qi >= 0) {
    const path = location.hash.slice(1, qi), kind = new URLSearchParams(location.hash.slice(qi + 1)).get("coach");
    history.replaceState(history.state, "", "#" + path);
    if (kind) { const [pr, pa] = path.split("/"); pendingCoach = { kind, arg: kind === "workout" && pr === "act" ? pa : undefined, page: path }; }
  }
  // v18.0: the single weekly review split into Training week and Lifestyle week; old #week links open the Lifestyle week
  if (/^#week(\/|$)/.test(location.hash)) { navNext = { d: depth(), t: trail() }; location.replace("#lweek"); return; }
  if (location.hash.startsWith("#brief")) { const [, kind, arg] = location.hash.slice(1).split("/"); navNext = { d: depth(), t: trail() }; location.replace("#" + briefRedirect(kind, arg)); return; }
  if (!M) { view.innerHTML = `<div class="loading">Loading your data…</div>`; return; }
  closeSheet(); resetInfo(); for (const k in charts) delete charts[k];
  const [r, arg] = location.hash.slice(1).split("/");
  if (TAB_OF[r] || !r || r === "d") tabNow = TAB_OF[r] || ""; // detail pages keep the tab they were opened from
  else if (depth() === 0) tabNow = tabOfRoute(r, arg); // arrived from outside: the tab the page belongs to
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.go === tabNow));
  if (r !== "m") anchor = null;
  if (r !== "day" && r !== "target") dayPan = null;
  const page = { "": () => Home(), d: () => Home(arg), sleep: Sleep, training: Training, life: LifeHub, healthspan: () => Healthspan(), hs: () => Healthspan(), move: Movement, heart: Heart, stressp: StressPage, body: BodyPage, habits: Habits, tweek: TrainWeek, lweek: LifeWeek, wshift: WeekendShift, readiness: Readiness, consistency: Consistency, bedtime: Bedtime, load: Load, target: () => Target(arg), howto: HowTo,
     act: () => Activity(arg), m: () => Metric(arg), day: () => DayView(arg || M.today.date), night: () => Night(arg || lastNight().date), factor: () => Factor(arg), health: () => Health(arg),  vo2: Vo2, about: () => About(arg), formulas: Formulas, log: () => LogSets(arg), routines: Routines, routine: () => RoutineEdit(arg), exercises: Exercises, exercise: () => ExerciseEdit(arg), maxes: Maxes, muscles: Muscles, muscle: () => MuscleWeek(arg), notify: Notify, journal: () => Journal(arg), myjournal: MyJournal, plan: Plan, piece: () => PlanPiece(arg), planedit: () => PlanEdit(arg), mode: Mode, patterns: Patterns, month: () => Month(arg), sport: () => Sport(arg), strength: Strength, records: () => Records(arg), sessions: Sessions }[r || ""];
  if (page) page(); else NotFound("That page isn't in Ember.");
  askButton(r);
  if (pendingCoach) { const p = pendingCoach; pendingCoach = null; openCoach(p.page, { brief: p.kind, arg: p.arg }); }
}
// the tab a page sits under when it's opened from outside (the parent chain up to a tab)
function tabOfRoute(r, arg) { for (let x = r, i = 0; i < 6; i++) { if (TAB_OF[x] || x === "") return TAB_OF[x] || ""; x = parentOf(x, i ? undefined : arg); } return ""; }
// v16.0: a page that can't find its item says so, with Back (it used to send you to Today without a word)
function NotFound(msg) { view.innerHTML = back() + `<h1 class="ptitle">Not found</h1><section class="panel"><p>${esc(msg)}</p><div class="ks">Back takes you to the page you came from.</div></section>${Footer()}`; }
function goBack() { if (depth() > 0) history.back(); else { const [r, arg] = location.hash.slice(1).split("/"); go(parentOf(r, arg), { replace: true }); } }
const STEP_ZONE = ".datenav,.dayhead,.seg"; // date arrows and in-place steppers: they replace the entry, never add one
document.addEventListener("click", (e) => {
  const ib = e.target.closest("[data-info]");
  if (ib) { e.preventDefault(); e.stopPropagation(); const x = INFO[ib.dataset.info]; if (x) sheet(`<div class="sh-h"><h3>${x.title || $("h1.ptitle")?.firstChild?.textContent || "About this"}</h3><button class="btn ghost sm" id="shX">Close</button></div><div class="ex-body">${x.body}</div>`); const c = $("#shX"); if (c) c.onclick = closeSheet; return; }
  if (e.target.closest("[data-back]")) { goBack(); return; }
  const g = e.target.closest("[data-go]"), w = e.target.closest(".rpe,.ci-scale,#ci,.seg,.pan,.datepick,select,details,button.btn:not([data-go])");
  if (w && (!g || g.contains(w))) return; // a control inside a tappable card works the control, not the card
  if (g) { e.preventDefault(); closeSheet(); const to = g.dataset.go; if (g.dataset.tab != null) tabNow = to; go(to, { replace: g.dataset.tab != null || !!g.closest(STEP_ZONE) || g.hasAttribute("data-replace") }); scrollTo(0, 0); }
}, true);
addEventListener("hashchange", () => {
  if (!history.state || typeof history.state.d !== "number") history.replaceState(navNext || { d: 0, t: [] }, "");
  navNext = null;
  if (coachState.open) snapCoach("peek"); // a page change keeps the coach, docked at peek
  render(); scrollTo(0, 0);
});
if (!history.state || typeof history.state.d !== "number") history.replaceState({ d: 0, t: [] }, "");
// The page's own explainer (an explain() with no title) puts its ⓘ next to the page title, whenever a page renders (some render after an await)
new MutationObserver(() => { const h = view.querySelector("h1.ptitle"); if (!h || h.querySelector(".info")) return; const id = Object.keys(INFO).find((k) => INFO[k].page); if (id) h.insertAdjacentHTML("beforeend", `<button class="info" data-info="${id}" aria-label="Explain this page">i</button>`); }).observe(view, { childList: true });
addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#sheet").hidden) closeSheet(); else if (coachState.open && coachState.snap !== "peek") snapCoach("peek"); } });
render(); loadData();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
