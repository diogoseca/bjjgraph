// A list studied as a deck (LISTDECK1, v1.383.0): neural/src/list-deck.src.js, pure. What a list's session asks and in what
// order (due first, then its new cards in the list's order), its words, and how far it is. The page that runs it is pinned by
// e2e/journeys/list-deck.spec.ts.
//
// MUTANTS (run 7 Dec 2026: each applied alone to list-deck.src.js, red on the named test; 7 of 7 green before and after, the
// file byte-identical after; script and output in the LISTDECK1 archive entry):
//   LD-1 the debt read over every deck, not the list's            → "only the list's decks are owed" (and the outside-due test)
//   LD-2 new cards dealt while a list card is due                 → "due first: the new cards wait until nothing in the list is due"
//   LD-3 a question answered in another deck counted as new       → "a question answered anywhere is never new"
//   LD-4 new rows in deck-name order, not the list's              → "new cards come in the list's own order"
//   LD-5 yesterday's session read as complete (day check dropped) → "a card due outside the list never holds the session open"
// Added for the reader of PR #516 (L7a, L2), run the same way:
//   LD-6 the due rows re-sorted by deck name                      → "oldest due first: never by name, size or the list's order"
//   LD-7 the due rows reversed                                    → "oldest due first: never by name, size or the list's order"
//   LD-8 the row's figure counted from the list's raw srs rows    → "the row's figure is the session's due count, one computation"
// Added for the reader's re-check (N2), run the same way:
//   LD-9 the app's live test ignored (`live` dropped in ngListDebt) → "a row known retired is never counted, its deck loaded or not"
import { test } from "node:test";
import assert from "node:assert/strict";
import { ngListDeck, ngListDeckDue, ngListDeckReview, ngListDeckProgress } from "../neural/src/list-deck.src.js";

const DAY = 200;
const deck = (questions) => ({ count: questions.length, exact: true, questions });
const decks = {
  "Armbar|Attacker": deck(["a1", "a2", "s1"]),
  "Kimura|Attacker": deck(["k1", "k2", "s1"]),
  "Mount|Top": deck(["m1", "m2"]),
  "Outside|Top": deck(["o1"]),
};
// rows as the schedule writes them: [due day, interval, last answered day]
const due = (d = DAY - 1) => [d, 3, d - 3], later = (d = DAY + 5) => [d, 7, DAY - 2];

test("only the list's decks are owed", () => {
  const srs = { "Armbar|Attacker": { a1: due() }, "Outside|Top": { o1: due() } };
  const d = ngListDeck({ keys: ["Armbar|Attacker", "Mount|Top"], srs, day: DAY, decks });
  assert.deepEqual(d.due.map((r) => [r.key, r.questions]), [["Armbar|Attacker", ["a1"]]]);
  assert.equal(d.due[0].kind, "due");
});

test("due first: the new cards wait until nothing in the list is due", () => {
  const srs = { "Kimura|Attacker": { k1: due() } };
  const d = ngListDeck({ keys: ["Armbar|Attacker", "Kimura|Attacker"], srs, day: DAY, decks });
  const r = ngListDeckReview(d, DAY);
  assert.equal(r.phase, "due");
  assert.deepEqual(r.questions, ["k1"]);
  assert.equal(r.more, 4, "a1 a2 s1 k2 wait behind the due card");
  assert.equal(r.sub, "1 card due · then 4 new cards");
  // nothing due: the new cards are the session
  const n = ngListDeckReview(ngListDeck({ keys: ["Armbar|Attacker", "Kimura|Attacker"], srs: { "Kimura|Attacker": { k1: later() } }, day: DAY, decks }), DAY);
  assert.equal(n.phase, "new");
  assert.deepEqual(n.rows.map((x) => [x.key, x.questions, x.kind]), [["Armbar|Attacker", ["a1", "a2", "s1"], "new"], ["Kimura|Attacker", ["k2"], "new"]]);
  assert.equal(n.sub, "4 new cards");
  assert.equal(n.rows[0].reason, "3 new cards from this list.");
});

test("a question answered anywhere is never new", () => {
  // s1 answered in a deck the list does not hold, m1 learned in the list: neither is new, and neither is due
  const srs = { "Outside|Top": { s1: later() }, "Mount|Top": { m1: later() } };
  const d = ngListDeck({ keys: ["Armbar|Attacker", "Mount|Top"], srs, day: DAY, decks });
  assert.deepEqual(d.fresh.map((r) => [r.key, r.questions]), [["Armbar|Attacker", ["a1", "a2"]], ["Mount|Top", ["m2"]]]);
  assert.equal(d.due.length, 0);
});

test("new cards come in the list's own order, a shared question once", () => {
  const d = ngListDeck({ keys: ["Mount|Top", "Kimura|Attacker", "Armbar|Attacker"], srs: {}, day: DAY, decks });
  assert.deepEqual(d.fresh.map((r) => [r.key, r.questions]), [["Mount|Top", ["m1", "m2"]], ["Kimura|Attacker", ["k1", "k2", "s1"]], ["Armbar|Attacker", ["a1", "a2"]]]);
});

test("a deck whose cards did not load is said, never a deck with nothing new", () => {
  const d = ngListDeck({ keys: ["Armbar|Attacker", "Gone|Top"], srs: {}, day: DAY, decks: { ...decks, "Gone|Top": { count: 4, exact: false, questions: [] } } });
  assert.deepEqual(d.missing, ["Gone|Top"]);
  assert.match(ngListDeckReview(d, DAY).sub, /1 technique could not load\.$/);
  // a key the manifest does not know is not the list's to ask (an item with no deck)
  assert.deepEqual(ngListDeck({ keys: ["Nowhere|Top"], srs: {}, day: DAY, decks }).fresh, []);
});

