// THE ORDER PRACTICE ASKS IN (v1.278.0, owner U171 a, 13 Nov 2026: "What is worth most", and his Anki rule, ANKI1) —
// neural/src/practice-queue.src.js, the planner that plays it (neural/src/gameplan.src.js) and the app's two joins to it
// (`planSummary`, `_practiceSeats`).
//
// The owner's rule, as the option he picked put it: what comes up most in rolls and what you are closest to forgetting,
// position by position; at most 6 per position; every answer counts 1 toward 20; the "N due" count leaves the drawer. And
// the day, in his words (ANKI1): "we only add new cards if there's no due cards left to be reviewed according to the space
// repetition algo." So the 20 are due cards, worth most first, with the 3 due longest always asked; a new card comes only
// when nothing is due. Until ANKI1 the law kept a floor of 4 new a day (its tests and mutants Q2, Q9 and Q18 went with it).
//
// Part 1 pins the law on worlds small enough to price by hand, one claim per test. Part 2 replays the simulation's own days
// (tests/artifacts/practice_queue_parity.json). Part 3 pins the builder and the planner. Part 4 reads the real wire. Part 6
// (Stage 4 S0, v1.286.0) pins the builder's moves: priced by the rating's game, filed by its own seat and role, replayed
// against the same frozen days built from a record, and read on the real wire; the app does not ask for them yet.
//
// PARITY WITH THE SIMULATION (the plan's, qsim.mjs, kept outside the repo as the rating's is). The owner's Anki rule is the
// simulation's policy A (`queueA`), written there from the rule, not from the law: the guard (the 3 due longest, by due day
// then world order), every position that owes anything by its six best owed worths, a visit's 6, the positions visited again
// until nothing is due, the last places kept for the guard, and new things only when nothing is due. Ties are content order
// (positions by their first askable thing, owed things by traffic order) and the fade is 0.9 ** x (the rating's arithmetic),
// as the first push had it. On the real wire the law asked exactly what the simulation asks on every day sampled: gi, a year,
// 10 players, every 7th day: 530 of 530 days (10,600 asks, the guard's three the same on each; v1.279.0's ladder, re-run: 530
// of 530 again, and 210 days with a new card where rolls open no rows); two years, every 14th day:
// 530 of 530 each for gi cards only, no-gi, and no-gi cards only. Those players roll, so their pile never empties and only
// their first day holds a new card (10 days of 530); with rolls opening no rows (the simulation's `rollsNoNew`), 214 days
// (gi cards only) and 201 (no-gi) of 530 hold one, and 530 of 530 are equal again. Part 2 is that check frozen: 40 days of a small world, 458 asks (431 under the seven-rung schedule, before v1.279.0's
// ladder: the simulation schedules with the app's own `ngKnowledgeScheduleRow`), regenerated only
// from the simulation.
//
// MUTANTS (v1.278.0), each applied alone to a clean tree and run against this file; each turned the NAMED test red (the run
// log is in docs/Changelog-Archive.md, v1.278.0):
//   Q1  oldest first restored (positions by their oldest owed card)        → "worth, not age, decides which position comes first"
//   A1  a new card while something is due (new things ride in a position's visit, as the first push asked them)
//                                                                          → "a new card only when nothing is due"
//   A2  the guard removed (no place for the cards due longest)              → "the three cards due longest are asked whatever their worth"
//   A3  the guard's places not kept (the goal fills before its position)    → "the three cards due longest are asked whatever their worth"
//   A4  a position visited once (what is due past its 6 left for new cards)  → "at most 6 a visit; what is due is asked again past 6"
//   A5  new things take a position past 6 in the day                         → "new things never take a position past 6 in the day"
// ANKI1-R1 (the reader's delta read of 6cc0e8524):
//   R1a a due card outside this game not counted                            → "a card due in a deck this ruleset hides never stops new cards…"
//   R1b the count line silent about it                                      → the same, and the two lines of Part 3
//   R2a the guard ignoring whether a card is known to be answerable         → "a row Practice cannot show yet never takes a guard place"
//   R2b the rating's live set not read                                      → the same
//   R2c a gone card keeping its row open                                    → "the session completes though a row it asked turns out to be gone…"
//   R2d the app not handing its planner the live set                        → "a row Practice cannot show yet never takes a guard place" (the app's plan)
//   R3a the fallback's room a fifth of the goal again                       → "the fallback for a game not ready deals no new card while something is due"
//   R3b the fallback's new decks slipped in among its reviews               → the same
//   R4  the law's visits not carried to the page                            → (tests/practice_page.test.mjs) "Keep practising deals the next round…"
//   Q3  the per-position cap ignored                                        → "at most 6 at a position"
//   Q4  worth without forgetting (an owed thing worth its traffic alone)    → "forgetting counts"
//   Q5a a shared question built once per deck (one thing per deck row)       → "one question is asked once, worth all its decks"
//   Q5b the law's own guard against a thing handed in twice removed         → "a thing handed in twice is asked once, and counted"
//   Q6  a null cell read as zero (a deck this ruleset has not, priced at 0) → "a null cell is dropped and counted"
//   Q7  never looked read as a session (an empty record built as worth)     → "never looked is not a session"
//   Q8  a worth plan done only when the whole owed pile is                  → "a worth plan is done when what it asked is answered"
//   Q10 a placeholder binds a card already answered                         → "placeholders bind the deck's first unanswered cards"
//   Q11 the defending half filed at its attacker's seat                     → "the seat map is the wire's, read twice"
//   Q12 planSummary prices the order with the other ruleset's game          → "the planner prices with this ruleset's game"
//   Q13 a fallback that never says it fired (the beat removed)              → "the planner prices with this ruleset's game"
//   Q16 a met goal deals nothing (the round past the goal removed)          → "a goal, never a cap"
//   Q17 a position's unused move slots kept from its cards (2 new cards)    → "a position with no new move to ask gives its slots to cards"
//   Q19 the memo key without the knowledge revision (the reader's R9)       → "the order is kept for its inputs…"
//   Q20 a visit-less row numbered (the reader's finding 3: "NaN")           → "a row the order did not place is named apart…"
// R409 (the reader's delta read of 946465b77, finding 1; the session's half is tests/practice_page.test.mjs):
//   G1  the guard's short count not kept (always 0)                         → "the guard says whether it holds the three due longest"
//   G2  the guard sentence said whatever the guard held                     → the same
// STAGE4 S0 (v1.286.0, moves built; each applied alone to a clean tree, the named test red, the rest of the file green after):
//   S0-1  moves after cards at a position                                   → "S0: a dealt move is priced by the game itself…"
//                                                                             (and Part 1's "moves first at a position", Part 2, the S0 replay)
//   S0-2  a move's right read by a card's rule (`r[1] > 1`)                  → "S0: a move's worth is what a right answer adds…"
//                                                                             (and "forgetting counts", Part 2, the S0 replay)
//   S0-3  escapes (rows no dealt move took) asked at 0                        → "S0: a dealt move is priced by the game itself…",
//                                                                             "S0: on the real wire…"
//   S0-4  the role half of the seat dropped (a bottom move reads the top row) → "S0: a dealt move is priced by the game itself…"
//   S0-5  a move row without its answer priced                               → "S0: a move row without its answer is counted…"
//   S0-6  the memo key without the moves record's revision                   → "S0: the order is kept for its inputs, and the moves…"
//   S0-7  a move at a seat no position is named for asked loose              → "S0: a dealt move is priced by the game itself…"
//   S0-8  moves answered today not counted toward the goal                   → "S0: \"Did not\" brings a move back tomorrow…"
//   S0-9  a null cell priced at 0                                            → "S0: a dealt move is priced…", "S0: on the real wire…"
//   S0-10 the cards-only shape changed (every visit lists moves)             → "S0: without a move seat map the order is today's…"
//   S0-11 a record of moves alone read as empty                              → "S0: a move's worth is what a right answer adds…",
//                                                                             "S0 (ruling 5): the row a first look writes…"
// S0-R1 (the independent read of 58a46d515: its finding 2, its surviving mutants A-D and a nit; all 18 run again together,
// against this file, practice_page, gameplan and gameplan_runtime, 98 of 98 green before and after):
//   S0-12 an escape's answer today not counted toward the goal (its A)       → "S0: every move answer today counts toward the goal…"
//   S0-13 the worth plan's overrun without the moves (its B)                  → the same
//   S0-14 the worth bind's overrun without the moves (its finding 2)          → the same
//   S0-15 today's order's overrun without today's moves                       → the same
//   S0-16 the memo key without the moves record (its C: a pull replaces it)   → "S0: the order is built again for a new moves record…"
//   S0-17 the memo key without the seat map (its D)                           → the same
//   S0-18 a stored null counted unmatched (its nit)                           → "S0: a move row without its answer is counted…"
// S0-R2 (the reader's re-check of 65b31f3cd: 11 of its 14 mutants red; these three survived, now pinned in the same test):
//   S0-19 today's order's bind drops the moves from its overrun (its B3)     → "S0: every move answer today counts toward the goal…"
//   S0-20 the moves-today count takes a row with no interval (its N2)         → the same
//   S0-21 "moves asked" read from any truthy seat map (its N3)                → the same
// S0-R3 (the orchestrator's reader of PR 431, its finding 3: nothing tested the read at index 4; both passed 201 tests):
//   S0-22 the order reads a moves row's schedule at index 3 (its M2)         → "S0: the order reads a moves row's schedule…"
//   S0-23 … at index 5 (its M2b)                                             → the same
//
// NOT COVERED here:
//   · A RETIRED QUESTION READS AS A LIVE ONE, as in the rating (tests/rating.test.mjs): a deck's new count while its cards
//     are not loaded is its card count less the rows it holds, and a row for a rewritten question counts as one held. Such a
//     deck offers fewer new cards than it has. PR #405 teaches the rating live vs retired; this reads the same manifest.
//   · The app's move seat map. S0 builds moves only when handed `moveSeats`, and the app hands none yet (its page cannot ask a
//     hidden move): Part 6 builds the map by the walk `_practiceSeats` makes (`moveSeatsByWalk`), as input only. S1 adds the
//     app's own map, the moves record and its revision to `planSummary`, and pins that map against this walk.
//   · "seen" (the simulation's move met in a roll and never scheduled) has no row in the app, whose moves record is written
//     only by an answer: the S0 replay hands it in as a stored value that is not a row. On the app's own record such a
//     move is NEW (no row), so for a player who rolls, the app's order and the simulation's can differ on those moves.
//   · SEATLESS AND UNPRICED DECKS. 214 gi decks (346 no-gi) are priced but no seat claims them (the "…-Control" seats among
//     them): their owed cards are asked in the one "Other cards" position, scored by owed worth like any other, and their new
//     cards come, like any, only when nothing is due. 38 gi decks (293 cards) are allowed in gi but carry no gi weight (Buggy Choke, the heel hooks):
//     the order never asks them; "Everything owed, oldest first" (the eager cover) does. The reader's counts, 13 Nov.
//
// Run: node --test tests/practice_queue.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { ngPracticeVisits, ngPracticeItems, ngPracticeOrder } from "../neural/src/practice-queue.src.js";
import { ngRatingUniverse, ngRatingShare, ngRatingRecall } from "../neural/src/rating.src.js";
import * as G from "../neural/src/gameplan.src.js";
import { ratingApp, ratingFixture, ratingLiveFiles, RATING_DAY } from "./_rating_fixture.mjs";
import { guardFixture } from "./_practice_order_fixture.mjs";
import { ngKnowledgeQuestionHash, ngKnowledgeCardKey, ngKnowledgeScheduleRow } from "../neural/src/knowledge-profile.src.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = resolve(HERE, "../source/quartz/static/neural");
const D = 20000;
const card = (id, seat, w, row = null, stage = 1) => ({ id, kind: "card", seat, w, row, stage });
const move = (id, seat, w, row = null) => ({ id, kind: "move", seat, w, row });
// a row answered `since` days ago at interval `ivl` (due `ivl` days after it was answered)
const ago = (since, ivl) => [D - since + ivl, ivl, D - since];
const law = (items, o = {}) => ngPracticeVisits({ items, day: D, goal: 20, cap: 6, ...o });

