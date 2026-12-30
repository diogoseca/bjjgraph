// THE PAGE'S FIRST ROLL HAS ITS LENGTH AND ITS OPPONENT BEFORE ITS PLACE (v1.430.1; app.src.jsx `_drawAhead`, hand-odds.src.js `record`):
// the win chances are summed while the map opens, and the roll that begins goes on with that sum, or, when it is another roll than the one
// summed for, never with it. The app's own roll starters, sum and hands on the real download; only what they paint is left out.
// MUTANTS: the pair kept for a second roll ["once"]; a roll that draws anew beside a kept pair ["goes on with the sum"]; the record without the
// skill ["a study"]; without the belt ["a belt test"]; an answer that begins no new sum ["an answer before the roll"]; a page's later sum 1e-9 off ["the second roll's own sum"].
import test from "node:test";
import assert from "node:assert/strict";
import { appFor, dealt, K, Odds, ways } from "./_hand_odds_harness.mjs";

const app = appFor("nogi"), GRAPH = "the build's graph", ROLL = ["startRoll", "rollFromPosition"];
// what a starter shows, moves or stores: nothing of it is asked here
const PAINT = ["_gameStudyChanged", "refreshChoiceValues", "stopReplay", "clearTimers", "clearOptions", "clearEngagement", "_cancelCheckpoint", "_updateComboChip", "_closeRoll", "_noticesBack",
  "_endArrival", "_prefetchLandDeck", "ngContentFor", "showCenter", "hideCenter", "_openBoardEnd", "_syncUrl", "setPaused", "flare", "enterLand", "releaseCamera", "rollCamTarget", "after", "requestFrame", "_afterProgress", "setEvent"];
let sums = 0, drawn;
const page = (more = {}) => {
  const a = Object.create(app); drawn = [];
  for (const k of PAINT) a[k] = () => {};
  Object.assign(a, { currentPos: undefined, maxMoves: undefined, aiSkill: undefined, moveCount: 0, prep: {}, _sharp: {}, _combo: 0, _beltTest: null, _choiceHandId: undefined, _stagedTech: null, now: 0,
    _gameValueGraph: { status: "verified", hash: GRAPH }, evRef: { current: null }, evCenterRef: { current: null }, optionsRef: { current: null }, flowCounts: () => ({}), ladderState: () => ({}), fx() {}, track() {},
    _studyShown: () => false, _firstImpressionOwed: () => false, _returningVisitor: () => true, _firstRollDone: true, _weakStart: () => null, camHeld: () => false, _reducedMotion: () => false, _ownSeat: () => false,
    get: (key, v) => (more.settings || {})[key] ?? app.get(key, v), rng(tag) { drawn.push(tag); return Math.random(); } }, more.app);
  const odds = Odds.ngHandOdds(a, { ...K, ngKnowledgeSkew: x => (sums++, K.ngKnowledgeSkew(x)) }, ways.text, GRAPH, () => {});
  a._odds = { ...odds, changed() {} };   // the test says when the sum works
  return a;
};
/** every sum begun by `act` */
const begun = act => { const from = sums; act(); return sums - from; };
const seat = a => a.nodes.findIndex(n => n.ty === "positions" && n.role === "top" && n.posId === "mount");
/** the numbers of the hand at Mount, and those of a page that never drew ahead, for the very same roll */
const numbers = a => { a.currentPos = seat(a); a.playerRole = "top"; a._optList = null; const { own, threats } = dealt(a), h = a._odds.hand(own, threats); return h && own.map(o => h.cards.get(o).win); };
const afresh = a => { const b = page({ app: { maxMoves: a.maxMoves, aiSkill: a.aiSkill, _beltTest: a._beltTest, _giMode: a._giMode, prep: a.prep, _sharp: { ...a._sharp }, _studyRoll: a._studyRoll, currentPos: seat(a), playerRole: "top" } }); b._odds.finish(0); return numbers(b); };
const start = (a, how) => how === "startRoll" ? a.startRoll({ pick: null, cancelled: false }) : a.rollFromPosition(seat(a), false, "top");
const ahead = more => { const a = page(more); a._drawAhead(); const first = begun(() => a._odds.finish(0)); return Object.assign(a, { first }); };

