// THE VALUE ORDER (v1.340.0, BLEND1; the owner's U230 c and U243, 1 Dec 2026) — what Master the game's NEW material comes by:
// the gain a right answer brings to `win − λ·loss` over a roll from standing, the way the player plays (FLOW's exact adjoint),
// traffic ordering only equal values. λ is 1 since v1.402.0 (LOSS4; the owner, 14 Dec: "a loss is like -1 and a win is +1", no
// setting): the gain in the chance to win less the gain in the chance to lose; 0 from v1.382.0 (U267 a, win chance only), and 3
// until then (U229 c). neural/src/practice-queue.src.js (`ngPracticeValue`, `ngPracticeVisits({value})`,
// `ngPracticeOrder({flow, mastery})`), the planner's words (neural/src/gameplan.src.js) and the app's join (`planSummary`).
//
// Since v1.423.0 (THE DEEPER PLAN) a new thing's price is that gain PLUS half its share of the game, and what the player has met
// comes first among near equals: tests/plan_deeper.test.mjs pins both. What this file says of FLOW's gain alone asks for it
// (`share: 0`).
//
// Part 1 pins the law on worlds priced by hand. Part 2 pins the value against FLOW itself on the real wire. Part 3 pins the
// app's join and its seven sample players (PLAN2's six and the owner's "chink in your armor"): what is due never moves, a cold
// FLOW is today's order named, and their first 20 new things are frozen in tests/artifacts/plan_value_first20.json (content
// moves them: regenerate with PLAN_VALUE_UPDATE=1 node --test tests/plan_blend.test.mjs, and say in the PR what moved).
// Part 4 pins YOUR DEFENCE of a finish in FLOW (U244): a Defender deck carries value, the browser adjoint is its derivative
// (the Python twin's is checked by `validate:flow`), and a strong player who cannot escape mount or side control is asked those
// escapes first.
//
// MUTANTS (BLEND1), each applied alone to a clean tree and run against this file; each turned the NAMED test red:
//   V1  the value term dropped (the law ignores `g`: traffic again)          → "by value first; traffic only between equal values"
//                                                                             and "the six players' first 20 new things are frozen"
//   V2  λ ignored (the adjoint always solved at λ 2)                         → "a card's value is FLOW's gain from standing, at its λ"
//   V3  the start ignored (the adjoint from a uniform start)                 → the same
//   V4  a negative value read as positive (|g|)                              → "a negative value waits behind every positive one…"
//   V5  the app hands no FLOW (planSummary without `flow`)                   → "the app prices new things by value, and says so"
//   V6  the value also reorders what is due (owed worth × value)             → "what is due never moves"
//   V7  the opponent's finish ignores your defence (ngFlowOppP returns p0)    → "your defence of a finish is priced in FLOW…" and
//                                                                             "the chink in your armor…"
//   V8  greedy off (the value function priced once, never again)            → "greedy: the value is asked again after every position's new things…"
//   V9  the app's plan solved in the call (not lazy)                         → "lazy: no plan solves in the call that asked…"
//   V10 the memo ignores mastery (an old value served after an answer)       → the same
//   V11 the value priced up front, before the day is known to reach new material
//                                                                             → e2e/journeys/practice-order.spec.ts "opening with due cards
//                                                                               never prices the value…" (built into the bundle; two
//                                                                               weaker forms survived there, recorded in its comment)
//   V12 the row's count reads the value (count mode as the open path)          → "lazy: …" ("the count reads no value")
// MUTANTS (v1.340.0, BLEND1's reader, F1 and F2), the same way; and the PR's head before the fixes (3f0ec6dd6: flow.src.js and
// practice-queue.src.js as they were) turned both new tests red:
//   V13–V15 (the weak spots priced no defence, F1) are retired by U248: the weak spots now price it (below)
//   V16 the memo keeps the table of ids it priced, not the pricer (both paths)           → "a deck whose cards land after the value
//                                                                                          was priced…" (its plan is not the plan
//                                                                                          priced afresh)
//   V17 the policy keyed by its object, not its content (a new key every build)         → the same ("…its solves are kept")
//   V18 the policy not in the memo's key                                                → the same ("a policy not priced yet…")
//
// MUTANTS (U248, weak spots for every node), the same way:
//   U1  the defence read as 0 again in the weak spots (F1's block back)      → "weak spots hold every node the engine prices…"
//   U2  one row per family again (`Mount|Top` hides `Mount|Bottom`)          → the same
//   U3  My weak spots' old rule (the leaking tier, widened only below 3)     → "My weak spots opens on the first 8 places…"
//   U4  the places stop at the first untiered row                            → the same (tiers relabelled)
//   U5  a move's chance reads the weak spots                                 → "no odds number moves…"
//   U8  the listing depth dropped (the list ends at the 40% cut; #498's reader, F1) → "a player near the top of the game keeps a list…"
//   U9  the line names the top tier's first two, whatever their cards (F3)  → "the stored line's second name brings a card…"
//   U10 the worth builder's More new cards dedupe dropped (gameplan.src.js)   → "More new cards on the worth plan…"
//   U11 a deck's grades counted as its cards before it loads (round 2, R2-1)   → "the stored line's second name…" (the stale grade)
// MUTANTS (v1.382.0, LOSS3: win chance only, the owner's U267 a), the same way:
//   W1  the loss weight back at 3 (practice-queue.src.js NG_PQ_LOSS)        → "a card's value is FLOW's gain from standing…" (the
//                                                                             value with no λ is the win-only gradient), "the app
//                                                                             prices new things by value, and says so" and "the six
//                                                                             players' first 20 new things are frozen"
//   W2  the words back (", a loss counting as 3 wins" after "the way you play") → "the app prices new things by value, and says so"
//                                                                             and e2e/journeys/gameplan-learning-loop.spec.ts
// MUTANTS (v1.402.0, LOSS4: a win +1, a loss -1, the owner's answer to U281, 14 Dec), the same way:
//   W3  the weight back at 0 (v1.382.0's win chance only)                    → "a card's value is FLOW's gain from standing…", "the app
//                                                                             prices new things by value, and says so", "the six
//                                                                             players' first 20 new things are frozen" and (since the
//                                                                             reader's L1) "the value order raises the chance of winning…"
//   W4  the two sentences back to "the ones that most raise your chance of     → "the app prices new things by value, and says so" and "More new
//       winning a roll from standing first" (false at λ 1: the reader's M1)       cards come by value from standing…"
// NOT COVERED here: the page in a browser (the Master-the-game journeys read the plan's words: e2e/journeys/srs-due.spec.ts,
// practice-page.spec.ts, gameplan-learning-loop.spec.ts); how long one solve takes on a phone (16 ms in node on the build box).
//
// Run: node --test tests/plan_blend.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { ngPracticeVisits, ngPracticeOrder, ngPracticeItems, ngPracticeValue, ngPracticeCounts, NG_PQ_LOSS, NG_PQ_START } from "../neural/src/practice-queue.src.js";
import { gameplanAppSource, gameplanRuntime } from "./_gameplan_harness.mjs";
import {
  ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngFlowAdjoint, ngFlowV0, NG_FLOW_H, NG_FLOW_MCAP, NG_FLOW_DEF_LO,
} from "../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(HERE, "..", p);
const DIR = R("source/quartz/static/neural");
const D = 20000;
const card = (id, seat, w, g, row = null) => ({ id, kind: "card", seat, w, g, row, stage: 1 });
const ago = (since, ivl) => [D - since + ivl, ivl, D - since];

// ── Part 1: the law, by hand ──────────────────────────────────────────────────────────────────────────────────────────

test("by value first; traffic only between equal values", () => {
  // A is the heaviest place (traffic 10) but worth little to winning (0.1); B is light (1) and worth most (0.5); C and D are
  // worth nothing to winning (a deck past the cap) and wait, by traffic, behind every valued thing
  const items = [card("a", "A|Top", 10, 0.1), card("c", "C|Top", 5, 0), card("d", "D|Top", 2, 0), card("b", "B|Top", 1, 0.5)];
  const today = ngPracticeVisits({ items, day: D, goal: 20 });
  assert.deepEqual(today.visits.map((v) => v.seat), ["A|Top", "C|Top", "D|Top", "B|Top"], "without value: traffic, as before");
  const v = ngPracticeVisits({ items, day: D, goal: 20, value: true });
  assert.deepEqual(v.visits.map((x) => x.seat), ["B|Top", "A|Top", "C|Top", "D|Top"]);
  assert.equal(v.counts.valued, 2, "the things priced above 0 are counted");
  // at one position: by value, and two equal values keep their traffic order
  const at = ngPracticeVisits({ items: [card("x1", "X|Top", 9, 0.2), card("x2", "X|Top", 8, 0.7), card("x3", "X|Top", 7, 0.2),
    card("x4", "X|Top", 1, 0.9)], day: D, goal: 20, value: true });
  assert.deepEqual(at.asked, ["x4", "x2", "x1", "x3"]);
});

