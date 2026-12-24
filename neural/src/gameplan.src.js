// A study plan owns a frozen selection; SRS owns review debt. No clock, DOM, grade
// writer or game probability lives here. Units are distinct question hashes, not
// deck copies, prep credits, or predicted real-world wins.
import { ngGameplanReviewed, ngGameplanDebt } from "./gameplan-debt.src.js";
import { ngPracticeOrder, ngPracticeValueGen, ngPqMetFirst } from "./practice-queue.src.js";
// the value order's counters (v1.340.0): plans built, solves made, warm-ups landed; read by the journeys through the runtime
export { ngPracticeCounts } from "./practice-queue.src.js";
// Master the game's list (L1, v1.290.0) rides this deferred bundle: the runtime the page already waits for
export { ngMasterRows, ngMasterStart, ngMasterWhen, ngMasterPaint, ngMasterCard, ngCardFlag, ngHoverLook } from "./master-list.src.js";
// the cloze (L2, v1.292.0): a position's moves, asked in the list; the app calls these through the runtime
export { ngClozeGo, ngClozeOwed, ngClozeStep, ngClozeClose, ngClozeResume, ngClozeFrame, ngClozeWay, ngClozeLeads, ngClozeAsk, ngClozeLeadsOf } from "./master-cloze.src.js";
// the light (L2b S1, v1.295.0): what the map shows where; `draw()` calls it through the runtime (`_drawLight`)
export { ngLightDraw } from "./map-light.src.js";
// a list studied as a deck (LISTDECK1, v1.383.0): due first, then its new cards; `openListSession` calls these through the runtime
export { ngListDeck, ngListDeckDue, ngListDeckReview, ngListDeckProgress } from "./list-deck.src.js";
export const NG_GAMEPLAN_VERSION = 1;

function ngGameplanFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(ngGameplanFreeze);
    Object.freeze(value);
  }
  return value;
}
function ngGameplanUnique(xs) { return [...new Set(xs)]; }
function ngGameplanCompare(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
function ngGameplanCanonical(v) {
  if (Array.isArray(v)) return v.map(ngGameplanCanonical);
  return v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ngGameplanCanonical(v[k])])) : v;
}
function ngGameplanEqual(a, b) { return JSON.stringify(ngGameplanCanonical(a)) === JSON.stringify(ngGameplanCanonical(b)); }

// A provider must explicitly certify learning opportunity, its profile/context,
// exposure, headroom and assumptions. An action's max-Q is never study value.
// The score is only an ordering key. It is never summed or displayed as win gain.
// `met` (v1.423.0): the order's own test of what the player has met (practice-queue.src.js); of decks within a tenth of the best
// score left, one of those comes first, as among the day's new cards.
export function ngGameplanRecommendations(provider, stamp, decks, met) {
  const fallback = { status: "unavailable", rows: [], assumptions: [], missing: [] };
  if (!provider || provider.status === "unavailable") return fallback;
  if (provider.status === "pending") return { ...fallback, status: "pending" };
  if (provider.kind !== "learning-opportunity" || provider.stamp !== stamp || !Array.isArray(provider.assumptions) || !provider.assumptions.length) {
    return { ...fallback, status: "stale" };
  }
  const byKey = new Map((provider.rows || []).map((r) => [r.key, r]));
  const rows = [], missing = [];
  for (const [key, d] of Object.entries(decks)) {
    if (d.allowed === false || !d.count || !(d.headroom > 0)) continue;
    const r = byKey.get(key);
    // a deck the known moves fill (stage 2) has nothing for a comparison to rank: not missing, so never "partial"
    if (!r && d.oddsFull) continue;
    if (!r || r.status !== "ready" || !Number.isFinite(r.score) || !Number.isFinite(r.exposure) || r.exposure < 0 ||
        !Number.isFinite(r.headroom) || r.headroom <= 0 || r.headroom > d.headroom + 1e-9 ||
        typeof r.reason !== "string" || !r.reason.trim() || !r.role || r.role !== key.split("|")[1]) {
      missing.push(key); continue;
    }
    if (r.score > 0 && r.exposure > 0) rows.push({ key, score: r.score, exposure: r.exposure, headroom: r.headroom, role: r.role, reason: r.reason });
  }
  rows.sort((a, b) => b.score - a.score || ngGameplanCompare(a.key, b.key));
  return {
    status: missing.length ? "partial" : rows.length ? "ready" : "exhausted",
    rows: ngPqMetFirst(rows, (r) => r.score, met && ((r) => met({ deck: r.key }))), missing, assumptions: provider.assumptions.slice(),
  };
}

// D1 (owner, 2026-09-30): "every player, a new one included, always has a plan". With no study
// comparison to rank by (none requested yet, still computing, or out of date), the plan's ranking is
// the weak-spots ranking the app already computes (FLOW, `weakSpots()`). The plan says so
// (`status: "weak-spots"`, and `comparison` keeps the comparison's own state); it is never passed off
// as a comparison result. Rows arrive ranked, one per technique family; the same deck gate applies.
// Since PLAN2 (v1.398.0, the owner's U270 a) NEW material does not come from it on the worth plan: today's new things and
// "More new cards" come by value from standing (`ngGameplanWorth`); the weak spots rank More new cards only while the value
// cannot be priced (a cold FLOW, no start, a failed solve), said ("weakest first"), and on today's order (no game yet).
export function ngGameplanWeakSpots(fallback, decks) {
  const rows = [];
  for (const r of fallback?.rows || []) {
    const d = decks[r.key];
    if (!d || d.allowed === false || !d.count || !(d.headroom > 0) || typeof r.reason !== "string" || !r.reason.trim()) continue;
    rows.push({ key: r.key, role: r.key.split("|")[1] || "", reason: r.reason, source: "weak-spots" });
  }
  return { status: "weak-spots", rows, missing: [], assumptions: (fallback?.assumptions || []).slice() };
}

