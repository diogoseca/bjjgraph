// THE FORECAST, MEASURED AGAINST THE PLAN IT FORECASTS (v1.413.0). A probe, not a gate: it prints, it never fails on a number.
//
// The goal slab's days (neural/src/belt-art.src.js, `ngBeltForecast`) rest on one constant measured on today's plan,
// NG_BELT_NEW_COST: how many new things bring the points one held thing brings. It moves when the plan's order, the rating or the
// schedule's ladder changes, and nothing in the unit suite can see that. RUN THIS THEN, and set the constant from its `new cost`
// column if the middle of it has left 2, and from `forecast ÷ truth`, all right and nine in ten right alike.
//
// WHAT IT DOES: a new player answers N a day, all right (or a share of them, seeded), on the app's own planner, schedule and
// rating, built from the emitted wire in node (no browser), day after day until the first stripe is his. Each morning it asks the
// shipped functions for the line's days, as `_paintGoal` does, and compares them with the days that were truly left. For each
// pace it prints the day the stripe came, then over the mornings that named days:
//   forecast ÷ truth   the middle, the lowest and the highest, at the pace he really kept
//   new cost           the new things he truly learned from that morning on ÷ (the points to go ÷ the points a held thing holds)
// and a table of single mornings. The line's own days (at the pace `ngBeltPaceOf` reads, floored at the goal) stand beside them.
//
// Usage: node tests/artifacts/_forecast_measure.mjs [--paces 20,50,100] [--right 1] [--frame gi] [--json FILE]
//        ... --big 100   one day of 100 answers after three weeks of 20: the slab's line that morning, that evening, the next morning
//                        (--right 0.3: the share he answers right)
//        and two weeks of 20 later (the example in belt-art.src.js, at NG_BELT_PACE_SHARE)
//        PAYLOAD=<dir> reads another emit than source/quartz/static/neural (`npm run regenerate:neural` makes that one)
// One process a pace, side by side; the 20-a-day road is the long one (under a minute in all).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gameplanAppSource, gameplanRuntime } from "../_gameplan_harness.mjs";
import { ratingLiveFiles } from "../_rating_fixture.mjs";
import * as Flow from "../../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../../neural/src/wire-keys.src.js";
import { ngKnowledgeApplyGrade, ngKnowledgeBuildEvidence } from "../../neural/src/knowledge-profile.src.js";
import { ngPracticeOrder } from "../../neural/src/practice-queue.src.js";
import { ngRatingRow, ngRatingShare } from "../../neural/src/rating.src.js";
import { NG_BELT_IDS } from "../../neural/src/belt.src.js";
import { ngBeltDue, ngBeltForecast, ngBeltNextStep, ngBeltPaceOf } from "../../neural/src/belt-art.src.js";

const SELF = fileURLToPath(import.meta.url), ROOT = resolve(dirname(SELF), "../..");
const DIR = process.env.PAYLOAD ? resolve(process.env.PAYLOAD) : resolve(ROOT, "source/quartz/static/neural");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i < 0 ? d : process.argv[i + 1]; };
const GOAL = 20, DAY0 = 20000, MAX_DAYS = 900;
const FRAME = arg("frame", "gi"), RIGHT = Number(arg("right", "1"));

if (!existsSync(resolve(DIR, "graph-data.json"))) { console.error("no emit in " + DIR + ": npm run regenerate:neural"); process.exit(2); }

