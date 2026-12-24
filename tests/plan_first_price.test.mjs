// WHAT HAS BEEN SHOWN STAYS (v1.424.4; neural/src/practice-queue.src.js "THE FIRST PRICE DEALS THE DAY", gameplan.src.js
// `ngGameplanKeep`, app.src.jsx `_practiceWaits` and `_practiceValueLanded`). The page waits for ONE price, the one before any new
// thing, and deals the day by it: its first place must be the first place of the whole price, for any player. When the rest of
// the price lands, or when the page had to show a card before any price (3 s), the place shown stays and the others follow.
//
// THE PLAYERS ARE DRAWN AT RANDOM (seeded): a share of the decks and moves known, some of it due, some rolls played, some places
// stood in, gi and no-gi, a goal of 5, 20 or 50. `BJJ_PLAYERS=300 BJJ_SEED=2` runs more of them (8 by default: each costs a whole price).
//
// MUTANTS: see the end of the file's header, each applied alone and run against this file:
// NOT COVERED here: the page itself (e2e/journeys/practice-card-frame.spec.ts, plan-start-standing.spec.ts).
//
// Run: node --test tests/plan_first_price.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { gameplanAppSource, gameplanRuntime } from "./_gameplan_harness.mjs";
import { ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart } from "../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../source/quartz/static/neural"), j = (f) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const WIRE = j("graph-data.json"), MANIFEST = j("flashcards/_index.json"), CURR = j("curriculum.json");
const Comp = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${gameplanAppSource}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) },
  ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); };
let seed = Number(process.env.BJJ_SEED) || 1; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const N = Number(process.env.BJJ_PLAYERS) || 8;

const APPS = {};
function app(frame) {
  if (APPS[frame]) return APPS[frame];
  const a = Object.create(Comp.prototype), store = {};
  Object.assign(a, { settings: {}, beats: [], track() {}, fx() {}, _saveProgress() {}, _saveFlowSoon() {}, noteChallenges() {}, _refreshGameplanUI() {}, get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } });
  a._giMode = frame; a.ingest(structuredClone(WIRE)); a._ingestDeckManifest(structuredClone(MANIFEST)); a.curriculum = structuredClone(CURR);
  a._publishKnowledge = () => { a._knowledgeRevision = (a._knowledgeRevision || 0) + 1; a._stageVer = (a._stageVer || 0) + 1; a._movesRev = (a._movesRev || 0) + 1; a._flowScoreCache = a._flowCache = null; };
  Object.assign(a, { rec: {}, _flowDev: "here", _days: {} });
  a.setGameplanRuntime(gameplanRuntime);
  return (APPS[frame] = a);
}
/** one player, written into the app: `know` of the decks and moves known, `due` of those due, rolls, places. know 0 is a newcomer */
function player(a, { know, due, goal, rolls }) {
  const day = a._epochDay(), decks = a.flashcards.decks, when = () => (rnd() < due ? [day - Math.floor(rnd() * 9), 5, day - 9] : [day + 1 + Math.floor(rnd() * 40), 30, day - 5]);
  Object.assign(a, { prep: {}, stage: {}, srs: {}, moves: {}, flow: {}, _exploredKeys: new Set() });
  for (const k of Object.keys(decks)) if (rnd() < know) { const n = Math.ceil(rnd() * (decks[k].n || 0)); if (!n) continue; a.prep[k] = n; a.srs[k] = {}; a.stage[k] = {};
    for (let i = 0; i < n; i++) { const q = fnv(k + "#" + i); a.srs[k][q] = when(); a.stage[k][q] = 1 + Math.floor(rnd() * 4); } }
  const game = a._ratingGame(a._giMode); a._practiceSeats(game); const mseats = a._practiceSeatsAt.mseats;
  for (const [st, hand] of game.seats) if (mseats[st]) for (const [mv, w] of hand) if (typeof w === "number" && rnd() < know) (a.moves[st] ||= {})[mv] = [...when(), 1];
  a.practiceGoal = () => goal; a._publishKnowledge();
  const seats = Object.values(mseats), ords = [...game.seats.values()].flatMap((h) => [...h.keys()]);
  const rolled = {}; for (let i = 0; i < rolls; i++) (rolled[seats[Math.floor(rnd() * seats.length)]] ||= {})[ords[Math.floor(rnd() * ords.length)]] = [1 + Math.floor(rnd() * 3), 1];
  a.flowCounts = () => rolled; for (let i = 0; i < rolls; i++) a._exploredKeys.add(seats[Math.floor(rnd() * seats.length)]);
}
const pause = () => new Promise((r) => setTimeout(r, 0)), C = () => gameplanRuntime.ngPracticeCounts();
/** the three plans one player's page can hold, through the app's own way: before any price, with the first in, with all in */
async function plans(a) {
  const before = a.planSummary(); let first = null, whole = before;
  for (let i = 0; i < 20000 && (whole.value.status === "pending" || whole.value.status === "first"); i++) { await pause(); whole = a.planSummary(); if (!first && whole.value.status !== "pending") first = whole; }
  return { before, first: first || whole, whole };
}
const rows = (p) => p.due.concat(p.fresh), at = (p, i) => ({ seat: p.visits[i]?.seat, rows: rows(p).filter((r) => r.visit === i).map((r) => [r.key, r.questions.join(), r.count]), moves: (p.moves || []).filter((m) => m.visit === i).map((m) => m.id) });
const asks = (p) => rows(p).reduce((n, r) => n + r.count, 0) + (p.moves || []).length;