test("a negative value waits behind every positive one, and is never hidden", () => {
  // FLOW's backfiring class: drilling it lowers the result. It counts 0, so traffic orders it among the zeros
  const items = [card("neg", "N|Top", 10, -0.4), card("pos", "P|Top", 1, 0.01), card("zero", "Z|Top", 3, 0)];
  const v = ngPracticeVisits({ items, day: D, goal: 20, value: true });
  assert.deepEqual(v.visits.map((x) => x.seat), ["P|Top", "N|Top", "Z|Top"]);
  assert.ok(v.asked.includes("neg"), "asked, behind the valued thing");
});

test("what is due never moves", () => {
  // due things are worth traffic × forgetting, whatever their value; the value is read for NEW things only
  const items = [card("o1", "O|Top", 5, 0.9, ago(30, 7)), card("o2", "P|Top", 1, 0.0, ago(40, 7)), card("n1", "Q|Top", 1, 0.9),
    card("n2", "S|Top", 9, 0.1)];
  const off = ngPracticeVisits({ items, day: D, goal: 20 }), on = ngPracticeVisits({ items, day: D, goal: 20, value: true });
  const owedPart = (r) => r.visits.filter((x) => x.ids.some((id) => id.startsWith("o")));
  assert.deepEqual(owedPart(on), owedPart(off), "the due visits are the same visits, in the same order");
  assert.deepEqual(on.guard, off.guard);
  assert.deepEqual(on.visits.slice(-2).map((x) => x.seat), ["Q|Top", "S|Top"], "then new things, by value");
  assert.deepEqual(off.visits.slice(-2).map((x) => x.seat), ["S|Top", "Q|Top"]);
});

test("greedy: the value is asked again after every position's new things, as if they were learned", () => {
  // three positions, two new cards at the first. Learning them makes b1 worth nothing more (say, the same deck reaches its cap) and
  // c1 worth more; a value read once asks b1 third, the greedy one c1. (Until v1.423.0 this ran the switch the app never set, priced
  // again after every single thing.)
  const items = [card("a1", "A|Top", 1), card("a2", "A|Top", 1), card("b1", "B|Top", 1), card("c1", "C|Top", 1)];
  const calls = [];
  const value = (asked) => {
    calls.push(asked.slice());
    const learnedA1 = asked.includes("a1");
    return new Map([["a1", 0.9], ["a2", 0.8], ["b1", learnedA1 ? 0 : 0.5], ["c1", learnedA1 ? 0.8 : 0.3]]);
  };
  const greedy = ngPracticeVisits({ items, day: D, goal: 20, value });
  assert.deepEqual(greedy.asked, ["a1", "a2", "c1", "b1"], "priced again after the first position: c1 before b1");
  assert.deepEqual(calls.map((c) => c.length).slice(0, 3), [0, 2, 3], "asked once before the first new thing, then after each position, never between a1 and a2");
  const once = ngPracticeVisits({ items: items.map((it) => ({ ...it, g: value([]).get(it.id) })), day: D, goal: 20, value: true });
  assert.deepEqual(once.asked, ["a1", "a2", "b1", "c1"], "a value read once keeps its first order");
});

// ── the real wire: an app built the way flow.test.mjs builds it, with the curriculum (the rating's weights) ──────────
const j = (f) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const WIRE = j("graph-data.json"), MANIFEST = j("flashcards/_index.json"), CURR = j("curriculum.json");
const Comp = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${gameplanAppSource}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) },
  ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);
function app(frame, rec = {}) {
  const a = Object.create(Comp.prototype), store = {};
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {}; a.noteChallenges = () => {};
  a.get = (k, d) => (k in store ? store[k] : d); a.set = (k, v) => { store[k] = v; };
  a.fx = (n, d) => a.beats.push([n, d]); a._refreshGameplanUI = () => {};
  a._giMode = frame; a.ingest(JSON.parse(JSON.stringify(WIRE))); a._ingestDeckManifest(JSON.parse(JSON.stringify(MANIFEST)));
  a.curriculum = JSON.parse(JSON.stringify(CURR));
  a.prep = rec.prep || {}; a.stage = rec.stage || {}; a.rec = {}; a.srs = rec.srs || {}; a.moves = rec.moves || {}; a._movesRev = rec.moves ? 1 : 0; a.flow = {}; a._exploredKeys = new Set(); a._days = {};
  a.setGameplanRuntime(gameplanRuntime);
  return a;
}
// THE APP IS LAZY (v1.340.0): its first plan for a mastery not yet priced is the traffic order, "pending", and the solves run
// after (setTimeout here: no frames in node). `settled` asks again until they are in, as the page's `ready` does.
async function settled(a) {
  let p = a.planSummary();
  for (let i = 0; i < 2000 && p && p.value && (p.value.status === "pending" || p.value.status === "first"); i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (!gameplanRuntime.ngPracticeCounts().pending) p = a.planSummary();
  }
  return p;
}
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); };
// PLAN2's six players (and the chink, below), as stored records: every card of a deck set answered right (none due), or overdue for "returning"
function players(a) {
  const day = a._epochDay(), decks = a.flashcards.decks, node = (dk) => { const i = a.nodeForKey(dk); return i >= 0 ? a.nodes[i] : null; };
  const white = [...new Set(CURR.belts[0].units.flatMap((u) => u.lessons.map((l) => l.deckKey)))].filter((k) => decks[k]);
  const side = (role) => Object.keys(decks).filter((dk) => dk.endsWith(role === "top" ? "|Top" : "|Bottom") ||
    (dk.endsWith("|Attacker") && (node(dk) || {}).fromRole === role));
  const rec = (keys, row) => {
    const out = { prep: {}, stage: {}, srs: {} };
    for (const dk of keys) {
      const n = decks[dk].n || 0; out.prep[dk] = n; out.srs[dk] = {}; out.stage[dk] = {};
      for (let i = 0; i < n; i++) { const q = fnv(dk + "#" + i); out.srs[dk][q] = row; out.stage[dk][q] = 3; }
    }
    return out;
  };
  const later = [day + 25, 30, day - 5], overdue = [day - 30, 30, day - 60];
  return {
    fresh: { prep: {}, stage: {}, srs: {} },
    one: { prep: { "Mount|Bottom": 1 }, stage: { "Mount|Bottom": { [fnv("one")]: 1 } }, srs: { "Mount|Bottom": { [fnv("one")]: [day + 2, 3, day - 1] } } },
    white: rec(white, later), top: rec(side("top"), later), guard: rec(side("bottom"), later), returning: rec(white, overdue),
    // the owner's "chink in your armor" (U244), below: every deck to the cap and every move known but the escapes
    chink: chink(a, a._giMode).rec,
  };
}

// ── Part 2: the value is FLOW's, from standing, at its λ ─────────────────────────────────────────────────────────────

test("a card's value is FLOW's gain from standing, at its λ", () => {
  const a = app("gi"), F = a.flowScore();
  assert.ok(F && F.kernel && F.kernel.n > 200, "the FLOW kernel built: " + (F && F.kernel && F.kernel.n));
  const K = F.kernel, game = a._ratingGame("gi");
  const decks = ["Side Control|Top", "Side Control|Bottom", "Standing Position|Bottom", "Closed Guard|Bottom"].filter((dk) => K.deckIdx.has(dk));
  assert.equal(decks.length, 4, "the sample decks are in the kernel");
  const items = decks.map((dk) => ({ id: dk + "#0", kind: "card", deck: dk, seat: dk, row: null }));
  const d0 = ngFlowStart(K, { posId: NG_PQ_START }).d0, m = new Float64Array(K.deckKeys.length);
  for (const lam of [0, NG_PQ_LOSS]) {
    const v = ngPracticeValue({ items, flow: F, mastery: (k) => a.mastery(k), game, lam, share: 0 });
    assert.equal(v.status, "ok");
    const grad = ngFlowAdjoint(K, m, lam, NG_FLOW_H, null, d0).grad;
    for (const it of items) assert.equal(v.g.get(it.id), grad[K.deckIdx.get(it.deck)] * 0.03, `λ ${lam}: ${it.deck}`);
  }
  // A WIN IS +1, A LOSS IS -1 (LOSS4, the owner, 14 Dec): with no λ given, a card is worth its gain in (the chance to win) minus
  // (the chance to lose), FLOW at λ 1; a roll that runs out counts 0. Until v1.402.0 it was the win alone (λ 0, U267 a, 7 Dec), and
  // until v1.382.0 a loss counted 3 (U229 c); LOSS1's setting never shipped, and U281's Settings row is not made
  assert.equal(NG_PQ_LOSS, 1, "no setting: \"a loss is like -1 and a win is +1\"");
  const vd = ngPracticeValue({ items, flow: F, mastery: (k) => a.mastery(k), game, share: 0 }), g1 = ngFlowAdjoint(K, m, 1, NG_FLOW_H, null, d0).grad;
  assert.equal(vd.status, "ok");
  for (const it of items) assert.equal(vd.g.get(it.id), g1[K.deckIdx.get(it.deck)] * 0.03, `a win +1, a loss -1, no λ given: ${it.deck}`);
  assert.equal(NG_PQ_START, "standing-position", "the value is measured from standing (his note; U80 b)");
  // the start and the weight are each read: another start or another weight prices the same card differently
  const at = (o) => ngPracticeValue({ items, flow: F, mastery: () => 0, game, share: 0, ...o }).g.get(items[2].id);
  assert.notEqual(at({}), at({ lam: 0 }), "the loss weight moves the value");
  assert.notEqual(at({}), at({ start: "mount" }) ?? null, "the start moves the value");
  // a card past the cap is worth nothing to winning; a cold FLOW prices nothing and says why
  assert.equal(ngPracticeValue({ items, flow: F, mastery: () => NG_FLOW_MCAP, game, share: 0 }).g.get(items[0].id), 0);
  assert.deepEqual(ngPracticeValue({ items, flow: null, mastery: () => 0, game }).status, "no-flow");
  assert.deepEqual(ngPracticeValue({ items, flow: F, mastery: () => 0, game, start: "no-such-place" }).status, "no-start");
});