// Consumer of ngMdpEvaluateStudyScenarios (mdp-learning.src.js). Root owns that
// asynchronous producer and supplies the expected full stamp alongside our local
// UI stamp. Each scenario was solved jointly; assigning its rank to related decks
// is not an additive attribution or a prediction about a person's learning.
export function ngGameplanFromModel(result, context) {
  const unavailable = { kind: "learning-opportunity", stamp: context.stamp, status: "unavailable", rows: [], assumptions: [] };
  if (!result || result.status === "unavailable") return unavailable;
  if (result.apiVersion !== 1 || result.policySemantics !== "reoptimized" ||
      !context.modelStamp || !ngGameplanEqual(result.stamp, context.modelStamp) ||
      !ngGameplanEqual(result.startDistribution, context.startDistribution) ||
      !context.exposurePolicyId || result.exposurePolicyId !== context.exposurePolicyId ||
      !Array.isArray(result.startDistribution) || !result.startDistribution.length) return unavailable;
  const start = result.startDistribution;
  // The producer validates rational mass exactly; this consumer also accepts its
  // fraction-string wire representation instead of silently rejecting "1/2".
  const probability = (v) => {
    const fraction = typeof v === "string" && v.match(/^(\d+)\/(\d+)$/);
    return fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(v);
  };
  if (start.some((s) => !s.stateId || !Number.isFinite(probability(s.probability)) || probability(s.probability) < 0) ||
      Math.abs(start.reduce((n, s) => n + probability(s.probability), 0) - 1) > 1e-9) return unavailable;
  const rows = new Map();
  for (const scenario of result.scenarios || []) {
    if (scenario.status !== "ready" || !Number.isFinite(scenario.simulatedWinDelta) || !scenario.baselinePolicyId || !scenario.scenarioPolicyId) continue;
    for (const deck of scenario.deckKeys || []) {
      const e = (scenario.exposure || []).find((r) => r.deckKey === deck.deckKey && r.role === deck.role);
      if (!e || e.status !== "ready" || !["hitting-probability", "expected-visits"].includes(e.kind) ||
          !Number.isFinite(e.value) || e.value < 0 || (e.kind === "hitting-probability" && e.value > 1) ||
          !Number.isFinite(deck.headroom) || deck.headroom <= 0 || deck.headroom > 1) continue;
      const r = { key: deck.deckKey, role: deck.role, status: "ready", headroom: deck.headroom,
        exposure: e.value, score: scenario.simulatedWinDelta, scenarioId: scenario.id,
        // ONE PLAIN SENTENCE PER CARD (item 9, owner 2026-09-30). The caveats (joint practice, game
        // effects only) live once in `assumptions`, shown under "Why these decks?".
        reason: "Practising this could win you more games when " + ({ Top: "playing on top", Bottom: "playing from bottom",
          Attacker: "attacking", Defender: "defending" }[deck.role] || "using it") + ", from your chosen starts." };
      if (!rows.has(r.key) || rows.get(r.key).score < r.score) rows.set(r.key, r);
    }
  }
  const ruleset = context.modelStamp.ruleset || context.ruleset;
  const horizon = context.modelStamp.horizon || context.horizon;
  if (!["gi", "nogi"].includes(ruleset) || !horizon || !horizon.kind) return unavailable;
  return { kind: "learning-opportunity", stamp: context.stamp, status: result.status, rows: [...rows.values()], diagnostics: result,
    assumptions: ["Compared in " + (ruleset === "nogi" ? "no-gi" : "gi") + " from " + start.length + " chosen starting position" + (start.length === 1 ? "" : "s") + ", " +
        (horizon.kind === "actual-roll" ? "to the end of the current roll" : "with no move limit") + ", assuming the best moves before and after practising the material together.",
      "These are game effects; they don't measure improvement on the mat."] };
}

// PRACTICE IS ONE SESSION (owner U56 e, D-565): "Practice is flashcards reviewing which included past +
// new (new = gaps)… similar to how Anki mixes known + new cards." The ratio is counted in CARDS: a new
// deck is slipped in once the reviews before it pay four cards for every new card so far (80/20, the
// blend the owner chose for deck seasoning). Four keeps reviews the bulk of a heavy day without starving
// the gaps; two would double tomorrow's debt from a day already in debt. Decks are dealt WHOLE (a median
// of 8 cards), so the copy says "a new technique after every few reviews", never "one card per four"
// (SIDE-R2 M1). Reviews are never capped (goals, not limits).
// Not exported: the deferred chunk pays for every exported name, and nothing outside reads it.
const NG_PRACTICE_REVIEWS_PER_NEW = 4;
// THE DAY'S NEW-CARD QUOTA — the owner's number to set (his question U63); one line, so a change or a
// revert is one line. New cards fill what reviews leave of the goal (`left`, the goal less today's
// answers), and never fewer than one in five of it, so a heavy day still mixes; they stop once the day's
// answers reach the goal. Non-increasing in `due` (SIDE-R2 M2: the first curve gave 16 owed reviews 4 new
// cards and 77 owed the whole goal again). Goal 20: 20 new on a clear day, 4 once 16 or more are owed.
const ngPracticeRoom = (left, due) => Math.max(0, Math.min(left, Math.max(left - due, Math.ceil(left / (NG_PRACTICE_REVIEWS_PER_NEW + 1)))));

