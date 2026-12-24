// THE ORDER PRACTICE ASKS IN (v1.278.0, owner U171 a and his Anki rule, 13 Nov 2026) — pure and stateless: no clock, no
// DOM, no storage, no rng. Bundled into the deferred planner (gameplan.js, fetched when the drawer opens: U170 a) through
// gameplan.src.js, and imported as a module by the unit suite (tests/practice_queue.test.mjs).
//
// THE OWNER'S RULE. The order (U171 a): what comes up most in rolls and what you are closest to forgetting, position by
// position, at most 6 per position, every answer counting 1 toward 20. The day (his words, ANKI1): "we only add new cards if
// there's no due cards left to be reviewed according to the space repetition algo." So the 20 are the cards that are due,
// the ones worth most first; a new card comes only when nothing due is left. No place in the 20 is kept for new cards (the
// floor of 4 new the first push had, and the "16 due and 4 new" asked of him, are gone).
//
// THE LAW (`ngPracticeVisits`), step by step; the Practice simulation (qsim.mjs, policy A, kept outside the repo as the
// rating's is) plays the same day, and the unit suite replays its frozen records:
//   · every askable thing has a WORTH: its share of the game (the rating's own weight, how often it comes up in a roll) ×
//     what an answer would bring back. Owed (its schedule says it is due and it was not answered today): 1 − the recall its
//     stored row still promises (`ngRatingRecall`, the rating's own reading of a row). New (no row at all): 0.75.
//     That product is exactly what a right answer adds to "what you can recall right now", so the order spends the day's
//     answers where the number the belt reads rises most.
//   · THE GUARD: the 3 owed things due longest (by due day, then the input's order) are asked in every session whatever
//     their worth, so a light card cannot wait forever behind heavy ones. Only a thing KNOWN to be answerable is guarded
//     (`sure`: its deck is loaded and holds it, or the rating's live set says its deck still has it): a retired question
//     in a deck not loaded yet is exactly what has waited longest, and it would take a guard place every first session of
//     the day (ANKI1-R1, the reader's finding 2). Those the guard could not take for want of that knowledge are counted
//     (`counts.short`, R409): a plan built before the live set landed then does not hold "the three due longest", says so
//     (gameplan's explanation drops the sentence), and the app plans an untouched session again when the set lands
//     (`_practiceGuard`). The reader measured the first push: with worth
//     alone, 144 of 267 cards owed on day 1 were never asked in a year; with the two longest-due, none. Under this rule,
//     re-measured (the archive, v1.278.0): two still ask every one for a player with 300 cards stored, but leave 93 to 128
//     of 1,288 never asked in a year for one with 1,500; three is the smallest guard that leaves none for both, at no
//     measurable cost to the level (within 5 points of two's either way); four costs 6 to 11.
//   · WHAT IS DUE FIRST. A POSITION (a seat: a position and a role) is scored by the sum of its six best owed worths;
//     every position that owes anything is visited, best first. At a position: its guarded things, its owed moves by
//     worth, then its owed cards by worth, at most 6 a visit. The last places of the goal are kept for guarded things not
//     yet asked. When every position has had its visit and the goal is not reached, the positions with owed things left
//     are visited again, in the same order, until nothing is due or the goal is reached. Things with no position
//     ("loose") are one more position.
//   · NEW ONLY WHEN NOTHING DUE IN THIS RULESET'S GAME IS LEFT. With every owed thing asked and the goal not reached,
//     positions are scored by their
//     next new move's and next new card's worth and visited best first: up to 2 new moves, then new cards up to 4 new
//     things in all (a position with no new move to ask gives its slots to cards), never taking a position past 6 in the
//     day.
//   · every answer counts 1 toward the goal; the day stops there.
//   · ties are broken by the input's own order (the caller hands things in traffic order, a strict total order whose last
//     key is content), never by an index the content can renumber (CLAUDE.md §6.6, traps-wire.md).
//
// NOTHING IS GUESSED, NOTHING IS SILENT (traps-wire.md, "a CHECK THAT NEVER RAN"):
//   · a weight that is not a number means "this does not exist in this ruleset" (CLAUDE.md §3: null is not zero): the thing is
//     DROPPED and COUNTED (`outside`), never priced. A weight of 0 is a real "exists, never attempted": priced at 0, kept,
//     and still asked when due (it is due; it comes last). So a card due in a deck this ruleset hides (gi's twelve
//     "…-Control" positions, no-gi's 154 decks) or does not price never stops new cards, as Practice never asks what the
//     ruleset hides (every surface's rule): the page counts them (`outsideDue`) and sends the player to "Everything owed,
//     oldest first", where they are (ANKI1-R1, the reader's finding 1; the orchestrator's ruling: keep it, and say it).
//   · NEVER LOOKED IS NOT A SESSION. With no game (no manifest, no weights, no dealt hands) or no seat map, `ngPracticeOrder`
//     returns a `status` naming why and no rows; the planner then builds today's order (oldest first, new decks by the
//     comparison or the weak spots) and says so (`plan.order`, `plan.orderStatus`). A record with no answer in it is a
//     session since PLAN2 (v1.398.0, the owner's U270 a: a brand-new player's day one comes by value from standing too).
//   · one question is ONE thing, however many decks share it: asked once, worth the sum of its decks' weights (the rating's
//     arithmetic), filed under one deck (its home) for the page.
//
// STAGE 3 ASKS CARDS ONLY; STAGE 4 S0 (v1.286.0) BUILDS MOVES, AND THE APP DOES NOT ASK FOR THEM YET. Today's Practice page
// has no way to ask a hidden move (that is Stage 4's S1, the map asks), so the app hands no move seat map in and a visit is
// at most 6 question cards, byte for byte what it was. Handed one (`moveSeats`, below), the builder adds every move the
// rating's game deals at a position the map can stand at, priced exactly as the rating prices it (seat weight × its share
// of the seat's dealt hand / 100: the game's own figure, never recomputed here), its row the `moves` record's row for it
// (`_moveKey`'s "<site ordinal>/<role>" and move ordinal). Escapes are never asked: no dealt hand holds one (the rating
// leaves them out the same way), so their rows are counted with the rows that met no dealt move. A move row reads its own
// answer (`r[3] === 1`, the rating's rule), never a card's interval rule, and a row without that answer is a bad row,
// counted, as the rating counts it.
//
// THE VALUE ORDER (v1.340.0, BLEND1; the owner's U230 c and U243, 1 Dec 2026: "this is where those RL/qlearning algos actually
// tell you the answer by having each node having a win chance (that's the best metric / score)"). It changes ONE thing: the
// order NEW things come in, and only when nothing is due (the Anki rule stands; what is due, the guard and every owed worth are
// untouched). A new thing comes by its VALUE g: what a right answer to it adds to your chance of winning a roll from standing,
// less λ × what it adds to your chance of losing one (`ngPracticeValue`), read off FLOW's exact adjoint (flow.src.js): one
// sweep prices every deck at once, from how you actually play (your attempt shares, your own rolls' rates once you have
// rolled), so how OFTEN a place comes up is already inside its value (how often you reach it × how much it changes the result
// there). No weight blends traffic in: traffic orders only things whose value is EQUAL, or zero (a deck past FLOW's 0.15 cap,
// a place the roll never reaches from standing). g: a card adds its deck's gradient × one answer's mastery step (0.03, to the
// 0.15 cap, `ngKnowledgeMastery`); a move takes its technique deck to the cap and adds its seat's share (`_movesCount` /
// `_seatShare`: a known move counts 5, a seat 5 × the share of its dealt moves known). A negative g (FLOW's "backfiring"
// class) counts 0: that thing waits behind every positive one, by traffic, and is never hidden. With no FLOW kernel yet (a
// cold boot), the value is said to be missing (`value.status`) and the order is traffic, as before v1.340.0, field for field.
// Measured: reports/planner.md (PLAN2, "BLEND1, revised").
//
// THE DEEPER PLAN (v1.423.0, the owner's two choices of 23 Dec 2026; the first replaces "no weight blends traffic in", above).
//   · THE PRICE of a new thing is g plus HALF ITS SHARE OF THE GAME (`NG_PQ_SHARE`; the share is the rating's own weight, how often
//     it comes up in a roll, in the parts of 1 that g is in). By g alone a deck was worth nothing after its fifth right answer, so
//     the plan moved on to ever rarer places; the rating counts what comes up often, and those weigh little. With the share, common
//     places go deep and the ones that decide rolls still come early (a sum below 0 counts 0, as g alone did). A simulated new player, 20 a day, all right (gi): the first
//     stripe on day 45 instead of 191, and on any one day of training at most a point of win chance behind.
//   · WHAT YOU HAVE MET COMES FIRST (`NG_PQ_NEAR`): among new things worth within a tenth of the best worth left, one you have met: a
//     technique you played yourself in a roll (the roll ledger), a place you stood in (`explored`). Both are stored already; nothing
//     new is kept. At a position and between positions; "More new cards" and the study comparison follow it (gameplan.src.js). Two new
//     things are never exactly equal in worth on the real wire (0 of 264 in 60 days), hence the tenth. THE TENTH IS ASKED TWICE, inside
//     a position (`newOf`) and again between positions, so a made-up thing worth 0.82 can come before one worth 1. What that costs on
//     the real wire: in 120 random records a day's 20 new things together kept at least 94.8% of the worth the plain order gives them.
// What is due, the guard, the ladder, the rating and the belts' lines read neither. Pinned by tests/plan_deeper.test.mjs.
//
// research: docs/Changelog-Archive.md (v1.278.0, v1.340.0, v1.423.0).
import { ngRatingRecall, ngRatingQ16, ngRatingNewerRow } from "./rating.src.js";
import { ngFlowAdjointSteps, ngFlowRun, ngFlowStart, NG_FLOW_H, NG_FLOW_MCAP } from "./flow.src.js";

