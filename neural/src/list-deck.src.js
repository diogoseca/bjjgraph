// A LIST IS A DECK (LISTDECK1, v1.383.0). The owner, 7 Dec 2026: "any list can be turned into a deck for training. That can be
// your game plan and you can train specifically those cards and techniques", "is it even necessary if we have lists that we
// can flashcard study (make that pls!)" and "and also the normal flashcard review method!".
//
// So a list's session asks in PRACTICE'S OWN ORDER, scoped to the list's decks:
//   1. what is DUE: the same debt Practice owes (`ngGameplanDebt`), over the list's decks only: oldest due first, one row per
//      question however many of the list's decks carry it, a question its deck no longer holds never asked;
//   2. only when nothing in the list is due, its NEW cards, in the LIST'S OWN ORDER (a coach's order is the lesson's). A
//      question answered anywhere is never new here: it has a schedule row, and that row says when it is due.
// A card answered here is answered everywhere: the session's cards grade through the app's one writer (`gradeRecall`), which
// writes the row under the card's usual key and every deck sharing it. Nothing new is stored and nothing is re-keyed.
// A learned card that is not due is not asked: that is the method. EVERY state of the session also offers every card ("Go
// through every card", the drill a received class had before), on an own list and on a received class alike: the
// orchestrator's ruling of 7 Dec 2026 on the reader of PR #516 (M1), so "Drill these" can still ask every card whatever is due.
//
// Pure: no DOM, no app. The app hands in the list's deck keys (ruleset-filtered, in list order), `srs`, the day and the decks
// as `_gameplanDecks()` describes them (`exact` once a deck's cards are in, `questions` then its card keys). It rides the
// deferred gameplan bundle (re-exported by gameplan.src.js), so the first download carries none of it.
// Pinned by tests/list_deck.test.mjs.

import { ngGameplanDebt, ngGameplanReviewed } from "./gameplan-debt.src.js";

const ngListN = (n, one, many) => n + " " + (n === 1 ? one : many);

// THE LIST'S DUE ROWS, ONE COMPUTATION (the reader of PR #516, L2): the session's due cards and the list row's "N due" both
// come from here. The row used to read the app's `duePool`, a second answer to the same question, and the two disagreed on a
// shared question filed under a deck that no longer holds it ("1 due" on the row, "Nothing in this list is due" inside).
// Oldest due first, as `ngGameplanDebt` orders it: never re-sorted here (tests/list_deck.test.mjs pins it against a sort by name).
// `live(deck, question)`: the app's own test (`_rowLive`); a row it calls retired (false) is dropped before anything counts it.
// An unloaded deck's questions ARE its schedule rows, so without it a retired row was counted until the deck loaded (N2).
function ngListDebt({ keys = [], srs = {}, day, decks = {}, live }) {
  const scope = [...new Set(keys)].filter((k) => Object.hasOwn(decks, k));
  const mine = {}, own = {};
  for (const k of scope) { own[k] = decks[k]; if (srs[k]) mine[k] = live ? Object.fromEntries(Object.entries(srs[k]).filter(([q]) => live(k, q) !== false)) : srs[k]; }
  return { scope, due: ngGameplanDebt({ srs: mine, day, decks: own }).rows };
}

/** How many of the list's cards are due today: the figure its row shows (the session's own due rows, counted). */
export function ngListDeckDue(args) {
  return ngListDebt(args).due.reduce((a, r) => a + r.questions.length, 0);
}

/** What the list holds for review today: { due, fresh, missing, next } (rows as Practice's, `kind` "due" or "new"). */
export function ngListDeck({ keys = [], srs = {}, day, decks = {}, live }) {
  const { scope, due } = ngListDebt({ keys, srs, day, decks, live });
  // every question with a row anywhere has been answered: it is due or it is learned, never new
  const seen = new Set();
  for (const cards of Object.values(srs || {})) for (const qh of Object.keys(cards || {})) seen.add(qh);
  const fresh = [], missing = [];
  for (const k of scope) {
    const d = decks[k];
    if (!d.exact) { if (d.count) missing.push(k); continue; }   // its cards did not load: said, never silently a deck with none
    const questions = d.questions.filter((q) => !seen.has(q));
    questions.forEach((q) => seen.add(q));                      // a question two of the list's decks share is new once
    if (questions.length) fresh.push({ key: k, questions, kind: "new", count: questions.length, pending: 0, reason: ngListN(questions.length, "new card", "new cards") + " from this list." });
  }
  let next = null;   // the day the list's next card comes due, for the empty state
  for (const k of scope) for (const c of Object.values(srs[k] || {})) if (Array.isArray(c) && c[0] > day && (next === null || c[0] < next)) next = c[0];
  return { due, fresh, missing, next };
}

/** The obligation a session holds (`s.review`): the due rows while anything in the list is due, else the new rows; and the
 *  words its header and empty state say. `more`: the new cards waiting behind the due ones (the session goes on to them). */
export function ngListDeckReview(deck, day) {
  const phase = deck.due.length ? "due" : "new", rows = phase === "due" ? deck.due : deck.fresh;
  const questions = [...new Set(rows.flatMap((r) => r.questions))].sort();
  const more = phase === "due" ? deck.fresh.reduce((a, r) => a + r.count, 0) : 0;
  const lost = deck.missing.length ? " " + ngListN(deck.missing.length, "technique", "techniques") + " could not load." : "";
  const sub = (phase === "due" ? ngListN(questions.length, "card", "cards") + " due" + (more ? " · then " + ngListN(more, "new card", "new cards") : "") : ngListN(questions.length, "new card", "new cards")) + lost;
  const wait = deck.next === null ? "" : deck.next - day === 1 ? " The next one is due tomorrow." : " The next one is due in " + (deck.next - day) + " days.";
  const empty = (deck.missing.length && !deck.next ? "These cards could not load. Try again in a moment." : "Nothing in this list is due." + wait) + lost;
  return { rows, questions, count: questions.length, day, phase, more, sub: questions.length ? sub : "", empty };
}

/** How far the session is: Practice's progress shape (`_gameplanProgress`), read against the session's own obligation only,
 *  so a card due outside the list never holds the list's session open. A question is done once it is answered today. */
export function ngListDeckProgress(snap, { srs = {}, day }) {
  const answered = new Set(ngGameplanReviewed(srs, snap.day));
  const rows = snap.rows.map((r) => {
    const remaining = r.questions.filter((q) => !answered.has(q));
    return { key: r.key, remaining, count: r.count, pending: 0, completed: r.count - remaining.length, done: !remaining.length };
  });
  const completed = snap.questions.filter((q) => answered.has(q)).length;
  return { rows, completed, total: snap.count, dueCards: 0, dayChanged: day !== snap.day,
    complete: day === snap.day && completed === snap.count, newDebt: [], blocked: [] };
}