// the presenter's sentence for withheld material, verbatim (gameplan-study-presenter.src.js TEXT.limited)
const NG_GAMEPLAN_LIMITED = "Some compared material isn't in today's new cards; its effect is not counted in this plan.";
// MOVES ANSWERED TODAY (Stage 4 S0, v1.286.0): only when the caller asks for moves (`worth.moveSeats`), every answer counts 1
// toward the day's goal, a move's as a card's: a row of the `moves` record written today (an escape's too: an answer is an
// answer). The eager count (`practiceToday`, gameplan-debt.src.js) still counts cards only; S1 adds moves there, by this rule.
function ngGameplanMovesToday(moves, day) {
  let n = 0;
  for (const rows of Object.values(moves || {})) {
    for (const r of Object.values(rows || {})) if (Array.isArray(r) && r.length >= 4 && r.slice(0, 4).every(Number.isFinite) && r[1] > 0 && r[2] === day) n++;
  }
  return n;
}
// what the moves add to a plan's overrun once asked (S0): today's move answers and the moves the order asked; 0 for a
// plan built without moves, so every cards-only figure is today's. Every place that recomputes `overrun` adds it (the
// independent read of S0, its finding 2: the binds dropped it)
const ngGameplanMoveTerms = (p) => (p.movesToday || 0) + (p.moves ? p.moves.length : 0);
// Deck descriptors: {count, questions:[hash], exact, allowed, headroom, oddsFull?}.
// A manifest supplies shared hashes + stored SRS hashes before hydration. The
// remainder is counted as pending, never treated as already reviewed.
export function ngGameplanBuild({ day, ruleset, revision, stamp, target = 20, decks = {}, srs = {}, provider, fallback, worth }) {
  const debt = ngGameplanDebt({ srs, day, decks });
  const reviewed = ngGameplanReviewed(srs, day);
  const movesAsked = !!(worth?.moveSeats && typeof worth.moveSeats === "object");   // the builder's own test
  const movesToday = movesAsked ? ngGameplanMovesToday(worth.moves, day) : 0;
  const budget = Math.max(0, Math.floor(Number.isFinite(target) ? target : 20)), left = budget - reviewed.length - movesToday;
  // WHAT IS WORTH MOST (U171 a, v1.278.0): the day's rows come from practice-queue.src.js when the app hands it the game:
  // what is due first, worth most first, and a new card only when nothing is due (the owner's Anki rule, ANKI1).
  // Anything else (no game, no seat map) is today's order below, and the plan says why. A record with no answer is not one
  // of them since PLAN2 (v1.398.0): practice-queue.src.js deals it as a session of new things.
  // a goal, never a cap: with nothing left of today's goal, Practice deals another round of the goal's size, by worth
  const order = worth ? ngGameplanOrder({ day, goal: left > 0 ? left : budget, srs, decks, revision, ...worth }) : null;
  let ranking = ngGameplanRecommendations(provider, stamp, decks, order?.met);
  const comparison = ranking.status;
  if (fallback && ["unavailable", "pending", "stale"].includes(comparison)) ranking = ngGameplanWeakSpots(fallback, decks);
  // STAGE 2 (v1.256.0, review STAGE2E): a deck whose game odds the known moves already fill (`oddsFull`) has no in-game
  // headroom left for a comparison to rank (the presenter withholds it), while its flashcards are still new. It keeps
  // its weak-spots place AFTER every deck the comparison ranked, so a comparison never takes away what Practice offers.
  else if (fallback) {
    const ranked = new Set(ranking.rows.map((r) => r.key));
    const kept = ngGameplanWeakSpots(fallback, decks).rows.filter((r) => decks[r.key].oddsFull && !ranked.has(r.key));
    if (kept.length) ranking = { ...ranking, rows: ranking.rows.concat(kept) };
  }
  if (order?.status === "ok") return ngGameplanWorth({ day, ruleset, revision, stamp, budget, decks, debt, reviewed, ranking, comparison, order, movesToday });
  // the owner's Anki rule holds here too (ANKI1-R1, the reader's finding 3): when the worth order was asked for and the game
  // is not ready yet (no weights, no hands, no seat map), today's order serves, and a session mounted on it keeps it. Its
  // room for new cards is what the due cards leave of the goal, never ngPracticeRoom's fifth of it, and its new decks come
  // after every review (below), never slipped in between them
  const room = worth ? Math.max(0, left - debt.count) : ngPracticeRoom(left, debt.count);
  const used = new Set([...reviewed, ...debt.questions]);
  const dueKeys = new Set(debt.rows.map((r) => r.key));
  const fresh = [], more = [];
  let spent = 0, full = !room;
  for (const [index, r] of ranking.rows.entries()) {
    if (dueKeys.has(r.key)) continue;
    const d = decks[r.key], known = ngGameplanUnique(d.questions || []);
    const questions = known.filter((q) => !used.has(q));
    const pending = d.exact ? 0 : Math.max(0, d.count - known.length);
    const count = questions.length + pending;
    if (!count) continue;
    const row = { ...r, rank: index + 1, questions, pending, count, kind: "new" };
    // Soft whole-deck target: admit the first deck when room remains, explicitly
    // report its overrun. Later decks wait; due cards are never capped by budget.
    if (!full && (!fresh.length || spent + count <= room)) {
      fresh.push(row); spent += count;
      questions.forEach((q) => used.add(q));
      if (spent >= room) full = true;
    } else { full = true; more.push({ ...row, kind: "optional" }); questions.forEach((q) => used.add(q)); }   // U248: below
  }
  ngGameplanRelate(debt.rows.concat(fresh), ranking, decks);
  // THE ONE QUEUE: due rows by urgency (ngGameplanDebt's order), and the next new deck once the reviews
  // placed have paid for every new card so far plus one; whatever kind runs out first, the other follows.
  const queue = [];
  let reviews = 0, learned = 0, next = 0;
  for (const r of debt.rows) {
    // with the worth order asked for (the game not ready yet), the owner's Anki rule: no new deck before the reviews (ANKI1-R1)
    while (!worth && next < fresh.length && reviews >= NG_PRACTICE_REVIEWS_PER_NEW * (learned + 1)) { learned += fresh[next].count; queue.push(fresh[next++].key); }
    queue.push(r.key); reviews += r.count;
  }
  for (const r of fresh.slice(next)) queue.push(r.key);
  // WHERE TODAY'S NEW DECKS CAME FROM (v1.256.2), read by the summary and by Practice's count line, so the two
  // cannot disagree: all from the weak spots, all from the comparison, or the comparison's then the weak spots'
  // (decks the known moves fill, kept after the ranked ones).
  const kept = fresh.filter((r) => r.source === "weak-spots").length;
  const newFrom = !kept ? "comparison" : kept === fresh.length ? "weak-spots" : "mixed";
  // "Some compared material isn't in today's new cards" (the presenter's, when it withheld a deck: its file is in the
  // study bundle's law hashes, so it is matched here, never edited). A deck the moves fill is withheld AND kept, so
  // when EVERY withheld deck is in today's new cards the line is untrue and dropped; it stays while any is not
  // (the orchestrator's call, STAGE2H B a).
  const withheld = (provider?.study?.groups || []).filter((g) => g.status === "beneficial")
    .flatMap((g) => (g.members || []).filter((m) => m.withheld).map((m) => m.deck?.deckKey));
  const today = new Set(fresh.map((r) => r.key));
  const assumptions = withheld.length && withheld.every((k) => today.has(k))
    ? ranking.assumptions.filter((a) => a !== NG_GAMEPLAN_LIMITED) : ranking.assumptions;
  return ngGameplanFreeze({
    version: NG_GAMEPLAN_VERSION, day, ruleset, revision, stamp, target: budget, queue,
    reviewed, due: debt.rows, fresh, more, blocked: debt.blocked,
    dueQuestions: debt.questions, status: ranking.status, comparison, assumptions, newFrom, order: "oldest", orderStatus: order ? order.status : "off",
    missing: ranking.missing, room, newCards: spent, dueCards: debt.count,
    total: debt.count + spent, overrun: Math.max(0, reviewed.length + debt.count + spent + movesToday - budget),
    // S0: today's order (the game not ready) asks cards only, but with moves asked their answers today count toward the goal
    ...(movesAsked ? { movesToday } : {}),
  });
}

