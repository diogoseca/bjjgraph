// THE DEEPER PLAN (v1.423.0, the owner's two choices of 23 Dec 2026; neural/src/practice-queue.src.js, "THE DEEPER PLAN"):
//   1. a new thing's price is what it adds to winning (FLOW, tests/plan_blend.test.mjs) plus half its share of the game;
//   2. among new things worth within a tenth of the best worth left, one the player has met comes first: a technique he played
//      himself in a roll, a place he stood in; "More new cards" and the study comparison follow the same rule.
// The rule is worked out a second time here, the plain way (`byHand`), and the app's order must equal it for every sample player.
//
// MUTANTS, each applied alone to a clean tree and run against this file (tests/artifacts/deeper_plan_mutants.mjs); each turned the
// NAMED test red:
//   D1  the share left out of the price (NG_PQ_SHARE 0)                      → "a new thing's price…", "the app's order is the rule…"
//   D2  the whole share instead of half                                      → "a new thing's price…"
//   D3  More new cards priced without the share (a deck with no `w`)         → "a new thing's price…"
//   D4  met first at any worth (NG_PQ_NEAR 0)                                → "a tenth, no wider", "at a position, and between positions"
//   D5  met never first (NG_PQ_NEAR above 1)                                 → the same two
//   D6  met first at a position only, not between positions                  → "at a position, and between positions"
//   D6b between positions, one met thing worth as much as two                → the same
//   D7  the ledger not handed to the plan                                    → "a technique played in a roll…"
//   D8  the places not handed to the plan                                    → the same
//   D9  the defending half of a played technique not met                     → "what counts as met"
//   D10 More new cards by price alone                                        → "More new cards and the study comparison…"
//   D11 the comparison by its score alone                                    → the same
//   D12 a place met since the last plan not noticed (the order's key)        → "a place met since the last plan…"
//   D13 the warm-up not walked again after a place is met (`memo.whole`)     → the same
//   D14 what is due put in met order too                                     → "what is due reads neither"
//   D15 a new plan takes the place of the one he is in the middle of         → "in the middle of his day…"
//   D16 a new thing that takes from winning priced as if it took nothing     → "a new thing's price…"
// NOT COVERED here: the days to a stripe (tests/artifacts/_forecast_measure.mjs prints them), and the page in a browser.
//
// Run: node --test tests/plan_deeper.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { ngPracticeVisits, ngPracticeOrder, ngPracticeItems, ngPracticeValue, ngPqMetFirst, NG_PQ_SHARE } from "../neural/src/practice-queue.src.js";
import { ngGameplanRecommendations } from "../neural/src/gameplan.src.js";
import { gameplanAppSource, gameplanRuntime } from "./_gameplan_harness.mjs";
import { ratingLiveFiles } from "./_rating_fixture.mjs";
import { ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart } from "../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../source/quartz/static/neural");
const D = 20000;
const thing = (id, seat, w, g, row = null, kind = "card") => ({ id, kind, seat, w, g, row, stage: 1 });

// ── by hand ──────────────────────────────────────────────────────────────────────────────────────────────────────────

test("of near equals the one met comes first: a tenth, no wider", () => {
  const first = (list, met) => ngPqMetFirst(list, (x) => x, met && ((x) => met.includes(x)));
  assert.deepEqual(first([100, 95, 91, 50], [91]), [91, 100, 95, 50], "91 is within a tenth of 100");
  assert.deepEqual(first([100, 95, 89, 50], [89]), [100, 89, 95, 50], "89 is not; once 100 is taken it is within a tenth of 95");
  assert.deepEqual(first([100, 90], [90]), [90, 100], "a tenth exactly is near");
  assert.deepEqual(first([100, 95, 92], [95, 92]), [95, 92, 100], "two met keep their own order");
  assert.deepEqual(first([100, 60, 50], [50]), [100, 60, 50], "never past a tenth");
  const list = [3, 2, 1];
  assert.equal(first(list, null), list, "nothing met: the same list");
  assert.equal(first(list, []), list);
});

