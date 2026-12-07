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
import { test } from "node:test";
import assert from "node:assert/strict";
import { ngListDeck, ngListDeckReview, ngListDeckProgress } from "../neural/src/list-deck.src.js";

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