// THE ORDER, KEPT FOR ITS INPUTS. The drawer's Practice row asks for a plan on every refresh (a grade, a payload), and the
// order walks every deck: ~20 ms a call where today's plan takes ~6. A grade or a pull replaces `srs` and `stage` and bumps
// the knowledge revision; a deck that loads flips `exact`; a ruleset flip or a new manifest is a new game. Any of them, or a
// new day or goal, or the rating's live set landing (ANKI1-R1), builds it again; nothing else can change what it holds. THE REVISION
// IS LOAD-BEARING: `_schedule` (the reveal-unanswered path) edits `srs` IN PLACE, so the object alone would serve a stale
// order (the reader's R9; pinned in tests/practice_queue.test.mjs).
let ngGameplanOrderAt = null;
function ngGameplanOrder(input) {
  const exact = Object.values(input.decks).reduce((n, d) => n + (d.exact ? 1 : 0), 0);
  // S0: the moves record is edited IN PLACE by its writer (`_gradeMove`), like `srs` by `_schedule`, so its revision is a key
  // THE VALUE ORDER (v1.340.0): the FLOW kernel and the loss weight are keys too. The kernel, not the whole FLOW score: the score
  // is rebuilt on every roll exchange (its ledger), and a value rebuilt per exchange would cost a solve a move while nothing the
  // player answered changed; the personal policy it carries refreshes at the next answer (`revision`) or a new kernel
  const key = [input.srs, input.stage, input.game, input.seats, input.day, input.goal, input.revision, exact, input.live,
    // what the player has met (v1.423.0): the ledger's counts are a new object after every exchange, the places a Set that only grows
    input.rolled, input.stood?.size,
    input.moves, input.moveSeats, input.movesRev, input.flow ? input.flow.kernel : input.flow, input.lam, ngPracticeValueGen(), input.lazy, !!input.more];
  const c = ngGameplanOrderAt;
  if (c?.key.every((v, i) => v === key[i])) return c.order;
  const order = ngPracticeOrder(input);
  ngGameplanOrderAt = { key, order };
  return order;
}

// "MORE NEW CARDS" BY VALUE (PLAN2): every deck the weak spots' own gate lets in (allowed, cards to ask, headroom left), worth
// more than nothing from the plan's start, best first (what the player has met first within a tenth, v1.423.0), a tie by name. EVERY ROW SAYS WHY IT IS HERE, THE VALUE'S OWN SENTENCE
// (round 2, the reader's M3): a weak spots row's tier sentence ("Worth polishing once the bigger leaks are closed") under a
// button that says best first from standing was false. tests/plan_blend.test.mjs pins it. THE RANKING IS THE ORDER'S: every deck priced and sorted once per order (`ngGameplanWorthRank`; the order is
// memoised above, and its price never changes), and only the gate is read again per plan, since a deck's cards land later.
// AT MOST 100 ROWS ARE KEPT (`NG_GAMEPLAN_MORE_ROWS`, ten presses of ten): every deck worth more than nothing is about 2,600 (gi
// 2,648, no-gi 2,420 for a new player); kept whole and ranked per plan, they made every plan 5 to 7 times slower to build (28 to
// 46 ms against 5 to 6 ms here, about 0.6 MB of rows; measured with the real wire, reports/planner.md, PLAN2) for rows past the
// tenth press. The weak spots offered 60 to 97
export const NG_GAMEPLAN_MORE_ROWS = 100;
// a new card's reason, by value: today's and More new cards'; and three phrases the summaries share (one copy each, v1.423.0)
const NG_GAMEPLAN_NEW = "New cards, picked for how much they help you win and how often they come up in rolls.";
const NG_GAMEPLAN_MOST = "what comes up most in your rolls and what you are closest to forgetting";
const NG_GAMEPLAN_RANKED = "New techniques are ranked by your study comparison", NG_GAMEPLAN_KEPT = NG_GAMEPLAN_RANKED + ", then your weakest spots.";
const NG_GAMEPLAN_PART = " Some could not be compared, which does not mean you've mastered them.";
const ngGameplanWorthRank = new WeakMap();
function ngGameplanWorthPool(decks, order) {
  let rank = ngGameplanWorthRank.get(order);
  if (!rank) {
    const priced = [];
    for (const key of Object.keys(decks)) { const v = order.deckValue(key); if (v > 0) priced.push([key, v]); }
    priced.sort((a, b) => b[1] - a[1] || ngGameplanCompare(a[0], b[0]));
    // what the player has met first within a tenth, as today's new cards are (v1.423.0)
    ngGameplanWorthRank.set(order, (rank = ngPqMetFirst(priced, (x) => x[1], order.met && ((x) => order.met({ deck: x[0] }))).map((x) => x[0])));
  }
  const out = [];
  for (const key of rank) {
    const d = decks[key];
    if (!d || d.allowed === false || !d.count || !(d.headroom > 0)) continue;
    out.push({ key, role: key.split("|")[1] || "", source: "worth", reason: NG_GAMEPLAN_NEW });
  }
  return out;
}