test("met first, at a position and between positions; what a player has not met is never hidden", () => {
  const met = (...ids) => (it) => ids.includes(it.id), run = (items, m) => ngPracticeVisits({ items, day: D, goal: 20, value: true, met: m });
  // at one position: moves and cards each by their own best
  const X = [thing("m1", "X|Top", 1, 0.50, null, "move"), thing("m2", "X|Top", 1, 0.46, null, "move"), thing("m3", "X|Top", 1, 0.30, null, "move"),
    thing("c1", "X|Top", 1, 0.40), thing("c2", "X|Top", 1, 0.37), thing("c3", "X|Top", 1, 0.20)];
  assert.deepEqual(run(X).asked, ["m1", "m2", "c1", "c2"], "nothing met: by worth");
  assert.deepEqual(run(X, met("m2", "c2", "m3", "c3")).asked, ["m2", "m1", "c2", "c1"], "the near ones met first, the far ones not");
  // between positions: the place whose next things he has met, when it is worth within a tenth of the best place
  const Y = [thing("a", "A|Top", 1, 0.50), thing("b", "B|Top", 1, 0.46), thing("c", "C|Top", 1, 0.44)];
  assert.deepEqual(run(Y).visits.map((v) => v.seat), ["A|Top", "B|Top", "C|Top"]);
  assert.deepEqual(run(Y, met("b")).visits.map((v) => v.seat), ["B|Top", "A|Top", "C|Top"], "B is within a tenth of A");
  assert.deepEqual(run(Y, met("c")).visits.map((v) => v.seat), ["A|Top", "C|Top", "B|Top"], "C is not, until A is taken");
  // both its next move and its next card met goes before only one of them
  const Z = [thing("am", "A|Top", 1, 0.30, null, "move"), thing("ac", "A|Top", 1, 0.20), thing("bm", "B|Top", 1, 0.28, null, "move"), thing("bc", "B|Top", 1, 0.20)];
  assert.equal(run(Z, met("am", "bm", "bc")).visits[0].seat, "B|Top");
  for (const items of [X, Y, Z]) {
    const all = run(items, met("c", "m3", "bc"));
    assert.equal(all.counts.valued, items.length, "all priced");
    assert.equal(all.counts.met, items.filter((it) => ["c", "m3", "bc"].includes(it.id)).length, "the met ones counted");
  }
  assert.equal(run(Y).counts.met, undefined, "a player who has met nothing: not counted, never a silent 0");
});

test("what is due reads neither the share nor what the player has met", () => {
  const ago = (since, ivl) => [D - since + ivl, ivl, D - since];
  const items = [thing("o1", "O|Top", 5, 0.1, ago(30, 7)), thing("o2", "P|Top", 4.8, 0.9, ago(30, 7)), thing("o3", "P|Top", 1, 0.2, ago(40, 7)),
    thing("o4", "Q|Top", 4.9, 0.2, ago(30, 7)), thing("n1", "R|Top", 1, 0.5), thing("n2", "S|Top", 1, 0.49)];
  const due = (r) => r.visits.filter((v) => v.ids.some((id) => id[0] === "o"));
  const plain = ngPracticeVisits({ items, day: D, goal: 20 }), met = ngPracticeVisits({ items, day: D, goal: 20, value: true, met: (it) => ["o3", "o4", "o2", "n2"].includes(it.id) });
  assert.deepEqual(due(met), due(plain), "the same visits, in the same order");
  assert.deepEqual(met.guard, plain.guard, "the same three due longest");
  assert.deepEqual(met.asked.slice(-2), ["n2", "n1"], "premise: the new ones did follow it");
  // and with enough due to fill the day, not one new thing is asked, met or not
  const full = ngPracticeVisits({ items, day: D, goal: 4, value: true, met: () => true });
  assert.deepEqual(full.asked.slice().sort(), ["o1", "o2", "o3", "o4"]);
});

// ── on the real wire ─────────────────────────────────────────────────────────────────────────────────────────────────

const j = (f) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const WIRE = j("graph-data.json"), MANIFEST = j("flashcards/_index.json"), CURR = j("curriculum.json");
const Comp = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${gameplanAppSource}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) },
  ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); };
