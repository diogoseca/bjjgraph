// THE HAND'S WIN CHANCES, WORKED OUT BEFORE THE HAND IS DEALT (neural/src/hand-odds.src.js), JUDGED BY THE SOLVER.
//
// The cards are printed and sorted from the short sum; the solver (mdp-*.src.js) stays the judge. Both read the same app, on the
// same files, and for every card they must print the same: win chance, how often it lands, the win chance if it lands and if it
// misses, the finish's own odds of an entry, the opponent's cards, and the order of both rows. The losing chance too, and the card
// called Suggested.
//
// THIS FILE asks for a few hands that hold every rule (HANDS), one after the other, in both rulesets: under 800 MB. Every place of 34
// players in one comparison is tests/hand_odds_all.mjs, a script run by hand (up to 3 GB). A hand that differs is named.
//
// WHERE THE SOLVER GIVES A RANGE. A chance of exactly 0 carries the solver's margin of a rounding (at most 1e-14), which it prints as
// "0–1%", and a hand with such a win chance it does not rank. That is common on the LAST MOVE, where a card that cannot win any more
// stands at 0, and rare before it. For such a figure, and for no other, the sum's number must lie inside the margin; the sum prints "0%" and
// the hand is sorted. RANGES names the hands of this file that hold such figures and how many: one more is a new case to look at, one fewer
// means the comparison has lost a hand.
//
// ONE PLACE BY NAME. In no-gi the ruleset leaves out the finish Inside Heel Hook from Inside Sankaku, and still one move leads
// into it. The solver counts that place as nobody's win while the game deals its escapes. The sum follows the solver (the line
// with `rsAllows` in `escapes`), so that the number on the card is the one shown until now. When the move is mended, "the one
// move into a finish the ruleset leaves out" goes red: then that line of the sum and that test both go.
//
// MUTANTS (each one turns the test in brackets red; [hands] is the comparison in no-gi, by the hand made for the rule): the clock not
// looked at after a landing [hands] · the opponent's three best moves cut to two [hands] · the question's penalty dropped [hands] · a
// combo dropped [hands] · a recent answer that never fades [hands] · one on the finish an entry leads to read a move too early, or not
// at all [hands] · the deck you hold when caught left out [hands] · a rate the player has set, or the films, dropped [hands] · a belt
// test's draw counted as nobody's [hands] · a play switched for an equally good one on the last move [circles] · one
// letter of the ways text [ways].
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { appFor, boardFor, Choice, data, dealt, draws, finish, finishSeats, honest, judge, K, Odds, recent, seatsOf, sit, solved, solverTables, standAt, step, tally, ways } from "./_hand_odds_harness.mjs";

const belts = JSON.parse(readFileSync(resolve(data, "curriculum.json"), "utf8")).belts;
const FRAMES = ["nogi", "gi"], apps = Object.fromEntries(FRAMES.map(f => [f, appFor(f)])), boards = Object.fromEntries(FRAMES.map(f => [f, boardFor(apps[f])]));
let tables; const solver = frame => (tables ||= solverTables())[frame];

test("the ways out of every finish are the ones the game deals", () => {
  let found = 0;
  for (const frame of FRAMES) {
    const a = apps[frame], short = Odds.ngOddsWays(ways.text, a.nodes);
    for (const n of a.nodes) if (n.ty === "submissions" && n.role === "attacker") {
      const plain = list => list.map(o => [o.idx, o.res, o.destinationRole]);
      const mine = plain(a.submissionDefenses({ ty: "submissions", idx: n.idx, pi: n.pi, cal: { defenses: short.get(n.idx) } })), real = plain(a.submissionDefenses(n));
      assert.deepEqual(mine, real, `${frame}: ${n.id}`);
      found += real.length;
    }
  }
  assert.ok(ways.finishes > 280 && found > 2000, `${ways.finishes} finishes, ${found} ways compared`);
  assert.throws(() => Odds.ngOddsWays(ways.text + " t", apps.gi.nodes), /another graph/, "a text of another graph is refused");
});