// each row's `related`: the ranked decks that share a question with it
function ngGameplanRelate(rows, ranking, decks) {
  for (const r of rows) {
    r.related = ranking.rows.filter((other) => other.key !== r.key && (decks[other.key].questions || []).some((q) => r.questions.includes(q)))
      .map((other) => ({ key: other.key, role: other.role, reason: other.reason }));
  }
}

// THE WORTH PLAN (U171 a): the law's rows in the shape the page plays. A row that holds an owed card is a review row (its
// `owed` lists those cards; any new card of the same deck rides along), a row of new cards only is a new row. "Keep practising
// · more new cards" keeps the comparison's ranking when the player ran one, and otherwise, since PLAN2, the value order's own
// price (`ngGameplanWorthPool`); until then the weak spots'.
const ngByValue = (p) => p.value?.status === "ok" || p.value?.status === "first";   // new things by value, all of it in or the first price alone
function ngGameplanWorth({ day, ruleset, revision, stamp, budget, decks, debt, reviewed, ranking, comparison, order, movesToday = 0 }) {
  const card = (n) => n + (n === 1 ? " card" : " cards");
  // THE VALUE ORDER (v1.340.0): when new things came by value, the words say so; when it could not be priced (FLOW cold), the
  // order was traffic and the words are the ones before
  const byValue = ngByValue(order);
  const rows = order.rows.map((r) => ({ ...r, kind: r.owed.length ? "due" : "new",
    reason: !r.owed.length ? (byValue ? NG_GAMEPLAN_NEW
      : "New cards, picked for how often this comes up in your rolls.") : r.count > r.owed.length
      ? card(r.owed.length) + " due for review, so you keep what you've learned, and " + (r.count - r.owed.length) + " new." : undefined }));
  const due = rows.filter((r) => r.kind === "due"), fresh = rows.filter((r) => r.kind === "new"), keys = new Set(rows.map((r) => r.key));
  const used = new Set([...reviewed, ...rows.flatMap((r) => r.questions)]), more = [];
  // "MORE NEW CARDS", FOR THE SAME ROLL (PLAN2, v1.398.0; the owner's U270 a, 9 Dec 2026: every pick of your next new technique
  // prepares for a roll that starts standing). With no comparison of the player's own (the ranking is the weak spots: a roll from
  // wherever rolls start, a loss counted double), the decks come by what one new card adds from standing, the price today's new
  // things were dealt by (`order.deckValue`). A COMPARISON THE PLAYER RAN keeps its own ranking: they chose where it starts.
  // While the value is not priced yet ("pending", a cold FLOW), the weak spots serve, said as before ("weakest first").
  // `moreFrom` names which, for the button's words (app.src.jsx `_newOrderText`) and the plan's own
  // A DAY OF REVIEWS priced nothing (practice-queue.src.js: the value only when new material is reached), so it has no deck
  // price; its button still promises the roll from standing (`morePrice`), and the app keeps the promise: it plans again with
  // `more`, which prices the decks in slices after the frame, once the button is first in view or at its press, and lands as any
  // later plan does (app.src.jsx `_practiceMoreLanded`); a press before that waits, said (`moreWait`). THE PROMISE ONLY WHERE IT
  // CAN BE KEPT (round 2, the reader's L1): a cold FLOW or a start the kernel lacks prices nothing (`order.canPrice` false), so
  // the button says "weakest first" from the start, never a promise of standing that flips at the press
  const moreFrom = ranking.status !== "weak-spots" ? "comparison" : typeof order.deckValue === "function" ? "worth" : "weak-spots";
  const morePrice = moreFrom === "weak-spots" && !order.moreAsked && !!order.canPrice && !!order.value && (order.value.status === "unused" || order.value.status === "pending");
  const pool = moreFrom === "worth" ? ngGameplanWorthPool(decks, order) : ranking.rows;
  let moreCapped = false;
  for (const [index, r] of pool.entries()) {
    if (moreFrom === "worth" && more.length >= NG_GAMEPLAN_MORE_ROWS) { moreCapped = true; break; }
    const d = decks[r.key];
    if (keys.has(r.key) || !d) continue;
    const questions = [...new Set(d.questions || [])].filter((q) => !used.has(q)), pending = d.exact ? 0 : Math.max(0, d.count - (d.questions || []).length);
    // A ROW OF "MORE NEW CARDS" BRINGS CARDS NO EARLIER ROW BROUGHT (U248): its questions are taken as it is listed. The weak
    // spots list one row per node since U248: a place's two seats are two nodes, and 13 of 133 places hold the same cards on both
    // (Side Control, Half Guard, Mount…; the other 120 share 2 of about 10, measured with cards loaded: before they load, both lists
    // hold only the shared ids). Without this the button offered both seats of those and the second added nothing (practice-order.spec.ts)
    if (questions.length + pending) { more.push({ ...r, rank: index + 1, questions, pending, count: questions.length + pending, kind: "optional" }); questions.forEach((q) => used.add(q)); }
  }
  ngGameplanRelate(rows, ranking, decks);
  const dueQuestions = [...new Set(due.flatMap((r) => r.owed))];
  const newCards = rows.reduce((n, r) => n + r.count - r.owed.length, 0), total = dueQuestions.length + newCards;
  // THE GUARD IS WHOLE only when every one of the three due longest was known to be answerable (R409, the reader's finding
  // 1): built before the rating's live set landed, it guards the shared questions alone, so the sentence is not said and the
  // app plans an untouched session again when the set lands (`_practiceGuard`)
  const guarded = !order.counts.law.short;
  return ngGameplanFreeze({
    version: NG_GAMEPLAN_VERSION, day, ruleset, revision, stamp, target: budget, queue: rows.map((r) => r.key),
    reviewed, due, fresh, more, blocked: debt.blocked, dueQuestions, status: ranking.status, comparison,
    // `moreText`: the words after "More new cards ·" when they come by value, carried here so the eager bundle holds none of them
    assumptions: ranking.assumptions, newFrom: "worth", moreFrom, ...(moreFrom === "worth" || morePrice ? { moreText: "for rolls that start standing" } : {}),
    ...(morePrice ? { morePrice, moreWait: "finding the best for rolls that start standing\u2026" } : {}), ...(order.morePending ? { morePending: true } : {}),
    // WHY THE BUTTON STOPS (round 2, the reader's L9): its list empty, the button says so instead of going grey without a word;
    // by value the list holds the best 100 (`NG_GAMEPLAN_MORE_ROWS`), so after ten presses that is the reason
    moreEnd: moreCapped ? "A session adds at most " + NG_GAMEPLAN_MORE_ROWS + " new techniques"
      : moreFrom === "comparison" ? "That is every technique your comparison ranked" : "That is every new technique for now",
    order: "worth", orderStatus: "ok",
    visits: order.visits, counts: order.counts, guarded, missing: ranking.missing, room: newCards, newCards, dueCards: dueQuestions.length,
    total, overrun: Math.max(0, reviewed.length + total + ngGameplanMoveTerms({ movesToday, moves: order.moves }) - budget),
    // S0: the asked moves pass through as the order listed them (each visit's `moves` too), with today's move answers. The
    // card figures above stay the cards' (`total`, `dueCards`, `newCards`); only `overrun` counts the moves, and only when asked
    ...(order.moves ? { moves: order.moves, movesToday } : {}),
    // the value order's own record ({status, lam, start, counts}): what the page says, and what a spec reads
    ...(order.value ? { value: order.value } : {}),
    // ANKI1-R1: "at most 6" is a visit's, not the page's (a position comes round again while its cards are due, the
    // reader's finding 4); "nothing is due" is this ruleset's game (a card in a deck it hides waits in "Everything owed",
    // finding 1); and "Keep practising" deals the next round, "More new cards" adds whole techniques (finding 5)
    // the view's name since v1.276.0 (owner U169 c), "Master the game": the deferred planner cannot see app.src.jsx's
    // NG_PRACTICE_NAME, so the words are here; tests/practice_queue.test.mjs pins the two equal
    // v1.382.0 (U267 a, win chance only): the new-card clause ends at "the way you play". Until then it went on ", a loss counting
    // as 3 wins" (U229 c), the one place a player read the plan's loss weight. Pinned by tests/plan_blend.test.mjs and
    // e2e/journeys/gameplan-learning-loop.spec.ts
    // v1.402.0 (LOSS4, a win +1 and a loss -1, `NG_PQ_LOSS`): the two clauses that said "the ones that MOST raise your chance of
    // winning" became false (a win-only order raises it more for some players: PR #532's reader, M1), so both say the rule as it
    // is: first what most improves a roll from standing, more wins and fewer losses (4 bytes shorter each: the deferred bundle sits
    // at its ceiling).
    // v1.423.0 (THE DEEPER PLAN, practice-queue.src.js): new cards come by what they add to winning AND how often they come up, and
    // of near equals what the player has met: the six sentences that said winning alone say both, none longer than it was
    why: "Master the game asks the cards that are due first, position by position, starting where it is worth most: " + NG_GAMEPLAN_MOST +
      ". It asks about six at a position at a time, and a position comes round again " +
      "while its cards are due. " + (guarded ? "The three cards due longest come every day, " + (order.moves ? "moves among them, " : "") + "so none waits forever. " : "") + "New cards come only when nothing " +
      "due in this game is left" + (byValue ? ", first what helps you win and comes up most, " +
      "and of two close ones the one you have met" : "") + "; a card due in a deck this ruleset leaves out waits in \u201cEverything owed, oldest first\u201d. " +
      "Correct answers make your moves more likely to work in the game; that is not a measure of real grappling. A question two decks " +
      "share counts once. \u201cKeep practising\u201d deals the next round; \u201cMore new cards\u201d adds whole new techniques" +
      // PLAN2: by value, the same rule as today's new things, and the weak spots' own caveat would describe another ranking
      (moreFrom === "worth" || morePrice ? ", first what helps you win and comes up most." : ": " + ranking.assumptions.join(" ")),
  });
}

