// THE HAND'S WIN CHANCES, WORKED OUT BEFORE THE HAND IS DEALT (neural/src/hand-odds.src.js), JUDGED BY THE SOLVER.
//
// The cards are printed and sorted from the short sum; the solver (mdp-*.src.js) stays the judge. Both read the same app, on the
// same files, and for every card they must print the same: win chance, how often it lands, the win chance if it lands and if it
// misses, the finish's own odds of an entry, the opponent's cards, and the order of both rows. The losing chance too, and the card
// called Suggested.
//
// THIS FILE takes a sample on every change: a first hand and later moments of a roll, in both rulesets. HAND_ODDS_HANDS=all
// deals every place at each of those moments (weekly; about three minutes). A hand that differs is named with its place and seed.
//
// WHERE THE SOLVER GIVES A RANGE. A chance of exactly 0 carries the solver's margin of a rounding (at most 2e-15), which it prints as
// "0–1%", and a hand with such a win chance it does not rank. There, and only there, the sum's number must lie inside the margin; the
// sum prints "0%" and the hand is sorted. RANGES says how many such figures the hands of this file hold, exactly: one more is a new
// case to look at, one fewer means the comparison has lost a hand.
//
// ONE PLACE BY NAME. In no-gi the ruleset leaves out the finish Inside Heel Hook from Inside Sankaku, and still one move leads
// into it. The solver counts that place as nobody's win while the game deals its escapes. The sum follows the solver (the line
// with `rsAllows` in `escapes`), so that the number on the card is the one shown until now. When the move is mended, "the one
// move into a finish the ruleset leaves out" goes red: then that line of the sum and that test both go.
//
// MUTANTS (each one turns the test in brackets red): the clock not looked at after a landing [sample] · the opponent's three
// best moves cut to two [sample] · the question's penalty dropped [sample] · a recent answer that never fades [sample] · a
// belt test's draw counted as nobody's [sample] · a play switched for an equally good one on the last move [circles] · one
// letter of the ways text [ways].
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { appFor, boardFor, Choice, data, dealt, draws, finish, finishSeats, finishesOf, honest, judgeAll, K, Odds, seatsOf, sit, solved, solverTables, standAt, step, tally, ways } from "./_hand_odds_harness.mjs";

const belts = JSON.parse(readFileSync(resolve(data, "curriculum.json"), "utf8")).belts;
const FRAMES = ["nogi", "gi"], apps = Object.fromEntries(FRAMES.map(f => [f, appFor(f)])), boards = Object.fromEntries(FRAMES.map(f => [f, boardFor(apps[f])]));
const ALL = process.env.HAND_ODDS_HANDS === "all";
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

// The moments: seed 0 is a first hand of somebody who knows nothing. The others are chosen for what they hold (see the floors).
// Player 3 has practised nothing in no-gi, 11 has; in gi both have.
const MOMENTS = { nogi: [0, 3, 11], gi: [0, 3, 9] };
// Hands by name, asked in the sample too: each holds a chance of exactly 0 (RANGES). The gi player of seed 1 is asked for these two alone.
const NAMED = { nogi: { 3: ["Positions/Kimura-Trap/Bottom bottom"] }, gi: { 1: ["Positions/Collar-Sleeve-Guard/Bottom bottom", "Positions/Mount/Mounted-Triangle top"] } };
const RANGES = ALL ? { nogi: { win: 0, loss: 22, threat: 0, hands: 0 }, gi: { win: 2, loss: 2, threat: 0, hands: 2 } }
  : { nogi: { win: 0, loss: 1, threat: 0, hands: 0 }, gi: { win: 2, loss: 2, threat: 0, hands: 2 } };