function app(frame, rec = {}) {
  const a = Object.create(Comp.prototype), store = {};
  Object.assign(a, { settings: {}, beats: [], track() {}, _saveProgress() {}, _saveFlowSoon() {}, noteChallenges() {}, _refreshGameplanUI() {}, get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } });
  a.fx = (n, d) => a.beats.push([n, d]);
  a._giMode = frame; a.ingest(structuredClone(WIRE)); a._ingestDeckManifest(structuredClone(MANIFEST)); a.curriculum = structuredClone(CURR);
  Object.assign(a, { prep: rec.prep || {}, stage: rec.stage || {}, rec: {}, srs: rec.srs || {}, moves: {}, _movesRev: 0, flow: {}, _flowDev: "here", _exploredKeys: new Set(), _days: {} });
  a._publishKnowledge = () => { a._knowledgeRevision = (a._knowledgeRevision || 0) + 1; a._stageVer = (a._stageVer || 0) + 1; a._flowScoreCache = a._flowCache = null; };
  a.setGameplanRuntime(gameplanRuntime);
  return a;
}
async function settled(a) {
  let p = a.planSummary();
  for (let i = 0; i < 4000 && p.value && (p.value.status === "pending" || p.value.status === "first"); i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (!gameplanRuntime.ngPracticeCounts().pending) p = a.planSummary();
  }
  return p;
}
/** a new player, one with the first belt's decks answered (none due), one with every top deck answered */
function records(a) {
  const day = a._epochDay(), decks = a.flashcards.decks, later = [day + 25, 30, day - 5];
  const rec = (keys) => {
    const out = { prep: {}, stage: {}, srs: {} };
    for (const dk of keys) { out.prep[dk] = decks[dk].n || 0; out.srs[dk] = {}; out.stage[dk] = {}; for (let i = 0; i < out.prep[dk]; i++) { const q = fnv(dk + "#" + i); out.srs[dk][q] = later; out.stage[dk][q] = 3; } }
    return out;
  };
  return { "a new player": {}, "the first belt": rec([...new Set(CURR.belts[0].units.flatMap((u) => u.lessons.map((l) => l.deckKey)))].filter((k) => decks[k])),
    "a top player": rec(Object.keys(decks).filter((k) => k.endsWith("|Top"))) };
}
/** rolls, written by the app's own writer (`_noteFlow`): `n` moves of the hands dealt at the places nearest standing */
function rollSome(a, places, each) {
  const game = a._ratingGame(a._giMode); let n = 0;
  a.practiceSeatsOnce = a._practiceSeats(game);
  for (const [st, hand] of game.seats) {
    const seat = a._practiceSeatsAt.mseats[st]; if (!places.includes(seat)) continue;
    const [fam, role] = seat.split("|"), at = a.nodes.findIndex((x) => x.ty === "positions" && a.deckKeyFor(x).key === seat);
    const pos = at >= 0 ? at : a.nodes.findIndex((x) => x.ty === "positions" && a.posFamily(x.t) === fam);
    a.currentPos = pos; a.pos = a.nodes[pos]; const real = a.deckKeyFor; a.deckKeyFor = () => ({ key: seat, role });
    let k = 0; for (const mv of hand.keys()) { if (k++ % 3 || k > 3 * each) continue; a._noteFlow({ o: Number(mv) }, k % 2 === 0); n++; }
    a.deckKeyFor = real; a._exploredKeys.add(seat);
  }
  return n;
}
const PLACES = ["Standing Position|Top", "Closed Guard|Bottom", "Side Control|Bottom", "Half Guard|Bottom", "Mount|Top"];
const inputs = (a) => { const game = a._ratingGame(a._giMode); return { day: a._epochDay(), goal: 20, srs: a.srs, stage: a.stage, decks: a._gameplanDecks(true), game, seats: a._practiceSeats(game),
  moves: a.moves, moveSeats: a._practiceSeatsAt.mseats, flow: a.flowScore(), mastery: (k) => a.mastery(k) }; };