// THE PAGE'S TWO LINES FOR A WORTH PLAN (the heading over the open card, the count in "Practice details"), here so the eager
// bundle carries none of their copy. `live` is ngGameplanProgress's; `key` the open row's deck.
// A row the ORDER placed carries a numeric `visit`; a row appended by "More new cards" or a Path lesson does not (STAGE3-R1,
// the reader's finding 3: it printed "NaN"), so it is named apart, and its cards are counted apart, by how they were picked.
export function ngGameplanLines(plan, live, key) {
  if (!plan || plan.order !== "worth") return null;
  const rows = plan.due.concat(plan.fresh), row = rows.find((r) => r.key === key), n = plan.visits.length;
  const placed = (r) => typeof r.visit === "number" && r.visit >= 0, lesson = (r) => r.source === "lesson";
  // a place the list opened with nothing due there (L1, `openMasterAt`: free review) is named by its place, never counted as new
  const place = (r) => r.source === "place";
  // a belt lesson the player opened rides in the session apart from "More new cards" (STAGE3-R2 d): named and counted by how it came;
  // "From the Path" and "from the Path" until v1.287.0, when the Path left the drawer (O4): "Belt lessons", "from belt lessons" (5 B shorter, v1.287.0: the deferred ceiling dev v1.286.0 set)
  const apart = (keep) => rows.filter((r) => !placed(r) && keep(r)).reduce((k, r) => k + r.count - (r.owed ? r.owed.length : 0), 0);
  const extra = apart((r) => !lesson(r) && !place(r)), path = apart(lesson), outside = plan.counts?.built?.outsideDue || 0;
  const cards = (k) => k + (k === 1 ? " card" : " cards"), name = (seat) => (seat ? seat.replace("|", " \u00b7 ") : "Other cards");
  // new cards only when nothing is due (ANKI1): a day of reviews says so instead of "0 new"
  const fresh = plan.newCards - extra - path;
  return { heading: !row ? "Master the game" : placed(row) ? name(row.seat) + " \u00b7 position " + (row.visit + 1) + " of " + n : lesson(row) ? "Belt lessons" : place(row) ? name(row.seat || row.key) + (row.owed?.length ? "" : " \u00b7 free review") : "More new cards",
    count: n + (n === 1 ? " position" : " positions") + ": " + (live.dueCards ? cards(live.dueCards) + " to review \u00b7 " : "") +
      (fresh ? fresh + (ngByValue(plan) ? " new, by how much and how often " + (fresh === 1 ? "it helps" : "they help") : " new, by how often they come up in your rolls")
        : "new cards come when nothing is due") +
      // (PLAN2: rows "More new cards" added by value say so, as its button does; "weakest first" there was false from v1.398.0)
      (extra ? "; " + extra + " more new, " + ((plan.moreFrom === "worth" && plan.moreText) || (plan.status === "weak-spots" ? "weakest first" : "ranked by your study comparison")) : "") +
      (path ? "; " + path + " from belt lessons" : "") +
      // a card due in a deck this ruleset hides or does not price never stops new cards (ANKI1-R1, finding 1): the line says
      // how many, and where they are, in the words the polite line uses for content that is not available
      (outside ? "; " + outside + (outside === 1 ? " due card isn't in this game; it stays due in " : " due cards aren't in this game; they stay due in ") +
        "\u201cEverything owed, oldest first\u201d" : "") };
}