/** TWO SUMS OF ONE ROLL, BUILT IN A DIFFERENT ORDER, MAY DIFFER IN THE LAST BIT (v1.436.4). A sum counts its places from where its page stands: the second roll
 *  begins anywhere, the fresh page at Mount, so the same 1,193 places add up in another order. Over 434 draws of length and skill 5 pairs were apart, by 1.1e-16, each
 *  draw every time, and the test went red on them. Only that comparison may be 1e-12 apart. The first roll's stays exact to the bit: none of 643 draws was apart. */
const near = (a, b, what) => { const off = a.map((x, i) => Math.abs(x - b[i])); assert.ok(a.length === b.length && off.every(d => d <= 1e-12), `${what}: ${a.length} and ${b.length} numbers, apart by ${Math.max(...off)}`); };

for (const how of ROLL) {
  test(`${how}: the page's first roll goes on with the sum begun before it, and every later one draws its own, once each`, () => {
    const a = ahead(), pair = [a.maxMoves, a.aiSkill]; assert.equal(a.first, 1, "premise: summed before there is a place"); assert.deepEqual(drawn, ["max-moves", "ai-skill"]);
    assert.ok(pair[0] >= 9 && pair[0] <= 12 && pair[1] >= .06 && pair[1] < .2, `${pair}`);
    start(a, how); assert.deepEqual([a.maxMoves, a.aiSkill], pair, "goes on with the sum"); assert.equal(drawn.filter(t => /max-moves|ai-skill/.test(t)).length, 2, "drawn once");
    let hand; assert.equal(begun(() => { assert.equal(a._odds.ready(1), true, "ready as the roll begins"); hand = numbers(a); }), 0, "no sum but the first"); assert.deepEqual(hand, afresh(a));
    a._drawAhead(); assert.equal(a.aiSkill, pair[1], "never drawn ahead again"); drawn.length = 0; start(a, how);
    assert.deepEqual(drawn.filter(t => /max-moves|ai-skill/.test(t)), ["max-moves", "ai-skill"], "once: the second roll draws where it always did"); assert.notEqual(a.aiSkill, pair[1]);
    assert.equal(a._odds.ready(0), false, "and has a sum of its own"); a._odds.finish(0); near(numbers(a), afresh(a), "the second roll's own sum");
  });

  test(`${how}: a study begins after all: no opponent, and no numbers`, () => {
    const settings = {}, a = ahead({ settings }); settings.difficulty = "off"; start(a, how);
    assert.deepEqual([a._studyRoll, a.aiSkill], [true, 0]); assert.equal(numbers(a), null, "the early sum is not a study's");
  });

  test(`${how}: the ruleset, what you know or your own odds changed since the early sum: the hand is never read off it`, () => {
    for (const [what, change] of [["the other ruleset", a => { a._giMode = "gi"; }], ["progress that came with a sign-in", a => { a.prep = { "Mount|Top": 9 }; }], ["your own odds", a => { a.userMods = [{ on: true, name: "Armbar from Mount", pct: 20 }]; }], ["recent answers", a => { a._sharp = { "Mount|Top": .1 }; }]]) {
      const a = ahead(); change(a); start(a, how); a.currentPos = seat(a); a.playerRole = "top";
      assert.equal(numbers(a), null, what + ": not the early numbers"); assert.equal(begun(() => a._odds.finish(0)), 1, what + ": begins again");
      if (what !== "your own odds") assert.deepEqual(numbers(a), afresh(a), what + ": its own numbers"); else assert.ok(numbers(a));
    }
  });
}

