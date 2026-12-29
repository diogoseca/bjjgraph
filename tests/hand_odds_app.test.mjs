// THE HAND'S NUMBERS AS THE APP ASKS FOR THEM (neural/src/hand-odds.src.js, `ngHandOdds`): what a card says, the order the hand is
// laid down in, and when the sum behind them is still true. The sum itself is judged by the solver in tests/hand_odds.test.mjs; what
// the player sees is e2e/journeys/hand-sorted.spec.ts.
//
// MUTANTS (each one turns the test in brackets red): `ranked` that leaves the dealt order [what a card says] · the table's places not looked at [cards that print the same] · the graph's hash not
// looked at [another graph file] · `fits` that ignores the record [an answer] · `fits` that
// restarts at every arrival [arrivals] · `covers` that always says yes [another place] · decks counted for somebody who knows
// nothing [decks] · `holds` that leaves the question open [a deck lands just before] · a throw let through [broken].
// The badge on the first dealt of equals, the suggested card lifted to the front of them [of cards with exactly the same figures].
// NOT KILLED HERE: `bin` that takes 99.6% for 100% (no hand of these tests holds both); the solver's order in tests/hand_odds.test.mjs has it.
import test from "node:test";
import assert from "node:assert/strict";
import { appFor, dealt, draws, K, Odds, seatsOf, sit, standAt, step, ways } from "./_hand_odds_harness.mjs";

const a = appFor("nogi"), GRAPH = "the build's graph";
a._gameValueGraph = { status: "verified", hash: GRAPH }; a._gameValueRollRevision = 1; a._gameValueChanged = () => {}; a.flowCounts = () => ({});
const place = (id, role) => ({ idx: a.nodes.findIndex(n => n.ty === "positions" && n.role === role && n.posId === id), role });
const fresh = (seat, more = {}) => { standAt(a, draws(1), false, seat); Object.assign(a, { _optList: null, flashcards: { decks: {} } }, more); };
const settled = odds => new Promise((done, fail) => { const t0 = Date.now(), look = () => !odds.busy() ? done() : Date.now() - t0 > 20000 ? fail(new Error("still busy")) : setTimeout(look, 2); look(); });
const make = (done = () => {}) => Odds.ngHandOdds(a, K, ways.text, GRAPH, done);

test("what a card says, and the order the hand is laid down in", () => {
  const seat = place("closed-guard", "bottom"); fresh(seat);
  const odds = make(); assert.equal(odds.ready(0), false, "nothing is worked out yet");
  assert.equal(odds.finish(0), true); assert.equal(odds.busy(), false);
  const { own, threats } = dealt(a), h = odds.hand(own, threats), shown = o => h.cards.get(o);
  assert.ok(own.length > 8 && threats.length > 5, `${own.length} cards and ${threats.length} threats`);
  assert.deepEqual([...h.order].sort((x, y) => own.indexOf(x) - own.indexOf(y)), own, "the same cards"); assert.notDeepEqual(h.order, own, "in another order than dealt");
  const wins = h.order.map(o => Math.round(shown(o).win * 100)), risks = h.danger.map(o => Math.round(shown(o).win * 100));
  assert.deepEqual(wins, [...wins].sort((x, y) => y - x)); assert.deepEqual(risks, [...risks].sort((x, y) => x - y));
  h.order.forEach((o, i) => { if (i && wins[i] === wins[i - 1]) assert.ok(own.indexOf(o) > own.indexOf(h.order[i - 1]), "equal cards keep their dealt order"); });
  const best = own.filter(o => shown(o).suggested); assert.equal(best.length, 1); assert.equal(shown(best[0]), h.best); assert.equal(h.best.win, Math.max(...own.map(o => shown(o).win)));
  const move = own.find(o => o.node.ty === "transitions"), entry = own.find(o => o.node.ty === "submissions");
  assert.match(shown(move).tooltip, /^Win chance \d+%\nThe move lands \(\d+%\): then you win \d+%\.\nThe move misses \(\d+%\): then you win \d+%\.\n\d+% × \d+% \+ \d+% × \d+% ≈ \d+% win chance\.\nYou get submitted \d+% · nobody taps \d+%\.$/);
  assert.match(shown(entry).tooltip, /^Win chance \d+%\nYou step into the submission: certain, no roll\.\nThen the finish works \d+% when you go for it\.\nFrom there, your win chance with your best play is \d+%\.\nYou get submitted \d+% · nobody taps \d+%\.$/);
  assert.match(shown(threats[0]).tooltip, /^If they try this, you win \d+% \(you get submitted \d+%, nobody taps \d+%\), with your best play from there\.$/);
  assert.ok(shown(entry).works > 0 && shown(move).works == null);
});