// THE HANDS, each for a rule: [what it holds, moves left (0: the whole roll), its place, what the player and the roll are like]. The solver's
// work doubles with every move left, so only the first hand has them all. A `player` is a drawn one (`standAt`): 0 knows nothing.
const seatAt = (id, role) => a => ({ idx: a.nodes.findIndex(n => n.id === id), role }), finishAt = (caught, n) => a => finishSeats(a, caught)[n];
const learned = a => { let n = 1; do standAt(a, draws(n++ * 7919), true, seatsOf(a)[0], belts); while (!recent(a) || !(Object.keys(a.prep).length > 40) || a._beltTest || a.userMods.length); a._qMod = 0; a._combo = 0; };
const entries = (a, s) => a.optionsFor(s.idx, s.role).filter(o => o.node.ty === "submissions");
const HANDS = [
  ["a first hand", 0, a => seatsOf(a)[11], () => {}],
  ["practice and recent answers, which fade", 3, a => seatsOf(a)[7], learned],
  ["a recent answer on the finish an entry leads to", 3, a => seatsOf(a).slice(30).find(s => entries(a, s).length), (a, seat) => { learned(a); for (const o of entries(a, seat)) { const key = a.deckKeyFor(o.node).key; a._sharp[key] = .1; a._ready[key] = true; } }],
  ["caught in a finish", 3, finishAt(true, 20), learned], ["caught in another", 2, finishAt(true, 90), () => {}],
  ["finishing", 3, finishAt(false, 33), learned], ["finishing another", 2, finishAt(false, 120), () => {}],
  ["the last move", 1, a => seatsOf(a)[50], learned],
];
// these rules know no ruleset: once is enough
const ONCE = [
  ["a question answered wrong, and a combo", 3, a => seatsOf(a)[18], a => { a._qMod = -.08; a._combo = 3; }],
  ["a rate the player has set, and films looked at", 3, a => seatsOf(a)[25], a => { for (const n of a.nodes.filter(n => n.ty === "transitions").slice(0, 400)) a._filmLook[n.t] = true; a.userMods = [{ on: true, name: a.optionsFor(a.currentPos, a.playerRole).find(o => o.node.ty === "transitions").node.t, pct: 85 }]; }],
  ["a belt test, where a draw counts", 3, a => seatsOf(a)[40], a => { const b = belts[2]; a._beltTest = { beltId: b.id, names: b.pool[a._giMode].slice(), maxMoves: b.test.maxMoves, pointsWin: b.test.pointsWinDominance }; a.maxMoves = b.test.maxMoves; }],
];
const handsOf = frame => frame === "nogi" ? [...HANDS, ...ONCE] : HANDS;
// A chance of exactly 0, by name: the moments are those of the players of the big comparison that hold them (seeds 3 and 1)
const ZEROS = { nogi: [[3, "Positions/Kimura-Trap/Bottom", "bottom"]], gi: [[1, "Positions/Collar-Sleeve-Guard/Bottom", "bottom"], [1, "Positions/Mount/Mounted-Triangle", "top"]] };
const zeros = (win, loss) => ({ win, loss, threat: 0 });
const RANGES = {
  nogi: { "the last move": zeros(2, 2), "a chance of 0: Positions/Kimura-Trap/Bottom": zeros(0, 1) },
  gi: { "the last move": zeros(1, 1), "a chance of 0: Positions/Collar-Sleeve-Guard/Bottom": zeros(1, 1), "a chance of 0: Positions/Mount/Mounted-Triangle": zeros(1, 1) },
};

for (const frame of FRAMES) test(`every number and every order is the solver's, ${frame}`, () => {
  const a = apps[frame], t = tally(), seats = [seatsOf(a), finishSeats(a, true), finishSeats(a, false)].flat();
  for (const [what, left, place, like] of handsOf(frame)) {
    const seat = place(a); standAt(a, draws(1), false, seat, belts); like(a, seat); if (left) a.moveCount = a.maxMoves - left;
    sit(a, seat, draws(9)); judge(a, solver(frame), boards[frame], t, what);
  }
  for (const [seed, id, role] of ZEROS[frame]) {
    const seat = seatAt(id, role)(a), i = seats.findIndex(x => x.idx === seat.idx && x.role === role); assert.ok(i >= 0, id);
    standAt(a, draws(seed * 7919 + (frame === "gi" ? 1 : 0)), true, seats[0], belts); sit(a, seats[i], draws(seed * 100003 + i)); judge(a, solver(frame), boards[frame], t, `a chance of 0: ${id}`);
  }
  const say = JSON.stringify({ ...t, examples: t.examples.slice(0, 4) });
  assert.deepEqual(t.differ, { printed: 0, order: 0, threatOrder: 0, dealt: 0, lossPrinted: 0, margin: 0 }, say);
  assert.deepEqual(t.zeros, RANGES[frame], "hands with a figure for which the solver gives a range: how many win chances, losing chances and cards of the opponent");
  for (const [what, off] of Object.entries(t.worst)) assert.ok(off < 1e-9, `${what}: ${off}`);
  // what was compared, so that an empty comparison cannot pass
  for (const [what, least] of Object.entries({ hands: handsOf(frame).length + ZEROS[frame].length, cards: 30, threats: 20, entries: 5, caught: 2, finishing: 2, practised: 5, recent: 5, belts: frame === "nogi" ? 1 : 0, lastMove: 1 })) assert.ok(t[what] >= least, `${what}: ${t[what]} of ${least}`);
});