// ── Part 1: the law, by hand ──────────────────────────────────────────────────────────────────────────────────────────

test("worth, not age, decides which position comes first", () => {
  // A: light traffic (1), a card 33 days overdue (answered 40 days ago at 7): worth 1 × (1 − 0.9^(40/7)) = 0.452.
  // B: heavy traffic (10), a card due today (answered 3 days ago at 3): worth 10 × (1 − 0.9) = 1.0. B first; oldest first: A.
  const r = law([card("b", "B|Top", 10, ago(3, 3)), card("a", "A|Top", 1, ago(40, 7))]);
  assert.deepEqual(r.visits.map((v) => v.seat), ["B|Top", "A|Top"]);
  assert.deepEqual(r.asked, ["b", "a"]);
});

test("forgetting counts", () => {
  // C: heavy (3), answered 30 days ago at 30 (0.9 left): worth 0.3. D: light (1), a miss (interval 1, no stage): worth 1.
  const r = law([card("c", "C|Top", 3, ago(30, 30), 2), card("d", "D|Top", 1, ago(60, 1), 0)]);
  assert.deepEqual(r.visits.map((v) => v.seat), ["D|Top", "C|Top"], "a heavy card you still hold waits for a light one you have lost");
  // a move reads its own answer: a No is lost, a Yes fades like a card
  const m = law([move("yes", "Y|Top", 2, [...ago(3, 3), 1]), move("no", "N|Top", 1, [...ago(3, 3), 0])]);
  assert.deepEqual(m.visits.map((v) => v.seat), ["N|Top", "Y|Top"]);
});

test("at most 6 a visit; what is due is asked again past 6 while the goal has room", () => {
  const E = Array.from({ length: 9 }, (_, i) => card("e" + i, "E|Top", 1, ago(10 + i, 3)));
  const items = [...E, card("f0", "F|Top", 0.5, ago(10, 3)), card("f1", "F|Top", 0.5, ago(11, 3))];
  // ANKI1: nothing due is left for a new card, so E comes again for its three left. Until ANKI1 this read [E 6, F 2], 8 asked,
  // "the three left wait for another day" (the visit's 6 was the position's day)
  const r = law(items);
  assert.deepEqual(r.visits.map((v) => [v.seat, v.ids.length]), [["E|Top", 6], ["F|Top", 2], ["E|Top", 3]]);
  assert.equal(r.asked.length, 11, "everything due is asked");
  // the six of the first visit are E's six worth most (the most forgotten: answered longest ago)
  assert.deepEqual(r.visits[0].ids, ["e8", "e7", "e6", "e5", "e4", "e3"]);
  // with the goal at 8 the first visits fill it: the three left wait for another day
  assert.deepEqual(law(items, { goal: 8 }).visits.map((v) => [v.seat, v.ids.length]), [["E|Top", 6], ["F|Top", 2]]);
});

test("moves first at a position, then cards; at most 2 new moves, and 4 new things in all", () => {
  const items = [card("g1", "G|Top", 5, ago(20, 3)), move("m1", "G|Top", 0.1, [...ago(20, 3), 0]),
    move("nm1", "G|Top", 0.3), move("nm2", "G|Top", 0.2), move("nm3", "G|Top", 0.1),
    card("nc1", "G|Top", 0.3), card("nc2", "G|Top", 0.2), card("nc3", "G|Top", 0.1)];
  // what is due first, its moves before its cards; the new things after, once nothing is due (ANKI1). Until ANKI1 this was
  // one visit, ["m1", "nm1", "nm2", "g1", "nc1", "nc2"]: a new thing rode in beside a due one
  const r = law(items, { guard: 0 });
  assert.deepEqual(r.visits.map((v) => v.ids), [["m1", "g1"], ["nm1", "nm2", "nc1", "nc2"]]);
  // the guard puts the cards due longest first at their position (here both, tied on their due day: the input's order)
  assert.deepEqual(law(items).visits[0].ids, ["g1", "m1"]);
});

test("a position with no new move to ask gives its slots to cards", () => {
  // Stage 3 hands the law cards only: a new player's position offers 4 new cards, so 20 is 5 positions, not 10
  const items = [];
  for (let s = 0; s < 6; s++) for (let i = 0; i < 5; i++) items.push(card("s" + s + "n" + i, "S" + s + "|Top", 6 - s))
  const r = law(items);
  assert.deepEqual(r.visits.map((v) => v.ids.length), [4, 4, 4, 4, 4]);
  assert.equal(r.n, 20);
});

test("a new card only when nothing is due", () => {
  // ANKI1, the owner: "we only add new cards if there's no due cards left to be reviewed". H owes 2 cards and has 3 heavy new
  // ones, and comes first; K owes 6. Until ANKI1 H's visit asked its new cards beside its due ones, so K's last three waited
  // (and a floor of 4 new topped the day up past the goal: "at least 4 new a day", 10 asked at a goal of 6)
  const items = [card("hn1", "H|Top", 5), card("hn2", "H|Top", 5), card("hn3", "H|Top", 5),
    card("h0", "H|Top", 4, ago(30, 3)), card("h1", "H|Top", 4, ago(30, 3)),
    ...Array.from({ length: 6 }, (_, i) => card("k" + i, "K|Top", 1, ago(30, 3)))];
  const r = law(items, { goal: 8 });
  assert.equal(r.n, 8);
  assert.deepEqual(r.visits.map((v) => v.seat), ["H|Top", "K|Top"], "H first");
  assert.equal(r.fresh, 0, "8 due fill a goal of 8: no new card");
  assert.deepEqual(r.asked.slice().sort(), ["h0", "h1", "k0", "k1", "k2", "k3", "k4", "k5"]);
  // with room left once everything due is asked, the new cards come: H's three, the heaviest
  const all = law(items, { goal: 11 });
  assert.deepEqual(all.asked.slice(8), ["hn1", "hn2", "hn3"]);
  // and the loose things are a position like any: a loose new card comes too (until ANKI1 one never filled the floor)
  const loose = law([card("x0", "X|Top", 5, ago(30, 3)), card("loose", null, 0.9), card("i", "I|Top", 0.4)], { goal: 3 });
  assert.deepEqual(loose.asked, ["x0", "loose", "i"]);
});

test("the three cards due longest are asked whatever their worth", () => {
  // four heavy positions owe 24 cards due 2 days ago; four light cards have waited longer (due 40, 30, 20 and 10 days ago)
  // at the positions worth least. Worth alone would ask 20 heavy cards and none of them. The guard is three (ANKI1, measured:
  // two left 93 to 128 of 1,288 cards never asked in a year for a player with 1,500 stored; three, none)
  const heavy = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < 6; i++) heavy.push(card("s" + s + "c" + i, "S" + s + "|Top", 9 - s, ago(5, 3)));
  const light = [card("old40", "L|Top", 0.01, ago(47, 7)), card("old30", "L|Top", 0.01, ago(37, 7)),
    card("old20", "M|Top", 0.02, ago(27, 7)), card("old10", "M|Top", 0.02, ago(17, 7))];
  const r = law([...heavy, ...light]);
  assert.equal(r.n, 20);
  assert.deepEqual(r.guard, ["old40", "old30", "old20"], "the three due longest");
  for (const id of r.guard) assert.ok(r.asked.includes(id), id + " asked, though the goal was full of heavier cards");
  assert.ok(!r.asked.includes("old10"), "the fourth waits: the guard is three");
  assert.ok(r.visits.slice(-2).every((v) => v.ids.every((id) => id.startsWith("old"))), "their positions come last, holding only guarded cards: their places were kept");
  // with no guard, worth alone: none of them
  assert.ok(!law([...heavy, ...light], { guard: 0 }).asked.some((id) => id.startsWith("old")));
});

test("new things never take a position past 6 in the day", () => {
  // P asks its 4 due; its new cards (heavier than Q's) then fill only its 2 places left; Q's comes after. Until ANKI1 the
  // floor obeyed the same 6 ("the floor never takes a position past 6")
  const P = Array.from({ length: 4 }, (_, i) => card("p" + i, "P|Top", 5, ago(30, 3)));
  const r = law([...P, card("pn1", "P|Top", 4), card("pn2", "P|Top", 4), card("pn3", "P|Top", 4), card("qn", "Q|Top", 0.1)]);
  assert.deepEqual(r.visits.map((v) => [v.seat, v.ids]), [["P|Top", ["p0", "p1", "p2", "p3"]], ["P|Top", ["pn1", "pn2"]], ["Q|Top", ["qn"]]]);
});

test("every answer counts 1 toward the goal, and the day stops there", () => {
  const items = [];
  for (let s = 0; s < 8; s++) for (let i = 0; i < 6; i++) items.push(card("s" + s + "c" + i, "S" + s + "|Top", 8 - s, i < 3 ? ago(20, 7) : null));
  const r = law(items);
  assert.equal(r.n, 20); assert.equal(r.asked.length, 20);
  // 24 due fill the 20: no new card (ANKI1; until then the visits held 4 new beside the due)
  assert.equal(r.fresh, 0);
  assert.equal(new Set(r.asked).size, 20, "each thing once");
});

test("answered today, or not due yet, is never asked; a bad row is counted", () => {
  const r = law([card("today", "T|Top", 9, [D + 3, 3, D]), card("later", "T|Top", 9, [D + 5, 7, D - 2]),
    card("bad", "T|Top", 9, [D, 0, D - 1]), card("due", "T|Top", 1, ago(5, 3))]);
  assert.deepEqual(r.asked, ["due"]);
  assert.deepEqual([r.counts.today, r.counts.later, r.counts.badRow, r.counts.owed], [1, 1, 1, 1]);
});

test("a thing handed in twice is asked once, and counted", () => {
  const r = law([card("x", "X|Top", 2, ago(9, 3)), card("x", "Y|Top", 2, ago(9, 3)), card("y", "Y|Top", 1, ago(9, 3))]);
  assert.deepEqual(r.asked, ["x", "y"]);
  assert.equal(r.counts.twice, 1);
});

test("a weight that is not a number is dropped and counted, never priced", () => {
  const items = [card("n", "N|Top", null, ago(9, 3)), card("u", "N|Top", undefined, ago(9, 3)), card("z", "N|Top", 0, ago(9, 3)), card("o", "N|Top", 1, ago(9, 3))];
  const r = law(items, { guard: 0 });
  assert.equal(r.counts.outside, 2);
  assert.deepEqual(r.asked, ["o", "z"], "a zero weight is a real 'exists, never attempted': kept, priced at 0, asked last");
  // and it is due, so it is asked: with the guard it comes first (it and o tie on their due day: the input's order)
  assert.deepEqual(law(items).asked, ["z", "o"]);
});

// ── Part 2: the simulation's own days, frozen ────────────────────────────────────────────────────────────────────────