test("the ends of the scale are honest, on the card and in the order", () => {
  assert.deepEqual([0, .004, .005, .5, .994, .996, 1, null, NaN].map(p => a.choicePercent(p)), ["0%", "<1%", "1%", "50%", "99%", ">99%", "100%", "—", "—"]);
});

test("a move you have played before takes the badge from one with exactly its figures", () => {
  const seat = place("standing-position", "top"); fresh(seat); const odds = make(); odds.finish(0);
  const { own, threats } = dealt(a), first = own.indexOf(own.find(o => odds.hand(own, threats).cards.get(o).suggested));
  const twin = { ...own[first], node: { ...own[first].node, o: 987654 } }, hand = [...own, twin], badge = () => { const h = odds.hand(hand, threats); return hand.findIndex(o => h.cards.get(o).suggested); };
  assert.equal(badge(), first); a.flowCounts = () => ({ here: { 987654: [1, 1] } }); assert.equal(badge(), hand.length - 1); a.flowCounts = () => ({});
});

test("of cards with exactly the same figures the first by name is Suggested, and the cards stay as dealt", () => {
  let asked = 0, notDealtFirst = 0, odds;
  for (const seat of seatsOf(a)) {
    fresh(seat); a.moveCount = a.maxMoves - 1; const { own, threats } = dealt(a); if (own.length < 3) continue;
    odds ||= make(); odds.finish(0); const h = odds.hand(own, threats), of = o => h.cards.get(o), best = own.find(o => of(o).suggested);
    const equal = own.filter(o => of(o).win === of(best).win && of(o).tooltip.split("\n").at(-1) === of(best).tooltip.split("\n").at(-1)); if (equal.length < 2 || new Set(equal.map(o => o.node.id)).size < equal.length) continue;
    assert.equal(best.node.id, equal.map(o => o.node.id).sort()[0], a.nodes[a.currentPos].id);
    const back = odds.hand([...own].reverse(), threats); assert.equal([...back.cards].find(([, c]) => c.suggested)[0], best, "however the hand was dealt");
    assert.deepEqual(h.order, own.map((o, i) => [o, i]).sort((x, y) => parseFloat(of(y[0]).value.replace(/[<>]/, "")) - parseFloat(of(x[0]).value.replace(/[<>]/, "")) || x[1] - y[1]).map(x => x[0]), "laid by the numbers, equals as dealt");
    asked++; notDealtFirst += own.indexOf(best) > own.indexOf(equal.find(o => o !== best)); if (asked > 11 && notDealtFirst > 3) break;
  }
  assert.ok(asked > 5 && notDealtFirst > 1, `${asked} hands with equals, in ${notDealtFirst} the first by name was not the first dealt`);
});

test("cards that print the same keep the places they have on the table", () => {
  fresh(place("mount", "top")); const odds = make(); odds.finish(0);
  const { own, threats } = dealt(a), h = odds.hand(own, threats), bin = o => h.cards.get(o).value, i = h.order.findIndex((o, k) => k && bin(o) === bin(h.order[k - 1]));
  assert.ok(i > 0, "premise: two cards of this hand print the same"); assert.deepEqual(odds.hand(own, threats, null).order, h.order, "a hand not laid down yet");
  const lies = [...h.order]; [lies[i - 1], lies[i]] = [lies[i], lies[i - 1]];
  assert.deepEqual(odds.hand(own, threats, lies).order, lies, "nothing to sort"); assert.deepEqual(odds.hand(own, threats, [...lies].reverse()).order.map(bin), h.order.map(bin), "the figures still decide");
  assert.deepEqual(odds.hand(own, threats, lies.slice(1)).order, h.order, "another hand's table is not asked");
});