// WHAT HAS BEEN SHOWN STAYS (v1.424.4): the plan `next`, its price in, behind the place the page is already showing (`plan`'s
// first visit, its rows and moves as they stand). The other places come in `next`'s order: without a question or move the shown
// place holds, without that place again unless something is owed there, until the day asks as much as `next` did. The price
// usually puts the shown place first itself (practice-queue.src.js, "first"), and then only the places after it change
export function ngGameplanKeep(plan, next) {
  const own = (r) => r.visit === 0, R = plan.due.concat(plan.fresh).filter(own), M = (plan.moves || []).filter(own), visits = [plan.visits[0]];
  const held = new Set([...R.flatMap((r) => [r.key, ...r.questions]), ...M.map((m) => m.id)]);
  const asked = (rows, moves) => rows.reduce((n, r) => n + r.count, 0) + moves.length, most = asked(next.due.concat(next.fresh), next.moves || []);
  const rest = next.due.concat(next.fresh).filter((r) => !held.has(r.key)).map((r) => { const questions = r.questions.filter((q) => !held.has(q)); return { ...r, questions, count: questions.length + r.pending }; });
  for (const [i, v] of next.visits.entries()) {
    const at = (r) => r.visit === i, rows = rest.filter((r) => at(r) && r.count), moves = (next.moves || []).filter((m) => at(m) && !held.has(m.id));
    const owes = rows.some((r) => r.owed.length) || moves.some((m) => m.owed);
    if (!(rows.length + moves.length) || (!owes && (v.seat === visits[0].seat || asked(R, M) >= most))) continue;
    const visit = visits.push({ ...v, keys: rows.map((r) => r.key), ...(v.moves ? { moves: moves.map((m) => m.id) } : {}) }) - 1;
    R.push(...rows.map((r) => ({ ...r, visit }))); M.push(...moves.map((m) => ({ ...m, visit })));
  }
  return { ...next, visits, queue: R.map((r) => r.key), due: R.filter((r) => r.kind === "due"), fresh: R.filter((r) => r.kind !== "due"), ...(next.moves ? { moves: M } : {}) };
}

// Hydration binds unknown question identities without reranking the plan. Known
// identities never change underneath an answer. New content requires a refresh.
export function ngGameplanBind(plan, decks, srs) {
  if (plan.order === "worth") return ngGameplanBindWorth(plan, decks, srs);
  const used = new Set([...plan.reviewed, ...plan.dueQuestions]);
  const bind = (r) => {
    const d = decks[r.key];
    if (!r.pending || !d || !d.exact) { r.questions.forEach((q) => used.add(q)); return r; }
    const questions = ngGameplanUnique(d.questions).filter((q) => !used.has(q));
    questions.forEach((q) => used.add(q));
    return { ...r, questions, count: questions.length, pending: 0 };
  };
  const fresh = plan.fresh.map(bind);
  if (fresh.every((r, i) => r === plan.fresh[i])) return plan;
  const newCards = fresh.reduce((n, r) => n + r.count, 0);
  return ngGameplanFreeze({ ...plan, fresh, newCards, total: plan.dueCards + newCards,
    overrun: Math.max(0, plan.reviewed.length + plan.dueCards + newCards + ngGameplanMoveTerms(plan) - plan.target) });
}