const dateOf = (e) => new Date(1970, 0, 1 + e, 12);
const keyOf = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
/** mulberry32: the simulated misses are the same on every run */
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** the app class on this emit, an empty record, every deck's cards readable, the rating's live check in hand */
function newPlayer() {
  const json = (f) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
  const Component = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
    gameplanAppSource + "\nreturn Component;")(class DCLogic {}, { createRef: () => ({ current: null }) },
    Flow.ngFlowBuild, Flow.ngFlowScore, Flow.ngFlowPersonal, Flow.ngFlowStart, ngWireDecks, ngWireScoreWeights);
  const a = Object.create(Component.prototype), set = { dailyGoal: GOAL };
  Object.assign(a, { settings: {}, beats: [], prep: {}, stage: {}, rec: {}, srs: {}, moves: {}, _movesRev: 0, flow: {}, _exploredKeys: new Set(), _days: {},
    cardDone: new Set(), _sharp: {}, _giMode: FRAME, track() {}, _saveProgress() {}, noteChallenges() {}, fx() {}, _refreshGameplanUI() {}, _journal() {},
    get: (k, d) => (k in set ? set[k] : d), set: (k, v) => { set[k] = v; } });
  a.ingest(json("graph-data.json")); a._ingestDeckManifest(json("flashcards/_index.json")); a.curriculum = json("curriculum.json");
  a.setGameplanRuntime(gameplanRuntime);
  for (const k of Object.keys(a.flashcards.decks)) {
    const f = resolve(DIR, "flashcards", a.qhash(k) + ".json");
    if (existsSync(f)) { const d = JSON.parse(readFileSync(f, "utf8")); a.flashcards.decks[k].cards = (d[k] || d).cards; }
  }
  a._flowScoreCache = null; a._ratingLiveFrom(ratingLiveFiles(DIR));
  a.today = DAY0; a._epochDay = () => a.today; a._dayKey = (d) => keyOf(d || dateOf(a.today));
  a._publishKnowledge = () => { a._knowledgeRevision = (a._knowledgeRevision || 0) + 1; a._stageVer = (a._stageVer || 0) + 1; a._scoreCache = a._flowScoreCache = a._flowCache = null; };
  return a;
}
let attempt = 0;
function gradeCard(a, key, card, ok) {
  const evidence = ngKnowledgeBuildEvidence({ revision: a._knowledgeRevision || 0, prep: a.prep, stage: a.stage, rec: a.rec, srs: a.srs, sharp: a._sharp, days: a._days,
    creditedQuestions: [...a.cardDone], attempts: {} });
  const res = ngKnowledgeApplyGrade(evidence, { attemptId: "probe:" + ++attempt, key, card, correct: ok, mode: a._cardAsksMc(key, card) ? "mc" : "recall", tier: null, surface: "probe",
    dayKey: a._dayKey() }, { decks: a.flashcards.decks, shared: a._sharedQ }, a._epochDay());
  if (res.status !== "applied") throw new Error("the grade was not applied: " + res.status + ", " + key);
  const e = JSON.parse(JSON.stringify(res.evidence));
  Object.assign(a, { prep: e.prep, stage: e.stage, rec: e.rec, srs: e.srs, _sharp: e.sharp, _days: e.days, cardDone: new Set(e.creditedQuestions) });
  a._publishKnowledge();
}
/** `n` answers today in the plan's own order, round after round; returns how many of them were new things */
function practise(a, n, right) {
  let done = 0, fresh = 0;
  while (done < n) {
    const game = a._ratingGame(a._giMode), t = a.practiceToday(), left = t.goal - t.done;
    const o = ngPracticeOrder({ day: a._epochDay(), goal: left > 0 ? left : t.goal, srs: a.srs, stage: a.stage, decks: a._gameplanDecks(true), game, seats: a._practiceSeats(game),
      live: a._ratingLiveNow(), flow: a.flowScore(), mastery: (k) => a.mastery(k), ...(a._asksMoves() ? { moves: a.moves, moveSeats: a._practiceSeatsAt.mseats } : {}) });
    if (o.status !== "ok") throw new Error("the plan's order: " + o.status);
    const moves = new Map((o.moves || []).map((m) => [m.id, m])), cards = new Map(), before = done;
    for (const r of o.rows) for (const id of r.questions) cards.set(id, { key: r.key, owed: r.owed.includes(id) });
    for (const id of o.law.asked) {
      if (done >= n) break;
      const m = moves.get(id), c = m ? null : cards.get(id);
      const card = c && (a._cardsOf(a.flashcards.decks[c.key]) || []).find((x) => x.q && a.cardKey(x) === id);
      if (m) a._gradeMoves([[m.key, m.move, right()]]); else if (card) gradeCard(a, c.key, card, right()); else continue;
      done++; if (!(m || c).owed) fresh++;
    }
    if (done === before) throw new Error("the plan asked nothing it could grade");
  }
  return fresh;
}

const MEDIAN = (xs) => { const s = [...xs].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };

/** what the slab reads now, as `_paintGoal` does: the step, his answers today, the pace, and the days */
function slabNow(a) {
  const r = a.rating(), step = ngBeltNextStep(ngRatingRow(0, r), NG_BELT_IDS), done = a.practiceToday().done;
  const p = ngBeltPaceOf(r, a._days, GOAL, (x) => a._dayKey(x), dateOf(a.today));
  const kept = ngRatingShare(a._ratingGame(r.frame), { srs: a.srs, stage: a.stage, moves: a.moves, gone: a.stageGone }, 0, a._ratingLiveNow()).points;
  const held = step && { to: step.to, points: r.points, items: r.counts.weighted, kept, due: ngBeltDue(a.srs, a.moves, r.day) };
  return { step, done, p, held, d: step && ngBeltForecast({ ...held, pace: p.pace, done }) };
}
/** the slab's line now, as `_paintGoal` writes it */
function lineNow(a) {
  const { step, done, p, d } = slabNow(a);
  return `${done} of ${GOAL} a day · ${d} days to ${step && step.label}   (hover: ${step && step.to} points to ${step && step.label} · ${d} days at ${p.source === "own" ? "your week's pace" : "today's goal"}, ${Math.round(p.pace)} a day)`;
}
function bigDay(n) {
  const a = newPlayer(), roll = seeded(11), right = () => RIGHT >= 1 || roll() < RIGHT, next = () => { a.today++; a.cardDone = new Set(); };
  for (let i = 0; i < 21; i++) { practise(a, 20, right); next(); }
  console.log(`\nthree weeks of 20 a day, then one day of ${n}\n   that morning     ${lineNow(a)}`);
  practise(a, n, right); console.log("   that evening     " + lineNow(a));
  next(); console.log("   the morning after " + lineNow(a));
  for (let i = 0; i < 14; i++) { practise(a, 20, right); next(); }
  console.log("   two weeks later  " + lineNow(a));
}