test("the law asks what the simulation asks, on its own days", () => {
  const P = JSON.parse(readFileSync(resolve(HERE, "artifacts/practice_queue_parity.json"), "utf8"));
  let days = 0, asks = 0, guarded = 0, withNew = 0, moves = 0;
  for (const rec of P.records) {
    const state = new Map(rec.state.map((s) => [s[0], s]));
    const items = [];
    P.world.forEach(([kind, seat, w], i) => {
      if (rec.cardsOnly && kind === "move") return;
      const s = state.get(i);
      // "seen": met in a roll and never scheduled, the simulation's one thing that is neither new nor owed
      const row = !s ? null : s[1] === "seen" ? "seen" : kind === "move" ? [s[1], s[2], s[3], s[4]] : [s[1], s[2], s[3]];
      items.push({ id: i, kind, seat, w, row, stage: kind === "move" || !s ? undefined : s[4] });
    });
    const r = ngPracticeVisits({ items, day: rec.day, goal: rec.goal, cap: 6 });
    assert.deepEqual(r.asked, rec.asked, `seed ${rec.seed}, day ${rec.day}: the same things in the same order`);
    assert.deepEqual(r.visits.map((v) => [v.seat, v.ids]), rec.visits, `seed ${rec.seed}, day ${rec.day}: the same visits`);
    assert.deepEqual(r.guard, rec.guard, `seed ${rec.seed}, day ${rec.day}: the same three due longest`);
    assert.equal(r.fresh, rec.fresh, `seed ${rec.seed}, day ${rec.day}: the same new things`);
    days++; asks += r.asked.length; guarded += r.guard.length; if (r.fresh) withNew++; moves += r.asked.filter((i) => P.world[i][0] === "move").length;
  }
  // a replay that compared nothing must not pass (traps-wire.md, "a CHECK THAT NEVER RAN"): it holds days with and without a
  // new thing, guarded cards and moves
  assert.ok(days >= 40 && asks >= 400 && guarded >= 40 && withNew >= 5 && withNew < days && moves >= 40, JSON.stringify({ days, asks, guarded, withNew, moves }));
});

// ── Part 3: the builder and the planner ──────────────────────────────────────────────────────────────────────────────
// Decks: A|Top (4 cards, weight 4 → 1 a card), B|Top (2, weight 20 → 10), S|Attacker (2, 2 → 1), Z|Attacker (2, null:
// not in this ruleset). Seats: A|Top and S|Attacker at A|Top, B|Top at its own, Z|Attacker at A|Top. "qs" is in A|Top and
// S|Attacker (worth 2).
const tiny = () => ngRatingUniverse({
  decks: { "A|Top": { n: 4 }, "B|Top": { n: 2 }, "S|Attacker": { n: 2 }, "Z|Attacker": { n: 2 } },
  weights: { "A|Top": 4, "B|Top": 20, "S|Attacker": 2, "Z|Attacker": null },
  shared: new Map([["qs", ["A|Top", "S|Attacker"]]]),
  seats: { "1/top": { w: 4, hand: {} } },
});
const SEATS = { "A|Top": "A|Top", "B|Top": "B|Top", "S|Attacker": "A|Top", "Z|Attacker": "A|Top" };
const DECKS = () => ({
  "A|Top": { count: 4, questions: ["q1", "qs"], exact: false, allowed: true, headroom: 0.15 },
  "B|Top": { count: 2, questions: ["q2"], exact: false, allowed: true, headroom: 0.15 },
  "S|Attacker": { count: 2, questions: ["qs"], exact: false, allowed: true, headroom: 0.15 },
  "Z|Attacker": { count: 2, questions: ["qz"], exact: false, allowed: true, headroom: 0.15 },
});
const SRS = () => ({ "A|Top": { q1: ago(20, 7), qs: ago(9, 3) }, "S|Attacker": { qs: ago(9, 3) }, "B|Top": { q2: ago(3, 3) }, "Z|Attacker": { qz: ago(9, 3) } });
const order = (o = {}) => ngPracticeOrder({ day: D, goal: 20, srs: SRS(), stage: {}, decks: DECKS(), game: tiny(), seats: SEATS, ...o });

test("one question is asked once, worth all its decks", () => {
  const built = ngPracticeItems({ day: D, srs: SRS(), stage: {}, decks: DECKS(), game: tiny(), seats: SEATS });
  const qs = built.items.filter((it) => it.id === "qs");
  assert.equal(qs.length, 1);
  assert.equal(qs[0].w, 2, "1 from A|Top's card plus 1 from S|Attacker's");
  assert.equal(qs[0].deck, "A|Top", "filed under the first of its decks that holds it at a seat");
  const o = order();
  assert.equal(o.rows.flatMap((r) => r.questions).filter((q) => q === "qs").length, 1);
});

test("a null cell is dropped and counted", () => {
  const o = order();
  assert.equal(o.counts.built.outside, 1, "qz: its one deck has no weight in this ruleset");
  assert.ok(!o.rows.some((r) => r.key === "Z|Attacker" || r.questions.includes("qz")), "and it is never asked");
  // its deck offers no new cards either
  assert.ok(!o.law.asked.some((id) => String(id).startsWith("Z|Attacker#")));
});

// A RECORD WITH NO ANSWER IS A SESSION TOO (PLAN2, v1.398.0; the owner's U270 a): until then it was "empty" and a brand-new
// player's first day came from the weak spots (VISION1). Mutant P1 (the "empty" gate back) turns this red, with plan_blend's
// frozen first 20 and e2e/journeys/plan-start-standing.spec.ts
test("a record with no answer is a session too: every thing new, nothing owed", () => {
  const base = { day: D, srs: SRS(), stage: {}, decks: DECKS(), game: tiny(), seats: SEATS };
  const blank = ngPracticeItems({ ...base, srs: {} });
  assert.equal(blank.status, "ok", "never looked: a session of new things");
  assert.ok(blank.items.length > 0 && blank.items.every((it) => it.row == null), "every thing is new, nothing is owed");
  assert.equal(ngPracticeItems({ ...base, srs: { "A|Top": { q1: [D, 0, D] } } }).status, "ok", "only malformed rows: nothing owed, all new");
  assert.equal(ngPracticeItems({ ...base, seats: {} }).status, "no-seats");
  assert.equal(ngPracticeItems({ ...base, decks: {} }).status, "no-manifest");
  assert.equal(ngPracticeItems({ ...base, game: { status: "no-weights", total: 0, counts: {} } }).status, "no-weights");
  assert.equal(ngPracticeItems({ ...base, game: undefined }).status, "no-game");
  // the planner deals it as it deals anyone's: the worth plan, all new. With no FLOW handed in nothing is priced, so "More new
  // cards" stays the weak spots, said as before (plan_blend.test.mjs pins the priced case)
  const fallback = { rows: [{ key: "B|Top", reason: "A loose spot." }, { key: "A|Top", reason: "A leak." }], assumptions: ["x"] };
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs: {}, fallback,
    worth: { game: tiny(), seats: SEATS, stage: {} } });
  assert.deepEqual([plan.order, plan.orderStatus], ["worth", "ok"]);
  assert.deepEqual([plan.due.length, plan.dueCards], [0, 0], "nothing is owed");
  assert.ok(plan.fresh.length > 0 && plan.newCards > 0, "today's new things come from the order");
  assert.deepEqual([plan.moreFrom, plan.moreText], ["weak-spots", undefined], "nothing priced: More new cards is the weak spots, words unchanged");
  const none = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs: SRS(), fallback });
  assert.deepEqual([none.order, none.orderStatus], ["oldest", "off"], "a caller that hands no game gets today's order, named");
});

test("the worth plan plays as today's page plays it", () => {
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs: SRS(),
    fallback: { rows: [{ key: "B|Top", reason: "r" }], assumptions: ["a"] }, worth: { game: tiny(), seats: SEATS, stage: {} } });
  assert.equal(plan.order, "worth");
  // what is due first: B|Top (10 a card, due today: worth 1.0) before A|Top (q1 and qs owed: 0.26 + 0.54); with nothing
  // due left, the new cards: B|Top's (7.5) then A|Top's three (0.75 each: its two placeholders, then S|Attacker's, by id).
  // Until ANKI1 the same 7 came another way (B's visit 2 with its new card, A's 4, then the floor's fourth from S|Attacker)
  assert.deepEqual(plan.visits.map((v) => v.seat), ["B|Top", "A|Top"]);
  assert.deepEqual([plan.counts.asked, plan.counts.askedNew], [7, 4]);
  assert.deepEqual(plan.queue, ["B|Top", "A|Top", "S|Attacker"]);
  assert.deepEqual(plan.fresh.map((r) => [r.key, r.count, r.visit]), [["S|Attacker", 1, 1]]);
  const [b, a] = plan.due;
  assert.deepEqual([b.key, b.owed, b.pending, b.count], ["B|Top", ["q2"], 1, 2]);
  assert.deepEqual([a.key, a.owed.slice().sort(), a.pending], ["A|Top", ["q1", "qs"], 2]);
  assert.match(b.reason, /^1 card due for review, so you keep what you've learned, and 1 new\.$/);
  assert.deepEqual(plan.dueQuestions.slice().sort(), ["q1", "q2", "qs"]);
  assert.equal(plan.newCards, 4); assert.equal(plan.total, 7);
  assert.ok(plan.more.every((r) => !plan.queue.includes(r.key)), "Keep practising adds what the day did not hold");
  assert.match(G.ngGameplanSummary(plan), /Positions come in order of what is worth most/);
  assert.deepEqual(G.ngGameplanLines(plan, { dueCards: 3 }, "A|Top"),
    { heading: "A · Top · position 2 of 2", count: "2 positions: 3 cards to review · 4 new, by how often they come up in your rolls" +
      // ANKI1-R1 (the reader's finding 1): qz is due in Z|Attacker, which this ruleset does not price, so it never stops new
      // cards; the line counts it and says where it is (until then it said nothing of it)
      "; 1 due card isn't in this game; it stays due in \u201cEverything owed, oldest first\u201d" });
  // a day of reviews says new cards come when nothing is due (ANKI1), never "0 new"; until ANKI1 the line read "N new, by how
  // often they come up in your rolls and how close you are to forgetting them" (forgetting is the reviews', not the new cards')
  assert.equal(G.ngGameplanLines({ ...plan, newCards: 0, fresh: [], counts: { built: { outsideDue: 0 } } }, { dueCards: 3 }, "A|Top").count,
    "2 positions: 3 cards to review · new cards come when nothing is due");
  // new cards priced by value say both reasons, for one card as for several (v1.423.0)
  const byValue = (newCards) => G.ngGameplanLines({ ...plan, newCards, value: { status: "ok" }, counts: { built: { outsideDue: 0 } } }, { dueCards: 0 }, "A|Top").count;
  assert.equal(byValue(8), "2 positions: 8 new, by how much and how often they help");
  assert.equal(byValue(1), "2 positions: 1 new, by how much and how often it helps");
  assert.equal(G.ngGameplanLines({ order: "oldest" }, {}, "A|Top"), null, "today's order keeps today's lines");
});

test("a worth plan is done when what it asked is answered", () => {
  // nine owed cards at one position and a goal of 6: the day asks six; the three left are not the day's debt (until ANKI1 the
  // goal was 20 and a position's one visit of 6 left the three; now a position is visited again while the goal has room)
  const nine = Object.fromEntries(Array.from({ length: 9 }, (_, i) => ["c" + i, ago(20 + i, 7)]));
  const decks = { "A|Top": { count: 9, questions: Object.keys(nine), exact: true, allowed: true, headroom: 0.15 } };
  const game = ngRatingUniverse({ decks: { "A|Top": { n: 9 } }, weights: { "A|Top": 9 }, shared: new Map(), seats: { "1/top": { w: 9, hand: {} } } });
  const srs = { "A|Top": { ...nine } };
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 6, decks, srs, worth: { game, seats: { "A|Top": "A|Top" }, stage: {} } });
  assert.equal(plan.dueQuestions.length, 6);
  for (const q of plan.dueQuestions) srs["A|Top"][q] = [D + 7, 7, D];
  const p = G.ngGameplanProgress(plan, { srs, day: D, decks });
  assert.equal(p.complete, true, "six answered: done, with three still owed");
  assert.equal(p.dueCards, 0);
  assert.deepEqual(p.newDebt, [], "the three it did not ask were owed when it was built: not new debt");
});

