// WHAT HAS BEEN SHOWN STAYS (v1.424.4; neural/src/practice-queue.src.js "THE FIRST PRICE DEALS THE DAY", gameplan.src.js
// `ngGameplanKeep`, app.src.jsx `_practiceWaits` and `_practiceValueLanded`). The page waits for ONE price, the one before any new
// thing, and deals the day by it; it opens a place only when the whole price would open the same one, for any player. When the
// rest of the price lands, or when the page had to show a card before any price (3 s), the place shown stays, the others follow.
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
const rows = (p) => p.due.concat(p.fresh), asks = (R, M) => R.reduce((n, r) => n + r.count, M.length), day = (p) => asks(rows(p), p.moves || []);
const at = (p, i) => ({ seat: p.visits[i].seat, rows: rows(p).filter((r) => r.visit === i).map((r) => [r.key, r.questions.join(), r.count]), moves: (p.moves || []).filter((m) => m.visit === i).map((m) => m.id) });
/** the place the page opens by itself: the list's first row (master-list.src.js `ngMasterPlanOf`): the first place asked for its moves, else the first */
const opens = (p) => Math.max(0, p.visits.findIndex((v, i) => (p.moves || []).some((m) => m.visit === i)));
const waits = (a, p) => Comp.prototype._practiceWaits.call(a, { frame: true, plan: p }, p.visits[opens(p)].seat);

test(`the page opens no place the whole price would not open, and what it shows stays (${N} players at random)`, async (t) => {
  const c = { priced: 0, first: 0, other: 0, now: 0, one: 0, all: 0, kept: 0, owed: 0, short: 0 };
  for (let i = 0; i < N; i++) {
    const a = app(i % 2 ? "nogi" : "gi"), who = { know: i < 2 ? 0 : [0.02, 0.1, 0.3, 0.6][i % 4] * rnd() * 2, due: i % 3 === 2 ? 0.02 : 0, goal: [20, 20, 5, 50][i % 4], rolls: i < 2 ? 0 : Math.floor(rnd() * 30) };
    player(a, who);
    const { before, first, whole } = await plans(a), say = JSON.stringify(who);
    if (whole.value.status !== "ok") { assert.equal(whole.value.status, "unused", say); continue; }   // a day of reviews asks no price
    c.priced++; if (first.value.status === "first") c.first++;
    assert.equal(before.value.status, "pending", `${say}: nothing priced in the call that asked`);
    const seat = (p) => p.visits[opens(p)].seat, last = seat(whole);
    if (seat(before) !== last) c.other++;
    // the page opens as soon as it does not wait: then it is the place the whole price opens
    if (!waits(a, before)) { c.now++; assert.equal(seat(before), last, `${say}: opened before any price`); }
    else if (!waits(a, first)) { c.one++; assert.equal(seat(first), last, `${say}: opened by the first price`); }
    else c.all++;
    assert.equal(waits(a, whole), false, `${say}: nothing to wait for once all is in`);
    assert.ok(day(first) >= Math.min(who.goal, day(whole)), `${say}: the day by one price asks ${day(first)}, the whole ${day(whole)}`);
    // what is shown stays, whichever order put it there (the 3 s run out on `before`), with the whole price behind it
    for (const p of [before, first]) {
      const n = opens(p), k = gameplanRuntime.ngGameplanKeep(p, whole, n), R = rows(k), qs = R.flatMap((r) => r.questions), M = k.moves || [], ms = M.map((m) => m.id);
      for (let v = 0; v <= n; v++) assert.deepEqual(at(k, v), at(p, v), `${say}: place ${v}, up to the one shown, as it was`);
      assert.equal(opens(k), n, `${say}: and it is still the one the list opens`);
      assert.equal(new Set(qs).size, qs.length, `${say}: no card twice`); assert.equal(new Set(ms).size, ms.length, `${say}: no move twice`);
      assert.equal(new Set(R.map((r) => r.key)).size, R.length, `${say}: no deck twice`); assert.equal(new Set(k.visits.map((v) => v.seat)).size, k.visits.length, `${say}: no place twice`);
      const own = asks(rows(p).filter((r) => r.visit <= n), (p.moves || []).filter((m) => m.visit <= n));
      assert.ok(day(k) < Math.max(day(whole), own) + 4, `${say}: the day asks ${day(k)}, the whole price's ${day(whole)}`); c.short = Math.max(c.short, day(whole) - day(k));
      const owes = (x) => rows(x).flatMap((r) => r.owed).concat((x.moves || []).filter((m) => m.owed).map((m) => m.id)).sort(); c.owed += owes(k).length;
      assert.deepEqual(owes(k), owes(whole), `${say}: everything owed is still asked`);
      const rest = k.visits.slice(n + 1).map((v) => v.seat);
      assert.deepEqual(rest, whole.visits.map((v) => v.seat).filter((x) => rest.includes(x)), `${say}: the others in the whole price's order`);
      assert.deepEqual([...new Set(R.concat(M).map((x) => x.visit))].sort((x, y) => x - y), k.visits.map((_, v) => v), `${say}: every place asks something, and every ask is at one`);
      assert.deepEqual(k.queue, R.map((r) => r.key), `${say}: the queue holds the rows`);
      if (p === first && day(k) === day(whole)) c.kept++;
    }
  }
  t.diagnostic(`${c.priced} of ${N} players had a price to wait for (another first place without it: ${c.other}); the page opened at once for ${c.now}, by the first price for ${c.one}, by the whole for ${c.all}; the first price came before the rest for ${c.first}; ${c.owed} owed asks kept; behind a shown place at most ${c.short} short of the whole price's day`);
  assert.ok(c.priced >= N / 2 && c.first >= c.priced * 0.8 && c.other > 0 && c.one > 0, `it looked: ${JSON.stringify(c)}`);
});

test("a walk under way is not started again by a plan for the same player", async () => {
  const a = app("gi"); player(a, { know: 0.05, due: 0, goal: 20, rolls: 3 });
  // a plan in every gap between its slices, the drawer's count and the page's in turn: a solve takes about ten slices
  a.planSummary(1); let p = null, gaps = 0;
  for (; gaps < 120 && p?.value.status !== "first"; gaps++) { await pause(); a._knowledgeRevision++; const q = a.planSummary(gaps % 2); if (!(gaps % 2)) p = q; }
  assert.equal(p.value.status, "first", `the first price came through ${gaps} plans built beside it`);
});