test("a new thing's price is what it adds to winning plus half its share of the game", () => {
  assert.equal(NG_PQ_SHARE, 0.5);
  for (const frame of ["gi", "nogi"]) {
    // a strong player: for him some new things take from winning, and the share is added to those as well
    const a = app(frame, records(app(frame))["a top player"]), I = inputs(a), items = ngPracticeItems(I).items, of = (o) => ngPracticeValue({ items, ...I, ...o });
    const full = of({}), win = of({ share: 0 }); let read = 0, far = 0;
    for (const it of items) {
      const want = win.g.get(it.id) + it.w / I.game.total / 2;
      if (Math.abs(full.g.get(it.id) - want) > 1e-15) far++;
      read++;
    }
    assert.ok(read > 4000 && [...win.g.values()].some((v) => v < 0), `${frame}: ${read} things read, some that take from winning`);
    assert.equal(far, 0, `${frame}: ${far} of ${read} not at that price`);
    assert.deepEqual(full.counts, win.counts, "what it adds to winning is still counted on its own");
    // a deck past its cap adds nothing to winning and still has its share: that is what sends the plan deeper
    const known = of({ mastery: () => 0.15 }), deck = items.find((it) => it.kind === "card" && it.deck === "Side Control|Bottom");
    assert.equal(known.g.get(deck.id), 0.5 / I.game.total * deck.w);
    // "More new cards" asks a deck's price with no card named: one card of the deck, at its own weight
    for (const dk of ["Side Control|Bottom", "Mount|Top", "Closed Guard|Bottom"]) {
      const asked = full.price({ kind: "card", deck: dk }), want = win.price({ kind: "card", deck: dk }) + I.game.deckUnit.get(dk) / I.game.total / 2;
      assert.ok(I.game.deckUnit.get(dk) > 0 && Math.abs(asked - want) < 1e-15, `${frame} ${dk}: ${asked} for ${want}`);
    }
  }
});

test("what counts as met: a technique he played, both its halves, wherever it is asked; a place he stood in", () => {
  const a = app("gi"), I = inputs(a), K = I.flow.kernel, hand = K.hands.flat().filter((x) => x.ord >= 0 && x.deck >= 0), one = hand[7];
  const name = K.deckKeys[one.deck].split("|")[0], order = ngPracticeOrder({ ...I, rolled: { "Mount|Top": { [one.ord]: [1, 0] } }, stood: new Set(["Half Guard|Bottom"]) });
  const met = (o) => order.met(o);
  assert.equal(met({ kind: "move", move: String(one.ord) }), true, name);
  assert.equal(met({ kind: "card", deck: name + "|Attacker" }), true); assert.equal(met({ kind: "card", deck: name + "|Defender" }), true, "his own technique, seen from the other side");
  assert.equal(met({ kind: "card", deck: "Half Guard|Bottom" }), true); assert.equal(met({ kind: "card", deck: "Half Guard|Top" }), false, "the seat he sat in, not the other");
  const other = hand.find((x) => x.deck !== one.deck && x.ord !== one.ord);
  assert.equal(met({ kind: "move", move: String(other.ord) }), false); assert.equal(met({ kind: "card", deck: K.deckKeys[other.deck] }), false);
  // nothing met: no test at all, whatever shape an empty record has
  for (const [rolled, stood] of [[undefined, undefined], [{}, new Set()], [{ "Mount|Top": {} }, new Set()], [{ "Mount|Top": { 99999999: [1, 1] } }, null]]) assert.equal(ngPracticeOrder({ ...I, rolled, stood }).met, undefined);
});

/** THE RULE, THE PLAIN WAY: at every step the best of what is left, or the best one met within a tenth of it. Positions by their next
 *  new move and card (at most 4 new things a visit, 2 of them moves), priced again after each position */