// The numbers above say which card wins most. This asks about hands where two or more share the best win chance: the solver chose the
// one that loses least, then the first by name. The hand must do the same, and lie as the app laid it: by the numbers, equals as dealt.
// (Only where a roll had 128 places left or fewer, its last moments, did the app lift that card to the front of its equals: `lifted`.) Two
// ways out of a finish into one place are told apart by nothing but a checksum there; those are counted (`sameWay`), not compared.
test("where cards tie, the card called Suggested is the solver's own choice, and the hand is laid as the app laid it", () => {
  const asked = { loss: 0, equal: 0 }, other = []; let sameWay = 0, lifted = 0;
  for (const frame of FRAMES) {
    const a = apps[frame], seats = [seatsOf(a), finishSeats(a, true), finishSeats(a, false)].flat(), near = (x, y) => Math.abs(x - y) < 1e-12, most = 5;
    standAt(a, draws(3 * 7919 + (frame === "gi" ? 1 : 0)), true, seats[0], belts); a.moveCount = a.maxMoves - 1; a._sharp = {};
    // as the app asks (`ngHandOdds`), for somebody who has played none of the moves (that one breaks ties, tests/hand_odds_app.test.mjs)
    const lent = { _gameValueGraph: { status: "verified", hash: "g" }, flowCounts: () => ({}), flashcards: a.flashcards || { decks: {} } }, had = Object.fromEntries(Object.keys(lent).filter(k => Object.hasOwn(a, k)).map(k => [k, a[k]]));
    Object.assign(a, lent); const read = finish(boards[frame].roll()), odds = Odds.ngHandOdds(a, K, ways.text, "g", () => {}), rnd = draws(77); odds.finish(0);
    for (let n = 0, tries = 0; n < most && tries < 2000; tries++) {
      sit(a, seats[rnd() * seats.length | 0], draws(300003 + tries)); const { own, threats } = dealt(a); if (own.length < 2) continue;
      const of = read(own, threats).own, win = Math.max(...of.map(x => x.win)), top = of.filter(x => near(x.win, win)), loss = Math.min(...top.map(x => x.loss)); if (top.length < 2) continue;
      n++; asked[top.filter(x => near(x.loss, loss)).length > 1 ? "equal" : "loss"]++;
      odds.finish(0); // a place the sum does not reach gets its own, as in the app
      const theirs = solved(a, solver(frame), own, threats), h = odds.hand(own, threats), mine = own.findIndex(o => h.cards.get(o).suggested), it = theirs.suggested, where = `${frame} ${a.nodes[a.currentPos].id}`;
      const same = own[mine].node === own[it].node && own[mine].res === own[it].res; if (same && mine !== it) sameWay++;
      if (!same) other.push(`${where}: Suggested is ${own[mine].node.id}, the solver's ${own[it].node.id}`);
      const ids = own.map((_, i) => String(i)), shot = quality => ({ quality: { numericalStatus: quality }, root: { selectedActionId: ids[it] }, actions: theirs.own.map((x, i) => ({ actionId: ids[i], status: x.status, outcomes: x.outcomes })) });
      const laid = h.order.map(o => own.indexOf(o)).join(), was = Choice.ngChoiceValueOrder(ids, shot("certified"), true).join(); lifted += Choice.ngChoiceValueOrder(ids, shot(theirs.quality), true).join() !== was; if (laid !== was) other.push(`${where}: laid ${laid}, the app laid ${was}`);
    }
    for (const k in lent) if (k in had) a[k] = had[k]; else delete a[k];
  }
  console.log(`# where cards tie: ${JSON.stringify(asked)}, two ways into one place ${sameWay}, lifted by the app ${lifted}`);
  assert.deepEqual(other, []); assert.ok(asked.loss + asked.equal === 2 * 5 && asked.equal >= 6, `${JSON.stringify(asked)} hands were asked, ${sameWay} of them two ways into one place, ${lifted} lifted`);
});

test("the last move: every play taken collects what it promises, also in a belt test and in the middle of a roll", () => {
  let played = 0;
  for (const frame of FRAMES) for (const seed of [0, 1, 2, 3]) {
    const a = apps[frame]; standAt(a, draws(seed * 31 + 3), seed > 0, seatsOf(a)[3], belts);
    if (seed === 2) { const b = belts[2]; a._beltTest = { beltId: b.id, names: b.pool[frame].slice(), maxMoves: b.test.maxMoves, pointsWin: b.test.pointsWinDominance }; a.maxMoves = b.test.maxMoves; }
    const c = honest(boards[frame]); played += c.played;
    assert.ok(c.off < 1e-9, `${frame} ${seed}: ${JSON.stringify(c)}`);
  }
  assert.ok(played > 5000, `${played} places followed`);
});