test("on the real wire every new thing is priced, and a deck the game does not hold is counted", () => {
  for (const frame of ["gi", "nogi"]) {
    const a = app(frame), F = a.flowScore(), game = a._ratingGame(frame);
    const order = ngPracticeOrder({ day: a._epochDay(), goal: 20, srs: players(a).one.srs, stage: {}, decks: a._gameplanDecks(true),
      game, seats: a._practiceSeats(game), moves: {}, moveSeats: a._practiceSeatsAt.mseats, flow: F, mastery: (k) => a.mastery(k) });
    assert.equal(order.value.status, "ok", frame);
    const c = order.value.counts;
    assert.ok(c.valued > 1000, `${frame}: ${c.valued} new things priced above 0`);
    // Every new card's deck is in FLOW's game. Until v1.436.0 five defending decks were not (20 cards: two escapes from the body
    // triangle, Hip Escape to Turtle, Rolling Back Take Reversal, Triangle Clear to Side): the opponent never had the turn there,
    // because a miss of yours stood you on the wrong side of the place. A card in no deck of the game is still counted, never a 0
    assert.deepEqual([c.unmatched, c.zero], [0, 0], frame);
    const lost = ngPracticeValue({ items: [{ id: "x", kind: "card", deck: "No Such Move|Defender", seat: "Mount|Top", row: null }], flow: F, mastery: () => 0, game });
    assert.deepEqual([lost.status, lost.counts.unmatched, lost.counts.zero], ["ok", 1, 1], `${frame}: a deck the game does not hold is counted`);
  }
});

// ── Part 3: the app's join and the six players ──────────────────────────────────────────────────────────────────────

test("the app prices new things by value, and says so; a cold FLOW is today's order, named", async () => {
  const a = app("gi", players(app("gi")).one), plan = await settled(a);
  assert.equal(plan.order, "worth");
  assert.equal(plan.value && plan.value.status, "ok", "the plan's new things came by value");
  assert.deepEqual([plan.value.lam, plan.value.start], [1, "standing-position"], "a win +1, a loss -1 (LOSS4), from standing");
  const fresh = plan.fresh.filter((r) => r.kind === "new");
  assert.ok(fresh.length > 0);
  for (const r of fresh) assert.equal(r.reason, "New cards, picked for how much they help you win and how often they come up in rolls.");
  // no loss weight is named (until v1.382.0 ", a loss counting as 3 wins" followed "the way you play")
  // v1.402.0 (LOSS4, the reader's M1): the clause says the rule as it is, a win +1 and a loss -1 ("raise your chance of winning" was false)
  // v1.423.0 (THE DEEPER PLAN): winning and how often it comes up, and of near equals what he has met
  assert.match(plan.why, /first what helps you win and comes up most, and of two close ones the one you have met; a card due in a deck/);
  assert.doesNotMatch(plan.why, /loss counting|counting as/);
  // FLOW cold (a boot before the payload): the order is the traffic order, field for field, and the plan says why
  const b = app("gi", players(app("gi")).one); b.flowScore = () => null;
  const cold = b.planSummary();
  assert.equal(cold.value.status, "no-flow");
  const c = app("gi", players(app("gi")).one); c._gameplanRuntime = { ...gameplanRuntime };
  const t = ngPracticeOrder({ day: c._epochDay(), goal: 20, srs: c.srs, stage: c.stage, decks: c._gameplanDecks(true), game: c._ratingGame("gi"),
    seats: c._practiceSeats(c._ratingGame("gi")), moves: {}, moveSeats: c._practiceSeatsAt.mseats });
  assert.deepEqual(cold.fresh.map((r) => [r.key, r.count]), t.rows.map((r) => [r.key, r.count]), "the cold plan's cards: the traffic order");
  assert.deepEqual(cold.moves.map((r) => r.id), t.moves.map((r) => r.id), "and its moves");
  for (const r of cold.fresh) assert.equal(r.reason, "New cards, picked for how often this comes up in your rolls.");
});

const FIRST20 = R("tests/artifacts/plan_value_first20.json");
test("the six players' first 20 new things are frozen; what is due never moves", async () => {
  const got = {};
  for (const frame of ["gi", "nogi"]) {
    const P = players(app(frame));
    for (const [name, rec] of Object.entries(P)) {
      const a = app(frame, rec), plan = await settled(a), game = a._ratingGame(frame);
      // the order as it was before v1.340.0: the same law and inputs, no FLOW handed in
      const base = ngPracticeOrder({ day: a._epochDay(), goal: plan.target - plan.reviewed.length, srs: a.srs, stage: a.stage,
        decks: a._gameplanDecks(true), game, seats: a._practiceSeats(game), moves: {}, moveSeats: a._practiceSeatsAt.mseats });
      if (plan.order === "worth") {
        const dueKeys = (rows) => rows.filter((r) => r.owed.length).map((r) => [r.key, r.owed]);
        assert.deepEqual(dueKeys(plan.due), dueKeys(base.rows), `${frame} ${name}: the due rows are today's`);
      }
      const asks = plan.order === "worth"
        ? plan.visits.flatMap((v) => [...(v.moves || []).map((id) => "move " + id.split(":")[2] + " @ " + v.seat),
          ...plan.due.concat(plan.fresh).filter((r) => v.keys.includes(r.key)).flatMap((r) => Array(r.count).fill("card " + r.key))])
        : plan.fresh.flatMap((r) => Array(r.count).fill("card " + r.key));
      got[frame + " " + name] = { order: plan.order, value: plan.value ? plan.value.status : "none", first20: asks.slice(0, 20) };
    }
  }
  // PLAN2 (v1.398.0, the owner's U270 a): a player with no answer is priced like anyone, from standing; until then "oldest", the
  // weak spots (mutant P1 turns this red)
  for (const f of ["gi", "nogi"]) assert.deepEqual([got[f + " fresh"].order, got[f + " fresh"].value], ["worth", "ok"], `${f}: day one comes by value from standing`);
  assert.equal(got["gi returning"].value, "unused", "a day of reviews never prices anything");
  if (process.env.PLAN_VALUE_UPDATE) writeFileSync(FIRST20, JSON.stringify({
    note: "BLEND1 (v1.340.0): the first 20 things Master the game asks PLAN2's six sample players and the owner's chink player, gi and no-gi, under the value order; since v1.423.0 a new thing's price takes in half its share of the game, and of near equals what the player has met comes first. " +
      "Content edits move it: regenerate with PLAN_VALUE_UPDATE=1 node --test tests/plan_blend.test.mjs and say what moved.", players: got }, null, 1) + "\n");
  // a deleted fixture is a red test, never a fresh one written to pass (BLEND1's reader)
  assert.ok(existsSync(FIRST20), "tests/artifacts/plan_value_first20.json is missing: regenerate with PLAN_VALUE_UPDATE=1 and say why");
  assert.deepEqual(got, JSON.parse(readFileSync(FIRST20, "utf8")).players);
});