const NG_PQ_CAP = 6;          // things asked at one position in a visit, at most (U171 a)
const NG_PQ_EACH = 2;         // a visit's new moves at most; its new things, moves and cards, at most twice that
const NG_PQ_BEST = 6;         // a position's owed worth is its six best
const NG_PQ_NEW = 0.75;       // what an answer to a never-answered thing brings back
const NG_PQ_GUARD = 3;        // the owed things due longest, asked every session whatever their worth
const NG_PQ_SLOTS = 4;        // new cards a deck can give in one day: its visit's 4
// A WIN IS +1, A LOSS IS -1, NO SETTING (LOSS4, v1.402.0; the owner, 14 Dec 2026, answering U281 "the loss weight as a
// setting: what is the default?"): "all available options are bad - a loss is like -1 and a win is +1, challenge me fi you think
// there's a better way to go about this that doesnt involve showing an extra setting to the user pls". So a new thing is worth
// what a right answer adds to the chance to WIN a roll from standing, minus what it adds to the chance to LOSE it: FLOW's
// `win − λ·loss` at λ 1. A roll that runs out (FLOW's horizon, `NG_FLOW_H` plies) counts 0, between the two. No setting, no
// Settings row, no stored key, nothing synced, and the number every card shows stays the chance to win (29 Sep: one card
// number). It replaces U267 a (7 Dec: win chance only, λ 0, "if i want to win the tournament, i gotta increase the win chance
// every time") and the Settings row U281 asked about; before that it was 3 (U229 c, 1 Dec), and LOSS1's setting (PR #507)
// closed unmerged. Production ran 3 until 15 Dec and has run 0 since (v1.401.5), so there too a player moves 0 → 1, as on
// dev; only a production player's PAST was dealt at 3 (PR #532's reader: M2, then M1 of its re-check). The weight acts only through rolls that run out: were every roll decided, win − loss
// would be 2·win − 1, the order of win alone (LOSS2). What it moves, from 3 and from 0, for a new white belt and players two
// and six weeks into Master the game: tests/artifacts/loss4_measure.json, recomputed by tests/artifacts/_loss4_measure.mjs. Read by `ngPracticeOrder` alone (the
// plan's new things and its More new cards); the λ parameter stays for the units. NOT this constant: My weak spots rank at
// FLOW's own 2 (`flowScore`, `NG_EDGE_LAM` in app.src.jsx), and the cards and the hand rank win first, losses only on a tie
export const NG_PQ_LOSS = 1;
// THE DEEPER PLAN (v1.423.0, above): how much of its share of the game a new thing's price takes in, and how near the best worth left
// a thing you have met must be to come first (a tenth)
export const NG_PQ_SHARE = 0.5;
const NG_PQ_NEAR = 0.9;
// where the value is measured from: standing (his note, and U80 b, 30 Oct: Practice gains from a standardized standing start)
export const NG_PQ_START = "standing-position";
// HOW OFTEN THE PLAN PRICES AGAIN while it picks today's new things (the owner's U244, "then the next, then the next"): after every
// position's (one solve per up to 4). After every new thing (one solve each) was measured beside it (six players and the chink, gi
// and no-gi): the same first 20 in all 14 runs, the win gain within 1% after 500, at four times the solves; its switch left in
// v1.423.0. The plan itself is built again after every answer (the knowledge revision keys the order), so what is priced always
// starts from what the player has learned NOW
const NG_PQ_STEP = 0.03;      // one right answer's mastery step (`ngKnowledgeMastery`: min(0.15, 0.03 × count))

// WHAT YOU HAVE MET, FIRST (v1.423.0): `list` is best first by `worth`. Of what is left, the best one met goes next when it is worth at
// least NG_PQ_NEAR of the best of all; else the best. One walk over the two halves, each still in its own order
export function ngPqMetFirst(list, worth, met) {
  const M = met ? list.filter(met) : [];
  if (!M.length) return list;
  const U = list.filter((x) => !met(x)), out = [];
  for (let i = 0, j = 0; out.length < list.length;) out.push(j >= U.length || (i < M.length && worth(M[i]) >= NG_PQ_NEAR * worth(U[j])) ? M[i++] : U[j++]);
  return out;
}
// what the player has met, as a test of one thing: `rolled` the roll ledger's counts ({place: {ordinal: [n, …]}}, his own moves only), `stood`
// the places he stood in ("Mount|Top"). A move or either deck of a technique he played; the deck of a place he stood in. null: nothing yet
function ngPqMet(K, rolled, stood) {
  const at = new Set(stood), tech = ngPqTech(K);
  for (const hand of Object.values(rolled || {})) for (const o of Object.keys(hand)) {
    const k = tech.get(+o);
    if (k != null) at.add(+o).add(K.deckKeys[k].split("|")[0]);
  }
  if (!at.size) return null;
  // `n` grows with every new thing met: a warm-up walked for fewer is walked again (`memo.whole`)
  return Object.assign((it) => (it.kind === "move" ? at.has(+it.move) : at.has(it.deck) || at.has(it.deck.split("|")[0])), { n: at.size });
}

function ngPqNum(v) { return Number.isFinite(v); }
function ngPqRow(r) { return Array.isArray(r) && r.length >= 3 && ngPqNum(r[0]) && ngPqNum(r[1]) && ngPqNum(r[2]) && r[1] > 0; }