test("a goal, never a cap: with today's goal met, Practice deals another round by worth", () => {
  // twenty questions answered today in a deck the game does not hold; the day's goal is met
  const srs = { ...SRS(), "Elsewhere|Top": Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["t" + i, [D + 1, 1, D]])) };
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs,
    worth: { game: tiny(), seats: SEATS, stage: {} } });
  assert.equal(plan.reviewed.length, 20);
  assert.equal(plan.order, "worth");
  assert.deepEqual(plan.dueQuestions.slice().sort(), ["q1", "q2", "qs"], "the owed cards are still offered");
  assert.equal(plan.overrun, plan.total, "and the summary says the round runs past the goal");
  assert.match(G.ngGameplanSummary(plan), /runs \d+ cards over the goal/);
});

test("the order is kept for its inputs, and the knowledge revision is one of them", () => {
  // `_schedule` (the reveal-unanswered path) edits `srs` IN PLACE: the same object, a new revision. The memo must build again
  // (the reader's R9). Past today's goal every plan is a full round, so the goal in the key does not move when a card is
  // answered there: the revision is then the only input that does. Here 20 are answered today, then an owed card in place.
  const srs = { ...SRS(), "Elsewhere|Top": Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["t" + i, [D + 1, 1, D]])) };
  const decks = DECKS(), game = tiny(), stage = {};
  const build = (revision) => G.ngGameplanBuild({ day: D, ruleset: "gi", revision, stamp: "s", target: 20, decks, srs, worth: { game, seats: SEATS, stage } });
  assert.ok(build(1).dueQuestions.includes("q2"));
  srs["B|Top"].q2 = [D + 3, 3, D];   // answered today, in place
  assert.ok(build(1).dueQuestions.includes("q2"), "the same inputs, the same order (the memo's contract)");
  assert.ok(!build(2).dueQuestions.includes("q2"), "a new revision: built again, the answered card gone");
});

test("a row the order did not place is named apart, never numbered", () => {
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs: SRS(),
    fallback: { rows: [{ key: "Z|Attacker", reason: "r" }], assumptions: ["a"] }, worth: { game: tiny(), seats: SEATS, stage: {} } });
  const extra = { key: "X|Attacker", kind: "new", questions: ["x1", "x2"], pending: 1, count: 3 };   // as "More new cards" appends it
  const withExtra = { ...plan, fresh: plan.fresh.concat([extra]), newCards: plan.newCards + 3, status: "weak-spots" };
  const L = G.ngGameplanLines(withExtra, { dueCards: 3 }, "X|Attacker");
  assert.equal(L.heading, "More new cards");
  assert.match(L.count, /: 3 cards to review · 4 new, by how often they come up in your rolls; 3 more new, weakest first; 1 due card isn't in this game/);
  // PLAN2 (v1.398.0): rows "More new cards" added by value from standing say so, as its button does
  const byWorth = G.ngGameplanLines({ ...withExtra, moreFrom: "worth", moreText: "for rolls that start standing" }, { dueCards: 3 }, "X|Attacker");
  assert.match(byWorth.count, /; 3 more new, for rolls that start standing; /);
  for (const k of withExtra.queue.concat(["X|Attacker"])) {
    const t = G.ngGameplanLines(withExtra, { dueCards: 0 }, k);
    assert.doesNotMatch(t.heading + " " + t.count, /NaN|undefined/, k);
  }
});

test("placeholders bind the deck's first unanswered cards, never more than the row asked", () => {
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs: SRS(),
    worth: { game: tiny(), seats: SEATS, stage: {} } });
  const decks = { ...DECKS(), "A|Top": { count: 4, questions: ["q1", "qs", "q3", "q4"], exact: true, allowed: true } };
  const srs = { ...SRS(), "A|Top": { ...SRS()["A|Top"], q3: ago(1, 7) } };   // q3 was answered (not due): never a new card
  const bound = G.ngGameplanBind(plan, decks, srs);
  const a = bound.due.find((r) => r.key === "A|Top");
  assert.deepEqual([a.questions, a.pending], [plan.due.find((r) => r.key === "A|Top").questions.concat(["q4"]), 0]);
});

// ── Part 4: the real wire ────────────────────────────────────────────────────────────────────────────────────────────

// the seat map read a second way: straight off `optionsFor` at each position, the plan's walk, not through the rating
function seatsByWalk(a) {
  const map = {};
  for (const p of a.nodes) {
    if (!p.rep || p.ty !== "positions" || p.cal?.stateAlias || !a.rsAllowsIdx(p.idx)) continue;
    for (const role of ["top", "bottom"]) {
      const at = a.currentPos; a.currentPos = p.idx; a._movesBusy = true;
      let opts; try { opts = a.optionsFor(p.idx, role); } finally { a._movesBusy = false; a.currentPos = at; }
      const seat = a.posFamily(p.t) + (role === "bottom" ? "|Bottom" : "|Top");
      map[seat] ??= seat;
      for (const d of opts) { const k = a.deckKeyFor(a.nodes[d.idx]).key; if (k) map[k] ??= seat; }
    }
  }
  for (const [k, s] of Object.entries({ ...map })) {
    const f = k.replace(/\|Attacker$/, "|Defender");
    if (f !== k) map[f] ??= s.endsWith("|Top") ? s.replace(/\|Top$/, "|Bottom") : s.replace(/\|Bottom$/, "|Top");
  }
  return map;
}

test("the seat map is the wire's, read twice", () => {
  for (const frame of ["gi", "nogi"]) {
    const a = ratingApp(DIR, frame), map = a._practiceSeats(a._ratingGame(frame)), walk = seatsByWalk(a);
    const keys = Object.keys(map);
    assert.ok(keys.length > 1000, `${frame}: ${keys.length} decks have a seat`);
    let defenders = 0;
    for (const k of new Set([...keys, ...Object.keys(walk)])) assert.equal(map[k], walk[k], `${frame} ${k}`);
    for (const k of keys) if (k.endsWith("|Defender") && map[k.replace(/\|Defender$/, "|Attacker")]) {
      const at = map[k.replace(/\|Defender$/, "|Attacker")];
      assert.equal(map[k], at.endsWith("|Top") ? at.replace(/\|Top$/, "|Bottom") : at.replace(/\|Bottom$/, "|Top"), `${frame} ${k}`);
      defenders++;
    }
    assert.ok(defenders > 300, `${frame}: ${defenders} defending halves sit opposite their attack`);
    assert.strictEqual(a._practiceSeats(a._ratingGame(frame)), map, "kept for its game");
  }
});

// A record chosen from the wire by rule, never by a typed key: the position deck worth most a card in this ruleset that holds
// three questions of its own and one it shares with another priced deck, all four missed 9 days ago (rows in every deck
// that holds them, as the grade writes them), on top of the rating's shared fixture.
const CARDS = (() => { const c = {}; for (const f of readdirSync(resolve(DIR, "flashcards")).sort()) if (f !== "_index.json") Object.assign(c, JSON.parse(readFileSync(resolve(DIR, "flashcards", f), "utf8"))); return c; })();
function heavySeat(a, frame) {
  const U = a._ratingGame(frame), map = a._practiceSeats(U);
  const decks = Object.keys(map).filter((k) => map[k] === k && U.deckUnit.has(k) && CARDS[k]).sort((x, y) => U.deckUnit.get(y) - U.deckUnit.get(x) || (x < y ? -1 : 1));
  for (const dk of decks) {
    const qs = CARDS[dk].cards.map((c) => ngKnowledgeCardKey(c));
    const own = qs.filter((q) => !U.shared.has(q)).slice(0, 3), shared = qs.find((q) => U.shared.has(q) && U.shared.get(q).some((o) => o !== dk && U.deckUnit.has(o)));
    if (own.length === 3 && shared) return { dk, own, shared, sharedIn: U.shared.get(shared) };
  }
  return null;
}

test("the planner prices with this ruleset's game, and writes nothing", () => {
  const FIX = ratingFixture(DIR);
  for (const frame of ["gi", "nogi"]) {
    const a = ratingApp(DIR, frame), H = heavySeat(a, frame);
    assert.ok(H, frame + ": a heavy position deck with a shared question");
    a.srs = structuredClone(FIX.blob.srs); a.stage = structuredClone(FIX.blob.stage); a.moves = structuredClone(FIX.blob.moves);
    for (const q of H.own) (a.srs[H.dk] ??= {})[q] = ago(9, 1);
    for (const dk of H.sharedIn) (a.srs[dk] ??= {})[H.shared] = ago(9, 1);
    const before = JSON.stringify([a.srs, a.stage, a.moves, a.settings]);
    a._gameplanRuntime = G; a.weakSpots = () => ({ cold: true, keys: [], veryWeak: [], weak: [] }); a.fx = (n, d) => a.beats.push([n, d]);
    a._checkKnowledgeDay = () => {}; a.startFrom = () => "standing";
    const plan = a.planSummary();
    assert.equal(plan.order, "worth", frame + ": " + plan.orderStatus);
    assert.equal(JSON.stringify([a.srs, a.stage, a.moves, a.settings]), before, frame + ": storage byte-identical");
    assert.equal(a._saves, 0, frame + ": no save asked");
    assert.deepEqual(a.beats.filter(([n]) => n === "practice_order_fallback"), [], "no fallback beat for a worth plan");
    const rows = plan.due.concat(plan.fresh);
    assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, "one row per deck");
    for (const v of plan.visits) {
      const n = rows.filter((r) => v.keys.includes(r.key)).reduce((s, r) => s + r.count, 0);
      assert.ok(n >= 1 && n <= 6, `${frame} ${v.seat}: ${n} cards at one position`);
    }
    assert.ok(plan.visits.length >= 3, `${frame}: ${plan.visits.length} positions`);
    // the fixture owes fewer than what is left of the goal (20 less the 7 it answered today), so every due card is asked and
    // new cards fill the rest (ANKI1; until then "at least 4 new")
    const left = plan.target - plan.reviewed.length;
    assert.ok(plan.dueQuestions.length > 0 && plan.dueQuestions.length < left, `${frame}: ${plan.dueQuestions.length} due of ${left}`);
    // L2 (v1.292.0): THE APP HANDS THE PLAN THE MOVES NOW (`_asksMoves`: a player not on "Multiple choice"), so the day is
    // the due cards, the asked moves and the new cards, less the moves already answered today. Until L2 this line read
    // "due + new === left": the fixture's owed moves were not asked. The claim is the same, with the moves counted.
    assert.ok(plan.moves && plan.moves.length > 0, `${frame}: the plan asks moves (${plan.moves && plan.moves.length})`);
    assert.equal(plan.dueQuestions.length + plan.newCards + plan.moves.length, left - plan.movesToday,
      `${frame}: ${plan.dueQuestions.length} due, ${plan.newCards} new, ${plan.moves.length} moves, ${plan.movesToday} moves answered today`);
    // ... and on "Multiple choice" the plan is the cards' alone, as before L2 (the orchestrator's ruling 6)
    { const get = a.get; a.get = (k, d) => (k === "mcMode" ? "mc" : get(k, d)); const mc = a.planSummary(); a.get = get;   // the fixture's app reads every setting as its default
      assert.equal(mc.moves, undefined, frame + ": no moves asked on Multiple choice");
      assert.equal(mc.dueQuestions.length + mc.newCards, left, `${frame}, Multiple choice: ${mc.dueQuestions.length} due, ${mc.newCards} new`); }
    // the heavy seat comes first, its four missed cards are asked, the shared one ONCE though it sits in several decks
    const planned = rows.flatMap((r) => r.questions);
    assert.equal(plan.visits[0].seat, H.dk, frame + ": the position worth most first");
    assert.ok(H.sharedIn.length > 1);
    assert.equal(planned.filter((q) => q === H.shared).length, 1, frame + ": the shared question once");
    for (const q of H.own) assert.equal(planned.filter((x) => x === q).length, 1, frame + ": " + q);
    assert.equal(new Set(planned).size, planned.length, frame + ": no question twice anywhere");
    // the fixture's one card no-gi does not weigh (a gi-only technique deck) is outside in no-gi and priced in gi; every
    // other card it holds is priced in both, so the count names the ruleset whose game priced the day
    assert.equal(plan.counts.built.outside, frame === "gi" ? 0 : 1, frame + ": only the gi-only card is outside, and only in no-gi");
    // every row's deck is priced in THIS ruleset's game
    const U = a._ratingGame(frame);
    for (const r of rows) assert.ok(U.deckUnit.has(r.key), `${frame} ${r.key} is in this ruleset's game`);
    // and with no game (no graph yet), today's order, said once
    const b = ratingApp(DIR, frame); b.nodes = []; b._gameplanRuntime = G; b.weakSpots = a.weakSpots; b.fx = (n, d) => b.beats.push([n, d]);
    b._checkKnowledgeDay = () => {}; b.startFrom = () => "standing"; b.srs = structuredClone(FIX.blob.srs);
    const p1 = b.planSummary(), p2 = b.planSummary();
    assert.deepEqual([p1.order, p1.orderStatus, p2.orderStatus], ["oldest", "no-graph", "no-graph"]);
    assert.deepEqual(b.beats.filter(([n]) => n === "practice_order_fallback"), [["practice_order_fallback", { reason: "no-graph" }]]);
  }
});