test("the value order raises the chance of winning from standing more than traffic does, in the first round", () => {
  // the claim the owner chose it for, on the real wire: after the plan's first 20 (one player who answered one card), FLOW's
  // win chance from standing has risen more than traffic's first 20 raise it; and since LOSS4 (v1.402.0) so has the plan's own
  // measure, win − loss (λ 1, the owner's +1 / −1). And the plan's order raises win − loss more than the win-only order (λ 0)
  // would for this player: the reason the weight moved (PR #532's reader, L1: mutant W3, the weight back at 0, makes the two
  // orders one and turns this test red; the loop alone would stay green, a win-only order beating traffic on win − loss too)
  const a = app("gi", players(app("gi")).one), F = a.flowScore(), K = F.kernel, game = a._ratingGame("gi");
  const d0 = ngFlowStart(K, { posId: NG_PQ_START }).d0;
  const run = (flow, lam) => ngPracticeOrder({ day: a._epochDay(), goal: 20, srs: a.srs, stage: a.stage, decks: a._gameplanDecks(true), game,
    seats: a._practiceSeats(game), moves: {}, moveSeats: a._practiceSeatsAt.mseats, ...(flow ? { flow, mastery: (k) => a.mastery(k) } : {}),
    ...(lam != null ? { lam } : {}) });
  const win = (order, lam) => {
    const cnt = new Map();
    for (const r of order.rows) cnt.set(r.key, (cnt.get(r.key) || 0) + r.count);
    for (const mv of order.moves || []) { const n = a.nodes[a._idIndex.get(a._ordToId.get(+mv.move))]; if (n) cnt.set(n.t + "|Attacker", 5); }
    const m = new Float64Array(K.deckKeys.length);
    for (let k = 0; k < m.length; k++) m[k] = Math.min(NG_FLOW_MCAP, a.mastery(K.deckKeys[k]) + 0.03 * (cnt.get(K.deckKeys[k]) || 0));
    return ngFlowV0(K, m, lam, NG_FLOW_H, null, d0);
  };
  const v = run(F), t = run(null), winOnly = run(F, 0);
  for (const lam of [0, 1]) {
    const byValue = win(v, lam), byTraffic = win(t, lam);
    assert.ok(byValue > byTraffic, `${lam ? "win − loss" : "win chance"} from standing after 20: by value ${byValue.toFixed(4)}, by traffic ${byTraffic.toFixed(4)}`);
  }
  assert.ok(win(v, 1) > win(winOnly, 1), `win − loss from standing after 20: the plan's order ${win(v, 1).toFixed(4)}, the win-only order ${win(winOnly, 1).toFixed(4)}`);
});

test("your defence is priced in FLOW: a finish's and a positional move's Defender deck carry value, and the adjoint is its derivative", () => {
  const a = app("gi"), K = a.flowScore().kernel, d0 = ngFlowStart(K, { posId: NG_PQ_START }).d0;
  const defs = K.deckKeys.map((k, i) => [k, i]).filter(([k]) => k.endsWith("|Defender"));
  assert.ok(defs.length > 200, `${defs.length} Defender decks in the kernel`);
  // a FINISH since v1.340.0; his positional move since DEF1 (the owner's U246 b), as the game now deals it (opponentDefend)
  const kind = (k) => a.nodes[a.nodeForKey(k)].ty;
  for (const [k] of defs) assert.ok(["submissions", "transitions"].includes(kind(k)), k + ": a finish or a move of his is defended in the game");
  const m = new Float64Array(K.deckKeys.length), lam = NG_PQ_LOSS, run = ngFlowAdjoint(K, m, lam, NG_FLOW_H, null, d0);
  const byGain = defs.slice().sort((x, y) => Math.abs(run.grad[y[1]]) - Math.abs(run.grad[x[1]]));
  const firstMove = byGain.find(([k]) => kind(k) === "transitions");
  assert.ok(firstMove && run.grad[firstMove[1]] > 0, "a positional move's Defender deck carries value (DEF1)");
  const top = byGain.slice(0, 3).concat(byGain.slice(0, 3).includes(firstMove) ? [] : [firstMove]);
  for (const [key, k] of top) {
    assert.ok(run.grad[k] > 0, `${key}: defending it raises the result (${run.grad[k]})`);
    const eps = 1e-4, mp = Float64Array.from(m), mm = Float64Array.from(m); mp[k] = eps; mm[k] = -eps;
    const fd = (ngFlowV0(K, mp, lam, NG_FLOW_H, null, d0) - ngFlowV0(K, mm, lam, NG_FLOW_H, null, d0)) / (2 * eps);
    assert.ok(Math.abs(fd - run.grad[k]) <= 1e-6 * Math.max(Math.abs(fd), 1e-9), `${key}: adjoint ${run.grad[k]} vs finite difference ${fd}`);
  }
  // at defence mastery 0 nothing moved: V0 is the V0 of the same kernel with no Defender deck wired, bit for bit (the floor
  // never raises a finish above its authored rate)
  assert.equal(NG_FLOW_DEF_LO, 0.08, "the game's escape ceiling is 0.92 (ngKnowledgeEscapeChance)");
  for (const lam2 of [0, lam]) assert.equal(ngFlowV0(K, m, lam2, NG_FLOW_H, null, d0), ngFlowV0(noDefence(K), m, lam2, NG_FLOW_H, null, d0), `λ ${lam2}`);
  assert.ok(K.hands.some((h) => h.some((x) => x.ddeck >= 0)) && !noDefence(K).hands.some((h) => h.some((x) => x.ddeck >= 0)), "the two kernels differ in the defence alone");
});

// FLOW AS IT WAS BEFORE YOUR DEFENCE WAS PRICED (v1.340.0): the same kernel with no Defender deck wired (BLEND1's only change to
// FLOW's build is that wiring, `ddeck`). scratch proof against dev's own flow.src.js: reports/planner.md, "BLEND1 FIXES"
function noDefence(K) { return K && { ...K, hands: K.hands.map((h) => h.map((x) => ({ ...x, ddeck: -1 }))) }; }
const CompBefore = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${gameplanAppSource}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) },
  (x, o) => noDefence(ngFlowBuild(x, o)), ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);

// WEAK SPOTS HOLD EVERY NODE THE ENGINE PRICES (U248, the owner's note, 1 Dec: "it should show all nodes (positions, transitions,
// submissions), if those escapes … are nodes in the graph then yes"). From v1.340.0 until then the list priced no defence (BLEND1's
// reader, F1). The cases: PLAN2's six players, a white belt with 5 cards in each white-belt deck, and the chink (who has drilled
// Defender decks), from Anywhere (the default and "My weak spots"' own start) in both rulesets, and from Standing for the chink.
// Mutants U1–U5 in the header.
const weakCases = (frame) => {
  const P = players(app(frame)), day = app(frame)._epochDay(), white5 = { prep: {}, stage: {}, srs: {} };
  for (const dk of Object.keys(P.white.prep)) {
    const n = Math.min(5, P.white.prep[dk]); white5.prep[dk] = n; white5.srs[dk] = {}; white5.stage[dk] = {};
    for (let i = 0; i < n; i++) { const q = fnv(dk + "#" + i); white5.srs[dk][q] = [day + 25, 30, day - 5]; white5.stage[dk][q] = 3; }
  }
  return [...Object.entries(P).map(([name, rec]) => [name, rec, undefined]), ["white5", white5, undefined], ["chink", P.chink, "standing"]];
};
// the pool `startRoll` hands `_weakStart`: every playable position of this ruleset
const weakPool = (a) => a.nodes.filter((n) => n.ty === "positions" && n.rep && a.rsAllowsIdx(n.idx) &&
  a.adj[n.idx].some((k) => a.nodes[k].ty !== "positions" && a.rsAllowsIdx(k))).map((n) => n.idx);