// A worth row's placeholders become the deck's first cards with no row, once its cards land: never a card answered before,
// never one another row holds, and never more than the row asked for (U171 a's "at most 6 per position").
function ngGameplanBindWorth(plan, decks, srs) {
  const rows = plan.due.concat(plan.fresh), used = new Set([...plan.reviewed, ...rows.flatMap((r) => r.questions)]);
  const bind = (r) => {
    const d = decks[r.key];
    if (!r.pending || !d || !d.exact) return r;
    const answered = (srs && srs[r.key]) || {};
    const add = ngGameplanUnique(d.questions).filter((q) => !used.has(q) && !answered[q]).slice(0, r.pending);
    add.forEach((q) => used.add(q));
    return { ...r, questions: r.questions.concat(add), count: r.questions.length + add.length, pending: 0 };
  };
  const due = plan.due.map(bind), fresh = plan.fresh.map(bind);
  if (due.every((r, i) => r === plan.due[i]) && fresh.every((r, i) => r === plan.fresh[i])) return plan;
  const newCards = due.concat(fresh).reduce((n, r) => n + r.count - (r.owed ? r.owed.length : 0), 0), total = plan.dueCards + newCards;
  return ngGameplanFreeze({ ...plan, due, fresh, newCards, total, overrun: Math.max(0, plan.reviewed.length + total + ngGameplanMoveTerms(plan) - plan.target) });
}

export function ngGameplanProgress(plan, { srs = {}, day, decks = {} }) {
  const debt = ngGameplanDebt({ srs, day, decks });
  const owed = new Set(debt.questions), reviewed = new Set(ngGameplanReviewed(srs, plan.day));
  // ANKI1-R1 (the reader's finding 2): a question its loaded deck no longer holds can never be answered here; it is
  // dropped from what the session waits for the moment that is known (it stays due, counted in `blocked`: the polite line
  // says so), so the session completes and "Keep practising" is reachable
  const gone = (r, q) => decks[r.key] && decks[r.key].exact && !decks[r.key].questions.includes(q);
  const dead = new Set(plan.due.concat(plan.fresh).flatMap((r) => r.questions.filter((q) => gone(r, q))));
  const rows = plan.due.concat(plan.fresh).map((r) => {
    // Deleted/ reset schedule entries do not prove a review. Both success and a
    // recorded failure resolve today's obligation; revealing an answer does not.
    const remaining = r.questions.filter((q) => !dead.has(q) && (!reviewed.has(q) || owed.has(q)));
    return { key: r.key, remaining, count: r.count, pending: r.pending,
      done: !remaining.length && !r.pending, completed: r.questions.length - remaining.length };
  });
  // a worth plan is done when what it asked is answered: the owed pile beyond it is not the day's debt (U171 a)
  const worth = plan.order === "worth";
  const complete = day === plan.day && (worth || !debt.count) && rows.every((r) => r.done) && plan.dueQuestions.every((q) => reviewed.has(q) || (worth && dead.has(q)));
  const required = ngGameplanUnique(plan.dueQuestions.concat(plan.due.concat(plan.fresh).flatMap((r) => r.questions)));
  const missing = [...dead];
  return { rows, complete, dayChanged: day !== plan.day, dueCards: worth ? plan.dueQuestions.filter((q) => !dead.has(q) && (!reviewed.has(q) || owed.has(q))).length : debt.count,
    // a worth plan claims no new debt: a card that came due after it was built joins the next round by worth, or
    // "Everything owed", never this session (STAGE3-R1: a refresh no longer re-plans a session in progress)
    newDebt: worth ? [] : debt.questions.filter((q) => !plan.dueQuestions.includes(q)),
    completed: required.filter((q) => reviewed.has(q) && !owed.has(q)).length, total: plan.total,
    blocked: ngGameplanUnique(debt.blocked.concat(missing)) };
}

// PLAIN COPY (item 9 + D2, owner 2026-09-30). The counts live in the session's own headings, so this
// says only what they cannot: the daily goal, any overrun, and what ranks the new techniques. It is
// also the Explore cell's tooltip.
export function ngGameplanSummary(plan) {
  const cards = (n) => n + (n === 1 ? " card" : " cards");
  // v1.256.1 (STAGE2G): when EVERY new deck was kept from the weak spots (decks the known moves fill, which a
  // comparison cannot rank), the line says where they came from, never the comparison's "nothing new worth adding".
  // v1.256.2 (STAGE2H A a): ranked decks THEN kept ones read "ranked by your study comparison, then your weakest
  // spots", the partial status keeping its second sentence. A plan with no kept deck reads as it always did.
  const from = plan.status === "weak-spots" ? "comparison" : plan.newFrom;
  const source = plan.order === "worth" ? "Positions come in order of what is worth most: " + NG_GAMEPLAN_MOST +
    (ngByValue(plan) ? "; new ones by how much they help you win and how often they come up." : ".") : {
    "weak-spots": "New techniques are your weakest spots first.",
    ready: NG_GAMEPLAN_RANKED + ".",
    partial: NG_GAMEPLAN_RANKED + "." + NG_GAMEPLAN_PART,
    exhausted: "Your study comparison found nothing new worth adding. Reviews still count.",
    unavailable: "There is no ranking for new techniques yet. Reviews still count.",
    pending: "The ranking for new techniques is loading. Reviews still count.",
    stale: "The ranking for new techniques is out of date: refresh the plan. Reviews still count.",
    "ready+kept": NG_GAMEPLAN_KEPT,
    "partial+kept": NG_GAMEPLAN_KEPT + NG_GAMEPLAN_PART,
  }[from === "weak-spots" ? "weak-spots" : from === "mixed" ? plan.status + "+kept" : plan.status];
  // Frozen with the plan, so it speaks of the time BEFORE it opened: the session heading below counts
  // what happens after (a live "you've answered 0 today" read wrong once the session was done).
  // L2 (the guard's two sentences, Part A2 §4, ruled): once the plan asks moves, a move IS one of the cards the goal counts
  return "Your daily goal is " + cards(plan.target) + (plan.moves ? ", a move from a position counting as one" : "") +
    (plan.reviewed.length ? "; the " + cards(plan.reviewed.length) + " you'd already answered today count toward it." : ".") +
    (plan.overrun ? " Today's session runs " + cards(plan.overrun) + " over the goal." : "") +
    (plan.due.concat(plan.fresh).some((r) => r.pending) ? " Card counts settle as decks load." : "") + " " + source;
}