test("nothing to ask: the empty state says when the next card is due", () => {
  const all = { "Mount|Top": { m1: later(DAY + 1), m2: later(DAY + 9) } };
  const r = ngListDeckReview(ngListDeck({ keys: ["Mount|Top"], srs: all, day: DAY, decks }), DAY);
  assert.equal(r.count, 0);
  assert.equal(r.sub, "");
  assert.equal(r.empty, "Nothing in this list is due. The next one is due tomorrow.");
  const r9 = ngListDeckReview(ngListDeck({ keys: ["Mount|Top"], srs: { "Mount|Top": { m1: later(DAY + 9), m2: later(DAY + 9) } }, day: DAY, decks }), DAY);
  assert.equal(r9.empty, "Nothing in this list is due. The next one is due in 9 days.");
});

test("a card due outside the list never holds the session open", () => {
  const srs = { "Armbar|Attacker": { a1: due() }, "Outside|Top": { o1: due() } };
  const snap = ngListDeckReview(ngListDeck({ keys: ["Armbar|Attacker"], srs, day: DAY, decks }), DAY);
  assert.equal(ngListDeckProgress(snap, { srs, day: DAY }).complete, false);
  // a1 answered today (the writer's row: last answered = today); o1 is still due outside the list
  const after = { ...srs, "Armbar|Attacker": { a1: [DAY + 3, 3, DAY] } };
  const p = ngListDeckProgress(snap, { srs: after, day: DAY });
  assert.deepEqual([p.completed, p.total, p.complete, p.rows[0].done], [1, 1, true, true]);
  // the next day the session is stale, never complete
  assert.equal(ngListDeckProgress(snap, { srs: after, day: DAY + 1 }).complete, false);
});

test("oldest due first: never by name, size or the list's order", () => {
  // Zeta came due on day 190 with one card, Alpha on day 198 with two; the list holds Alpha first. Oldest first is Zeta:
  // a sort by name, by size, by the list's order or a reversal each puts Alpha first (the reader of PR #516, L7a)
  const d4 = { "Alpha|Top": deck(["p1", "p2"]), "Zeta|Top": deck(["z1"]) };
  const srs = { "Alpha|Top": { p1: due(198), p2: due(198) }, "Zeta|Top": { z1: due(190) } };
  const d = ngListDeck({ keys: ["Alpha|Top", "Zeta|Top"], srs, day: DAY, decks: d4 });
  assert.deepEqual(d.due.map((r) => [r.key, r.dueDay]), [["Zeta|Top", 190], ["Alpha|Top", 198]]);
  assert.deepEqual(ngListDeckReview(d, DAY).rows.map((r) => r.key), ["Zeta|Top", "Alpha|Top"], "the session asks in that order");
});

test("the row's figure is the session's due count, one computation", () => {
  // s1 is shared by two of the list's decks and due in both: one card. x9 sits under Armbar, whose cards no longer hold it: it
  // is never asked, so it is never counted (the reader of PR #516, L2: the row read `duePool` and said "1 due" for such a row)
  const srs = { "Armbar|Attacker": { a1: due(), s1: due(), x9: due() }, "Kimura|Attacker": { s1: due() }, "Outside|Top": { o1: due() } };
  const args = { keys: ["Armbar|Attacker", "Kimura|Attacker"], srs, day: DAY, decks };
  const review = ngListDeckReview(ngListDeck(args), DAY);
  assert.equal(review.phase, "due");
  assert.deepEqual(review.questions, ["a1", "s1"]);
  assert.equal(ngListDeckDue(args), review.count, "the row says what the session asks");
  assert.equal(ngListDeckDue(args), 2);
  assert.equal(ngListDeckDue({ ...args, srs: {} }), 0, "nothing due, no figure");
});

test("a row known retired is never counted, its deck loaded or not", () => {
  // The reader's probe (re-check N2): Armbar's cards are not loaded yet, so its questions are its schedule rows. a1 is live;
  // x8 and x9 are retired (the app's `_rowLive` says false). The row said "3 due" until the deck loaded, then "1 card due".
  const srs = { "Armbar|Attacker": { a1: due(), x8: due(), x9: due() } };
  const cold = { ...decks, "Armbar|Attacker": { count: 3, exact: false, questions: ["a1", "x8", "x9"] } };
  const live = (k, q) => q === "a1";
  const args = { keys: ["Armbar|Attacker"], srs, day: DAY, live };
  assert.equal(ngListDeckDue({ ...args, decks: cold }), 1, "the deck not loaded: only the live row counts");
  const loaded = ngListDeckReview(ngListDeck({ ...args, decks }), DAY);
  assert.deepEqual([loaded.phase, loaded.questions], ["due", ["a1"]]);
  assert.equal(ngListDeckDue({ ...args, decks }), loaded.count, "the deck loaded: the row says what the session asks");
  assert.equal(ngListDeckDue({ ...args, decks: cold }), loaded.count, "…and said it before the deck loaded");
  // not known yet (null) still counts, as the app's due pool counts it: only a row KNOWN retired is dropped
  assert.equal(ngListDeckDue({ ...args, decks: cold, live: () => null }), 3);
});