test("weak spots hold every node the engine prices: a defending half ranks with the rest, one row per node", () => {
  let looked = 0, defRows = 0, bothSeats = 0;
  for (const frame of ["gi", "nogi"]) for (const [name, rec, startFrom] of weakCases(frame)) {
    const a = app(frame, rec); if (startFrom) a.set("startFrom", startFrom);
    const F = a.flowScore(), w = a.weakSpots(), decks = a.flashcards.decks, at = `${frame} ${name}`;
    const node = (dk) => { const i = a.nodeForKey(dk); return i >= 0 ? a.nodes[i] : null; };
    // the list IS the engine's ranking, every row a deck the player can open in this ruleset: one row per node, none dropped
    const want = F.ranked.filter((r) => decks[r.deck] && (a.nodeForKey(r.deck) < 0 || a.rsAllowsIdx(a.nodeForKey(r.deck)))).map((r) => r.deck);
    assert.deepEqual(w.ranked.map((r) => r.deck), want, `${at}: the list is the ranking, one row per node`);
    assert.equal(new Set(want).size, want.length, `${at}: no node twice`);
    // the defending halves the engine prices join: a submission's (U248) and, since DEF1 read your defence of his move in the
    // game's odds (the owner's U246 b), a transition's
    const defs = w.ranked.filter((r) => /\|Defender$/.test(r.deck));
    for (const r of defs) { const n = node(r.deck); assert.ok(n && ["submissions", "transitions"].includes(n.ty), `${at}: ${r.deck} is a defending half of a finish or a move`); }
    defRows += defs.length;
    // a place's two seats are two nodes: both may be listed
    const fams = new Map(); for (const r of w.ranked) if (/\|(Top|Bottom)$/.test(r.deck)) { const f = r.deck.split("|")[0]; fams.set(f, (fams.get(f) || 0) + 1); }
    if ([...fams.values()].some((c) => c > 1)) bothSeats++;
    // the line the training-day email reads (`dayLog[day].w`, [count, word, first, second]): its shape is kept
    const head = w.tiers[0];
    assert.ok(head && w.n === head.keys.length && w.word === head.word && w.top.length >= 1 && w.top.length <= 2, `${at}: the stored line's shape`);
    assert.equal(w.top[0], head.keys[0], `${at}: the line names the top tier's first row`);
    assert.ok(w.top.every((k) => head.keys.includes(k)), `${at}: and its second, if any, from the same tier`);
    looked++;
  }
  assert.equal(looked, 18, "nine players looked at in each ruleset");
  assert.ok(defRows >= 50, `defending halves are listed (${defRows} rows over the 18 lists)`);
  assert.ok(bothSeats >= 10, `both seats of a place are listed in ${bothSeats} of 18 lists`);
});
test("My weak spots opens on the first 8 places of the list, and the count cannot shrink when the total grows", () => {
  let looked = 0, grew = 0;
  for (const frame of ["gi", "nogi"]) for (const [name, rec] of weakCases(frame)) {
    if (name === "chink") continue;      // the start is My weak spots' own, Anywhere
    const now = app(frame, rec), at = `${frame} ${name}`;
    // the SAME player with a smaller total: FLOW with no defence wired (BLEND1's kernel before your defence was priced)
    const before = Object.assign(Object.create(CompBefore.prototype), now);
    before.get = now.get; before.set = now.set; before._flowKernel = null; before._flowScoreCache = null;
    const big = now.flowScore().r0, small = before.flowScore().r0;
    assert.ok(big > small, `${at}: the total grows when the defending halves join (${small} → ${big})`);
    if (big > small * 1.1) grew++;
    const placesNow = now._weakStates(weakPool(now)), placesBefore = before._weakStates(weakPool(before));
    assert.ok(placesBefore.length >= 7, `${at}: ${placesBefore.length} places before`);
    assert.ok(placesNow.length >= placesBefore.length, `${at}: never fewer places after the total grew (${placesBefore.length} → ${placesNow.length})`);
    assert.equal(placesNow.length, 8, `${at}: 8 places`);
    // the places are the list's, in its order, never two in one state
    const rank = new Map(now.weakSpots().ranked.map((r, i) => [r.deck, i]));
    const idx = placesNow.map((p) => rank.get(p.deck));
    assert.ok(idx.every((x, i) => x != null && (i === 0 || x > idx[i - 1])), `${at}: the places come in the list's order`);
    assert.equal(new Set(placesNow.map((p) => p.idx + "/" + p.role)).size, 8, `${at}: one row a place`);
    // and the tiers decide none of it: the same list with every tier word changed opens on the same places
    const w = now.weakSpots();
    for (const relabel of [() => "leaking", (r, i) => (i < 3 ? "leaking" : "loose"), () => "polish"]) {
      const stub = Object.assign(Object.create(Object.getPrototypeOf(now)), now);
      stub.weakSpots = () => ({ ...w, ranked: w.ranked.map((r, i) => ({ ...r, tier: relabel(r, i) })) });
      assert.deepEqual(stub._weakStates(weakPool(now)).map((p) => [p.idx, p.role, p.deck]), placesNow.map((p) => [p.idx, p.role, p.deck]), `${at}: tiers relabelled`);
    }
    looked++;
  }
  assert.equal(looked, 14, "seven players looked at in each ruleset (the chink's start is Standing or its own drills)");
  assert.ok(grew >= 12, `the total grew more than 10% for ${grew} of them`);
});
test("no odds number moves: Win %'s knowledge, a move's chance and an escape's chance read nothing of the weak spots", () => {
  let looked = 0;
  for (const frame of ["gi", "nogi"]) for (const [name, rec] of weakCases(frame)) {
    if (!["fresh", "white", "chink"].includes(name)) continue;
    const a = app(frame, rec), at = `${frame} ${name}`, calls = [];
    for (const f of ["flowScore", "weakSpots", "_weakStates"]) { const orig = a[f]; a[f] = function (...x) { calls.push(f); return orig.apply(this, x); }; }
    a.aiSkill = 0; a._combo = 0;
    const subs = a.nodes.filter((n) => n.ty === "submissions" && n.cal && a.rsAllowsIdx(n.idx)).slice(0, 40);
    const posns = a.nodes.filter((n) => n.ty === "positions" && n.rep && a.rsAllowsIdx(n.idx)).slice(0, 12);
    const odds = () => {
      const out = { profile: JSON.stringify(a.knowledgeProfile()), moves: [], escapes: [] };
      for (const p of posns) {
        a.currentPos = p.idx; a._posKey = a.deckKeyFor(p).key;
        for (const k of a.adj[p.idx]) { const n = a.nodes[k]; if (n.ty !== "positions") out.moves.push(a.moveChance(n)); }
      }
      for (const s of subs) { a._defendSub = s.idx; for (const p of posns.slice(0, 3)) out.escapes.push(a.escapeChance({ node: s, res: p.idx })); }
      a._defendSub = null;
      return out;
    };
    const first = odds();
    assert.deepEqual(calls, [], `${at}: no odds number asked the weak spots`);
    assert.ok(first.moves.length > 50 && first.escapes.length > 50 && first.moves.some((x) => x !== first.moves[0]), `${at}: odds to compare`);
    a.weakSpots(); a._weakStates(weakPool(a));        // the weak spots built, and the start's places
    assert.deepEqual(odds(), first, `${at}: every odds number the same once the weak spots are built`);
    // and with the weak spots as they were before U248 (FLOW with no defence), the same again
    const before = Object.assign(Object.create(CompBefore.prototype), a);
    before._flowKernel = null; before._flowScoreCache = null; before.weakSpots(); before._weakStates(weakPool(before));
    assert.deepEqual(odds(), first, `${at}: the same with the weak spots as they were`);
    looked++;
  }
  assert.equal(looked, 8, "fresh, white and the chink (from Anywhere and from Standing), in each ruleset");
});

// THE LIST KEEPS ITS DEPTH (#498's reader, F1): how many rows are LISTED is apart from how many are re-solved exactly. With the
// shortlist honoured and nothing else, the list ended at the 40% cut: EMPTY when one deck held over 40% of what was left to gain.
// THE FLOOR IS DERIVED, never a corpus literal (round 2, a): dev listed at least the first 40 positive rows (`o.shortlist || 40`),
// so the list must hold, as its prefix, the first 40 of FLOW's whole positive ranking that the player can open, and My weak spots
// as many places as those rows map (up to 8), and the weak-spot plan a row. Measured on dev v1.350.0's own code for these players
// (rows · places · plan rows): one place left 1·1·1, one move left 1·1·1, every 97th deck left 15·8·15, every 17th 39·8·39; this
// tree: 2·2·2, 1·1·1, 19·8·19 (no-gi 18·8·18), 39·8·39 (reports/planner.md, "#498, the reader's fixes"). A content change moves
// those numbers and this test with them. Mutant U8 (the listing depth dropped) turns it red.
test("a player near the top of the game keeps a list, its places and a plan: dev's first 40 rows, derived", () => {
  let looked = 0;
  for (const frame of ["gi", "nogi"]) {
    const decks = Object.keys(app(frame).flashcards.decks), cap = (keep) => ({ prep: Object.fromEntries(decks.filter((k, i) => !keep(k, i)).map((k) => [k, 5])) });
    const P = { "one place left": cap((k) => k === "Side Control|Top" || k === "Side Control|Bottom"), "one move left": cap((k) => k === "Elbow Escape to Guard|Attacker"),
      "every 97th deck left": cap((k, i) => i % 97 === 0), "every 17th deck left": cap((k, i) => i % 17 === 0) };
    for (const [who, rec] of Object.entries(P)) {
      const a = app(frame, rec), w = a.weakSpots(), at = `${frame} ${who}`, K = a.flowScore().kernel, md = a.flashcards.decks;
      // FLOW's whole positive ranking for this player, as the app asks it (its λ, its start, its mastery), listed to the end
      const all = ngFlowScore(a, { kernel: K, lam: (a._evLam && a._evLam[Math.max(0, a._evLamIdx())]) || 2, shortlist: 0, depth: 1e9,
        start: ngFlowStart(K, a._flowStartSpec()), mastery: (k) => a._flashMastery(k) }).ranked;
      const opens = (r) => md[r.deck] && (a.nodeForKey(r.deck) < 0 || a.rsAllowsIdx(a.nodeForKey(r.deck)));
      const first40 = all.slice(0, 40).filter(opens).map((r) => r.deck);
      assert.ok(first40.length > 0, `${at}: something is left to gain`);
      assert.deepEqual(w.ranked.slice(0, first40.length).map((r) => r.deck), first40, `${at}: the list holds dev's first 40 rows`);
      const stub = Object.assign(Object.create(Object.getPrototypeOf(a)), a);
      stub.weakSpots = () => ({ ...w, ranked: w.ranked.slice(0, first40.length) });
      const want = stub._weakStates(weakPool(a)).length, places = a._weakStates(weakPool(a)).length, plan = a._gameplanWeakFallback();
      assert.ok(places >= want && places > 0, `${at}: ${places} places, those rows map ${want}`);
      assert.ok((plan.rows || []).length > 0, `${at}: every player has a plan (D1)`);
      looked++;
    }
  }
  assert.equal(looked, 8);
});
// THE EMAIL'S TWO NAMES ARE TWO SETS OF CARDS (#498's reader, F3), and THE SAME PROGRESS STORES THE SAME LINE whether or not a
// deck has loaded (round 2, R2-1). This test LOADS cards (a spec that builds ids the way the app does cannot see a difference the
// app makes, §6.3): the line with no deck loaded, with the top tier's decks loaded, and with one of them loaded must agree, and the
// second name must bring a card the first does not by the LOADED cards. Mutants U9 (the first two names, as before) and U11 (a
// deck's grades counted as its cards before it loads: one stale grade made two devices store different lines)
const loadDeck = (a, k) => { const f = resolve(DIR, "flashcards", a.qhash(k) + ".json"); if (!existsSync(f)) return false;
  const j = JSON.parse(readFileSync(f, "utf8")); a.flashcards.decks[k].cards = (j[k] || j).cards; a._flowScoreCache = null; return true; };