test("another graph file: no numbers, and nothing to wait for", () => {
  fresh(place("mount", "top")); const odds = make(), { own, threats } = dealt(a), was = a._gameValueGraph;
  for (const [graph, ready, lost] of [[{ status: "pending", hash: null }, false, ""], [{ status: "verified", hash: "another" }, true, "graph"], [{ status: "unavailable", hash: null }, true, "graph"]]) {
    a._gameValueGraph = graph; odds.finish(0);
    assert.deepEqual([odds.ready(0), odds.lost(), odds.hand(own, threats)], [ready, lost, null], graph.status);
  }
  a._gameValueGraph = was; assert.equal(odds.finish(0), true); assert.ok(odds.hand(own, threats));
});

test("an answer starts a new sum in short breaths, and the hand reads the new one", async () => {
  let rests = 0; const seat = place("mount", "top"); fresh(seat); const odds = make(() => rests++); odds.finish(0);
  const { own, threats } = dealt(a), before = odds.hand(own, threats);
  a.prep = { [a._posKey]: 5 }; assert.equal(odds.hand(own, threats), null, "never a number of another record");
  odds.changed(); assert.equal(odds.busy(), true); assert.equal(rests, 0); await settled(odds);
  assert.equal(rests, 1, "said once, at rest"); const after = odds.hand(own, threats);
  assert.ok(own.some(o => after.cards.get(o).win > before.cards.get(o).win + .001));
  odds.changed(); await settled(odds); assert.deepEqual(odds.hand(own, threats), after, "and a change that changes nothing keeps it");
});

test("arrivals are not changes: the sum goes on with the roll, and a place it does not reach gets its own", () => {
  const seat = place("closed-guard", "bottom"); fresh(seat, { maxMoves: 12 }); a._sharp = { [a._posKey]: .1 };
  // (`step` takes any move of the hand, the opponent's too. The opponent of the app takes one of its three best, so the sum holds no other:
  // 3 of the 36 moves here lead to such a place. The draw is one whose moves the roll can hold.)
  const odds = make(), rnd = draws(5); odds.finish(0); let arrived = 0;
  for (let on; arrived < 3 && (on = step(a, rnd)) !== null;) if (on) {
    assert.equal(odds.ready(1), true, `arrival ${arrived + 1}, before it is counted`); a.decaySharp(); arrived++;
    assert.equal(odds.ready(0), true, `arrival ${arrived}, after`); assert.equal(odds.busy(), false);
  }
  assert.ok(arrived >= 2, `${arrived} arrivals`);
  fresh(seat, { maxMoves: 12 }); a._sharp = { [a._posKey]: .1 }; odds.finish(0); a.moveCount = 1;
  const far = seatsOf(a).filter(s => { sit(a, s, draws(1)); return !odds.ready(0); });
  assert.ok(far.length > 20, `${far.length} places the roll does not reach in one move`);
  sit(a, far[0], draws(1)); odds.want(0); assert.equal(odds.busy(), true); assert.equal(odds.finish(0), true);
  const { own, threats } = dealt(a); assert.ok(odds.hand(own, threats));
});

test("decks that come in change nothing for somebody who has not practised", () => {
  const decks = Object.fromEntries(a.nodes.filter(n => n.ty === "submissions").map(n => [n.t + "|Defender", {}]));
  fresh(place("mount", "top"), { flashcards: { decks } }); const odds = make(); odds.finish(0);
  for (const k in decks) a._ready[k] = true; assert.equal(odds.ready(0), true);
  a.prep = { [a._posKey]: 2 }; odds.finish(0); assert.equal(odds.ready(0), true); a._ready = {}; assert.equal(odds.ready(0), false, "who has practised may be caught without the finish's own deck");
});

test("a deck lands just before the deal: the hand that is read is current, and is not called out of date", () => {
  fresh(place("mount", "top")); const odds = make(); odds.finish(0); assert.equal(odds.busy(), false);
  odds.changed(); assert.equal(odds.busy(), true, "a change asks a question");
  const { own, threats } = dealt(a); assert.ok(odds.hand(own, threats)); assert.equal(odds.busy(), false, "the read has answered it");
  a.prep = { [a._posKey]: 12 }; odds.changed(); assert.equal(odds.hand(own, threats), null); assert.equal(odds.busy(), true, "a change that counts stays one");
  a.prep = {};
});