function byHand(I, met) {
  const { items } = ngPracticeItems(I), byId = new Map(items.map((it) => [it.id, it])), asked = [], seats = [...new Set(items.map((it) => it.seat || ""))], done = new Set();
  const at = new Map(items.map((it, i) => [it.id, i])), here = new Map(seats.map((s) => [s, []]));
  for (const it of items) if (it.row == null) here.get(it.seat || "").push(it);
  const best = (list, worth, more) => { const top = list.reduce((x, y) => (more(y, x) ? y : x)), near = list.filter((x) => worth(x) >= 0.9 * worth(top)); return { top, near }; };
  while (asked.length < I.goal && done.size < seats.length) {
    const p = ngPracticeValue({ ...I, items, learned: asked.map((id) => byId.get(id)) }).g, V = (it) => Math.max(0, p.get(it.id) || 0);
    const more = (x, y) => V(x) > V(y) || (V(x) === V(y) && at.get(x.id) < at.get(y.id));
    const next = (list) => { if (!list.length) return null; const { top, near } = best(list, V, more), M = near.filter(met); return M.length ? best(M, V, more).top : top; };
    const cand = seats.filter((s) => !done.has(s)).map((s, i) => {
      const L = here.get(s), m = next(L.filter((it) => it.kind === "move")), c = next(L.filter((it) => it.kind === "card"));
      return { s, L, g: (m ? V(m) : 0) + (c ? V(c) : 0), t: (m ? m.w * 0.75 : 0) + (c ? c.w * 0.75 : 0), n: (m && met(m) ? 1 : 0) + (c && met(c) ? 1 : 0), i };
    }).filter((e) => e.g > 0 || e.t > 0);
    if (!cand.length) break;
    const ahead = (x, y) => x.g > y.g || (x.g === y.g && (x.t > y.t || (x.t === y.t && x.i < y.i)));
    const { near } = best(cand, (e) => e.g, ahead), n = Math.max(...near.map((e) => e.n)), pick = best(near.filter((e) => e.n === n), (e) => e.g, ahead).top;
    done.add(pick.s);
    const moves = pick.L.filter((it) => it.kind === "move"), cards = pick.L.filter((it) => it.kind === "card"), nm = Math.min(2, moves.length);
    for (const [list, want] of [[moves, nm], [cards, 4 - nm]]) for (let q = 0; q < want && list.length && asked.length < I.goal; q++) { const it = next(list); asked.push(it.id); list.splice(list.indexOf(it), 1); }
  }
  return asked;
}
test("the app's order is the rule worked out by hand: new, half-way and strong players, rolling or not, gi and no-gi", () => {
  let moved = 0, checked = 0;
  for (const frame of ["gi", "nogi"]) for (const [who, rec] of Object.entries(records(app(frame)))) {
    const still = ngPracticeOrder(inputs(app(frame, rec))).law.asked;
    for (const [rolls, places, each] of [["never rolls", [], 0], ["rolls little", PLACES.slice(0, 2), 2], ["rolls a lot", PLACES, 6]]) {
      const a = app(frame, rec), n = rollSome(a, places, each), I = { ...inputs(app(frame, rec)), rolled: a.flowCounts(), stood: a._exploredKeys };
      const o = ngPracticeOrder(I), name = `${frame}, ${who}, ${rolls}`;
      assert.equal(o.value.status, "ok", name);
      assert.deepEqual(o.law.asked, byHand(I, o.met || (() => false)), name);
      if (!n) { assert.equal(o.met, undefined, name); assert.deepEqual(o.law.asked, still, name + ": nothing met, nothing moves"); }
      else { assert.ok(n >= 2 && o.law.counts.met >= n, `${name}: ${n} moves played, ${o.law.counts.met} new things met`); if (JSON.stringify(o.law.asked) !== JSON.stringify(still)) moved++; }
      checked++;
    }
  }
  assert.equal(checked, 18); assert.ok(moved >= 6, `what he met changed the day's new cards for ${moved} of 12 rolling players`);
});

test("a technique played in a roll and a place stood in reach the plan by the app's own records, the opponent on or off", async () => {
  for (const frame of ["gi", "nogi"]) {
    const plans = [];
    for (const mode of ["normal", "off"]) {
      const a = app(frame); a.set("gameMode", mode);
      const before = await settled(a); assert.equal(before.counts.law.met, undefined, `${frame} ${mode}: nothing met yet`);
      const n = rollSome(a, PLACES, 6); assert.ok(n > 10, `${n} moves played`);
      const p = await settled(a); assert.equal(p.value.status, "ok");
      assert.ok(p.counts.law.met > n, `${frame} ${mode}: ${p.counts.law.met} new things met, moves and their cards`);
      // each record alone is read too
      const I = inputs(a), of = (o) => { const r = ngPracticeOrder({ ...I, ...o }); return r.law.counts.met || 0; };
      const moves = of({ rolled: a.flowCounts() }), places = of({ stood: a._exploredKeys }), both = of({ rolled: a.flowCounts(), stood: a._exploredKeys });
      assert.ok(moves > 0 && places > 0 && both === moves + places && both === p.counts.law.met, `${frame} ${mode}: ${moves} by the moves, ${places} by the places, ${both} together, ${p.counts.law.met} in the plan`);
      plans.push(p.visits);
    }
    assert.deepEqual(plans[0], plans[1], `${frame}: the opponent off changes nothing here`);
  }
});