// MUTANTS: every frame takes a piece ["a quick page"]; none does ["a slow page"]; one long frame makes a page a slow one ["one long frame"]; after the roll
//   no frame beside a timer the browser holds back ["held back"]; a slow page asks for no timer ["its timers"]
test("before the roll a slow page's frames take a piece each, a quick page's none; after it a late frame does, where no timer gets through", t => {
  const run = (frame, rolled) => {   // `frame(i)`: how long the page's i-th frame is
    let timers = 0;
    let now = 0, turns = 0, next = null, id = 0; const real = [globalThis.setTimeout, globalThis.clearTimeout], clock = t.mock.method(performance, "now", () => now += .5), at = [];
    Object.assign(globalThis, { setTimeout: () => (timers++, ++id), clearTimeout() {}, requestAnimationFrame: fn => { next = fn; return ++id; }, cancelAnimationFrame() { next = null; } });   // timers held back, frames served
    try {
      const a = page(); a._odds = Odds.ngHandOdds(a, K, ways.text, GRAPH, () => {}); a._drawAhead();
      if (rolled) { a._takeAhead(); a.introDone = true; a.currentPos = seat(a); a._odds.changed(); }
      for (let i = 0; i < 60 && next; i++) { const fn = next; next = null; now += frame(i); const from = now; fn(); if (now - from > 5) { turns++; at.push(now - from); } }
      return { turns, timers, longest: Math.max(0, ...at), ready: a._odds.ready(0) };
    } finally { [globalThis.setTimeout, globalThis.clearTimeout] = real; delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame; clock.mock.restore(); }
  };
  const quick = run(() => 45), slow = run(() => 150), once = run(i => i === 3 ? 150 : 45), after = run(() => 60, true);
  assert.deepEqual([quick.turns, quick.timers], [0, 0], "a quick page"); assert.ok(slow.turns > 1, "a slow page works ahead"); assert.deepEqual([once.turns, once.timers], [1, 0], "one long frame takes its one piece");
  assert.ok(slow.timers > 3, `a slow page has its timers too: ${slow.timers}`); assert.ok(slow.turns > 5 && slow.longest <= 34, `a slow page: ${slow.turns} pieces, the longest ${slow.longest} ms`);
  assert.ok(after.turns > 5 && after.ready, `held back: ${after.turns} pieces`);
});

test("a belt test as the page's first roll: its own budget and mark, summed for it, also where its budget is the length drawn ahead", () => {
  const a = ahead(), pair = [a.maxMoves, a.aiSkill]; a._beltTest = { beltId: "blue", maxMoves: 14, pointsWin: .6, names: [] }; a._beltStarting = true; a.rollFromPosition(seat(a), false, "top"); a._beltStarting = false;
  assert.deepEqual([a.maxMoves, a._drawnMoves, a.aiSkill], [14, ...pair]); assert.equal(numbers(a), null, "not the early numbers"); a._odds.finish(0); assert.deepEqual(numbers(a), afresh(a));
  const b = ahead(); b._beltTest = { beltId: "blue", maxMoves: b.maxMoves, pointsWin: .6, names: [] }; b._beltStarting = true; b.rollFromPosition(seat(b), false, "top"); b._beltStarting = false;
  assert.equal(numbers(b), null, "a belt test of the same length: not the early numbers");
});

test("an opponent set to Off draws nothing ahead; turned on before the first roll, that roll draws its own", () => {
  const settings = { difficulty: "off" }, a = page({ settings }); a._drawAhead(); assert.deepEqual([drawn, a.maxMoves], [[], undefined]);
  settings.difficulty = "normal"; a.startRoll({ pick: null, cancelled: false }); assert.deepEqual(drawn.filter(t => /max-moves|ai-skill/.test(t)), ["max-moves", "ai-skill"]); assert.ok(a.aiSkill > 0);
});

// (recent answers are in the page's memory only, so a page begins without any: such an answer is given in the second before the first roll)
test("a card answered before the first roll: the sum leans on the place then, and the hand has the numbers of a page that never drew ahead", () => {
  for (const early of [true, false]) {   // answered before the sum began, or after it
    const a = ahead(early ? { app: { _sharp: { "Mount|Top": .1 } } } : {}); if (!early) a._sharp = { "Mount|Top": .1 };
    a.startRoll({ pick: null, cancelled: false }); const h = numbers(a);
    if (h) assert.deepEqual(h, afresh(a), "an answer before the roll"); else { a._odds.finish(0); assert.deepEqual(numbers(a), afresh(a), "an answer before the roll"); }
    assert.ok(numbers(a).length > 5, "the hand has its numbers");
  }
});