/**
 * THE LAW. `items` in traffic order (heaviest first), each {id, kind: "move" | "card", seat: string | null, w, row, stage}:
 *   w      the thing's share of the game; not a number = not in this ruleset (dropped, counted)
 *   row    its stored schedule row [due, interval, last day, (a move's answer)], or null for never answered
 *   stage  a card's highest stage (a row of interval 1 with a stage is read as right, the rating's rule)
 *   sure   false when the thing is not known to be answerable yet (never guarded, and counted in `counts.short` when it
 *          is one of the due longest); absent or true otherwise
 *   g      its value (`ngPracticeValue`): read only for a NEW thing, and only when `value` is true (THE VALUE ORDER, above);
 *          `value` may instead be a function (new ids asked so far → a pricer, thing → value, or a Map(id → value)), asked
 *          again after each position (GREEDY). A new thing with no number for a value is counted (`counts.unpriced`), and
 *          ordered as a zero: never a silent 0 (v1.340.0, BLEND1's reader, F2)
 *   met    (the law's, not a thing's) thing → true for what the player has met (v1.423.0, above): read with a value only, and
 *          `counts.met` says how many new things it met
 * Returns {visits: [{seat, ids}], guard: [ids], asked: [ids in order], counts, n, fresh}. `goal` is what is left of the
 * day's goal. A position can have more than one visit (what is due, asked again past its 6; its new things).
 */