// ── Part 5: the reader's delta read of 6cc0e8524 (ANKI1-R1) ──────────────────────────────────────────────────────────

test("a card due in a deck this ruleset hides never stops new cards, and the line counts it", () => {
  // finding 1, ruled: keep the design and say it. A due row in a deck the planner marks not allowed in gi (the "…-Control"
  // positions), and nothing else due: Practice deals new cards, and the count line says one card waits outside this game
  const a = ratingApp(DIR, "gi"), decks = a._gameplanDecks(true);
  const k = Object.keys(decks).sort().find((x) => decks[x].allowed === false && CARDS[x] && CARDS[x].cards.length);
  assert.ok(k, "premise: a deck gi hides, with cards");
  const qh = ngKnowledgeCardKey(CARDS[k].cards[0]);
  a.srs = { [k]: { [qh]: ago(9, 3) } }; a.stage = {}; a._epochDay = () => D; a._dayKey = () => "x"; a._days = {};
  a._gameplanRuntime = G; a.weakSpots = () => ({ cold: true, keys: [], veryWeak: [], weak: [] }); a.fx = () => {};
  a._checkKnowledgeDay = () => {}; a.startFrom = () => "standing";
  const plan = a.planSummary();
  assert.equal(plan.order, "worth", plan.orderStatus);
  assert.equal(plan.dueQuestions.length, 0, "the hidden card is not dealt");
  assert.ok(plan.newCards > 0, `${plan.newCards} new: it does not stop new cards`);
  assert.equal(plan.counts.built.outsideDue, 1, "it is counted");
  const L = G.ngGameplanLines(plan, { dueCards: 0 }, plan.queue[0]);
  assert.match(L.count, /; 1 due card isn't in this game; it stays due in “Everything owed, oldest first”$/);
  assert.match(plan.why, /New cards come only when nothing due in this game is left/);
});

test("a row Practice cannot show yet never takes a guard place (the reader's case A)", () => {
  // finding 2: three rows of questions no card has any more, due 300 days ago, in the three heaviest decks, not loaded yet;
  // 30 ordinary owed cards in loaded decks. Until ANKI1-R1 the guard took the three dead rows (they have waited longest)
  const a = ratingApp(DIR, "gi");
  const game = a._ratingGame("gi"), seats = a._practiceSeats(game);
  const heavy = Object.keys(a.flashcards.decks).filter((k) => typeof game.deckUnit.get(k) === "number" && seats[k] && CARDS[k])
    .sort((x, y) => game.deckUnit.get(y) - game.deckUnit.get(x) || (x < y ? -1 : 1)).slice(0, 3);
  for (const [dk, d] of Object.entries(a.flashcards.decks)) if (CARDS[dk] && !heavy.includes(dk)) d.cards = CARDS[dk].cards;
  const srs = {}, stage = {};
  heavy.forEach((dk, i) => { srs[dk] = { ["dead000" + i]: [D - 300, 7, D - 307] }; stage[dk] = { ["dead000" + i]: 2 }; });
  const loaded = Object.keys(a.flashcards.decks).filter((k) => a.flashcards.decks[k].cards && typeof game.deckUnit.get(k) === "number").sort().slice(0, 30);
  loaded.forEach((dk, i) => { const q = ngKnowledgeCardKey(a.flashcards.decks[dk].cards[0]); (srs[dk] = srs[dk] || {})[q] = [D - 1 - i, 3, D - 4 - i]; (stage[dk] = stage[dk] || {})[q] = 2; });
  const decks = a._gameplanDecks(true);
  assert.deepEqual(heavy.map((k) => decks[k].exact), [false, false, false], "premise: their decks are not loaded");
  // no live set in hand: the dead rows are not known to be answerable, so none is guarded
  const o = ngPracticeOrder({ day: D, goal: 20, srs, stage, decks, game, seats });
  assert.equal(o.law.guard.length, 3);
  assert.deepEqual(o.law.guard.filter((q) => q.startsWith("dead")), [], "the guard holds real cards: " + o.law.guard);
  // the live set the rating already holds: the dead questions are known gone, dropped and counted
  const live = a._ratingLiveNow();
  assert.equal(live && live.status, "ok", "premise: the fixture loaded the live files");
  const w = ngPracticeOrder({ day: D, goal: 20, srs, stage, decks, game, seats, live });
  assert.equal(w.law.asked.filter((q) => q.startsWith("dead")).length, 0, "never asked");
  assert.ok(w.counts.built.blocked >= 3, `dropped and counted: ${w.counts.built.blocked}`);
  // and the app hands its planner that live set itself (`planSummary`): its plan never deals the dead rows
  Object.assign(a, { srs, stage, _epochDay: () => D, _dayKey: () => "x", _days: {}, _gameplanRuntime: G, fx: () => {},
    weakSpots: () => ({ cold: true, keys: [], veryWeak: [], weak: [] }), _checkKnowledgeDay: () => {}, startFrom: () => "standing" });
  const plan = a.planSummary();
  assert.equal(plan.order, "worth", plan.orderStatus);
  assert.deepEqual(plan.dueQuestions.filter((q) => q.startsWith("dead")), [], "the app's plan: never dealt");
  assert.ok(plan.counts.built.blocked >= 3, `the app's plan: dropped and counted (${plan.counts.built.blocked})`);
});

test("the session completes though a row it asked turns out to be gone from its deck", () => {
  // finding 2: the plan was built before A|Top loaded and asked qdead; A|Top lands without it. Until ANKI1-R1 the row never
  // emptied and the session never completed (no completion card, no "Keep practising")
  const decks = DECKS(), srs = { ...SRS(), "A|Top": { ...SRS()["A|Top"], qdead: ago(40, 7) } };
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks, srs, worth: { game: tiny(), seats: SEATS, stage: {} } });
  assert.ok(plan.dueQuestions.includes("qdead"), "premise: the plan asked it");
  const loaded = { ...decks, "A|Top": { count: 4, questions: ["q1", "qs", "q3", "q4"], exact: true, allowed: true },
    "B|Top": { count: 2, questions: ["q2", "q5"], exact: true, allowed: true }, "S|Attacker": { count: 2, questions: ["qs", "q6"], exact: true, allowed: true } };
  const bound = G.ngGameplanBind(plan, loaded, srs);
  const answered = structuredClone(srs);
  // every card it shows answered, in every deck that holds it (a grade writes each, as the app's does)
  for (const r of bound.due.concat(bound.fresh)) for (const q of r.questions) if (q !== "qdead") {
    for (const dk of new Set([r.key, ...Object.keys(answered).filter((k) => answered[k][q])])) (answered[dk] = answered[dk] || {})[q] = [D + 3, 3, D];
  }
  const p = G.ngGameplanProgress(bound, { srs: answered, day: D, decks: loaded });
  assert.equal(p.complete, true, "every card it can show is answered: done");
  assert.equal(p.dueCards, 0);
  assert.ok(p.blocked.includes("qdead"), "and the gone card is counted: the polite line says it stays due");
});

test("the fallback for a game not ready deals no new card while something is due", () => {
  // finding 3: with the worth order asked for and the game not ready (no weights, a hand that failed), today's order serves;
  // until ANKI1-R1 its room for new cards was a fifth of the goal whatever was due (the reader's `fallback_new.mjs`: 7 due, 12 new)
  const a = ratingApp(DIR, "gi"), decks = a._gameplanDecks(true);
  const keys = Object.keys(decks).filter((k) => decks[k].questions && decks[k].questions.length).sort().slice(0, 10);
  const srs = {}; keys.forEach((dk, i) => { srs[dk] = { [decks[dk].questions[0]]: [D - 2 - i, 3, D - 5 - i] }; });
  const fallback = { rows: Object.keys(decks).sort().slice(100, 140).map((k) => ({ key: k, reason: "A weak spot." })), assumptions: ["-"] };
  for (const status of ["no-weights", "hand-failed"]) {
    const p = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "x", target: 20, decks, srs, fallback,
      worth: { game: { status, total: 0, counts: {} }, seats: {}, stage: {} } });
    assert.deepEqual([p.order, p.orderStatus], ["oldest", status]);
    assert.ok(p.dueCards > 0, "premise: cards are due");
    // no new deck while something is due: every review row comes before the first new row in the queue
    const due = new Set(p.due.map((r) => r.key)), lastDue = Math.max(...p.queue.map((k, i) => (due.has(k) ? i : -1)));
    const firstNew = p.queue.findIndex((k) => !due.has(k));
    assert.ok(firstNew < 0 || firstNew > lastDue, status + `: a new deck at ${firstNew}, a review at ${lastDue}`);
    assert.equal(p.room, Math.max(0, 20 - p.dueCards), status + ": the room for new is what the due cards leave of the goal");
    // and with due cards filling the goal, none at all (until then a fifth of the goal stayed for new)
    const many = {}; Object.keys(decks).filter((k) => decks[k].questions && decks[k].questions.length).sort().slice(0, 40)
      .forEach((dk, i) => { many[dk] = { [decks[dk].questions[0]]: [D - 2 - i, 3, D - 5 - i] }; });
    const full = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "x", target: 20, decks, srs: many, fallback,
      worth: { game: { status, total: 0, counts: {} }, seats: {}, stage: {} } });
    assert.ok(full.dueCards >= 20, `premise: ${full.dueCards} due`);
    assert.equal(full.newCards, 0, status + ": the due cards fill the goal: no new card");
  }
  // a caller that asks for no worth order keeps today's order: a fifth of the goal for new, slipped in among the reviews
  const today = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "x", target: 20, decks, srs: {}, fallback });
  assert.ok(today.newCards > 0, "the control: today's order deals new cards");
});

test("the view is named \"Master the game\" in every string the order writes (v1.276.0, owner U169 c)", () => {
  // the merge with v1.276.0 (ANKI1-R1, item 7): the planner, a deferred bundle, cannot see app.src.jsx's NG_PRACTICE_NAME,
  // so its own words are pinned equal to it here; until the merge they read "Practice asks …" and a heading "Practice"
  const app = readFileSync(resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
  const name = (app.match(/^const NG_PRACTICE_NAME = "([^"]+)";$/m) || [])[1];
  assert.equal(name, "Master the game");
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: DECKS(), srs: SRS(),
    fallback: { rows: [{ key: "B|Top", reason: "r" }], assumptions: ["a"] }, worth: { game: tiny(), seats: SEATS, stage: {} } });
  assert.ok(plan.why.startsWith(name + " asks the cards that are due first"), plan.why.slice(0, 60));
  assert.equal(G.ngGameplanLines(plan, { dueCards: 0 }, "Nowhere|Top").heading, name, "a key the plan does not hold");
  // the Path's band named the view with the app's own constants (its aria pinned here until the band left with the Path,
  // v1.287.0, SET1 slice B); the corridor's file still writes no literal name of its own
  const band = readFileSync(resolve(HERE, "../neural/src/challenge-ui.src.js"), "utf8");
  assert.doesNotMatch(band, /"Practice, "/);
});