// THE SHARE OF THE TIME (v1.429.0). Between two pieces the page draws, and on a slow machine that takes longer than a piece: 14 ms of work and
// 50 ms of drawing left the sum of a new roll unfinished at the landing's bound, on every roll. A clock of the test's own: each look at it
// costs half a millisecond (0.4 s for the whole sum, as on a phone four times slower), each turn of the page `page` ms. MUTANTS: a piece that never grows; a hand dealt again worked out at the pace beside a roll; one that grows without an end; the hidden tab's rule dropped.
test("a slow page: a waiting landing has its sum in time, no piece is long; beside a roll the pieces stay short; a hidden tab works in one go", (t) => {
  const run = (page, more, doc) => {
    let now = 0, longest = 0, turns = 0, next = null; const real = globalThis.setTimeout, had = Object.getOwnPropertyDescriptor(globalThis, "document");
    const clock = t.mock.method(performance, "now", () => now += .5); globalThis.setTimeout = (fn) => { next = fn; return 1; };
    if (doc) Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
    try {
      fresh(place("mount", "top"), { maxMoves: 12, _waitingSubmission: null, _handNumbers: () => null, ...more }); const odds = make(); odds.want(0);
      while (next) { const fn = next; next = null; now += page; const from = now; fn(); longest = Math.max(longest, now - from); turns++; }
      assert.equal(odds.ready(0), true);
    } finally { globalThis.setTimeout = real; clock.mock.restore(); if (had) Object.defineProperty(globalThis, "document", had); else if (doc) delete globalThis.document; delete a._handNumbers; a._waitingSubmission = a._againGo = null; }
    return { took: now, longest, turns };
  };
  const slow = run(50, { _waitingSubmission: {} }), quick = run(4, { _waitingSubmission: {} }), beside = run(50, { _handNumbers: () => ({}) }), hidden = run(1000, {}, { hidden: true });
  // the ruleset changed under a hand: the new one waits for its sum as a landing does, and the old one still has its numbers
  const again = run(50, { _handNumbers: () => ({}), _againGo: () => {} });
  assert.ok(slow.took < 1500, `a landing on a page that draws for 50 ms: ${slow.took} ms, its bound is 1500`); assert.ok(slow.longest > 20 && slow.longest <= 34, `its longest piece ${slow.longest} ms`);
  assert.ok(quick.longest <= 18, `on a quick page ${quick.longest} ms`); assert.ok(beside.longest <= 18 && beside.turns > slow.turns, `beside a roll ${beside.longest} ms`);
  assert.ok(again.took < 1500 && again.longest <= 34, `a hand dealt again: ${again.took} ms, its bound is 1500`);
  assert.equal(hidden.turns, 1, "in a tab nobody looks at");
});

test("a place looked at before any roll has begun: nothing is coming, so nothing is waited for", () => {
  fresh(place("mount", "top"), { maxMoves: undefined }); const odds = make(); odds.want(0);
  assert.deepEqual([odds.ready(0), odds.ready(1), odds.busy(), odds.hand(dealt(a).own, [])], [true, true, false, null]); a.maxMoves = 12;
});

test("a study and a bare map have no sum; a broken one says so and lets the game go on", () => {
  fresh(place("mount", "top"), { _studyRoll: true }); let odds = make(); odds.finish(0); assert.equal(odds.busy(), false);
  Object.assign(a, { _studyRoll: false, currentPos: null, playerRole: null }); odds.finish(0); assert.equal(odds.lost(), "");
  const beats = [], warn = console.warn; fresh(place("mount", "top")); a.fx = (beat, x) => beats.push([beat, x.reason]); console.warn = () => {};
  odds = Odds.ngHandOdds(a, K, ways.text + " t", GRAPH, () => {}); odds.finish(0); console.warn = warn; delete a.fx; a.fx = () => {};
  assert.deepEqual([odds.lost(), odds.ready(0), odds.busy(), odds.hand(dealt(a).own, [])], ["broken", true, false, null]);
  assert.deepEqual(beats, [["hand_odds_broken", "hand-odds: another graph"]]);
});