export function ngPracticeVisits(o) {
  const g = ngPqLaw(o || {}), value = o && o.value;
  let r = g.next();
  while (!r.done) r = g.next(Array.isArray(r.value) ? value(r.value[1]) : undefined);
  return r.value;
}
// THE LAW AS STEPS (fix-plan-warmup, the orchestrator's ruling: no task of the value's warm-up may keep a tap waiting). The law
// is a generator: it yields [1, ids] where it needs the value of the new things asked so far (and is handed it back), and 0 at
// every place it may stop (every 256 things read, every position weighed). `ngPracticeVisits` drives it straight through,
// asking `value`; the warm-up (`ngPqWarm`) drives it a few milliseconds a task, pricing what it needs in slices of its own
function* ngPqLaw({ items = [], day, goal = 20, guard = NG_PQ_GUARD, cap = NG_PQ_CAP, value = false, met = null } = {}) {
  const counts = { items: 0, owed: 0, fresh: 0, outside: 0, today: 0, later: 0, badRow: 0, twice: 0, short: 0 };
  const seatIx = new Map(), seatList = [], seatItems = [], worth = new Map(), owed = new Map(), isNew = new Set(), seen = new Set();
  const owedList = [];
  let tick = 0;
  for (const it of items) {
    if (!(++tick & 255)) yield 0;
    if (!it) continue;
    if (seen.has(it.id)) { counts.twice++; continue; }   // one thing, asked once
    seen.add(it.id); counts.items++;
    if (!ngPqNum(it.w) || it.w < 0) { counts.outside++; continue; }
    const s = it.seat == null ? "" : String(it.seat);
    let k = seatIx.get(s);
    if (k == null) { seatIx.set(s, (k = seatList.length)); seatList.push(s); seatItems.push([]); }
    seatItems[k].push(it);
    const r = it.row;
    if (r == null) { isNew.add(it.id); worth.set(it.id, it.w * NG_PQ_NEW); counts.fresh++; continue; }
    // a move row carries its answer at [3] (the rating reads it there, and counts a shorter row as bad): never priced without it
    if (!ngPqRow(r) || (it.kind === "move" && r.length < 4)) { counts.badRow++; continue; }
    if (r[2] >= day) { counts.today++; continue; }    // answered today: it already counted
    if (r[0] > day) { counts.later++; continue; }     // not due yet
    const right = it.kind === "move" ? r[3] === 1 : r[1] > 1 || (ngPqNum(it.stage) && it.stage > 0);
    worth.set(it.id, it.w * (1 - ngRatingRecall(r, right, day, it.kind === "move" ? 4 : 3)));
    counts.owed++; owedList.push(it);
    (owed.get(k) || owed.set(k, []).get(k)).push(it);
  }
  const W = (it) => worth.get(it.id), byWorth = (a, b) => W(b) - W(a);
  // THE GUARD: the owed things due longest, by due day, then the input's order; `short`, those of the due longest it could
  // not take because they are not known to be answerable yet
  const byDue = owedList.map((it, i) => [it, i]).sort((a, b) => a[0].row[0] - b[0].row[0] || a[1] - b[1]), places = Math.max(0, Math.min(guard, goal));
  const kept = new Map(byDue.filter((e) => e[0].sure !== false).slice(0, places).map((e, i) => [e[0].id, i]));
  counts.short = byDue.slice(0, places).filter((e) => e[0].sure === false).length;
  const visits = [], out = [], at = new Map();
  let n = 0, fresh = 0, left = kept.size;
  const ask = (it, k) => { out.push(it.id); n++; at.set(k, (at.get(k) || 0) + 1); if (isNew.has(it.id)) fresh++; };
  // 1. WHAT IS DUE: every position that owes anything, best first, at most `cap` a visit, again until nothing is due
  const score = new Map();
  for (const [k, L] of owed) score.set(k, L.map(W).sort((a, b) => b - a).slice(0, NG_PQ_BEST).reduce((x, y) => x + y, 0));
  const order = [...score.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map((e) => e[0]);
  const plans = new Map(order.map((k) => {
    const L = owed.get(k), g = L.filter((it) => kept.has(it.id)).sort((a, b) => kept.get(a.id) - kept.get(b.id));
    const rest = L.filter((it) => !kept.has(it.id));
    return [k, [...g, ...rest.filter((it) => it.kind === "move").sort(byWorth), ...rest.filter((it) => it.kind !== "move").sort(byWorth)]];
  }));
  for (let more = true; more && n < goal;) {
    more = false;
    for (const k of order) {
      if (n >= goal) break;
      const L = plans.get(k), ids = [];
      while (L.length && ids.length < cap && n < goal) {
        const it = L.shift(), g = kept.has(it.id);
        if (!g && n + left >= goal) continue;           // the last places are the guard's
        ask(it, k); ids.push(it.id); if (g) left--;
      }
      if (ids.length) { visits.push({ seat: seatList[k] || null, ids }); more = true; }
      yield 0;
    }
  }
  // 2. NEW, ONLY WHEN NOTHING IS DUE: positions by their next new move's and next new card's worth. In THE VALUE ORDER (`value`)
  // VALUE decides first, at a position and between positions; traffic orders only equal values (zero included): a sort whose
  // ties keep the input's own traffic order. GREEDY (the owner's U244: "what's the node that mastering further increases that at
  // this time? … let's do that, then the next"): `value` may be a function of the new things asked so far, and it is asked
  // again after every position's new things, as if they were learned; the best position is then picked from what remains. With
  // `value` true (each thing's `g`) or false (no value: every value reads 0, the order before v1.340.0), picking the best
  // remaining position each time is the one sort the law always made, step for step
  if (n < goal) {
    const askedNew = [];
    let gmap = typeof value === "function" ? (yield [1, askedNew.slice()]) : null;
    const raw = (it) => (gmap ? (typeof gmap === "function" ? gmap(it) : gmap.get(it.id)) : it.g);
    const V = (it) => { const g = raw(it); return value && ngPqNum(g) && g > 0 ? g : 0; };
    // a position's new things in the order they are taken, kept until the value changes (v1.340.0: re-sorting every position,
    // "Other cards" and its thousands included, at every pick cost a phone 0.3 s a plan at 4x CPU)
    let sorted = new Map();
    const newOf = (k) => {
      let L = sorted.get(k);
      if (!L) {
        L = seatItems[k].filter((it) => isNew.has(it.id));
        if (value) L = ngPqMetFirst(L.map((it, i) => [it, i, V(it)]).sort((a, b) => b[2] - a[2] || a[1] - b[1]), (e) => e[2], known.size && ((e) => known.has(e[0]))).map((e) => e[0]);
        sorted.set(k, L);
      }
      return L;
    };
    const firstNew = (k, kind) => newOf(k).find((it) => it.kind === kind);
    const known = new Set();   // the new things he has met, asked of `met` once each: a position is sorted again at every pick
    if (value) {
      counts.valued = counts.unpriced = 0;
      for (const L of seatItems) for (const it of L) if (isNew.has(it.id)) {
        if (!(++tick & 255)) yield 0;
        const g = raw(it); if (!ngPqNum(g)) counts.unpriced++; else if (g > 0) counts.valued++;
        if (met && met(it)) known.add(it);
      }
      if (met) counts.met = known.size;
    }
    const left0 = new Set(seatList.keys()), ahead = (a, b) => a[2] > b[2] || (a[2] === b[2] && (a[1] > b[1] || (a[1] === b[1] && a[0] < b[0])));
    while (n < goal && left0.size) {
      let best = null;
      const near = [];
      for (const k of left0) {
        yield 0;
        const m = firstNew(k, "move"), c = firstNew(k, "card"), v = (m ? W(m) : 0) + (c ? W(c) : 0), g = (m ? V(m) : 0) + (c ? V(c) : 0);
        if (!(v > 0 || g > 0)) { left0.delete(k); continue; }
        const e = [k, v, g, known.has(m) + known.has(c)];
        if (e[3]) near.push(e);
        if (!best || ahead(e, best)) best = e;
      }
      if (!best) break;
      // of the positions worth within a tenth of the best, the one with more met among its next move and card (v1.423.0)
      const least = NG_PQ_NEAR * best[2];
      for (const e of near) if (e[2] >= least && (e[3] > best[3] || (e[3] === best[3] && ahead(e, best)))) best = e;
      const k = best[0];
      left0.delete(k);
      // the position's new things: up to 2 moves, then cards to 4 new things in all, never past `cap` in the day; each the best
      // remaining by value NOW, moves first, then cards. With a value function, priced again after the position (the owner's "then the next")
      const room = Math.max(0, cap - (at.get(k) || 0)), ids = [];
      const newM = newOf(k).filter((it) => it.kind === "move").length, newC = newOf(k).length - newM;
      const nm = Math.min(NG_PQ_EACH, newM), nc = Math.min(2 * NG_PQ_EACH - nm, newC);
      for (const [kind, want] of [["move", nm], ["card", nc]]) {
        for (let q = 0; q < want && ids.length < room && n < goal; q++) {
          const it = newOf(k).find((x) => (kind === "move" ? x.kind === "move" : x.kind !== "move") && !ids.includes(x.id));
          if (!it) break;
          ask(it, k); ids.push(it.id); askedNew.push(it.id);
        }
      }
      if (ids.length) {
        visits.push({ seat: seatList[k] || null, ids });
        if (typeof value === "function" && n < goal) { gmap = yield [1, askedNew.slice()]; sorted = new Map(); }
      }
    }
  }
  return { visits, guard: [...kept.keys()], asked: out, counts, n, fresh };
}

/**
 * THE APP'S RECORD AS THE LAW'S THINGS, question cards only (Stage 3). Pure.
 *   srs    {deckKey: {qh: row}}   stage {deckKey: {qh: 0..4}}   day: today's epoch day
 *   decks  the planner's deck descriptors {deckKey: {count, questions, exact, allowed}} (`_gameplanDecks`)
 *   game   the rating's game for this ruleset (`ngRatingUniverse`): {status, deckUnit, shared}
 *   seats  {deckKey: seat}: the position (Family|Top or Family|Bottom) each deck is asked at (the app's `_practiceSeats`)
 * One thing per question: its weight is the sum of its priced decks' unit weights (deck weight / card count), its row the
 * latest of its rows (the same-day tie to the smaller interval, the cloud merge's rule), its stage the highest; it is filed
 * under its HOME deck, the first of its decks that is priced, has a seat and (once loaded) still holds it. A deck's new
 * cards: the known questions with no row, and, while its cards are not loaded, up to 3 placeholders (`slot`) the page binds
 * to the deck's first unanswered cards when they land. `live` is the rating's live set when the app already holds it
 * (`_ratingLiveNow`, PR #405; never fetched here): a stored question its deck no longer has is dropped and counted
 * (`blocked`), and only a question known to be answerable is `sure` (the guard's own test). Returns {status, items,
 * counts}; status "ok" or why not. `counts.outsideDue`: due questions no deck of this ruleset's game prices.
 * MOVES (Stage 4 S0), only when the caller hands `moveSeats`:
 *   moves      the `moves` record {"<posOrd>/<role>": {"<moveOrd>" | "e" + qhash: [due, interval, last, answer, …]}}
 *   moveSeats  {"<posOrd>/<role>": "<Family>|Top" | "<Family>|Bottom"}: the position each of the game's seats is asked at,
 *              the same strings `seats` gives a card, so a position's moves and cards are one visit. A seat it does not
 *              name (the "…-Control" seats `_practiceSeats` skips) is a place the map cannot stand at: its moves are
 *              counted (`movesUnseated`), never asked loose.
 * Each dealt move is one item {id: "m:<seat>:<move>", kind: "move", seat, w: the game's own price, row, key, move}; a stored
 * value that is not a row is handed to the law as it is (a bad row, counted there), never read as new; a stored null is
 * no row (new), as the pull's merge would leave it, and met its move (not `movesUnmatched`). Counted, positive,
 * so a join that matched nothing cannot pass for a player who knows no move: `moves` (dealt moves read), `movesOutside` (a
 * null cell: not dealt there in this ruleset), `movesUnseated`, `moveRows` (rows stored) and `movesUnmatched` (rows no
 * dealt, seated move took: escapes, the other ruleset's seats, a move this build no longer deals there).
 */
export function ngPracticeItems({ day, srs, stage, decks, game, seats, live, moves, moveSeats } = {}) {
  const counts = { questions: 0, outside: 0, outsideDue: 0, unknownDeck: 0, blocked: 0, slots: 0 };
  const withMoves = moveSeats != null && typeof moveSeats === "object";
  if (withMoves) Object.assign(counts, { moves: 0, movesOutside: 0, movesUnseated: 0, moveRows: 0, movesUnmatched: 0 });
  const fail = (status) => ({ status, items: [], counts });
  if (!game || game.status !== "ok" || !(game.deckUnit instanceof Map)) return fail((game?.status !== "ok" && game?.status) || "no-game");
  if (!seats || !Object.keys(seats).length) return fail("no-seats");
  if (!decks || !Object.keys(decks).length) return fail("no-manifest");
  const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
  const unit = (dk) => (own(decks, dk) && decks[dk].allowed !== false ? game.deckUnit.get(dk) : undefined);
  // a question is live in a deck (true), gone from it (false) or not known yet (null): the rating's own reading
  // (`ngRatingShare`'s `isLive`, PR #405): a shared question's decks are the boot manifest's index, any other is looked up
  // in its deck's live set. A loaded deck's own cards say it outright.
  const L = live?.status === "ok" && live.decks instanceof Map ? live : null;
  const liveIn = (dk, qh) => {
    const S = game.shared?.get(qh);
    if (S) return S.includes(dk);
    if (!L) return null;
    const set = L.decks.get(dk);
    return set ? set.has(ngRatingQ16(qh)) : null;
  };
  const holds = (dk, qh) => own(decks, dk) && (!decks[dk].exact || (decks[dk].questions || []).includes(qh)) && liveIn(dk, qh) !== false;
  const sure = (dk, qh) => own(decks, dk) && ((decks[dk].exact && (decks[dk].questions || []).includes(qh)) || liveIn(dk, qh) === true);
  const byQ = new Map();
  for (const dk of Object.keys(srs || {})) {
    const rows = srs[dk];
    if (!rows || typeof rows !== "object") continue;
    for (const qh of Object.keys(rows)) {
      const r = rows[qh];
      if (!ngPqRow(r)) continue;
      let q = byQ.get(qh);
      if (!q) byQ.set(qh, (q = { row: r, decks: [] }));
      else if (ngRatingNewerRow(r, q.row)) q.row = r;   // the cloud merge's order, the earlier due last (SRS-R1)
      q.decks.push(dk);
    }
  }
  // the moves record's rows (S0): any stored row is an answer, so a record of moves alone is a session, never "empty"
  const mrec = withMoves && moves && typeof moves === "object" ? moves : {}, mrows = [];
  for (const st of Object.keys(mrec)) {
    const rows = mrec[st];
    if (rows && typeof rows === "object") for (const mv of Object.keys(rows)) mrows.push(st + ":" + mv);
  }
  if (withMoves) counts.moveRows = mrows.length;
  // A RECORD WITH NO ANSWER IS A PLAN TOO (PLAN2, v1.398.0; the owner's U270 a, 9 Dec 2026: "can we do all ubiquitously now
  // 'Rolls that start standing, as in a match'"). Until then it was `fail("empty")`, so a brand-new player's first day came from
  // the weak spots (a roll from Anywhere, a loss counted double) while every later day came by value from standing (VISION1). Its
  // things are all new, owed nothing, and the order prices them like anyone's. master-list.src.js reads the same builder: such a
  // record now owes 0 at every place instead of "not known", which is true. Pinned by tests/practice_queue.test.mjs and
  // e2e/journeys/plan-start-standing.spec.ts
  const st = (qh, list) => list.reduce((m, dk) => Math.max(m, (stage && stage[dk] && ngPqNum(stage[dk][qh]) && stage[dk][qh]) || 0), 0);
  // the decks a question is in, its weight and its home; null when no deck of this ruleset's game prices it
  const place = (qh, list) => {
    let w = 0, priced = false, home = null, loose = null;
    for (const dk of list) {
      const u = unit(dk);
      if (!ngPqNum(u)) continue;
      priced = true; w += u;
      if (holds(dk, qh)) { if (!home && seats[dk]) home = dk; if (!loose) loose = dk; }
    }
    return priced ? { w, deck: home || loose, seat: home ? seats[home] : null } : null;
  };
  const items = [];
  for (const [qh, q] of byQ) {
    counts.questions++;
    const list = (game.shared?.get(qh)) || q.decks;
    if (!list.some((dk) => own(decks, dk))) { counts.unknownDeck++; continue; }
    const p = place(qh, list);
    if (!p) { counts.outside++; if (q.row[0] <= day && q.row[2] < day) counts.outsideDue++; continue; }
    if (!p.deck) { counts.blocked++; continue; }      // a removed copy everywhere: it stays owed, never asked from nowhere
    items.push({ id: qh, kind: "card", seat: p.seat, w: p.w, row: q.row, stage: st(qh, list), deck: p.deck, sure: sure(p.deck, qh) });
  }
  const taken = new Set(byQ.keys());
  for (const dk of Object.keys(decks)) {
    const d = decks[dk], u = unit(dk);
    if (!ngPqNum(u) || !(d.count > 0)) continue;
    const known = [...new Set(d.questions || [])], fresh = known.filter((qh) => !taken.has(qh));
    let left = NG_PQ_SLOTS;
    for (const qh of fresh) {
      if (!left) break;
      taken.add(qh);
      const p = place(qh, (game.shared?.get(qh)) || [dk]);
      if (!p || !p.deck) continue;
      items.push({ id: qh, kind: "card", seat: p.seat, w: p.w, row: null, deck: p.deck });
      if (p.deck === dk) left--;
    }
    const pending = d.exact ? 0 : Math.min(left, Math.max(0, d.count - known.length));
    for (let i = 0; i < pending; i++) { items.push({ id: dk + "#" + i, kind: "card", seat: seats[dk] || null, w: u, row: null, deck: dk, slot: true }); counts.slots++; }
  }
  // THE MOVES (S0): every move this ruleset's game deals, at a seat the caller can ask it at, priced by the game itself
  if (withMoves) {
    const met = new Set();
    for (const [st, hand] of game.seats instanceof Map ? game.seats : []) {
      const seat = own(moveSeats, st) && typeof moveSeats[st] === "string" ? moveSeats[st] : null;
      const rows = own(mrec, st) && mrec[st] && typeof mrec[st] === "object" ? mrec[st] : null;
      for (const [mv, v] of hand) {
        counts.moves++;
        if (!ngPqNum(v)) { counts.movesOutside++; continue; }    // §3: a null cell is "not dealt here", never a price
        if (seat == null) { counts.movesUnseated++; continue; }  // no place on the map to ask it: never asked loose
        const has = !!rows && own(rows, mv), r = has ? rows[mv] : null;   // a stored null met its move: read as no row (new)
        if (has) met.add(st + ":" + mv);
        items.push({ id: "m:" + st + ":" + mv, kind: "move", seat, w: v, row: r, key: st, move: mv });
      }
    }
    counts.movesUnmatched = mrows.filter((k) => !met.has(k)).length;
  }
  // TRAFFIC ORDER, a strict total order: heaviest first, then the id (content)
  items.sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { status: "ok", items, counts };
}

/**
 * THE DAY'S ROWS, in the shape today's Practice page already plays (one row per deck, in visit order). Pure.
 * Returns {status, rows, visits, counts, law}: `rows` [{key, seat, visit, questions, owed, pending, count}], `visits`
 * [{seat, keys}], one a position (a position the law visited twice is one position on the page, its rows together),
 * `counts` {built: the builder's, law: the law's, asked, askedNew}.
 * With `moveSeats` handed in (S0), the asked moves are NOT deck rows: each visit also lists its moves (`visits[i].moves`, in
 * the law's order, before its cards as the law asks them) and `moves` lists them all in order, [{id, key, move, seat, visit,
 * owed}], `owed` true for a move with a row (due), false for a new one; `counts.askedMoves` counts them. Without it, no
 * field is added anywhere: the page's shape is today's.
 */
export function ngPracticeOrder({ day, goal, srs, stage, decks, game, seats, live, moves, moveSeats, flow, mastery, lam = NG_PQ_LOSS,
  start = NG_PQ_START, lazy = false, ready, more = false, rolled, stood } = {}) {
  const built = ngPracticeItems({ day, srs, stage, decks, game, seats, live, moves, moveSeats });
  if (built.status !== "ok") return { status: built.status, rows: [], visits: [], counts: { built: built.counts } };
  ngPqCounts.plans++;
  // THE VALUE ORDER (v1.340.0): asked for by handing `flow` (the app's FLOW score: its kernel, and its personal
  // policy once the player has rolled; null while FLOW is cold) and `mastery`; only NEW things read it, and only when nothing
  // is due. THE VALUE, ONCE PER MASTERY (the orchestrator's ruling on the phone cost: 0.5–0.8 s a plan at 4× CPU): the solves
  // are kept (`ngPqMemo`) for the player's mastery as it is (`mk`, every deck's, and the policy it was priced under),
  // so a plan built again with nothing learned in between costs no solve, and the law runs ONCE, with them. A solve is kept as
  // its PRICER (`ngPracticeValue`'s `price`), never as a table of the ids it met, so a thing that appears after it (a deck's
  // cards landing) is priced when read (BLEND1's reader, F2), and `value.counts` is tallied over the things as they are now. LAZY (the app's way): a plan that needs a solve the memo
  // does not hold is the traffic order NOW, said ("pending"), and the solves run later, one a task after the frame
  // (`ngPqWarm`), never inside the call that asked; `ready` is called when they are in. Not lazy (units, research): solved
  // here. GREEDY: priced again after every position's new things, as if they were learned. `value.status`: "ok", "unused"
  // (nothing new today), "pending", "first" (the first price in, the rest on its way), or why not ("no-flow", "no-start").
  const byId = new Map(built.items.map((it) => [it.id, it])), record = (status, counts = null) => ({ status, lam, start, counts });
  const goal0 = Math.max(0, goal), plain = () => ngPracticeVisits({ items: built.items, day, goal: goal0 });
  let law = null, value = record("unused"), base = null, met = null, canPrice = false, morePending = false;
  const K = flow?.kernel;
  if (flow === undefined) law = plain();
  else if (ngPqNoFlow(K, mastery)) { law = plain(); if (law.fresh > 0) value = record("no-flow"); }
  else if (ngFlowStart(K, { posId: start }).miss) { law = plain(); if (law.fresh > 0) value = record("no-start"); }
  else {
    // the key: the mastery's fingerprint, and the personal policy's once the player has rolled (its CONTENT: the FLOW score is
    // rebuilt after every answer with a policy object of its own, and the same policy must keep its solves)
    canPrice = true;   // a kernel holding the start: a value can be priced here (gameplan.src.js: More new cards promises it only then)
    const m = ngPqMasteryOf(K, mastery), pi = flow.personal?.pi, mk = ngPqKey(m) + (pi ? "/" + ngPqKey(pi) : "");
    met = ngPqMet(K, rolled, stood);
    const job = { K, flow, game, lam, start, mk, m, day, goal: goal0, items: built.items, ready, byId, met };
    const M0 = ngPqMemoFor(job, false);
    if (M0 && M0.moreFailed) canPrice = false;   // More's price failed for this mastery: no plan promises it again until it moves
    const memo = ngPqMemoFor(job, !lazy);
    // COUNT ONLY (`lazy` 2: the drawer row's count, the warm-up after an answer): the plain law, today's cost; it only sees to it
    // that the value is being priced for this mastery, never reads it
    if (lazy === 2) {
      law = plain();
      if (law.fresh > 0) {
        value = record("skipped");
        if (!memo || memo.whole !== (met ? met.n : 0)) ngPqWarm(job);
      }
    }
    // THE FIRST PRICE DEALS THE DAY (v1.424.4): the walk asks a price before any new thing (the memo's ""), and the day's first new
    // place hangs on that one alone; each later place on one more. With "" in and the rest still being priced, the later places
    // come by "" too, said (`value.status` "first"), and the warm-up goes on. So the page's first card is the whole price's first card
    // after one solve of about five (tests/plan_first_price.test.mjs), and nobody sees traffic's first card replaced
    let asked = false, rough = false;
    const fromMemo = (askedIds) => {
      asked = true;
      const k = askedIds.join("\n"), g = memo?.solves.get(k);
      if (g) return g;
      if (lazy) { const p0 = memo?.solves.get(""); if (!p0) throw NG_PQ_MISS; rough = true; return p0; }
      const v = ngPqSolve(job, askedIds);
      if (v.status !== "ok") throw NG_PQ_MISS;
      memo.solves.set(k, v.price);
      return v.price;
    };
    if (!law && (memo || !lazy)) {
      try {
        law = ngPracticeVisits({ items: built.items, day, goal: goal0, value: fromMemo, met });
        if (asked) {
          const c = { valued: 0, zero: 0, negative: 0, unmatched: 0 }, p0 = memo.solves.get(""), seen = new Set();
          for (const it of built.items) if (it.row == null && !seen.has(it.id)) { seen.add(it.id); p0(it, c); }
          value = { ...record(rough ? "first" : "ok", c), solves: memo.solves.size };
          if (rough) ngPqWarm(job);
          // ONE NEW CARD OF A DECK, AT THE SAME PRICE (PLAN2): what a card of any deck adds to the value of a roll from the same
          // start (win − λ·loss, `NG_PQ_LOSS`), from the solve before today's new things (no solve of its own). "More new cards" reads it
          // (gameplan.src.js, `ngGameplanWorth`), so the decks it adds prepare for the same roll as today's
          base = p0;
        }
      } catch (e) { if (e !== NG_PQ_MISS) throw e; law = null; }
    }
    if (!law) {
      law = plain();
      if (law.fresh > 0) {
        value = record("pending");
        ngPqWarm(job);
      }
    }
    // "MORE NEW CARDS" ON A DAY THAT PRICED NOTHING (PLAN2, v1.398.0): a day of reviews needs no value (v1.340.0: it is priced
    // only when new material is reached; e2e/journeys/practice-order.spec.ts pins "not one value was priced" at its open), so
    // its More new cards would be the weak spots. `more` asks for the solve before any new thing (the memo's ""): it prices every
    // deck as today's new things are priced. Only the app's More new cards passes it (app.src.jsx `planSummary`'s `more`: the
    // button first in view, or its press). LAZY, AS EVERY SOLVE IS (round 2, the reader's M2; the orchestrator's ruling, 9 Dec
    // 2026: the 1 Dec rule stands, no plan solves inside a tap): a memo without it starts its warm-up (`ngPqWarm`, `more`: one
    // solve, in slices after the frame) and says so (`morePending`); `ready` is called when it is in, or when it failed
    // (`moreFailed`: kept for this mastery, so the words fall back to the weak spots, said, and nothing is tried again in a
    // loop). A full warm-up already running for this mastery holds "" too, and the request waits on it. Not lazy (units): here
    if (more && !base) {
      const M = ngPqMemoFor(job, true);
      base = M.solves.get("");
      if (!base && !M.moreFailed) {
        if (lazy) { morePending = true; ngPqWarm({ ...job, more: true }); }
        else { const v = ngPqSolve(job, []); if (v.status === "ok") M.solves.set("", (base = v.price)); else M.moreFailed = true; }
      }
    }
  }
  const withMoves = moveSeats != null && typeof moveSeats === "object";
  const visits = [], seatVisit = new Map(), rows = new Map(), asks = [];
  const put = (id, v) => {
    const it = byId.get(id);
    if (it.kind === "move") { visits[v].moves.push(id); asks.push({ id, key: it.key, move: it.move, seat: it.seat, visit: v, owed: it.row != null }); return; }
    let r = rows.get(it.deck);
    if (!r) rows.set(it.deck, (r = { key: it.deck, seat: it.seat, visit: v, questions: [], owed: [], pending: 0, at: rows.size }));
    if (it.slot) r.pending++; else r.questions.push(id);
    if (it.row) r.owed.push(id);
    if (!visits[r.visit].keys.includes(r.key)) visits[r.visit].keys.push(r.key);
  };
  for (const v of law.visits) {
    if (!seatVisit.has(v.seat)) seatVisit.set(v.seat, visits.push(withMoves ? { seat: v.seat, keys: [], moves: [] } : { seat: v.seat, keys: [] }) - 1);
    for (const id of v.ids) put(id, seatVisit.get(v.seat));
  }
  const list = [...rows.values()].sort((a, b) => a.visit - b.visit || a.at - b.at)
    .map(({ at, ...r }) => ({ ...r, count: r.questions.length + r.pending }));
  // `lawVisits`: each visit the law made, its position and its size (at most 6), before the page folds a second visit of a
  // position into its first (ANKI1-R1, the reader's finding 4: the page then shows them all, in order)
  return { status: "ok", rows: list, visits, counts: { built: built.counts, law: law.counts, asked: law.n, askedNew: law.fresh,
    lawVisits: law.visits.map((v) => [v.seat, v.ids.length]), ...(withMoves ? { askedMoves: asks.length } : {}) }, law,
    ...(withMoves ? { moves: asks } : {}), ...(flow !== undefined ? { value } : {}), ...(base ? { deckValue: (dk) => base({ kind: "card", deck: dk }) } : {}), ...(met ? { met } : {}), ...(more ? { moreAsked: true } : {}),
    ...(canPrice ? { canPrice } : {}), ...(morePending ? { morePending } : {}) };
}

// ── THE VALUE'S MEMO AND ITS WARM-UP (v1.340.0) ──────────────────────────────────────────────────────────────────────
// ONE memo: the solves of the last mastery priced (a player has one mastery at a time; a ruleset flip is a new kernel, a new
// memo; a roll that changes the player's policy, a new `pi`). Keyed inside by the new things already asked today ("\n"-joined
// ids), as the greedy law asks them; each holds a PRICER, so the things it prices are the ones there when it is read.
let ngPqMemo = null, ngPqJob = null, ngPqGen = 0;
const NG_PQ_MISS = { miss: true };
// what the journeys and units read (positive, so "never priced" is a number they can see is zero while plans were built)
const ngPqCounts = { plans: 0, solves: 0, warmed: 0, slices: 0, sliceMax: 0, failed: 0 };
export function ngPracticeCounts() { return { ...ngPqCounts, gen: ngPqGen, pending: !!ngPqJob }; }
// the memo's generation: a warm-up that lands bumps it, and the planner's own memo keys on it
export function ngPracticeValueGen() { return ngPqGen; }
// no kernel yet, or no mastery to read: nothing can be priced
const ngPqNoFlow = (K, mastery) => !K?.n || !(K.deckIdx instanceof Map) || typeof mastery !== "function";
function ngPqMasteryOf(K, mastery) {
  const m = new Float64Array(K.deckKeys.length);
  for (let k = 0; k < m.length; k++) { const v = Number(mastery(K.deckKeys[k])); m[k] = ngPqNum(v) ? Math.max(0, Math.min(NG_FLOW_MCAP, v)) : 0; }
  return m;
}
// the mastery's own fingerprint (fnv-1a over the figures): the same mastery, the same solves. The policy's too (an array of
// per-state rows: `join` writes every figure of every row)
function ngPqKey(m) {
  let h = 0x811c9dc5;
  const s = Array.prototype.join.call(m, ",");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h + ":" + m.length;
}
function ngPqMemoFor(job, make) {
  const M = ngPqMemo;
  if (M?.K === job.K && M.lam === job.lam && M.start === job.start && M.mk === job.mk) return M;
  if (!make) return null;
  return (ngPqMemo = { K: job.K, lam: job.lam, start: job.start, mk: job.mk, solves: new Map() });
}
// one solve at the job's snapshot of mastery (never the app's mastery as it is when the solve runs), as steps: its pricer alone
function ngPqSolveSteps(job, asked) {
  const m = job.m, idx = job.K.deckIdx;
  return ngPqValueSteps({ items: job.items, flow: job.flow, game: job.game, lam: job.lam, start: job.start, table: false,
    mastery: (k) => { const i = idx.get(k); return i == null ? 0 : m[i]; }, learned: asked.map((id) => job.byId.get(id)) });
}
function ngPqSolve(job, asked) { return ngFlowRun(ngPqSolveSteps(job, asked)); }
const ngPqLater = (f) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => setTimeout(f, 0)) : setTimeout(f, 0));
const ngPqNow = () => (typeof performance === "object" && performance.now ? performance.now() : Date.now());
// THE WARM-UP, IN SLICES (fix-plan-warmup; the orchestrator's ruling, 1 Dec 2026: on a phone slowed 4x it ran as tasks of 0.24
// to 1.2 s, and a tap that landed in one waited for it). ONE walk of the greedy law (`ngPqLaw`), which stops wherever it needs
// a value: the memo answers it, or a solve is made, FLOW's adjoint a ply at a time (`ngFlowAdjointSteps`). The walk runs
// NG_PQ_SLICE ms of the page's clock a task, then gives the page back (its first slice after the frame, every next one a task
// of its own), so a tap waits at most a slice and the step in hand (one ply; one position's things sorted). Waiting a frame per
// slice made it 11 to 17 s on that phone, whose page draws ~0.1-0.4 s a frame at 4x CPU. Every slice is timed: `ngPracticeCounts()` gives
// `slices` and `sliceMax` (ms), positive, so a warm-up that never ran is a 0 a test can see. When the walk is through, the
// memo is whole and `ready` is called once. A newer job (another mastery, other things) replaces an older one; a solve the
// memo already holds is never made again. Measured: reports/planner.md, "fix-plan-warmup". Pinned by
// e2e/journeys/practice-order.spec.ts ("the value warms up in slices…") and tests/plan_blend.test.mjs ("lazy: …").
export const NG_PQ_SLICE = 10;
const ngPqAsk = () => null;   // the law asks for each value (a function, so it yields); the warm-up answers
// MORE NEW CARDS' OWN JOB (`job.more`, round 2's M2): the one solve before any new thing, in the same slices
function* ngPqMoreSteps(job) {
  const memo = ngPqMemoFor(job, true);
  if (memo.solves.get("")) return true;
  const v = yield* ngPqSolveSteps(job, []);
  if (v.status !== "ok") return false;
  memo.solves.set("", v.price);
  return true;
}
// it failed (priced nothing, or threw): kept for this mastery, the plans built again (`ngPqGen`), and `ready` told, so a press
// waiting on it is answered (the weak spots, said) instead of waiting for good
function ngPqMoreFailed(job, later) {
  const M = ngPqMemoFor(job, false);
  if (M) M.moreFailed = true;
  ngPqGen++; ngPqCounts.failed++;
  if (typeof job.ready === "function") { if (later) setTimeout(job.ready, 0); else job.ready(); }
}
function* ngPqWarmSteps(job) {
  const memo = ngPqMemoFor(job, true), law = ngPqLaw({ items: job.items, day: job.day, goal: job.goal, value: ngPqAsk, met: job.met });
  let r = law.next();
  while (!r.done) {
    let reply;
    if (Array.isArray(r.value)) {
      const k = r.value[1].join("\n");
      reply = memo.solves.get(k);
      if (!reply) {
        const v = yield* ngPqSolveSteps(job, r.value[1]);
        if (v.status !== "ok") return false;   // a solve that prices nothing ends the job: a later plan may start one again
        memo.solves.set(k, (reply = v.price));
        if (!k) job.first = true;   // the first price is in: `ready` is called for it too, the walk goes on
      }
    } else yield 0;
    r = law.next(reply);
  }
  memo.whole = job.met ? job.met.n : 0;
  return true;
}
function ngPqWarm(job) {
  const J = ngPqJob;
  // one walk per mastery: a full warm-up holds More's "" first, so a `more` job waits on it; a full one replaces a `more` job (it
  // prices that and the rest). A WALK UNDER WAY IS NEVER STARTED AGAIN for the same mastery (v1.424.4): every plan lists the things
  // anew, so each one (the press on Practice too) threw away the solve in hand, the one the first card waits for. A plan whose
  // things, goal or day the walk did not have finds a price missing when it ends, and starts the next one
  if (J && J.mk === job.mk && J.K === job.K && J.lam === job.lam && J.start === job.start && (!J.more || job.more)) { J.ready = job.ready || J.ready; return; }
  ngPqJob = job;
  const steps = job.more ? ngPqMoreSteps(job) : ngPqWarmSteps(job);
  // a slice is timed whole: its steps and, in the last, `ready` (the app's repaint runs inside the task it times)
  const slice = () => {
    if (ngPqJob !== job) return;
    const t0 = ngPqNow();
    let r;
    try { do r = steps.next(); while (!r.done && ngPqNow() - t0 < NG_PQ_SLICE); }
    catch (e) { ngPqJob = null; if (job.more) ngPqMoreFailed(job, true); throw e; }
    if (job.first) { job.first = false; if (!r.done) { ngPqGen++; if (typeof job.ready === "function") job.ready(); } }
    if (!r.done) setTimeout(slice, 0);   // the next slice: a task of its own, input and the page's frames between; not a frame each
    else {
      ngPqJob = null;
      if (r.value) { ngPqGen++; ngPqCounts.warmed++; if (typeof job.ready === "function") job.ready(); }
      else if (job.more) ngPqMoreFailed(job);
    }
    const dt = ngPqNow() - t0;
    ngPqCounts.slices++;
    if (dt > ngPqCounts.sliceMax) ngPqCounts.sliceMax = dt;
  };
  ngPqLater(slice);
}