const lineOf = (a) => { const w = a.weakSpots(); return [w.n, w.word, ...w.top]; };
test("the stored line's second name brings a card the first does not, and loading a deck never changes the line", () => {
  let two = 0, one = 0;
  for (const frame of ["gi", "nogi"]) for (const [name, rec, startFrom] of weakCases(frame)) {
    const mk = () => { const a = app(frame, rec); if (startFrom) a.set("startFrom", startFrom); return a; };
    const cold = mk(), want = lineOf(cold), head = cold.weakSpots().tiers[0].keys.slice(0, 6), at = `${frame} ${name}`;
    const warm = mk(); for (const k of head) loadDeck(warm, k);
    assert.deepEqual(lineOf(warm), want, `${at}: the top tier's decks loaded, the same line`);
    const half = mk(); if (head[1]) loadDeck(half, head[1]);
    assert.deepEqual(lineOf(half), want, `${at}: one of them loaded, the same line`);
    if (want.length === 4) {
      const ids = (k) => new Set(warm._cardsOf(warm.flashcards.decks[k]).filter((c) => c.q).map((c) => warm.cardKey(c)));
      const A = ids(want[2]); assert.ok([...ids(want[3])].some((q) => !A.has(q)), `${at}: ${want[3]} brings a card ${want[2]} does not (loaded)`);
      two++;
    } else one++;
  }
  // the new player's top tier is Side Control's two seats (one set of cards) and, since DEF1 grew the total, Half Guard's
  // bottom: the line names Side Control once, then Half Guard (U11, a deck's grades counted as its cards, names its bottom seat)
  assert.deepEqual(lineOf(app("gi")), [3, "leaking", "Side Control|Top", "Half Guard|Bottom"], "the new player's line");
  // a stale grade (a card the deck no longer holds, kept on purpose) on Side Control's bottom seat changes nothing, loaded or not
  for (const frame of ["gi", "nogi"]) {
    const mk = () => { const a = app(frame), day = a._epochDay(); a.srs = { "Side Control|Bottom": { deadbeef: [day + 2, 3, day - 1] } }; return a; };
    const lines = [mk(), mk(), mk()]; loadDeck(lines[1], "Side Control|Top"); loadDeck(lines[2], "Side Control|Top"); loadDeck(lines[2], "Side Control|Bottom");
    for (const a of lines) assert.deepEqual(lineOf(a), [3, "leaking", "Side Control|Top", "Half Guard|Bottom"], `${frame}: a stale grade, decks loaded or not`);
  }
  assert.ok(two > 0 && one > 0, `both kinds seen (${two} with two names, ${one} with one)`);
});
// "MORE NEW CARDS" ON THE WORTH PLAN lists a deck only for cards no earlier row brought (gameplan.src.js, the worth builder; U7
// pins the other builder through P1-C). Mutant U10 (this builder's dedupe dropped): the one-card player gets rows that add nothing
test("More new cards on the worth plan: every row brings a card no earlier row brought", async () => {
  for (const frame of ["gi", "nogi"]) {
    const a = app(frame, players(app(frame)).one), p = await settled(a);
    assert.equal(p.order, "worth", `${frame}: the worth plan`); assert.ok(p.more.length > 10, `${frame}: ${p.more.length} rows of More new cards`);
    const used = new Set([...p.due, ...p.fresh].flatMap((r) => r.questions));
    for (const r of p.more) {
      assert.ok(r.pending > 0 || r.questions.some((q) => !used.has(q)), `${frame}: ${r.key} brings a card`);
      r.questions.forEach((q) => used.add(q));
    }
  }
});

// "MORE NEW CARDS" PREPARES FOR THE SAME ROLL (PLAN2, v1.398.0; the owner's U270 a). With no comparison of the player's own, its
// decks come by what one new card adds to the chance of winning a roll from standing, best first, each worth more than nothing,
// none of today's, and the button says so; a comparison the player ran keeps its own ranking. The value is recomputed here
// from FLOW's own pricer (`ngPracticeValue`), never read off the plan. Mutant P2 (the pool back to the weak spots) turns it red.
// Round 2 (PR #523's reader): every row says the value's own sentence, never a weak spot's tier (M3; mutant M3R: the weak spots'
// reasons back); with 100 rows, why the button stops (L9)
const WORTH_WHY = "New cards, picked for how much they help you win and how often they come up in rolls.";
test("More new cards come by value from standing (on a day of reviews, after the press), unless the player ran a comparison", async () => {
  let capped = 0;
  for (const frame of ["gi", "nogi"]) for (const who of ["fresh", "one", "white"]) {
    const a = app(frame, players(app(frame))[who]), p = await settled(a), game = a._ratingGame(frame);
    assert.deepEqual([p.order, p.value.status, p.moreFrom, p.moreText], ["worth", "ok", "worth", "for rolls that start standing"], `${frame} ${who}`);
    // at most 100 rows (gameplan.src.js `NG_GAMEPLAN_MORE_ROWS`: ten presses; every deck worth something is ~2,600 and made a plan
    // 5 to 7 times slower to build)
    assert.ok(p.more.length >= 10 && p.more.length <= 100, `${frame} ${who}: ${p.more.length} rows`);
    const today = new Set([...p.due, ...p.fresh].map((r) => r.key));
    const items = p.more.map((r) => ({ id: r.key, kind: "card", deck: r.key, row: null }));
    const v = ngPracticeValue({ items, flow: a.flowScore(), mastery: (k) => a.mastery(k), game });
    const vals = p.more.map((r) => v.g.get(r.key));
    for (const [i, r] of p.more.entries()) {
      assert.ok(!today.has(r.key), `${frame} ${who}: ${r.key} is not one of today's`);
      assert.ok(vals[i] > 0, `${frame} ${who}: ${r.key} is worth something from standing (${vals[i]})`);
      if (i) assert.ok(vals[i] <= vals[i - 1] + 1e-15, `${frame} ${who}: best first (${p.more[i - 1].key} ${vals[i - 1]} then ${r.key} ${vals[i]})`);
      assert.equal(r.reason, WORTH_WHY, `${frame} ${who}: ${r.key} says why it is here in the value's words (round 2, M3)`);
    }
    if (p.more.length === 100) { capped++; assert.equal(p.moreEnd, "A session adds at most 100 new techniques", `${frame} ${who}: why it stops (L9)`); }
    assert.match(p.why, /More new cards\u201d adds whole new techniques, first what helps you win and comes up most\.$/, `${frame} ${who}: the plan says it`);
  }
  assert.ok(capped >= 2, `the 100-row list met (${capped} of 6)`);
  // A DAY OF REVIEWS prices nothing at its open (v1.340.0's rule, kept), yet its button promises the roll from standing; the app
  // plans again with `more` (the button in view, or its press), ONE solve, and keeps the promise (the solves are counted by the
  // app's own planner, `gameplanRuntime`, never this file's import). NEVER INSIDE THE CALL THAT ASKED (round 2, the reader's M2;
  // mutant M2R: the solve back inside it): the call says `morePending`, the solve runs in slices after, and the next call finds
  // it priced. Mutant P2 (the pool back to the weak spots) is red here too
  const C = () => gameplanRuntime.ngPracticeCounts(), drained = async () => { for (let i = 0; i < 4000 && C().pending; i++) await new Promise((r) => setTimeout(r, 0)); };
  for (const frame of ["gi", "nogi"]) {
    const a = app(frame, players(app(frame)).returning), s0 = C().solves, p = await settled(a), game = a._ratingGame(frame);
    assert.deepEqual([p.value.status, p.dueCards > 0, p.newCards], ["unused", true, 0], `${frame} returning: premise, a day of reviews`);
    assert.equal(C().solves, s0, `${frame} returning: its open priced nothing`);
    assert.deepEqual([p.moreFrom, p.morePrice, p.moreText, p.moreWait], ["weak-spots", true, "for rolls that start standing", "finding the best for rolls that start standing\u2026"], `${frame} returning: the button promises it`);
    const s1 = C().solves, q0 = a.planSummary(0, 1);
    assert.equal(C().solves, s1, `${frame} returning: not one solve inside the call that asked`);
    assert.deepEqual([q0.morePending, C().pending], [true, true], `${frame} returning: it says so, and its solve is under way`);
    await drained();
    const q = a.planSummary(0, 1);
    assert.equal(C().solves - s1, 1, `${frame} returning: one solve, made after the call`);
    assert.deepEqual([q.moreFrom, q.morePrice, q.moreText, q.morePending], ["worth", undefined, "for rolls that start standing", undefined], `${frame} returning: and keeps it`);
    const v = ngPracticeValue({ items: q.more.map((r) => ({ id: r.key, kind: "card", deck: r.key, row: null })), flow: a.flowScore(), mastery: (k) => a.mastery(k), game });
    const vals = q.more.map((r) => v.g.get(r.key));
    assert.ok(q.more.length >= 10 && vals.every((x, i) => x > 0 && (!i || x <= vals[i - 1] + 1e-15)), `${frame} returning: by value, best first`);
    const s2 = C().solves; a.planSummary(0, 1);
    assert.equal(C().solves, s2, `${frame} returning: a second press finds it priced`);
  }
  // THE PROMISE ONLY WHERE IT CAN BE KEPT (round 2, L1): a cold FLOW prices nothing, so a day of reviews says "weakest first"
  // before any press, never "for rolls that start standing" that flips to it after
  const cold = app("gi", players(app("gi")).returning); cold.flowScore = () => null;
  const pk = cold.planSummary();
  assert.deepEqual([pk.dueCards > 0, pk.moreFrom, pk.morePrice, pk.moreText, cold._newOrderText(pk)], [true, "weak-spots", undefined, undefined, "weakest first"], "a cold FLOW: the weak spots, said before the press");
  // A SOLVE THAT FAILS (round 2, M2): the press is answered, the weak spots said, and nothing is tried again for this mastery
  // (no loop). The solve fails here as a payload gone missing would make it: its kernel taken away after the call that asked
  const fa = app("nogi", players(app("nogi")).returning), pf = await settled(fa), f = fa.flowScore(), K = f.kernel, c0 = C().failed;
  assert.equal(pf.morePrice, true, "premise: a day of reviews that can price");
  assert.equal(fa.planSummary(0, 1).morePending, true, "premise: pricing");
  f.kernel = null; await drained(); f.kernel = K;
  assert.equal(C().failed, c0 + 1, "the failure is counted");
  const pq = fa.planSummary(0, 1);
  assert.deepEqual([pq.morePending, pq.moreFrom, pq.morePrice, pq.moreText, fa._newOrderText(pq)], [undefined, "weak-spots", undefined, undefined, "weakest first"], "the weak spots, said; not priced again");
  assert.equal(C().pending, false, "and no solve started again");
  // and a plan built later for the same mastery (an answer's repaint, a reopen) does not promise it again (the button's words stay)
  const pl = fa.planSummary();
  assert.deepEqual([pl.morePrice, pl.moreText, fa._newOrderText(pl)], [undefined, undefined, "weakest first"], "a later plan: still the weak spots, said");
  // a comparison the player ran: its ranking, its words; the value order's words do not stay behind
  const a = app("gi", players(app("gi")).one), p0 = await settled(a), dk = Object.keys(a._gameplanDecks(true)).filter((k) => /\|(Top|Bottom)$/.test(k)).slice(0, 400);
  const decks = a._gameplanDecks(true), rows = dk.filter((k) => decks[k].headroom > 0 && decks[k].count > 0 && !p0.fresh.some((r) => r.key === k)).slice(0, 3)
    .map((key, i) => ({ key, status: "ready", score: 3 - i, exposure: 1, headroom: decks[key].headroom, role: key.split("|")[1], reason: "Compared." }));
  assert.ok(a.setGameplanRecommendations({ kind: "learning-opportunity", status: "ready", stamp: a._gameplanStamp(), assumptions: ["A comparison."], rows }), "the comparison lands");
  const pc = await settled(a);
  assert.deepEqual([pc.moreFrom, pc.moreText], ["comparison", undefined], "a comparison keeps its own ranking and words");
  assert.deepEqual(pc.more.map((r) => r.key), rows.map((r) => r.key), "in its own order");
});

