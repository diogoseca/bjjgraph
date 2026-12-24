// WHAT HAS BEEN SHOWN STAYS (v1.424.4; neural/src/practice-queue.src.js "THE FIRST PRICE DEALS THE DAY", gameplan-debt.src.js
// `ngGameplanKeep`, app.src.jsx `_practiceWaits` and `_practiceValueLanded`). The page waits for ONE price, the one before any new
// thing, and deals the day by it. It opens the plan's first place: one that owes something at once, since what is due comes first
// at any price; one of new things alone by that first price, the same place the whole price puts first, for any player. When the
// rest of the price lands, or when the page had to show a card before any price (3 s), the place shown stays, the others follow.
//
// THE PLAYERS ARE DRAWN AT RANDOM (seeded): two newcomers, then players back with a share of the decks and moves known, a part of
// the day due (one in five nothing, one in five more than the day), some rolls played, some places
// stood in, gi and no-gi, a goal of 5, 20 or 50. `BJJ_PLAYERS=300 BJJ_SEED=2` runs more of them (8 by default: each costs a whole price).
//
// MUTANTS (20 players at random each, seed 1; every one alone, a clean copy green before them). 1, 2, 3: the tests below, in order.
//   K1  the first price is not read, only the whole (practice-queue.src.js) → 1, 3   ·   K2  `ready` not told of it → 1
//   K3  a plan starts the walk again (`ngPqWarm`) → 3
//   K4  the shown place taken from the priced plan (`ngGameplanKeep`) → 1   ·   K6  the rows behind it keep their old place's number → 1
//   K8  the day has no end behind a shown place → 1   ·   K9  it ends 4 asks early → 1   ·   K15  the shown place comes twice → 1
//   K5  a place without a position not found by the landing (app.src.jsx `_practiceValueLanded`) → 2   ·   K10  the landing takes the
//       priced plan whole → 1
//   K7  the list orders only the places that ask moves, the order until v1.424.3 (master-list.src.js `ngMasterPlanOf`) → 1, 2
//   K11 the list in the reverse order → 1, 2
//   K12 the page never waits (app.src.jsx `_practiceWaits`) → 1   ·   K13, K14  it waits though a card (1, 2), a move (1) is due
// NON-KILL: with only the first price in, the places after the first may stand in any order (each of them priced 0 there stays green):
// nobody can have reached them yet, and the whole price puts them right.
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
/** one player, written into the app: `know` of the decks and moves known, `owe` things of those due, rolls, places. know 0 is a newcomer */
function player(a, { know, owe, goal, rolls }) {
  const day = a._epochDay(), decks = a.flashcards.decks, when = () => [day + 1 + Math.floor(rnd() * 40), 30, day - 5];
  Object.assign(a, { prep: {}, stage: {}, srs: {}, moves: {}, flow: {}, _exploredKeys: new Set() });
  for (const k of Object.keys(decks)) if (rnd() < know) { const n = Math.ceil(rnd() * (decks[k].n || 0)); if (!n) continue; a.prep[k] = n; a.srs[k] = {}; a.stage[k] = {};
    for (let i = 0; i < n; i++) { const q = fnv(k + "#" + i); a.srs[k][q] = when(); a.stage[k][q] = 1 + Math.floor(rnd() * 4); } }
  const game = a._ratingGame(a._giMode); a._practiceSeats(game); const mseats = a._practiceSeatsAt.mseats;
  for (const [st, hand] of game.seats) if (mseats[st]) for (const [mv, w] of hand) if (typeof w === "number" && rnd() < know) (a.moves[st] ||= {})[mv] = [...when(), 1];
  // `owe` of them, drawn one by one, fall due: a card or a move (which keeps its answer, right or wrong, at [3])
  const known = [a.srs, a.moves].flatMap((o) => Object.values(o).flatMap((x) => Object.values(x)));
  for (let i = 0; i < owe && known.length; i++) { const row = known.splice(Math.floor(rnd() * known.length), 1)[0]; row[0] = day - Math.floor(rnd() * 9); row[1] = 5; row[2] = day - 9; if (row.length > 3 && rnd() < 0.3) { row[3] = 0; row[1] = 1; } }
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
/** the place the page opens by itself, by the page's own list (master-list.src.js `ngMasterPlanOf`, its first row with something to ask) */
const list = (a, p) => gameplanRuntime.ngMasterPlanOf(a, { practice: true, plan: p, keys: p.queue.slice(), owedMoves: new Map() });
const opens = (a, p) => { const r = list(a, p).find((v) => v.due || v.fresh); return p.visits.findIndex((v) => (v.seat || null) === r.seat); };
const waits = (a, p) => Comp.prototype._practiceWaits.call(a, { frame: true, plan: p }, p.visits[opens(a, p)].seat);
/** the price lands on a page that shows `p`'s first card: the app's own landing, its own "touched" rule; only the drawing is left out */
async function lands(a, p) {
  const b = Object.assign(Object.create(a), { _afterPress: (job) => job(), _sessionInline: () => true, _practiceAppend: (s, plan) => { s.plan = plan; } });
  const s = (b._session = { practice: true, plan: p, keys: p.queue.slice(), idx: 0, list: false, started: a.practiceToday().done, owedMoves: new Map() });
  if (!rows(p).some((r) => r.visit === 0)) s.czOpen = p.visits[0].seat;   // a place asked for its moves alone shows its cloze
  s.valueFace = b._practiceFace(s); b._practiceValueLanded(s); await pause();
  return s.plan;
}
const owesAt = (p, i) => rows(p).some((r) => r.visit === i && r.owed.length) || (p.moves || []).some((m) => m.visit === i && m.owed);

test(`the page opens no place the whole price would not open, and what it shows stays (${N} players at random)`, async (t) => {
  const c = { priced: 0, first: 0, other: 0, now: 0, one: 0, all: 0, due: 0, back: 0, moves: 0, kept: 0, owed: 0, short: 0, landed: 0 };
  for (let i = 0; i < N; i++) {
    const a = app(i % 2 ? "nogi" : "gi"), who = { know: i < 2 ? 0 : [0.02, 0.1, 0.3, 0.6][i % 4] * rnd() * 2, owe: 0, goal: [20, 20, 5, 50][i % 4], rolls: i < 2 ? 0 : Math.floor(rnd() * 30) };
    // returning players owe a part of the day, one in five more than the day; one in five nothing
    if (i > 1 && i % 5) who.owe = i % 5 === 4 ? 3 * who.goal : 1 + Math.floor(rnd() * who.goal * 0.8);
    player(a, who);
    const { before, first, whole } = await plans(a), say = JSON.stringify(who); if (who.owe) c.back++;
    const seat = (p) => p.visits[opens(a, p)].seat, last = seat(whole);
    // THE FIRST CARD IS THE PLAN'S FIRST: in every plan the page can hold, and where anything is due, at a place that owes
    for (const p of [before, first, whole]) {
      assert.equal(opens(a, p), 0, `${say}: the page opens the plan's first place`);
      assert.deepEqual(list(a, p).map((v) => v.seat), p.visits.map((v) => v.seat || null), `${say}: and lists them all in the plan's order`);
      if (p.visits.some((_, v) => owesAt(p, v))) assert.ok(owesAt(p, 0), `${say}: what is due comes first`);
    }
    if (owesAt(before, 0)) { c.due++; assert.equal(waits(a, before), false, `${say}: something is due, so the page waits for no price`); }
    if (whole.value.status !== "ok") { assert.equal(whole.value.status, "unused", say); continue; }   // a day of reviews asks no price
    c.priced++; if (first.value.status === "first") c.first++;
    assert.equal(before.value.status, "pending", `${say}: nothing priced in the call that asked`);
    if (seat(before) !== last) c.other++;
    // the page opens as soon as it does not wait: then it is the place the whole price opens
    if (!waits(a, before)) { c.now++; assert.equal(seat(before), last, `${say}: opened before any price`); if (at(before, 0).moves.join() !== at(whole, 0).moves.join()) c.moves++; }
    else if (!waits(a, first)) { c.one++; assert.equal(seat(first), last, `${say}: opened by the first price`); }
    else c.all++;
    assert.equal(waits(a, whole), false, `${say}: nothing to wait for once all is in`);
    assert.ok(day(first) >= Math.min(who.goal, day(whole)), `${say}: the day by one price asks ${day(first)}, the whole ${day(whole)}`);
    // what is shown stays, whichever order put it there (the 3 s run out on `before`), with the whole price behind it
    for (const p of [before, first]) {
      const n = opens(a, p), k = gameplanRuntime.ngGameplanKeep(p, whole, n), R = rows(k), qs = R.flatMap((r) => r.questions), M = k.moves || [], ms = M.map((m) => m.id);
      for (let v = 0; v <= n; v++) assert.deepEqual(at(k, v), at(p, v), `${say}: place ${v}, up to the one shown, as it was`);
      assert.equal(opens(a, k), n, `${say}: and it is still the one the list opens`);
      assert.equal(new Set(qs).size, qs.length, `${say}: no card twice`); assert.equal(new Set(ms).size, ms.length, `${say}: no move twice`);
      assert.equal(new Set(R.map((r) => r.key)).size, R.length, `${say}: no deck twice`); assert.equal(new Set(k.visits.map((v) => v.seat)).size, k.visits.length, `${say}: no place twice`);
      const own = asks(rows(p).filter((r) => r.visit <= n), (p.moves || []).filter((m) => m.visit <= n));
      assert.ok(day(k) < Math.max(day(whole), own) + 4, `${say}: the day asks ${day(k)}, the whole price's ${day(whole)}`); c.short = Math.max(c.short, day(whole) - day(k));
      // shorter only by what the price would have added at the shown place itself, which stays as it was shown
      const w = whole.visits.findIndex((v) => v.seat === p.visits[n].seat), there = asks(rows(whole).filter((r) => r.visit === w), (whole.moves || []).filter((m) => m.visit === w));
      assert.ok(day(whole) - day(k) <= Math.max(0, there - own), `${say}: the day asks ${day(k)}, the whole price's ${day(whole)}, its place ${own} and there ${there}`);
      const owes = (x) => rows(x).flatMap((r) => r.owed).concat((x.moves || []).filter((m) => m.owed).map((m) => m.id)).sort(); c.owed += owes(k).length;
      assert.deepEqual(owes(k), owes(whole), `${say}: everything owed is still asked`);
      const rest = k.visits.slice(n + 1).map((v) => v.seat);
      assert.deepEqual(rest, whole.visits.map((v) => v.seat).filter((x) => rest.includes(x)), `${say}: the others in the whole price's order`);
      assert.deepEqual([...new Set(R.concat(M).map((x) => x.visit))].sort((x, y) => x - y), k.visits.map((_, v) => v), `${say}: every place asks something, and every ask is at one`);
      // the queue is the rows in the places' order, as the shipped plan's is (a place that owes and gets a new card holds both kinds)
      const inQueue = (q, x) => q.queue.map((key) => x.find((r) => r.key === key).visit);
      assert.deepEqual([...k.queue].sort(), R.map((r) => r.key).sort(), `${say}: the queue holds every row once`);
      assert.deepEqual(inQueue(k, R), inQueue(k, R).sort((x, y) => x - y), `${say}: place by place`);
      assert.deepEqual(inQueue(whole, rows(whole)), inQueue(whole, rows(whole)).sort((x, y) => x - y), `${say}: as the shipped plan's is`);
      if (p === first && day(k) === day(whole)) c.kept++;
      if (p.value.status !== "ok") { const l = await lands(a, p); assert.equal(l.value.status, "ok", `${say}: the price reaches the page that shows it`); assert.deepEqual(at(l, 0), at(p, 0), `${say}: and leaves its place`); c.landed++; }
    }
  }
  t.diagnostic(`${c.back} of ${N} players came back to something due; ${c.priced} players had a price to wait for (another first place without it: ${c.other}); the page opened at once for ${c.now} (${c.due} with something due), by the first price for ${c.one}, by the whole for ${c.all}; at the place opened at once the price would have added new moves for ${c.moves}; the first price came before the rest for ${c.first}; ${c.owed} owed asks kept; behind a shown place at most ${c.short} short of the whole price's day`);
  assert.ok(c.priced >= N / 2 && c.first >= c.priced / 2 && c.other > 0 && c.one > 0 && c.due >= N / 4 && c.all === 0 && c.landed >= c.priced, `it looked: ${JSON.stringify(c)}`);
});

// Nearly two hundred decks in each ruleset have no position to be asked at (their place is "Other cards", `seat` null on the plan
// and "" on its rows): one due card at such a deck and that place is the plan's first
test("a place without a position is shown and kept like any other", async () => {
  for (const f of ["gi", "nogi"]) {
    const a = app(f); player(a, { know: 0, owe: 0, goal: 20, rolls: 0 });
    const game = a._ratingGame(f), seats = a._practiceSeats(game), D = a._gameplanDecks(true), none = Object.keys(D).filter((k) => D[k].allowed !== false && game.deckUnit.has(k) && !seats[k]);
    assert.ok(none.length > 50, `${f}: ${none.length} decks without a position`);
    const k = none[Math.floor(rnd() * none.length)], q = fnv(k + "#0"), day = a._epochDay();
    a.srs[k] = { [q]: [day - 1, 5, day - 9] }; a.stage[k] = { [q]: 2 }; a.prep[k] = 1; a._publishKnowledge();
    const { before, first, whole } = await plans(a);
    assert.equal(whole.value.status, "ok", `${f}, ${k}: the rest of the day is new, by its price`);
    for (const p of [before, first, whole]) { assert.equal(p.visits[0].seat, null, `${f}, ${k}: due, so first`); assert.equal(opens(a, p), 0, `${f}, ${k}: and the page opens it`); }
    assert.equal(before.value.status, "pending", `${f}, ${k}: shown before any price is in`); assert.equal(waits(a, before), false, `${f}, ${k}: it waits for none`);
    const l = await lands(a, before);
    assert.equal(l.value.status, "ok", `${f}, ${k}: the price reaches the page that shows it`); assert.deepEqual(at(l, 0), at(before, 0), `${f}, ${k}: and leaves the place`);
  }
});

test("a walk under way is not started again by a plan for the same player", async () => {
  const a = app("gi"); player(a, { know: 0.05, due: 0, goal: 20, rolls: 3 });
  // a plan in every gap between its slices, the drawer's count and the page's in turn: a solve takes about ten slices
  a.planSummary(1); let p = null, gaps = 0;
  for (; gaps < 120 && p?.value.status !== "first"; gaps++) { await pause(); a._knowledgeRevision++; const q = a.planSummary(gaps % 2); if (!(gaps % 2)) p = q; }
  assert.equal(p.value.status, "first", `the first price came through ${gaps} plans built beside it`);
});