test(`the first price's first place is the whole price's, and the day by it is whole (${N} players at random)`, async (t) => {
  let priced = 0, moved = 0, wasOther = 0, kept = 0, places = 0, short = 0, owed = 0;
  for (let i = 0; i < N; i++) {
    const a = app(i % 2 ? "nogi" : "gi"), who = { know: i < 2 ? 0 : [0.02, 0.1, 0.3, 0.6][i % 4] * rnd() * 2, due: i % 3 === 2 ? 0.02 : 0, goal: [20, 20, 5, 50][i % 4], rolls: i < 2 ? 0 : Math.floor(rnd() * 30) };
    player(a, who);
    const { before, first, whole } = await plans(a), say = JSON.stringify(who);
    if (whole.value.status !== "ok") { assert.equal(whole.value.status, "unused", say); continue; }   // a day of reviews asks no price
    priced++;
    assert.equal(before.value.status, "pending", `${say}: nothing priced in the call that asked`);
    if (first.value.status === "first") moved++;
    assert.deepEqual(at(first, 0), at(whole, 0), `${say}: the first place by one price`);
    assert.ok(asks(first) >= Math.min(who.goal, asks(whole)) - 4, `${say}: the day by one price asks ${asks(first)}, the whole ${asks(whole)}`);
    if (before.visits[0].seat !== whole.visits[0].seat) wasOther++;
    // the place shown stays: the traffic day's, or the first price's, with the whole price behind it
    for (const p of [before, first]) {
      const k = gameplanRuntime.ngGameplanKeep(p, whole), R = rows(k), qs = R.flatMap((r) => r.questions), ms = (k.moves || []).map((m) => m.id);
      assert.deepEqual(at(k, 0), at(p, 0), `${say}: the place shown stays, its cards and moves as they were`);
      assert.equal(new Set(qs).size, qs.length, `${say}: no card twice`); assert.equal(new Set(ms).size, ms.length, `${say}: no move twice`);
      assert.equal(new Set(R.map((r) => r.key)).size, R.length, `${say}: no deck twice`);
const own = asks({ due: rows(p).filter((r) => r.visit === 0), fresh: [], moves: (p.moves || []).filter((m) => m.visit === 0) });
      assert.ok(asks(k) < Math.max(asks(whole), own) + 4, `${say}: the day asks ${asks(k)}, the whole price's ${asks(whole)}`); short = Math.max(short, asks(whole) - asks(k));
      const owes = (x) => rows(x).flatMap((r) => r.owed).concat((x.moves || []).filter((m) => m.owed).map((m) => m.id)).sort(); owed += owes(k).length;
      assert.deepEqual(owes(k), owes(whole), `${say}: everything owed is still asked`);
      assert.deepEqual(k.visits.slice(1).map((v) => v.seat), whole.visits.map((v) => v.seat).filter((s) => k.visits.slice(1).some((v) => v.seat === s)), `${say}: the others in the whole price's order`);
      for (const [n, v] of k.visits.entries()) assert.ok(at(k, n).rows.length + at(k, n).moves.length > 0 && v.seat, `${say}: place ${n} asks something`);
      assert.deepEqual([...new Set(R.map((r) => r.visit).concat((k.moves || []).map((m) => m.visit)))].sort((x, y) => x - y), k.visits.map((_, n) => n), `${say}: every row and move at a place of the day`);
      assert.deepEqual(k.queue, R.map((r) => r.key).sort((x, y) => k.queue.indexOf(x) - k.queue.indexOf(y)), `${say}: the queue holds the rows`);
      if (p === first && asks(k) === asks(whole)) kept++;
    }
    places += whole.visits.length;
  }
  t.diagnostic(`${priced} of ${N} players had a price to wait for; the first price dealt ${moved} of their days before the rest was in; traffic's first place was another one for ${wasOther}; behind the first price's place the day was the whole price's length for ${kept}; at most ${short} short of it behind either; ${owed} owed asks kept; ${places} places`);
  assert.ok(priced >= N / 2 && moved >= priced * 0.8 && wasOther > 0, `it looked: ${priced} priced, ${moved} by one price first, ${wasOther} where traffic's first place was another`);
});

test("a walk under way is not started again by a plan for the same player", async () => {
  const a = app("gi"); player(a, { know: 0.05, due: 0, goal: 20, rolls: 3 });
  // a plan in every gap between its slices, the drawer's count and the page's in turn: a solve takes about ten slices
  a.planSummary(1); let p = null, gaps = 0;
  for (; gaps < 120 && p?.value.status !== "first"; gaps++) { await pause(); a._knowledgeRevision++; const q = a.planSummary(gaps % 2); if (!(gaps % 2)) p = q; }
  assert.equal(p.value.status, "first", `the first price came through ${gaps} plans built beside it`);
});