// THE MEMO PRICES WHAT IS THERE WHEN IT IS READ (BLEND1's reader, F2): a deck's cards land (its "dk#i" placeholders become
// question ids, as `_prefetchLandDeck` does for every place a roll lands on) with nothing learned, so the mastery and its memo
// are the same; the plan read from that memo is the plan priced afresh, and the landed cards carry their value. Mutant V16.
test("a deck whose cards land after the value was priced is priced when read, never as 0", async () => {
  const a = app("gi", players(app("gi")).one), game = a._ratingGame("gi");
  const base = { day: a._epochDay(), goal: 20, srs: a.srs, stage: a.stage, game, seats: a._practiceSeats(game), moves: {},
    moveSeats: a._practiceSeatsAt.mseats, flow: a.flowScore(), mastery: (k) => a.mastery(k) };
  const settle = async (decks, flow = base.flow) => {
    let o = ngPracticeOrder({ ...base, flow, decks, lazy: 1 });
    for (let i = 0; i < 4000 && o.value && (o.value.status === "pending" || o.value.status === "first"); i++) {   // until all of it is in
      await new Promise((r) => setTimeout(r, 0));
      if (!ngPracticeCounts().pending) o = ngPracticeOrder({ ...base, flow, decks, lazy: 1 });
    }
    return o;
  };
  const decks0 = a._gameplanDecks(true), o1 = await settle(decks0);
  assert.equal(o1.value.status, "ok");
  const byId = new Map(ngPracticeItems({ ...base, decks: decks0 }).items.map((it) => [it.id, it]));
  const slot = o1.law.asked.map((id) => byId.get(id)).find((it) => it && it.kind === "card" && it.slot);
  assert.ok(slot, "the plan asks a deck whose cards have not landed");
  const dk = slot.deck, decks1 = { ...decks0, [dk]: { ...decks0[dk], exact: true, questions: Array.from({ length: decks0[dk].count }, (_, i) => "landed-" + i) } };
  const s0 = ngPracticeCounts().solves, o2 = await settle(decks1), made = ngPracticeCounts().solves - s0;
  assert.equal(o2.value.status, "ok", "read from the memo, and said to be by value");
  assert.ok(made < o2.value.solves, `the memo of before was kept (${made} new solves of ${o2.value.solves}): the same mastery`);
  const items2 = ngPracticeItems({ ...base, decks: decks1 }).items, at = new Map(items2.map((it) => [it.id, it]));
  const fresh = ngPracticeVisits({ items: items2, day: base.day, goal: 20,
    value: (ids) => ngPracticeValue({ items: items2, flow: base.flow, mastery: base.mastery, game, learned: ids.map((id) => at.get(id)) }).g });
  assert.ok(ngPracticeValue({ items: items2, flow: base.flow, mastery: base.mastery, game }).g.get("landed-0") > 0, "a landed card is worth something");
  assert.ok(o2.law.asked.some((id) => id.startsWith("landed-")), "and is asked");
  assert.deepEqual(o2.law.asked, fresh.asked, "the plan from the memo is the plan priced afresh");
  assert.equal(o2.law.counts.unpriced, 0, "nothing read without a value");
  // the policy it was priced under is in the key, by its CONTENT: a rolled player's policy prices again; the same policy in a
  // new object (FLOW's score is rebuilt after every answer) keeps the solves
  const policy = (pi) => ({ ...base.flow, personal: { pi } }), att = base.flow.kernel.att;
  const p1 = ngPracticeOrder({ ...base, flow: policy(att.map((r) => r.slice())), decks: decks1, lazy: 1 });
  assert.equal(p1.value.status, "pending", "a policy not priced yet: priced again, after");
  assert.equal((await settle(decks1, policy(att.map((r) => r.slice())))).value.status, "ok");
  const s1 = ngPracticeCounts().solves, p2 = ngPracticeOrder({ ...base, flow: policy(att.map((r) => r.slice())), decks: decks1, lazy: 1 });
  assert.equal(p2.value.status, "ok", "the same policy in another object: its solves are kept");
  assert.equal(ngPracticeCounts().solves, s1, "and nothing is solved");
  // a table that misses a thing says so: counted, never a silent 0
  const partial = ngPracticeVisits({ items: [card("p", "P|Top", 1, null), card("q", "Q|Top", 2, null)], day: D, goal: 20, value: () => new Map([["p", 0.2]]) });
  assert.deepEqual([partial.counts.valued, partial.counts.unpriced], [1, 1]);
});