// a kernel's technique decks by share ordinal, built once per kernel (the kernel is rebuilt on a ruleset flip)
const ngPqTechAt = new WeakMap();
function ngPqTech(K) {
  let t = ngPqTechAt.get(K);
  if (!t) {
    t = new Map();
    for (const hand of K.hands || []) for (const a of hand) if (a?.ord >= 0 && a.deck >= 0 && !t.has(a.ord)) t.set(a.ord, a.deck);
    ngPqTechAt.set(K, t);
  }
  return t;
}

/**
 * THE VALUE OF EACH NEW THING (v1.340.0, THE VALUE ORDER above): what a right answer to it adds to `win − λ·loss` over a
 * roll from `start`, from FLOW's exact adjoint at the player's mastery. Pure. `flow` is the app's FLOW score ({kernel,
 * personal}: the kernel of this ruleset's game, and the player's own policy once they have rolled), `mastery` the app's
 * `mastery(deckKey)` (the game's: answers and known moves, 0..0.15), `game` the rating's game (a seat's dealt hand, for a
 * move's share of its seat). `lam` 0 prices the chance of winning alone; 1 (`NG_PQ_LOSS`, LOSS4) a win +1, a loss -1.
 * Returns {status, g: Map(id → value), counts}:
 * status "ok", "no-flow" (no kernel yet) or "no-start" (the kernel holds no seat of `start`); counts (positive, so a join
 * that met nothing cannot pass for a world of zero values; they read g, before the share is added): `valued` things above 0, `zero`, `negative` (FLOW's
 * backfiring class: they count 0 in the order), `unmatched` (a card's deck or a move's technique the kernel does not hold).
 * `price(thing, counts?)`: the same value for ANY new thing, worked out when asked (the memo keeps this, never `g`).
 * `share` (v1.423.0): how much of a thing's share of the game its price takes in (`NG_PQ_SHARE`); 0 prices g alone.
 * `learned`: things to count as answered right before pricing (the plan's own greedy pass: what it has already asked today).
 */