test("the guard says whether it holds the three due longest, and the plan says it only when it does (R409)", () => {
  // the reader's finding 1: a plan built while the rating's live set is still being checked (no deck loaded) knows only the
  // shared questions to be answerable, so its guard cannot take the three due longest. This player's three are light and
  // unshared (tests/_practice_order_fixture.mjs, `guardFixture`): worth alone never reaches them in 20.
  const fx = guardFixture(DIR), SENT = "The three cards due longest come every day";
  const a = ratingApp(DIR, "gi", { live: false });
  Object.assign(a, { srs: fx.blob.srs, stage: fx.blob.stage, prep: {}, rec: {}, _epochDay: () => fx.day, _dayKey: () => "x", _days: {},
    _gameplanRuntime: G, fx: () => {}, weakSpots: () => ({ cold: true, keys: [], veryWeak: [], weak: [] }), _checkKnowledgeDay: () => {}, startFrom: () => "standing" });
  const game = a._ratingGame("gi"), seats = a._practiceSeats(game), decks = a._gameplanDecks(true);
  assert.equal(Object.values(decks).filter((d) => d.exact).length, 0, "premise: no deck is loaded");
  const order = (live) => ngPracticeOrder({ day: fx.day, goal: 20, srs: fx.blob.srs, stage: fx.blob.stage, decks, game, seats, live });
  const asked = (o) => fx.oldest.filter((q) => o.law.asked.includes(q)).length;
  // CHECKING (in flight), and FAILED (a check that could not read the files): the guard cannot take them, and says how many
  for (const [name, live] of [["checking", { status: "checking" }], ["failed", { status: "unchecked", reason: "no-files", decks: null }], ["never asked", undefined]]) {
    const o = order(live);
    assert.equal(o.law.counts.short, 3, name + ": the three due longest are not known to be answerable");
    assert.equal(asked(o), 0, name + ": and worth alone does not reach them");
  }
  // the app's plan, mounted at the tap with the check in flight: no guard, so the sentence is not said
  a._ratingLiveP = Object.assign(Promise.resolve(), { manifest: a.flashcards.decks, fp: a._ratingStamp() });
  assert.equal(a._ratingLiveNow().status, "checking", "premise: the check is in flight");
  const before = a.planSummary();
  assert.equal(before.order, "worth", before.orderStatus);
  assert.equal(before.guarded, false);
  assert.ok(!before.why.includes(SENT), "a plan without the guard does not claim it");
  // THE SET IN HAND (it landed): the guard takes them, the 20 hold them, the plan is whole and says so
  a._ratingLiveP = null; a._ratingLiveFrom(ratingLiveFiles(DIR));
  const live = a._ratingLiveNow();
  assert.equal(live && live.status, "ok", "premise: the set landed");
  const o = order(live);
  assert.deepEqual([o.law.counts.short, asked(o)], [0, 3], "landed: the three due longest are among the 20");
  assert.deepEqual(o.law.guard.slice().sort(), fx.oldest.slice().sort(), "and they are the guard");
  const after = a.planSummary();
  assert.equal(after.guarded, true);
  assert.ok(after.why.includes(SENT), "a whole guard is said");
  assert.equal(fx.oldest.filter((q) => after.dueQuestions.includes(q)).length, 3, "the plan the session takes again holds them");
  assert.equal(after.dueQuestions.length, 20, "still 20");
  // the same rows as a plan built with the set in hand from the start (checking then landed = the set in hand)
  const b = ratingApp(DIR, "gi");
  Object.assign(b, { srs: fx.blob.srs, stage: fx.blob.stage, prep: {}, rec: {}, _epochDay: () => fx.day, _dayKey: () => "x", _days: {},
    _gameplanRuntime: G, fx: () => {}, weakSpots: () => ({ cold: true, keys: [], veryWeak: [], weak: [] }), _checkKnowledgeDay: () => {}, startFrom: () => "standing" });
  const inHand = b.planSummary();
  assert.equal(JSON.stringify(inHand.due.map((r) => [r.key, r.questions])), JSON.stringify(after.due.map((r) => [r.key, r.questions])));
});

// ── Part 6: moves (Stage 4 S0, v1.286.0): the builder prices what the rating deals; the app does not ask for them yet ──────
// One position at two seats of one site: A|Top (an 8-card deck of weight 8, 1 a card; loaded, its four questions known, so
// they can take the guard's places: a move needs no such check, a card of a deck not loaded does) and A|Bottom (2 cards,
// weight 2, not loaded: two placeholders). The
// game's seat 1/top deals three moves at seat weight 4: "7" at 10% (0.4), "8" at 90% (3.6) and "9" a null cell (not dealt
// there in this ruleset); 1/bottom deals "7" at 100% of 2 (2); 3/top deals "5" (1), and no position is named for it.
const mGame = () => ngRatingUniverse({
  decks: { "A|Top": { n: 8 }, "A|Bottom": { n: 2 } },
  weights: { "A|Top": 8, "A|Bottom": 2 },
  seats: { "1/top": { w: 4, hand: { 7: 10, 8: 90, 9: null } }, "1/bottom": { w: 2, hand: { 7: 100 } }, "3/top": { w: 1, hand: { 5: 100 } } },
});
const M_SEATS = { "A|Top": "A|Top", "A|Bottom": "A|Bottom" };
const M_MOVESEATS = { "1/top": "A|Top", "1/bottom": "A|Bottom" };
const mDecks = () => ({
  "A|Top": { count: 4, questions: ["c1", "c2", "c3", "c4"], exact: true, allowed: true, headroom: 0.15 },
  "A|Bottom": { count: 2, questions: [], exact: false, allowed: true, headroom: 0.15 },
});
const mSrs = () => ({ "A|Top": { c1: ago(5, 3), c2: ago(5, 3), c3: ago(5, 3), c4: ago(5, 3) } });
// at 1/top: "7" owed since the day the cards are (a Yes 5 days ago at 3) and an escape row, owed too; at 1/bottom: "7" known
// and not due (a Yes yesterday at 20). "8" has no row: new.
const mMoves = () => ({ "1/top": { 7: [...ago(5, 3), 1], e1234abcd: [...ago(5, 3), 1] }, "1/bottom": { 7: [D + 19, 20, D - 1, 1] } });
const mOrder = (o = {}) => ngPracticeOrder({ day: D, goal: 20, srs: mSrs(), stage: {}, decks: mDecks(), game: mGame(), seats: M_SEATS, moves: mMoves(), moveSeats: M_MOVESEATS, ...o });

test("S0: without a move seat map the order is today's, field for field, whatever the moves record holds", () => {
  const cardsOnly = mOrder({ moves: undefined, moveSeats: undefined }), recordAlone = mOrder({ moveSeats: undefined });
  assert.deepEqual(recordAlone, cardsOnly, "the moves record alone asks nothing and adds nothing");
  assert.ok(!("moves" in cardsOnly) && !("askedMoves" in cardsOnly.counts) && !("moves" in cardsOnly.counts.built), "no move field");
  for (const v of cardsOnly.visits) assert.deepEqual(Object.keys(v), ["seat", "keys"], "a visit is today's shape");
  assert.ok(cardsOnly.law.asked.every((id) => !id.startsWith("m:")), "no move asked");
  // the planner too: the plan the app builds today (no `moveSeats` in `worth`) carries no move and counts none toward the goal
  const plan = (worth) => G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 20, decks: mDecks(), srs: mSrs(), worth });
  const today = plan({ game: mGame(), seats: M_SEATS, stage: {} }), withRecord = plan({ game: mGame(), seats: M_SEATS, stage: {}, moves: mMoves() });
  assert.equal(JSON.stringify(withRecord), JSON.stringify(today));
  assert.ok(!("moves" in today) && !("movesToday" in today));
});

test("S0: a dealt move is priced by the game itself, at its position, its own role's row, before the position's cards", () => {
  const U = mGame(), o = mOrder({ game: U }), built = ngPracticeItems({ day: D, srs: mSrs(), stage: {}, decks: mDecks(), game: U, seats: M_SEATS, moves: mMoves(), moveSeats: M_MOVESEATS });
  const mv = Object.fromEntries(built.items.filter((it) => it.kind === "move").map((it) => [it.id, it]));
  assert.deepEqual(Object.keys(mv).sort(), ["m:1/bottom:7", "m:1/top:7", "m:1/top:8"], "every dealt, priced, seated move; never the null cell, the escape or the unnamed seat");
  for (const it of Object.values(mv)) assert.strictEqual(it.w, U.seats.get(it.key).get(it.move), it.id + ": the game's own price");
  assert.deepEqual([mv["m:1/top:7"].seat, mv["m:1/bottom:7"].seat], ["A|Top", "A|Bottom"]);
  // the role is half the seat: the bottom's "7" reads the bottom's row (known, not due), the top's "7" the top's (owed)
  assert.deepEqual([mv["m:1/top:7"].row, mv["m:1/bottom:7"].row], [mMoves()["1/top"][7], mMoves()["1/bottom"][7]]);
  assert.deepEqual(built.counts, { questions: 4, outside: 0, outsideDue: 0, unknownDeck: 0, blocked: 0, slots: 2,
    moves: 5, movesOutside: 1, movesUnseated: 1, moveRows: 3, movesUnmatched: 1 }, "counted: the null cell, the unnamed seat, the escape's row");
  // the guard takes the three cards due longest (tied with the move on their due day: the input's order, the cards heavier);
  // then the owed move BEFORE the owed card c4, though c4 is worth more (1 × 0.161 against 0.4 × 0.161); then, nothing due
  // left, the new move at A|Top (one place left of its 6) and A|Bottom's two new cards. The bottom's known "7" is not asked.
  assert.deepEqual(o.law.asked, ["c1", "c2", "c3", "m:1/top:7", "c4", "m:1/top:8", "A|Bottom#0", "A|Bottom#1"]);
  assert.deepEqual(o.law.guard, ["c1", "c2", "c3"]);
  assert.equal(o.law.counts.later, 1, "the known move not due");
  assert.deepEqual(o.visits, [{ seat: "A|Top", keys: ["A|Top"], moves: ["m:1/top:7", "m:1/top:8"] }, { seat: "A|Bottom", keys: ["A|Bottom"], moves: [] }]);
  assert.deepEqual(o.moves, [{ id: "m:1/top:7", key: "1/top", move: "7", seat: "A|Top", visit: 0, owed: true },
    { id: "m:1/top:8", key: "1/top", move: "8", seat: "A|Top", visit: 0, owed: false }]);
  assert.equal(o.counts.askedMoves, 2);
  // the deck rows are the cards' alone
  assert.deepEqual(o.rows.map((r) => [r.key, r.questions, r.pending]), [["A|Top", ["c1", "c2", "c3", "c4"], 0], ["A|Bottom", [], 2]]);
});