for (const frame of FRAMES) test(`every number and every order is the solver's, ${frame}`, () => {
  const a = apps[frame], t = tally(), places = [seatsOf(a), finishSeats(a, true), finishSeats(a, false)];
  const seats = places.flat(), called = seats.map(x => a.nodes[x.idx].id + " " + x.role);
  for (const seed of new Set([...MOMENTS[frame], ...Object.keys(NAMED[frame]).map(Number)])) {
    const rnd = draws(seed * 7919 + (frame === "gi" ? 1 : 0)), some = (list, n) => ALL ? list : Array.from({ length: n }, () => list[rnd() * list.length | 0]);
    standAt(a, rnd, seed > 0, places[0][0], belts);
    const hands = !MOMENTS[frame].includes(seed) ? [] : [...some(places[0], 14), ...(seed ? [...some(places[1], 5), ...some(places[2], 3)] : [])], at = (seat, i) => ({ stand: () => sit(a, seat, draws(seed * 100003 + i)) });
    const named = (ALL && hands.length ? [] : NAMED[frame][seed] || []).map(name => called.indexOf(name)); assert.ok(!named.includes(-1), `the hands by name are there, seed ${seed}`);
    judgeAll(a, solver(frame), boards[frame], [...hands.map(at), ...named.map(i => at(seats[i], i))], t, `seed ${seed}`);
  }
  const say = JSON.stringify({ ...t, examples: t.examples.slice(0, 4) });
  assert.deepEqual(t.differ, { printed: 0, order: 0, threatOrder: 0, dealt: 0, lossPrinted: 0 }, say);
  assert.deepEqual(t.ranges, RANGES[frame], "figures for which the solver gives a range: your win chances, losing chances, the opponent's cards, and hands it does not rank for one");
  for (const [what, off] of Object.entries(t.worst)) assert.ok(off < 1e-9, `${what}: ${off}`);
  // what was compared, so that an empty comparison cannot pass
  for (const [what, least] of Object.entries({ hands: 40, cards: 200, threats: 150, entries: 20, caught: 8, finishing: 5, practised: 20, recent: 5, played: 1000 })) assert.ok(t[what] >= least, `${what}: ${t[what]} of ${least}`);
});

// The numbers above say which card wins most. This asks about hands where two or more share the best win chance: the solver chose the
// one that loses least, then the first by name. The hand must do the same, and lie as the app laid it: by the numbers, equals as dealt.
// (Only where a roll had 128 places left or fewer, its last moments, did the app lift that card to the front of its equals: `lifted`.) Two
// ways out of a finish into one place are told apart by nothing but a checksum there; those are counted (`sameWay`), not compared.
test("where cards tie, the card called Suggested is the solver's own choice, and the hand is laid as the app laid it", () => {
  const asked = { loss: 0, equal: 0 }, other = []; let sameWay = 0, lifted = 0;
  for (const frame of FRAMES) {
    const a = apps[frame], seats = [seatsOf(a), finishSeats(a, true), finishSeats(a, false)].flat(), near = (x, y) => Math.abs(x - y) < 1e-12, most = ALL ? 60 : 6;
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
  assert.deepEqual(other, []); assert.ok(asked.loss + asked.equal >= (ALL ? 100 : 12) && asked.equal >= 8, `${JSON.stringify(asked)} hands were asked, ${sameWay} of them two ways into one place, ${lifted} lifted`);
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
  for (const frame of FRAMES) for (const seed of [5, 6, 8]) {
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

test("the one move into a finish the ruleset leaves out", () => {
  const into = [];
  for (const frame of FRAMES) { const a = apps[frame];
    for (const n of a.nodes) if (n.ty === "transitions" && n.role === "attacker" && a.rsAllows(n)) for (const o of n.cal?.outcomes || []) {
      const to = a.resolveOutcomeTo(o.to), f = to.idx >= 0 && a.submissionNode(a.nodes[to.idx]);
      if (f && !a.rsAllows(f)) into.push(`${frame}: ${n.id} > ${f.id}`);
    } }
  assert.deepEqual([...new Set(into)], ["nogi: Transitions/Inside-Sankaku-Heel-Hook > Submissions/Inside-Heel-Hook/from-Inside-Sankaku"],
    "mended? Then take the `rsAllows` line out of `escapes` in hand-odds.src.js, and this test with it");
});