export function ngPracticeValue(o) { return ngFlowRun(ngPqValueSteps(o)); }
// the same, as steps (FLOW's adjoint yields after every ply): the warm-up prices in slices. `table` false: the pricer alone (no
// `g` and no `counts`, which a memo never reads)
function* ngPqValueSteps({ items = [], flow, mastery, game, lam = NG_PQ_LOSS, start = NG_PQ_START, learned = [], table = true, share = NG_PQ_SHARE } = {}) {
  const counts = { valued: 0, zero: 0, negative: 0, unmatched: 0 };
  const K = flow?.kernel;
  if (ngPqNoFlow(K, mastery)) return { status: "no-flow", g: null, counts };
  const st = ngFlowStart(K, { posId: start });
  if (st.miss) return { status: "no-start", g: null, counts };
  const m = ngPqMasteryOf(K, mastery);
  // GREEDY: things the plan has already asked today count as learned, exactly as a right answer would count (a card one step on
  // its deck; a move its technique deck to the cap and its seat's share), so the next pick is priced from there
  const tech0 = ngPqTech(K), handN = (it) => { const h = game?.seats instanceof Map ? game.seats.get(it.key) : null; let n = 0; if (h) for (const x of h.values()) if (ngPqNum(x)) n++; return n; };
  for (const it of learned) {
    if (!it) continue;
    if (it.kind === "move") {
      const kt = tech0.get(Number(it.move)), kp = K.deckIdx.get(it.seat), n = handN(it);
      if (kt != null) m[kt] = NG_FLOW_MCAP;
      if (kp != null && n) m[kp] = Math.min(NG_FLOW_MCAP, m[kp] + NG_FLOW_MCAP / n);
    } else { const k = K.deckIdx.get(it.deck); if (k != null) m[k] = Math.min(NG_FLOW_MCAP, m[k] + NG_PQ_STEP); }
  }
  const pi = flow.personal?.pi || null;
  ngPqCounts.solves++;
  const grad = (yield* ngFlowAdjointSteps(K, m, lam, NG_FLOW_H, pi, st.d0)).grad;
  const head = (k) => Math.max(0, NG_FLOW_MCAP - m[k]), tech = ngPqTech(K), g = new Map(), all = game?.total > 0 ? share / game.total : 0;
  // THE PRICER (v1.340.0, BLEND1's reader, F2): a thing's value from this solve's per-deck gradient, worked out when it is
  // READ, so a thing that exists only after the solve (a deck whose cards landed: its "dk#i" placeholders became question
  // ids; the answer mode adding moves) is priced like the rest, never read as a missing 0. `c`, when given, is tallied
  const price = (it, c) => {
    let v = 0;
    if (it.kind === "move") {
      const kt = tech.get(Number(it.move)), kp = K.deckIdx.get(it.seat), n = handN(it);
      if (kt == null) { if (c) c.unmatched++; } else v += grad[kt] * head(kt);             // the technique deck, to the cap
      if (kp != null && n) v += grad[kp] * Math.min(NG_FLOW_MCAP / n, head(kp));             // its seat's share
    } else {
      const k = K.deckIdx.get(it.deck);
      if (k == null) { if (c) c.unmatched++; }
      else v = grad[k] * Math.min(NG_PQ_STEP, head(k));
    }
    if (c) { if (v > 0) c.valued++; else if (v < 0) c.negative++; else c.zero++; }
    // half its share of the game (v1.423.0); a deck asked about with no card named (More new cards) weighs one of its cards
    const w = it.w == null && all ? game.deckUnit.get(it.deck) : it.w;
    return ngPqNum(w) ? v + all * w : v;
  };
  if (table) for (const it of items) if (it && it.row == null && !g.has(it.id)) g.set(it.id, price(it, counts));   // new things only, once
  return { status: "ok", g, counts, price };
}