test("S0: a move's worth is what a right answer adds to the rating, read from its own answer", () => {
  // two positions, one move owed at each. X at P|Top (price 2): a first right answer 1 day ago (interval 1, a Yes: the rating
  // reads it at 0.9 × 0.9 = 0.81). Y at Q|Top (price 1): a No 1 day ago (0). Answered right today, Y adds 1 and X 0.38: Y's
  // position first. Read with a card's rule (interval 1, no stage: a miss), X would be worth 2 and come first.
  const U = ngRatingUniverse({ decks: { "P|Top": { n: 1 }, "Q|Top": { n: 1 } }, weights: { "P|Top": 1, "Q|Top": 1 },
    seats: { "1/top": { w: 4, hand: { 10: 50 } }, "2/top": { w: 2, hand: { 20: 50 } } } });
  const moves = { "1/top": { 10: [D, 1, D - 1, 1] }, "2/top": { 20: [D, 1, D - 1, 0] } };
  const o = ngPracticeOrder({ day: D, goal: 20, srs: {}, stage: {}, decks: { "P|Top": { count: 1, questions: [], exact: false, allowed: true }, "Q|Top": { count: 1, questions: [], exact: false, allowed: true } },
    game: U, seats: { "P|Top": "P|Top", "Q|Top": "Q|Top" }, moves, moveSeats: { "1/top": "P|Top", "2/top": "Q|Top" } });
  assert.equal(o.status, "ok", "a record of moves alone is a session");
  assert.deepEqual(o.moves.map((m) => m.id), ["m:2/top:20", "m:1/top:10"], "the bigger gain first");
  // and the gain IS the rating's: what the rating rises by when the move is answered right today = its price × (1 − recall)
  // (read as a MOVES row: its schedule pair at [4], after the answer at [3], v1.281.0's `at`)
  const gain = (st, mv) => {
    const after = structuredClone(moves), r = after[st][mv];
    after[st][mv] = ngKnowledgeScheduleRow(r, true, D, 4);
    return (ngRatingShare(U, { moves: after }, D).share - ngRatingShare(U, { moves }, D).share) * U.total;
  };
  const price = (st, mv) => U.seats.get(st).get(mv);
  assert.ok(Math.abs(gain("1/top", "10") - price("1/top", "10") * (1 - ngRatingRecall(moves["1/top"][10], true, D, 4))) < 1e-12);
  assert.ok(Math.abs(gain("2/top", "20") - price("2/top", "20") * (1 - ngRatingRecall(moves["2/top"][20], false, D, 4))) < 1e-12);
  assert.ok(gain("2/top", "20") > gain("1/top", "10"), "Y's gain is the larger");
  // a writer-made RUNG-PAIR row (v1.281.3): an early right answer (interval 14, answered 5 days before its due day) keeps
  // the schedule's pair at [4] and [5], which moves the exact interval away from due − last; the gain is still the price
  // times what the row's recall lacks, read where the writer keeps it (the review of PR 431, finding 3)
  const B = D - 40, pairRow = ngKnowledgeScheduleRow([B + 14, 14, B - 14, 1], true, B - 5, 4);
  assert.equal(pairRow.length, 6, "premise: the writer kept a pair");
  assert.ok(pairRow[0] <= D && Math.abs(ngRatingRecall(pairRow, true, D, 4) - ngRatingRecall(pairRow, true, D, 3)) > 1e-4, "premise: owed today, and the pair moves the exact interval");
  const U3 = ngRatingUniverse({ decks: { "P|Top": { n: 1 } }, weights: { "P|Top": 1 }, seats: { "3/top": { w: 4, hand: { 30: 25 } } } });
  const m3 = { "3/top": { 30: pairRow } }, after3 = { "3/top": { 30: ngKnowledgeScheduleRow(pairRow, true, D, 4) } };
  const gain3 = (ngRatingShare(U3, { moves: after3 }, D).share - ngRatingShare(U3, { moves: m3 }, D).share) * U3.total;
  assert.ok(Math.abs(gain3 - U3.seats.get("3/top").get("30") * (1 - ngRatingRecall(pairRow, true, D, 4))) < 1e-12, "the pair row's gain, read at 4");
});

test("S0: the order reads a moves row's schedule where the writer keeps it, at index 4 (the review's x and y)", () => {
  // the review of PR 431, finding 3: two moves at one position, both owed, each a writer-made rung-pair row. Read at [4]
  // (the pair after the answer), y's recall is the lower, so y is worth more and is asked first; read at [3] or [5] (the
  // card's place, or one past the pair), x would come first. The guard is off so worth alone decides the order.
  const x = [17738, 60, 17637, 1, 100.5, 17637], y = [17744, 7, 17734, 1, 9.3333, 17734], day = 17744;
  assert.ok(ngRatingRecall(y, true, day, 4) < ngRatingRecall(x, true, day, 4) && ngRatingRecall(y, true, day, 3) > ngRatingRecall(x, true, day, 3), "premise: the index decides the order");
  assert.deepEqual(law([move("x", "S|Top", 1, x), move("y", "S|Top", 1, y)], { day, guard: 0 }).asked, ["y", "x"]);
});

test("S0: \"Did not\" brings a move back tomorrow; a move answered today counts 1 toward the goal", () => {
  const U = mGame(), noRow = ngKnowledgeScheduleRow(null, false, D, 4);
  const moves = { "1/top": { 8: noRow } };
  const at = (day) => ngPracticeOrder({ day, goal: 20, srs: mSrs(), stage: {}, decks: mDecks(), game: U, seats: M_SEATS, moves, moveSeats: M_MOVESEATS });
  assert.ok(!at(D).law.asked.includes("m:1/top:8"), "answered today: not asked again today");
  assert.equal(at(D).law.counts.today, 1);
  assert.ok(at(D + 1).moves.some((m) => m.id === "m:1/top:8" && m.owed), "tomorrow it is owed, and asked");
  // the planner's goal: 3 today, one move answered today, so the order asks 2; the same record without the move seat map: 3
  const plan = (worth) => G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 3, decks: mDecks(), srs: mSrs(), worth });
  const asked = plan({ game: U, seats: M_SEATS, stage: {}, moves, moveSeats: M_MOVESEATS });
  assert.equal(asked.movesToday, 1);
  assert.equal(asked.counts.asked, 2, "every answer counts 1 toward the goal, a move's as a card's");
  assert.equal(plan({ game: U, seats: M_SEATS, stage: {}, moves }).counts.asked, 3, "cards only: the move answered today is not counted");
});

test("S0 (ruling 5): the row a first look writes adds no field, and the rating reads it as a move never answered", () => {
  // the owner's ruling 5 (STAGE4-GO): a move shown for the first time writes the "not known yet" row, in the shape "Did not"
  // writes. That is `_gradeMove`'s own row for a move with no prior row, built by the same writer call (v1.281.0: the
  // writer builds the whole moves row, `at` 4): the schedule's first cell and the answer 0, no more.
  const U = mGame(), look = ngKnowledgeScheduleRow(null, false, D, 4);
  assert.deepEqual(look, [D + 1, 1, D, 0], "four cells: due tomorrow, interval 1, answered today, not known");
  const base = { srs: mSrs(), stage: {}, moves: { "1/top": { 7: [...ago(5, 3), 1] } } };
  const looked = structuredClone(base); looked.moves["1/top"][8] = look;
  for (const day of [D, D + 1, D + 30]) {
    const a = ngRatingShare(U, base, day), b = ngRatingShare(U, looked, day);
    assert.equal(b.share, a.share, "day " + (day - D) + ": the same share as never answered");
    assert.equal(b.points, a.points);
    assert.equal(b.counts.weighted, a.counts.weighted + 1, "it is read (weighted), and adds nothing");
  }
  // and Practice asks it tomorrow as owed (face down: it has a row), worth its full price, never as new (0.75 of it)
  const o = ngPracticeOrder({ day: D + 1, goal: 20, srs: {}, stage: {}, decks: mDecks(), game: U, seats: M_SEATS, moves: looked.moves, moveSeats: M_MOVESEATS });
  assert.deepEqual(o.moves.find((m) => m.id === "m:1/top:8"), { id: "m:1/top:8", key: "1/top", move: "8", seat: "A|Top", visit: 0, owed: true });
});

test("S0: a move row without its answer is counted as a bad row, never priced, never asked as new", () => {
  const U = mGame(), moves = { "1/top": { 8: [D - 1, 1, D - 2] } };
  const o = ngPracticeOrder({ day: D, goal: 20, srs: mSrs(), stage: {}, decks: mDecks(), game: U, seats: M_SEATS, moves, moveSeats: M_MOVESEATS });
  assert.equal(o.law.counts.badRow, 1);
  assert.ok(!o.law.asked.includes("m:1/top:8"), "neither owed nor new");
  assert.equal(ngRatingShare(U, { moves }, D).counts.badRow, 1, "the rating counts it the same way");
  // a stored null (no merge leaves one; a raw local blob could) is no row: the move is new, and it met its move
  const n = ngPracticeItems({ day: D, srs: mSrs(), stage: {}, decks: mDecks(), game: U, seats: M_SEATS, moves: { "1/top": { 7: null } }, moveSeats: M_MOVESEATS });
  assert.deepEqual([n.items.find((it) => it.id === "m:1/top:7").row, n.counts.moveRows, n.counts.movesUnmatched], [null, 1, 0]);
});

test("S0: the order is kept for its inputs, and the moves record's revision is one of them", () => {
  // `_gradeMove` edits the moves record IN PLACE (the same object, a new `_movesRev`), as `_schedule` edits `srs` (the
  // reader's R9 above). With today's goal already met (1, and c1 answered today) Practice deals a round of the goal's size, so
  // a move answered in place changes no other input: the revision is then the only one that does.
  const U = mGame(), moves = { "1/top": {} }, decks = mDecks(), srs = { "A|Top": { c1: [D + 1, 1, D] } }, stage = {};
  const build = (movesRev) => G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 1, decks, srs,
    worth: { game: U, seats: M_SEATS, stage, moves, moveSeats: M_MOVESEATS, movesRev } });
  assert.deepEqual(build(1).moves.map((m) => [m.id, m.owed]), [["m:1/top:8", false]], "the new move worth most, the round's one");
  moves["1/top"][8] = ngKnowledgeScheduleRow(null, true, D, 4);
  assert.deepEqual(build(1).moves.map((m) => m.id), ["m:1/top:8"], "the same revision: the order kept (the app bumps it)");
  // built again: "8" is answered today; the next position by its next new move and card is A|Bottom (2 × 0.75 + 0.75) over
  // A|Top (0.4 × 0.75 + 0.75), so the round's one is the bottom's "7"
  assert.deepEqual(build(2).moves.map((m) => m.id), ["m:1/bottom:7"], "a new revision: built again, the move answered today gone");
});