/** one pace, one road: the mornings, and the day the first stripe came */
function road(N) {
  const a = newPlayer(), roll = seeded(11), right = () => RIGHT >= 1 || roll() < RIGHT, mornings = [], evenings = [];
  let level = 0, day = 0, learned = 0;
  while (level < 1 && day < MAX_DAYS) {
    day++; a.cardDone = new Set();   // a new page life each day, as a reload is
    const r = a.rating(), step = ngBeltNextStep(ngRatingRow(level, r), NG_BELT_IDS);
    if (step) {
      const rec = { srs: a.srs, stage: a.stage, moves: a.moves, gone: a.stageGone };
      const held = { to: step.to, points: r.points, items: r.counts.weighted, due: ngBeltDue(a.srs, a.moves, r.day),
        kept: ngRatingShare(a._ratingGame(r.frame), rec, 0, a._ratingLiveNow()).points };
      const p = ngBeltPaceOf(r, a._days, GOAL, (x) => a._dayKey(x), dateOf(a.today));
      mornings.push({ day, points: r.points, items: held.items, line: ngBeltForecast({ ...held, pace: p.pace }), at: p.pace, real: ngBeltForecast({ ...held, pace: N }),
        learned, average: step.to * held.items / (r.points - 1000) });
    }
    learned += practise(a, N, right);
    level = Math.max(level, a.rating().level || 0);
    if (level < 1) evenings.push({ day, line: slabNow(a).d });   // what the line says once the day's answers are in
    a.today++;
  }
  const T = level >= 1 ? day : null;
  for (const m of mornings) if (T) { m.left = T - m.day + 1; m.cost = (learned - m.learned) / m.average; }
  return { N, right: RIGHT, frame: FRAME, days: T, learned, mornings, evenings };
}

const print = (o) => {
  if (!o.days) return console.log(`\n${o.N} a day: no first stripe within ${MAX_DAYS} days`);
  const named = o.mornings.filter((m) => m.real), ratios = named.map((m) => m.real / m.left), f = (x) => x.toFixed(2);
  console.log(`\n${o.N} a day, ${o.right >= 1 ? "all right" : Math.round(100 * o.right) + " in 100 right"}, ${o.frame}: the first stripe on day ${o.days}, ${o.learned} things learned; ${named.length} mornings named days`);
  if (!named.length) return console.log("   NOTHING WAS COMPARED");
  console.log(`   forecast ÷ truth  ${f(MEDIAN(ratios))} (${f(Math.min(...ratios))} to ${f(Math.max(...ratios))})   ·   new cost  ${f(MEDIAN(named.map((m) => m.cost)))} (NG_BELT_NEW_COST in belt-art.src.js)`);
  // AN EVENING PROMISES NOTHING THE NEXT MORNING TAKES BACK: the days the line names once the day's answers are in, against the next morning's
  const nights = o.evenings.flatMap((e) => { const m = o.mornings.find((x) => x.day === e.day + 1); return e.line && m?.line ? [m.line - e.line] : []; });
  console.log(`   evening to next morning: ${nights.length} nights, the line rises by ${Math.max(...nights)} days at the most and falls by ${-Math.min(...nights)}; by more than one, up ${nights.filter((x) => x > 1).length} times`);
  console.log("   morning   truly left   forecast at his pace   the line (at)");
  const pick = new Set([0, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1].map((q) => Math.round(q * (named.length - 1))));
  for (const i of pick) { const m = named[i]; console.log("   " + [String(m.day).padStart(7), String(m.left).padStart(12), String(m.real).padStart(22), (String(m.line) + " (" + m.at.toFixed(0) + " a day)").padStart(20)].join("")); }
};

if (process.argv.includes("--one")) process.stdout.write(JSON.stringify(road(Number(arg("one")))));
else if (process.argv.includes("--big")) bigDay(Number(arg("big", "100")));
else {
  const paces = arg("paces", "20,50,100").split(",").map(Number), t0 = Date.now();
  const roads = await Promise.all(paces.map((N) => new Promise((done, fail) => {
    const c = spawn(process.execPath, ["--no-warnings", SELF, "--one", String(N), "--right", String(RIGHT), "--frame", FRAME], { env: { ...process.env, PAYLOAD: DIR }, stdio: ["ignore", "pipe", "inherit"] });
    let out = ""; c.stdout.on("data", (b) => { out += b; });
    c.on("close", (code) => (code ? fail(new Error(`the road at ${N} a day failed (exit ${code})`)) : done(JSON.parse(out))));
  })));
  roads.forEach(print);
  if (arg("json")) writeFileSync(arg("json"), JSON.stringify(roads) + "\n");
  console.log(`\n${roads.length} roads in ${Math.round((Date.now() - t0) / 1000)} s`);
}