test("a place met since the last plan is noticed, its solves kept, and the plan is ready before it is asked for", async () => {
  const a = app("gi"), C = () => gameplanRuntime.ngPracticeCounts();
  await settled(a);
  a._exploredKeys.add("Half Guard|Bottom");       // a landing: no answer, so no new revision
  const p = await settled(a);
  assert.ok(p.counts.law.met > 0, "the order was built again");
  // a place that turns the order needs solves nobody has made (found on a player apart, whose solves are his own)
  const b = app("gi"), I = inputs(b), order = (...k) => ngPracticeOrder({ ...I, rolled: {}, stood: new Set(["Half Guard|Bottom", ...k]) }).law.asked.join(), was = order();
  const place = [...new Set(Object.values(b._practiceSeatsAt.mseats))].find((k) => order(k) !== was);
  assert.ok(place, "premise: a place that turns the order");
  a._exploredKeys.add(place); a.planSummary(1);   // the drawer row's count sees to it that the next open is priced
  for (let i = 0; i < 4000 && C().pending; i++) await new Promise((r) => setTimeout(r, 0));
  const s = C().solves, q = a.planSummary();
  assert.equal(q.value.status, "ok", "priced already"); assert.equal(C().solves, s); assert.notDeepEqual(q.visits, p.visits, "and it is the new order");
  a.planSummary(1); assert.equal(C().pending, false, "and not walked again when nothing new was met");
});

test("More new cards and the study comparison follow the same rule", async () => {
  for (const frame of ["gi", "nogi"]) {
    const a = app(frame); rollSome(a, PLACES, 6);
    const p = await settled(a), I = { ...inputs(a), rolled: a.flowCounts(), stood: a._exploredKeys }, o = ngPracticeOrder(I);
    assert.equal(p.moreFrom, "worth");
    const today = new Set([...p.due, ...p.fresh].map((r) => r.key)), price = ngPracticeValue({ items: [], ...I }).price;
    // every deck it may offer, by price; then the rule, a step at a time
    const left = Object.entries(I.decks).filter(([, d]) => d.count && d.headroom > 0 && d.allowed !== false).map(([key]) => ({ key, v: price({ kind: "card", deck: key }) })).filter((x) => x.v > 0)
      .sort((x, y) => y.v - x.v || (x.key < y.key ? -1 : 1));
    const want = [];
    while (want.length < 40) { const near = left.findIndex((x) => x.v >= 0.9 * left[0].v && o.met({ deck: x.key })), [x] = left.splice(Math.max(0, near), 1); want.push(x.key); }
    const listed = want.filter((k) => !today.has(k)), got = p.more.map((r) => r.key).filter((k) => listed.includes(k));
    assert.deepEqual(got, listed.filter((k) => got.includes(k)), `${frame}: More new cards in the rule's order`);
    assert.ok(got.length >= 15, `${frame}: ${got.length} of its first rows compared`);
    // the comparison: its own scores, the same tenth
    const keys = Object.keys(I.decks).filter((k) => I.decks[k].headroom > 0 && I.decks[k].count && !o.met({ deck: k })).slice(0, 3), mine = Object.keys(I.decks).find((k) => I.decks[k].headroom > 0 && I.decks[k].count && o.met({ deck: k }));
    const row = (key, score) => ({ key, status: "ready", score, exposure: 1, headroom: I.decks[key].headroom, role: key.split("|")[1], reason: "Compared." });
    const provider = (s) => ({ kind: "learning-opportunity", status: "ready", stamp: "S", assumptions: ["A."], rows: [row(keys[0], 10), row(keys[1], 9.5), row(keys[2], 5), row(mine, s)] });
    const rank = (s, met) => ngGameplanRecommendations(provider(s), "S", I.decks, met).rows.map((r) => r.key);
    assert.deepEqual(rank(9.2, o.met), [mine, keys[0], keys[1], keys[2]], "9.2 is within a tenth of 10");
    assert.deepEqual(rank(8.7, o.met), [keys[0], mine, keys[1], keys[2]], "8.7 only of 9.5");
    assert.deepEqual(rank(9.2), [keys[0], keys[1], mine, keys[2]], "nothing known of what he met: by score");
    // and through the app: the comparison he ran lands on a plan that knows what he met
    assert.ok(a.setGameplanRecommendations({ ...provider(9.2), stamp: a._gameplanStamp() }));
    const c = await settled(a); assert.equal(c.moreFrom, "comparison");
    const shown = c.more.map((r) => r.key).filter((k) => [mine, ...keys].includes(k));
    assert.deepEqual(shown, [mine, ...keys].filter((k) => shown.includes(k)), `${frame}: in the plan too`);
    assert.ok(shown.length >= 2 && shown[0] === mine, `${frame}: ${shown.join(", ")}`);
  }
});