// THE OWNER'S "CHINK IN YOUR ARMOR" (U244): a strong player — every deck learned to the cap and every move known — who cannot
// escape mount or side control. What is left new is those escapes and the deeper cards of every deck (worth nothing more to
// winning). The plan must ask the escapes first; traffic would not.
function chink(a, frame) {
  const day = a._epochDay(), decks = a.flashcards.decks, game = a._ratingGame(frame), seats = a._practiceSeats(game), mseats = a._practiceSeatsAt.mseats;
  const CH = new Set(["Mount|Bottom", "Side Control|Bottom"]), node = (dk) => { const i = a.nodeForKey(dk); return i >= 0 ? a.nodes[i] : null; };
  // `fromPositionId` is a position's slug (`posId`, "mount"), not a node id
  const famBy = new Map(a.nodes.filter((n) => n.ty === "positions" && n.posId).map((n) => [n.posId, a.posFamily(n.t)]));
  const famOf = (n) => (n && famBy.get(n.fromPositionId)) || "";
  const weak = (dk) => CH.has(dk) || (dk.endsWith("|Attacker") && (node(dk) || {}).fromRole === "bottom" && CH.has(famOf(node(dk)) + "|Bottom"))
    || (dk.endsWith("|Defender") && (node(dk) || {}).ty === "submissions" && (node(dk) || {}).fromRole === "top" && CH.has(famOf(node(dk)) + "|Bottom"));
  const rec = { prep: {}, stage: {}, srs: {}, moves: {} }, later = [day + 25, 30, day - 5];
  // a deck of fewer than 5 cards is known to its LAST card, so its real cards are the ones marked: a made-up id would leave them
  // new while the count says known (400 Defender decks hold 3 or 4, and since DEF1 a positional move's defence is worth something)
  const realIds = (dk) => { const f = resolve(DIR, "flashcards", a.qhash(dk) + ".json"); if (!existsSync(f)) return [];
    const j = JSON.parse(readFileSync(f, "utf8")); return ((j[dk] || j).cards || []).filter((c) => c.q).map((c) => a.cardKey(c)); };
  for (const dk of Object.keys(decks)) {
    if (weak(dk)) continue;
    const n = Math.min(5, decks[dk].n || 0), real = n < 5 ? realIds(dk) : []; rec.prep[dk] = n; rec.srs[dk] = {}; rec.stage[dk] = {};
    for (let i = 0; i < n; i++) { const q = real[i] || fnv(dk + "#" + i); rec.srs[dk][q] = later; rec.stage[dk][q] = 3; }
  }
  for (const [st, hand] of game.seats) {
    if (CH.has(mseats[st])) continue;
    for (const [mv, v] of hand) if (typeof v === "number") (rec.moves[st] ??= {})[mv] = [day + 25, 30, day - 5, 1];
  }
  return { rec, weak, CH, seats };
}
test("the chink in your armor: a strong player who cannot escape mount or side control is asked those escapes first", async () => {
  for (const frame of ["gi", "nogi"]) {
    const probe = app(frame), C = chink(probe, frame);
    const a = app(frame, C.rec);
    const plan = await settled(a);
    assert.equal(plan.value && plan.value.status, "ok", frame);
    // the first positions are the two it cannot escape, each taking every new thing a position may take in a day (2 moves and
    // cards to 4: U171 a's rule); only then does the day go on, to deeper cards that add nothing more to winning (by traffic)
    // since v1.423.0 (THE DEEPER PLAN) a deeper card has its share of the game, so one question many places hold can come between the
    // two (no-gi: Butterfly Half Guard's, then Mount): the first place is one of them, and both are among the first three
    const at = plan.visits.map((v, i) => (C.CH.has(v.seat) ? i : -1)).filter((i) => i >= 0), v0 = at.map((i) => plan.visits[i]), rowsAt = (v) => plan.due.concat(plan.fresh).filter((r) => v.keys.includes(r.key));
    assert.deepEqual(v0.map((v) => v.seat).sort(), [...C.CH].sort(), `${frame}: first ${plan.visits.slice(0, 4).map((v) => v.seat).join(", ")}`);
    assert.ok(at[0] === 0 && at[1] <= 2, `${frame}: places ${at.map((i) => i + 1).join(" and ")}`);
    for (const v of v0) {
      const n = (v.moves || []).length + rowsAt(v).reduce((x, r) => x + r.count, 0);
      assert.equal(n, 4, `${frame} ${v.seat}: a position's new things for the day`);
      for (const r of rowsAt(v)) assert.ok(C.weak(r.key), `${frame}: ${r.key} is an escape from there`);
    }
    for (const v of plan.visits.filter((v) => !v0.includes(v))) for (const r of rowsAt(v)) assert.equal(a.mastery(r.key), 0.15, `${frame}: ${r.key}, elsewhere, is a deck past the cap`);
    // and the VALUE says so on its own: of every new thing this player has, the twenty worth most to winning from standing are
    // all escapes from there, a defence of a finish among them (traffic alone would also start there, because only those two
    // positions have moves left to learn; it is the value that ranks the defence)
    const game = a._ratingGame(frame), F = a.flowScore();
    const items = ngPracticeItems({ day: a._epochDay(), srs: a.srs, stage: a.stage, decks: a._gameplanDecks(true), game,
      seats: a._practiceSeats(game), moves: a.moves, moveSeats: a._practiceSeatsAt.mseats }).items.filter((it) => it.row == null);
    assert.ok(items.length > 1000, `${frame}: ${items.length} new things`);
    const val = ngPracticeValue({ items, flow: F, mastery: (k) => a.mastery(k), game, share: 0 });
    const byId = new Map(items.map((it) => [it.id, it]));
    const top = [...val.g.entries()].sort((x, y) => y[1] - x[1]).slice(0, 20).map(([id]) => byId.get(id));
    assert.ok(top.length === 20 && top.every((it) => (it.kind === "move" ? C.CH.has(it.seat) : C.weak(it.deck))),
      `${frame}: the 20 worth most: ${top.map((it) => it.deck || it.seat).join(", ")}`);
    // every new thing worth anything to winning is an escape from there; and every defence of a finish the top player goes for
    // there is priced above nothing (measured: 178 valued things in gi, the first defence 31st, behind the moves, which count 5)
    const valued = items.filter((it) => val.g.get(it.id) > 0), isWeak = (it) => (it.kind === "move" ? C.CH.has(it.seat) : C.weak(it.deck));
    assert.ok(valued.length >= 50 && valued.every(isWeak), `${frame}: ${valued.length} valued, ${valued.filter((it) => !isWeak(it)).length} not an escape`);
    const defs = items.filter((it) => it.kind === "card" && it.deck.endsWith("|Defender") && C.weak(it.deck));
    assert.ok(defs.length >= 20 && defs.every((it) => val.g.get(it.id) > 0), `${frame}: ${defs.length} defences of a finish there, each priced`);
  }
});

// THE ORCHESTRATOR'S RULING ON THE PHONE COST (v1.340.0): no plan solves inside the call that asked; the value is priced once per
// mastery, after, and reused until an answer changes mastery
test("lazy: no plan solves in the call that asked; the value is priced after, once per mastery, and reused", async () => {
  const a = app("gi", players(app("gi")).one), C = () => gameplanRuntime.ngPracticeCounts();
  const c0 = C(), p1 = a.planSummary(), c1 = C();
  assert.equal(p1.value.status, "pending", "a mastery not priced yet: the traffic order now, said");
  assert.equal(c1.solves, c0.solves, "and not one solve inside the call");
  assert.ok(c1.plans > c0.plans, "a plan was built (the counter looked)");
  for (const r of p1.fresh) assert.equal(r.reason, "New cards, picked for how often this comes up in your rolls.", "the words of the order it is");
  const p2 = await settled(a), c2 = C();
  assert.equal(p2.value.status, "ok");
  assert.ok(c2.solves > c1.solves && c2.warmed === c1.warmed + 1, "the warm-up priced it, once");
  // in slices (fix-plan-warmup): the walk and FLOW's plies a few milliseconds a task, never the warm-up whole
  assert.ok(c2.slices - c1.slices > 1, `the warm-up ran in ${c2.slices - c1.slices} tasks`);
  a._knowledgeRevision = (a._knowledgeRevision || 0) + 1;   // asked again, nothing learned: the same mastery
  const p3 = a.planSummary(), c3 = C();
  assert.equal(p3.value.status, "ok", "reused");
  assert.equal(c3.solves, c2.solves, "no solve: the mastery did not change");
  a.prep = { ...a.prep, "Side Control|Bottom": 1 }; a._knowledgeRevision++;   // an answer that changes mastery
  const p4 = a.planSummary(), c4 = C();
  assert.equal(p4.value.status, "pending", "a new mastery: priced again, after");
  assert.equal(c4.solves, c3.solves, "still never inside the call");
  // the drawer row's count (`planSummary(1)`): the plain law, never a solve, never the value read; it starts the warm-up
  await settled(a);
  a.prep = { ...a.prep, "Mount|Top": 1 }; a._knowledgeRevision++;
  const c5 = C(), pc = a.planSummary(1), c6 = C();
  assert.equal(pc.value.status, "skipped", "the count reads no value");
  assert.equal(c6.solves, c5.solves, "and solves nothing in the call");
  assert.ok(c6.pending, "but the warm-up for this mastery has started");
  const p6 = await settled(a);
  assert.equal(p6.value.status, "ok", "and the next plan finds it priced");
  // with something due filling the day, nothing is priced at all
  const due = app("gi", players(app("gi")).returning), d0 = C(), pd = due.planSummary(), d1 = C();
  assert.ok(d1.plans > d0.plans, "a plan was built");
  assert.equal(pd.value.status, "unused", "a day of reviews needs no value");
  assert.equal(d1.solves, d0.solves, "and asks for none");
  await settled(a);
});