test("one sum serves the roll: read some arrivals later it says what a new sum says there", () => {
  let cards = 0; const reached = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const [frame, seed] of [["nogi", 5], ["nogi", 8], ["gi", 6]]) {
    const a = apps[frame], rnd = draws(seed), seats = seatsOf(a); standAt(a, rnd, true, seats[7 * seed], belts);
    a._beltTest = null; a.moveCount = 0; a.maxMoves = 12;
    // with recent answers (they fade with every arrival, and the sum follows the roll from its place), and once without
    if (seed > 5) for (const n of a.nodes.filter(n => n.ty === "positions").slice(0, 60 * (seed - 5))) a._sharp[a.deckKeyFor(n).key] = .1; else a._sharp = {};
    a._gameValueChanged = () => {};
    const from = { idx: a.currentPos, role: a.playerRole }, read = finish(boards[frame].roll()), sharp = a._sharp;
    for (let walk = 0; walk < 2; walk++) {
      a._sharp = { ...sharp }; a.moveCount = 0; sit(a, from, rnd);
      for (let age = 0, on; age < 8 && (on = step(a, rnd)) !== null;) {
        if (on) { age++; a.decaySharp(); }
        a._qMod = rnd() < .3 ? -.04 : 0;
        const { own, threats } = dealt(a); if (!own.length) break;
        const now = finish(boards[frame].roll())(own, threats), then = read(own, threats, age);
        const numbers = r => [...r.own, ...r.threats].flatMap(x => [x.win, x.loss, x.lands ?? 0, x.winIfLands ?? 0, x.winIfMisses ?? 0, x.works ?? 0]);
        numbers(now).forEach((x, k) => assert.ok(Math.abs(x - numbers(then)[k]) < 1e-9, `${frame} ${seed}, ${age} arrivals on, ${a.nodes[a.currentPos].id}: ${x} and ${numbers(then)[k]}`));
        cards += own.length + threats.length; reached[age]++;
      }
    }
    delete a._gameValueChanged;
  }
  assert.ok(cards > 400 && reached[2] > 3 && reached[4] > 1, `${cards} cards read twice, hands by arrivals: ${reached}`);
});

test("the sum looks and never touches: no draw, no sound, nothing written to the game", () => {
  const a = apps.nogi; standAt(a, draws(11), true, seatsOf(a)[20], belts);
  const own = () => JSON.stringify(Object.keys(a).sort().filter(k => k !== "nodes" && k !== "links" && k !== "adj").map(k => { try { return [k, typeof a[k] === "function" ? "f" : JSON.stringify(a[k])]; } catch { return [k, "-"]; } }));
  const touched = [], was = { rng: a.rng, fx: a.fx, set: a.set }, { own: hand, threats } = dealt(a), before = own();
  for (const k of ["rng", "fx", "set"]) a[k] = (...x) => { touched.push([k, x[0]]); return 0; };
  const steps = boards.nogi.roll(); let slices = 0, r; do { r = steps.next(); slices++; } while (!r.done); r.value(hand, threats);
  for (const k in was) if (Object.hasOwn(was, k) && was[k] !== Object.getPrototypeOf(a)[k]) a[k] = was[k]; else delete a[k];
  assert.deepEqual(touched, []); assert.equal(own(), before);
  assert.ok(slices > 50, `the work comes in ${slices} pieces`);
});

// The solver counts such a finish as nobody's win and the game deals its escapes, so the two would differ there. Until v1.425 one move led into one.
test("no move leads into a finish the ruleset leaves out", () => {
  const into = []; let finishes = 0;
  for (const frame of FRAMES) { const a = apps[frame];
    for (const n of a.nodes) if (n.ty === "transitions" && n.role === "attacker" && a.rsAllows(n)) for (const o of n.cal?.outcomes || []) {
      const to = a.resolveOutcomeTo(o.to), f = to.idx >= 0 && a.submissionNode(a.nodes[to.idx]);
      if (f) finishes++;
      if (f && !a.rsAllows(f)) into.push(`${frame}: ${n.id} > ${f.id}`);
    } }
  assert.ok(finishes > 20, `${finishes} outcomes lead into a finish`);
  assert.deepEqual([...new Set(into)], [], "the outcome's own text decides where it leads (content/)");
});