test("nothing stored is added or changed, and the rating never reads the order", async () => {
  for (const frame of ["gi", "nogi"]) {
    const a = app(frame, records(app(frame))["the first belt"]); rollSome(a, PLACES, 6); a._ratingLiveFrom(ratingLiveFiles(DIR));
    // every move of two hands known: points the rating counts
    const day = a._epochDay(); for (const [st, hand] of [...a._ratingGame(frame).seats].slice(0, 2)) a.moves[st] = Object.fromEntries([...hand.keys()].map((mv) => [mv, [day + 25, 30, day - 5, 1]]));
    const kept = () => JSON.stringify([a.prep, a.stage, a.rec, a.srs, a.moves, a.flow, [...a._exploredKeys], a.settings, a._days]);
    const rate = () => { a._ratingCache = null; const r = a.rating(); return JSON.stringify([r.status, r.points, r.level]); };
    const k0 = kept(), r0 = rate(); assert.ok(JSON.parse(r0)[0] === "ok" && JSON.parse(r0)[1] > 1000, "premise: rated " + r0);
    const p = await settled(a); a.planSummary(1); a.planSummary(0, 1);
    assert.equal(p.value.status, "ok"); assert.ok(p.counts.law.met > 0, "premise: a plan that read what he met");
    assert.equal(kept(), k0, `${frame}: the record is as it was`); assert.equal(rate(), r0, `${frame}: and the rating`);
  }
});

test("in the middle of his day he keeps the cards already dealt, whatever he meets in a roll", async () => {
  const el = () => ({ attrs: {}, children: [], textContent: "", style: {}, setAttribute() {}, appendChild(c) { this.children.push(c); return c; }, querySelector: () => null, addEventListener() {} });
  const had = globalThis.document; globalThis.document = had || { createElement: el };
  try {
    for (const frame of ["gi", "nogi"]) {
      const a = app(frame), p0 = await settled(a);
      Object.assign(a, { _sessionInline: () => true, _deckState: {}, hydrateDecks: () => Promise.resolve(), _paintGameplanProgress() {}, renderSession() {}, _practiceRefill() {}, _practiceRows() {}, _sessionOpeners: [], _scrollFocusedDeck() {} });
      const s = (a._session = { practice: true, keys: [], idx: 0, anchor: "due", bucket: "plan", started: a.practiceToday().done, rows: Object.assign(el(), { isConnected: true }), queue: el() });
      a._practiceAppend(s, p0);
      const dealt = () => JSON.stringify([s.keys, s.plan.due.concat(s.plan.fresh).map((r) => [r.key, r.questions, r.pending, r.visit]), (s.plan.moves || []).map((m) => m.id)]), d0 = dealt();
      assert.ok(s.keys.length >= 3 && s.plan.moves.length > 0, "premise: a day of new things");
      // he answers one of them, then rolls: he plays moves and stands in places he had not met
      const [first] = s.plan.moves, day = a._epochDay(); s.moved = true;
      a.moves = { [first.key]: { [first.move]: [day + 1, 1, day, 1] } }; a._movesRev++; rollSome(a, PLACES, 6);
      const p1 = await settled(a);
      assert.notDeepEqual(p1.visits.map((v) => v.seat), p0.visits.map((v) => v.seat), "premise: a plan built now is another one");
      a._practiceAppend(s, p1, []);
      assert.equal(dealt(), d0, `${frame}: the cards in front of him are the ones he was dealt`);
      // a plan built afresh (the page opened again) counts his answer and never asks it again
      assert.equal(p1.movesToday, 1); assert.ok(!p1.moves.some((m) => m.id === first.id) && p1.total + p1.moves.length <= p1.target - 1, `${frame}: ${p1.total + p1.moves.length} left of ${p1.target}`);
    }
  } finally { if (!had) delete globalThis.document; }
});