test("S0: every move answer today counts toward the goal, an escape's too, and the overrun keeps them when a deck's cards land", () => {
  // the independent read of S0 (findings 2 and 3 A/B, its own record): one card and two move answers today (one an escape,
  // which the order never asks but which is an answer), a goal of 3: the goal is met, so Practice deals a round of 3, and
  // the plan runs over by 1 + 3 + 2 − 3 = 3 whatever is asked. Binding the deck's cards when they land (`ngGameplanBind`)
  // must keep that: it recomputed `overrun` from the cards alone
  const U = ngRatingUniverse({ decks: { "A|Top": { n: 4 } }, weights: { "A|Top": 4 }, seats: { "1/top": { w: 4, hand: { 7: 10, 8: 90 } } } });
  const srs = { "A|Top": { c1: [D + 1, 1, D] } }, moves = { "1/top": { e9: [D + 1, 1, D, 0], 7: [D + 1, 1, D, 1] } };
  const worth = { game: U, seats: { "A|Top": "A|Top" }, stage: {}, moves, moveSeats: { "1/top": "A|Top" }, movesRev: 1 };
  const plan = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 3, decks: { "A|Top": { count: 4, questions: [], exact: false, allowed: true, headroom: 0.15 } }, srs, worth });
  assert.equal(plan.order, "worth", plan.orderStatus);
  assert.equal(plan.movesToday, 2, "the escape's answer counts");
  assert.equal(plan.reviewed.length + plan.movesToday, 3, "the goal is met");
  assert.equal(plan.overrun, 3);
  const bound = G.ngGameplanBind(plan, { "A|Top": { count: 4, questions: ["c1", "c2", "c3", "c4"], exact: true, allowed: true, headroom: 0.15 } }, srs);
  assert.notStrictEqual(bound, plan, "premise: the cards landed and bound");
  assert.deepEqual([bound.movesToday, bound.overrun, (bound.moves || []).length], [2, 3, (plan.moves || []).length], "the bind keeps the moves' part");
  // today's order (the game not ready: no position named for any deck) counts them too, and says so
  const fb = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 4,
    decks: { "A|Top": { count: 8, questions: ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"], exact: true, allowed: true, headroom: 0.15 } },
    srs: { "A|Top": { c1: [D - 1, 3, D - 4], c2: [D - 1, 3, D - 4] } },
    worth: { ...worth, seats: {}, moves: { "1/top": { 8: [D + 1, 1, D, 0], e1: [D + 1, 1, D, 0], 7: [D + 1, 1, D, 1] } } } });
  assert.deepEqual([fb.order, fb.orderStatus, fb.movesToday, fb.room, fb.overrun], ["oldest", "no-seats", 3, 0, 1], "2 due + 3 moves today, against 4");
  // and today's order keeps them when a new deck's cards land and bind (the reader's re-check, its B3 and its record): one
  // card due, a weak-spots deck not loaded, two move answers today against a goal of 4
  const U2 = ngRatingUniverse({ decks: { "A|Top": { n: 4 }, "B|Top": { n: 4 } }, weights: { "A|Top": 4, "B|Top": 4 }, seats: { "1/top": { w: 4, hand: { 7: 10, 8: 90 } } } });
  const d0 = { "A|Top": { count: 4, questions: ["c1"], exact: false, allowed: true, headroom: 0.15 }, "B|Top": { count: 4, questions: [], exact: false, allowed: true, headroom: 0.15 } };
  const s0 = { "A|Top": { c1: [D - 1, 3, D - 4] } };
  const old = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 4, decks: d0, srs: s0, fallback: { rows: [{ key: "B|Top", reason: "weak" }], assumptions: [] },
    worth: { game: U2, seats: {}, stage: {}, moves: { "1/top": { e9: [D + 1, 1, D, 0], 7: [D + 1, 1, D, 1] } }, moveSeats: { "1/top": "A|Top" }, movesRev: 1 } });
  assert.deepEqual([old.order, old.movesToday, old.overrun], ["oldest", 2, 3]);
  const oldBound = G.ngGameplanBind(old, { ...d0, "B|Top": { count: 4, questions: ["b1", "b2", "b3", "b4"], exact: true, allowed: true, headroom: 0.15 } }, s0);
  assert.notStrictEqual(oldBound, old, "premise: the weak-spots deck bound");
  assert.deepEqual([oldBound.movesToday, oldBound.overrun], [2, 3], "the bind keeps today's moves in the overrun");
  // a move row with no interval is not an answer the writer makes: not counted (the law and the rating read it as a bad row);
  // and a seat map that is not an object asks for no moves, as the builder reads it
  const odd = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 3, decks: d0, srs: s0, worth: { game: U2, seats: {}, stage: {}, moves: { "1/top": { 7: [D, 0, D, 1] } }, moveSeats: { "1/top": "A|Top" } } });
  assert.equal(odd.movesToday, 0);
  const notMap = G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 3, decks: d0, srs: s0, worth: { game: U2, seats: {}, stage: {}, moves: { "1/top": { 7: [D + 1, 1, D, 1] } }, moveSeats: true } });
  assert.ok(!("movesToday" in notMap), "no moves asked");
});

test("S0: the order is built again for a new moves record or a new seat map, whatever the revision", () => {
  // the independent read of S0 (finding 3 C/D): a pull REPLACES `this.moves` without bumping `_movesRev`, so the record's
  // identity is a key of its own; and the seat map is one (S1's map is built per game)
  const U = mGame(), decks = mDecks(), srs = { "A|Top": { c1: [D + 1, 1, D] } }, stage = {};
  const build = (moves, moveSeats) => G.ngGameplanBuild({ day: D, ruleset: "gi", revision: 1, stamp: "s", target: 1, decks, srs,
    worth: { game: U, seats: M_SEATS, stage, moves, moveSeats, movesRev: 1 } });
  const first = { "1/top": {} };
  assert.deepEqual(build(first, M_MOVESEATS).moves.map((m) => m.id), ["m:1/top:8"]);
  const pulled = { "1/top": { 8: ngKnowledgeScheduleRow(null, true, D, 4) } };
  assert.deepEqual(build(pulled, M_MOVESEATS).moves.map((m) => m.id), ["m:1/bottom:7"], "a pulled record, the same revision: built again");
  assert.deepEqual(build(pulled, { "1/top": "A|Top" }).moves.map((m) => m.id), ["m:1/top:7"], "a new seat map: built again (A|Bottom no longer named)");
});

// Built from the record, the order asks what the simulation asks: the frozen days of Part 2, turned into the app's own shapes
// (one deck per card, weight w and one card, so its unit is exactly w; one game seat per position, each move priced at
// exactly w). The simulation's "seen" (a move met in a roll and never scheduled) has no row in the app, whose moves record
// is written only by an answer: it is handed in as a stored value that is not a row, which the law counts as a bad row
// and the rating as `badRow` (never new, never owed), the law's own replay (Part 2) hands it in the same way.
test("S0: built from the record, the order asks what the simulation asks, moves and cards (the frozen days)", () => {
  const P = JSON.parse(readFileSync(resolve(HERE, "artifacts/practice_queue_parity.json"), "utf8"));
  const pad = (i) => String(i).padStart(3, "0"), seatOf = [...new Set(P.world.map((x) => x[1]))], st = (seat) => seatOf.indexOf(seat) + "/top";
  const deckUnit = new Map(), hands = new Map(), seats = {}, decks = {}, moveSeats = {};
  P.world.forEach(([kind, seat, w], i) => {
    if (kind === "card") { deckUnit.set("d" + pad(i), w); seats["d" + pad(i)] = seat; decks["d" + pad(i)] = { count: 1, questions: ["q" + pad(i)], exact: true, allowed: true }; }
    else { moveSeats[st(seat)] = seat; (hands.get(st(seat)) || hands.set(st(seat), new Map()).get(st(seat))).set(pad(i), w); }
  });
  const game = { status: "ok", deckUnit, seats: hands, shared: new Map() };
  const ix = (id) => +(id.startsWith("m:") ? id.slice(id.lastIndexOf(":") + 1) : id.slice(1));
  let days = 0, asks = 0, moves = 0, seen = 0, cardsOnly = 0;
  for (const rec of P.records) {
    const srs = {}, stage = {}, record = {};
    for (const s of rec.state) {
      const [kind, seat] = P.world[s[0]], i = pad(s[0]);
      if (kind === "card") { srs["d" + i] = { ["q" + i]: [s[1], s[2], s[3]] }; stage["d" + i] = { ["q" + i]: s[4] }; }
      else { (record[st(seat)] ??= {})[i] = s[1] === "seen" ? "seen" : [s[1], s[2], s[3], s[4]]; if (s[1] === "seen") seen++; }
    }
    const o = ngPracticeOrder({ day: rec.day, goal: rec.goal, srs, stage, decks, game, seats, ...(rec.cardsOnly ? {} : { moves: record, moveSeats }) });
    const at = `seed ${rec.seed}, day ${rec.day}`;
    assert.equal(o.status, "ok", at);
    assert.deepEqual(o.law.asked.map(ix), rec.asked, at + ": the same things in the same order");
    assert.deepEqual(o.law.visits.map((v) => [v.seat, v.ids.map(ix)]), rec.visits, at + ": the same visits");
    assert.deepEqual(o.law.guard.map(ix), rec.guard, at + ": the same three due longest");
    assert.equal(o.law.fresh, rec.fresh, at + ": the same new things");
    if (!rec.cardsOnly) assert.equal(o.counts.askedMoves, rec.asked.filter((i) => P.world[i][0] === "move").length, at + ": its moves listed");
    days++; asks += o.law.asked.length; moves += o.law.asked.filter((id) => id.startsWith("m:")).length; if (rec.cardsOnly) cardsOnly++;
  }
  // a replay that compared nothing must not pass: days with moves and cards-only days, moves asked, "seen" rows met
  assert.ok(days >= 40 && asks >= 400 && moves >= 40 && seen >= 100 && cardsOnly >= 10 && cardsOnly < days, JSON.stringify({ days, asks, moves, seen, cardsOnly }));
});

// THE REAL WIRE (Part 4's): with a position named for every seat of this ruleset's game, every move the game deals is read,
// priced as the game prices it, and the priced ones add up to the game's own move total. The seat map here is the walk the
// app's `_practiceSeats` makes (a seat's site ordinal to its node, its family and role), re-derived for the input only: S1
// adds the app's own map and pins it against this one.
function moveSeatsByWalk(a, U) {
  const map = {};
  for (const st of U.seats.keys()) {
    const k = st.indexOf("/"), id = a._ordToId.get(+st.slice(0, k)), i = id == null ? null : a._idIndex.get(id), p = i == null ? null : a.nodes[i];
    if (!p || !a.rsAllowsIdx(i) || p.cal?.stateAlias) continue;
    map[st] = a.posFamily(p.t) + (st.slice(k + 1) === "top" ? "|Top" : "|Bottom");
  }
  return map;
}
test("S0: on the real wire, every move this ruleset's game deals is read and priced as the game prices it", () => {
  const FIX = ratingFixture(DIR);
  for (const frame of ["gi", "nogi"]) {
    const a = ratingApp(DIR, frame), U = a._ratingGame(frame), seats = a._practiceSeats(U), moveSeats = moveSeatsByWalk(a, U);
    const built = ngPracticeItems({ day: RATING_DAY, srs: FIX.blob.srs, stage: FIX.blob.stage, decks: a._gameplanDecks(true), game: U, seats, moves: FIX.blob.moves, moveSeats });
    assert.equal(built.status, "ok", frame);
    const mv = built.items.filter((it) => it.kind === "move");
    assert.ok(mv.length > 1000, `${frame}: ${mv.length} moves`);
    assert.equal(built.counts.moves, U.counts.dealt, frame + ": every dealt move read");
    let priced = 0, unseated = 0;
    for (const [st, hand] of U.seats) for (const v of hand.values()) if (typeof v === "number") { priced++; if (!moveSeats[st]) unseated += v; }
    assert.equal(mv.length + built.counts.movesUnseated, priced, frame + ": every priced move, asked or counted");
    assert.equal(built.counts.movesOutside, U.counts.dealt - priced, frame + ": every null cell counted");
    const sum = mv.reduce((s, it) => s + it.w, 0);
    assert.ok(U.moveTotal > 0.1 && Math.abs(sum + unseated - U.moveTotal) < 1e-9, `${frame}: ${sum} + ${unseated} of ${U.moveTotal}`);
    for (const it of mv) assert.strictEqual(it.w, U.seats.get(it.key).get(it.move), `${frame} ${it.id}`);
    // every seated move sits at a position the cards are asked at, and no seat is unnamed today
    for (const it of mv) assert.equal(seats[it.seat], it.seat, `${frame} ${it.id}: ${it.seat} is a card position`);
    assert.equal(built.counts.movesUnseated, 0, frame + ": every seat of the game has a position");
    // the fixture's five rows: three dealt moves matched; the escape and the move this seat does not deal counted, not asked
    assert.equal(built.counts.moveRows, 5);
    assert.equal(built.counts.movesUnmatched, 2, frame);
    assert.equal(mv.filter((it) => it.row).length, 3, frame);
  }
});
