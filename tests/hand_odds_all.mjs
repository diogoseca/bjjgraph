// EVERY HAND, THE SHORT SUM AGAINST THE SOLVER. Run by hand, after a change to neural/src/hand-odds.src.js or to the rules it follows:
//
//   node tests/hand_odds_all.mjs [gi|nogi] [first|later] [player ...]      (nothing named: both rulesets, all 34 players)
//
// tests/hand_odds.test.mjs asks a few hands on every change. This asks every place: 6 players on their first hand, who know nothing, and
// 11 in the middle of a roll, with practice, recent answers and a belt test among them, in each ruleset. One run of the solver answers all
// the places of a player, which takes UP TO 3 GB and 10 to 60 seconds each on a quiet machine: not beside other heavy work.
//
// A line per player, then the total. Exit 1 when one printed number or one order differs, or, over all players, when the number of
// figures for which the solver gives only a range is another than the one below (hand_odds.test.mjs, "WHERE THE SOLVER GIVES A RANGE").
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { appFor, boardFor, data, draws, finishSeats, judgeAll, recent, seatsOf, sit, solverTables, standAt, tally } from "./_hand_odds_harness.mjs";

const PLAYERS = { first: [0, 1, 2, 3, 4, 5], later: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const RANGES = { nogi: { win: 0, loss: 49, threat: 0, hands: 0 }, gi: { win: 2, loss: 20, threat: 0, hands: 2 } };
const args = process.argv.slice(2), named = (list, all) => { const some = args.filter(x => list.includes(x)); return some.length ? some : all; };
const frames = named(["gi", "nogi"], ["nogi", "gi"]), modes = named(["first", "later"], ["first", "later"]), only = args.filter(x => /^\d+$/.test(x)).map(Number);
const belts = JSON.parse(readFileSync(resolve(data, "curriculum.json"), "utf8")).belts, tables = solverTables();
const add = (into, from) => { for (const k in from) into[k] = (into[k] || 0) + from[k]; return into; }, any = o => Object.values(o).some(Boolean);
let wrong = 0, hands = 0, cards = 0, threats = 0;

for (const frame of frames) {
  const a = appFor(frame), board = boardFor(a), places = seatsOf(a), finishes = [...finishSeats(a, true), ...finishSeats(a, false)], ranges = {};
  for (const mode of modes) for (const seed of PLAYERS[mode].filter(x => !only.length || only.includes(x))) {
    const seats = mode === "first" ? places : [...places, ...finishes], t = tally(), began = Date.now();
    standAt(a, draws(seed * 7919 + (frame === "gi" ? 1 : 0)), mode === "later", places[0], belts);
    let list = seats.map((seat, i) => ({ stand: () => sit(a, seat, draws(seed * 100003 + i)) }));
    // somebody with recent answers needs a sum of its own for every hand: 60 of them
    if (recent(a)) { const some = draws(seed + 77), all = list; list = Array.from({ length: 60 }, () => all[some() * all.length | 0]); }
    judgeAll(a, tables[frame], board, list, t, `${mode} ${frame} ${seed}`);
    const off = Math.max(...Object.values(t.worst)), bad = any(t.differ) || !(off < 1e-9) || !t.hands;
    wrong += bad; hands += t.hands; cards += t.cards; threats += t.threats; add(ranges, t.ranges);
    console.log(`${frame} ${mode} ${seed}: ${t.hands} hands, ${t.cards} + ${t.threats} cards, worst ${off.toExponential(1)}, ranges ${JSON.stringify(t.ranges)}, ${Math.round((Date.now() - began) / 1000)} s${bad ? " DIFFERS " + JSON.stringify(t.differ) + " " + JSON.stringify(t.examples.slice(0, 4)) : ""}`);
  }
  if (!only.length && modes.length === 2 && JSON.stringify(ranges) !== JSON.stringify(RANGES[frame])) { wrong++; console.log(`${frame}: ranges ${JSON.stringify(ranges)}, expected ${JSON.stringify(RANGES[frame])}`); }
}
console.log(`${hands} hands, ${cards} cards, ${threats} of the opponent's: ${wrong ? wrong + " DIFFER" : "no difference"}`);
process.exit(wrong || !hands ? 1 : 0);
