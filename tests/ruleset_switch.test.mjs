// THE RULESET SWITCHED WITH A HAND ON THE TABLE (v1.425.4). Settings, gi to no-gi, changed everything the ruleset decides but the
// cards already dealt: a gi card stayed on the table, and some of them lead to a place no-gi does not have, where the player holds
// nothing and the roll begins again. `setGiMode` deals the hand again now (`_dealAgain`): the same seat, the same player, every card
// the new ruleset has there. Nothing else of the roll moves: the question on the card and its clock, the count, the log, the seat.
// A hand is all the cards of the place and nothing is drawn, so there and back gives the same hand: no switch turns it for better ones.
// Not dealt again: a move under way (there is no hand; the next landing deals), escapes (the rush of a finish already begun), and a
// seat the new ruleset does not have.
// Real wire, real app methods; the drawing is recorded, not done. In a browser: e2e/journeys/ruleset-switch.spec.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const Component = new Function("DCLogic", "React", knowledgeSource + "\n" + read("neural/src/app.src.jsx") + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });
const wire = JSON.parse(read("source/quartz/static/neural/graph-data.json"));
globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(read("source/quartz/static/neural/" + String(url).replace("/switch-test/", ""))) });

const STUBS = ["fx", "setEvent", "flashFx", "flare", "clearTimers", "clearLandCard", "_declineLandQ", "renderLandCard", "buildDrillPanel",
  "_syncHandLayer", "_highlightStagedCard", "setBeacon", "_sayArrivalIfPending", "startLandRipple", "hydrateDecks", "hideCenter", "showCenter",
  "releaseCamera", "_prefetchLandDeck", "_prefetchDefendDeck", "frameNodes", "killVignette", "_endArrival", "stopReplay", "cancelChoiceValues",
  "hideOptDetail", "_closeRoll", "_updateComboChip", "_cancelCheckpoint", "pauseTimers", "resumeTimers", "_saveFlowSoon", "_gameValueChanged",
  "decaySharp", "_flushLandSkipDebt", "showVignette", "_publishWinView", "_dockLandCard", "_syncUrl", "_syncBelt", "_refreshHistoryRows", "_paintKnown", "_closeChoiceWatch", "_trayStop"];

async function app() {
  const a = Object.create(Component.prototype);
  a.settings = {}; a.beats = []; a.get = (_k, d) => d; a.set = a.track = a._saveProgress = () => {};
  a._giMode = "gi"; a.ingest(structuredClone(wire)); a._giMode = "gi"; a._rebuildRulesetMask();
  a._dataBase = () => "/switch-test/";
  await Promise.all(a.nodes.filter((n) => n.rep && n.ty === "submissions").map((n) => a.loadSubmissionChoices(n)));
  for (const k of STUBS) a[k] = () => {};
  a.drawn = 0; a.renderChoiceGroups = (_el, own) => { a.drawn++; for (const o of own) a._optionCards.push(o); return own; };   // as `buildOptionCard`: it adds, it never empties
  a.rollCamTarget = () => ({ cx: 0, cy: 0, vw: 1 }); a.pairMid = (n) => ({ x: n.x, y: n.y });
  a.after = () => {}; a.rng = () => 0.5; a.explorerListRef = { current: null };
  a.optionsRef = { current: null }; a.evRef = { current: null }; a.drillListRef = { current: null };
  a.cam = { cx: 0, cy: 0, vw: 1 }; a.now = 0; a.prep = {}; a.rec = {}; a.stage = {}; a.srs = {}; a._sharp = {}; a.aiSkill = 0.1; a.flashcards = { decks: {} };
  return a;
}
const label = (a, o) => a.nodes[o.idx].id + "|" + (o.action || "") + "|" + (o.res == null ? "" : o.res);
const hand = (a) => (a._optList || []).map((o) => label(a, o));
const seatOf = (a, title, role) => { const n = a.nodes.find((x) => x.ty === "positions" && x.t === title); assert.ok(n, "premise: " + title); return a.canonicalState(n.idx, role); };
/** a player sits at `idx` on `role`'s side and is dealt a hand, as a landing does it */
function sit(a, idx, role) {
  a._optPick = a._optList = a._decision = a._defendSub = a._stagedTech = a._stagedDefense = a._staged = null; a._played = true; a.paused = false; a._optionCards = []; a._beltTest = null; a.rollLog = []; a.moveCount = 3;
  a.currentPos = idx; a.playerRole = role; a.enterLand(false);
}

test("gi to no-gi deals every hand again with the cards no-gi has there, and back to gi the same hand as before", async () => {
  const a = await app(); let swept = 0, moved = 0, gone = 0; const done = new Set(), seats = [];
  for (const n of a.nodes) if (n.ty !== "transitions" && a.rsAllowsIdx(n.idx)) for (const role of ["top", "bottom"]) {
    const c = a.canonicalState(n.idx, role), sub = a.submissionNode(a.nodes[c]); if (sub && role !== sub.fromRole) continue;   // there you defend: escapes, below
    const i = sub ? sub.idx : c; if (!done.has(i + role)) { done.add(i + role); seats.push([i, role]); }
  }
  for (const [i, role] of seats) {
    a.setGiMode("gi"); sit(a, i, role); const gi = hand(a), at = a.nodes[a.currentPos].id + ", " + role; assert.ok(gi.length, at + ": premise, a hand");
    a.setGiMode("nogi"); const has = a.rsAllowsIdx(a.currentPos);
    if (!has) { gone++; a.setGiMode("gi"); assert.deepEqual(hand(a), gi, at + ": there and back, the same hand"); continue; }
    const now = hand(a), pick = a._optPick, seat = [a.nodes[a.currentPos].id, a.playerRole].join(", ");
    assert.equal(seat, at, "the same seat and the same player");
    assert.deepEqual(now, a.optionsFor(a.currentPos).map((o) => label(a, o)), at + ": the hand no-gi deals there");
    assert.ok(now.length, at + ": never empty");
    for (const o of a._optList) assert.ok(a.rsAllowsIdx(o.idx), at + ": " + a.nodes[o.idx].t + " is a move of no-gi");
    assert.deepEqual(a._optionCards, a._optList, at + ": the cards on the table are this hand's alone");
    assert.equal(a._decision.opts, a._optList, "the decision holds the cards on the table"); assert.equal(a._decision.pick, pick, "and their pick");
    a.setGiMode("gi"); assert.deepEqual(hand(a), gi, at + ": there and back, the same hand in the same order");
    swept++; if (now.join() !== gi.join()) moved++;
  }
  assert.ok(swept > 600 && moved > 50 && gone > 40, `premise: hands swept ${swept}, changed by the ruleset ${moved}, at seats no-gi does not have ${gone}`);
});

test("the switch touches the cards alone: the question, its clock, the count, the log and the seat stay; the same ruleset again deals nothing", async () => {
  const a = await app(), mount = seatOf(a, "Mount Top", "top"); sit(a, mount, "top");
  const q = a._landQ = { asked: true }; Object.assign(a._decision, { remaining: 4200, total: 9000, warned: 1 }); a._qMod = -0.04; a._combo = 2;
  const before = { d: a._decision, log: JSON.stringify(a.rollLog), n: a.moveCount, at: a.currentPos, role: a.playerRole, cards: hand(a), drawn: a.drawn };
  let ended = 0; a.startRoll = a.endRound = () => { ended++; };
  a.setGiMode("gi"); assert.equal(a.drawn, before.drawn, "gi pressed in gi: the hand is left as it is"); assert.deepEqual(hand(a), before.cards);
  a.setGiMode("nogi"); assert.equal(a.drawn, before.drawn + 1, "drawn again, once"); assert.notDeepEqual(hand(a), before.cards, "premise: Mount has gi cards");
  assert.equal(a._landQ, q, "the question stays"); assert.equal(a._decision, before.d, "the same decision");
  assert.deepEqual([a._decision.remaining, a._decision.total, a._decision.warned], [4200, 9000, 1], "and its clock");
  assert.deepEqual([a._qMod, a._combo, a.moveCount, a.currentPos, a.playerRole, JSON.stringify(a.rollLog)], [-0.04, 2, before.n, before.at, before.role, before.log]);
  assert.equal(ended, 0, "the roll goes on");
});

// THE HAND DEALT AGAIN COMES SORTED TOO (v1.429.0): the new ruleset's win chances take a moment (hand-odds.src.js), so it is dealt when they
// are there, never dealt and then sorted. Meanwhile the old cards lie under Settings and take no press.
// MUTANTS: dealt at once without asking → "nothing is dealt before…"; `|| this._againGo` out of the press → "an old card plays nothing"
test("the hand dealt again waits for the new ruleset's win chances; its old cards take no press; pressed back, nothing has happened", async () => {
  const a = await app(), mount = seatOf(a, "Mount Top", "top"); sit(a, mount, "top"); const gi = hand(a), pick = a._optPick, drawn = a.drawn, played = [];
  let there = true, asked = 0; a._odds = { ready: () => there, want: () => { asked++; } }; a.isTest = () => false;
  a.executionCard = () => null; a.clearOptions = () => {}; a.setPaused = () => {}; a.enterAttempt = (o) => played.push(o);
  there = false; a.setGiMode("nogi"); assert.deepEqual([a.drawn, hand(a)], [drawn, gi], "nothing is dealt before the win chances are there"); assert.equal(asked, 1, "and they are asked for");
  pick(a._optList[0]); assert.deepEqual(played, [], "an old card plays nothing meanwhile");
  a._againGo(); assert.equal(a.drawn, drawn, "still on their way");
  there = true; a._againGo(); assert.equal(a.drawn, drawn + 1, "there: dealt, once"); assert.deepEqual(hand(a), a.optionsFor(a.currentPos).map((o) => label(a, o)), "no-gi's hand"); assert.equal(a._againGo, null);
  there = false; a.setGiMode("gi"); const n = a.drawn, now = hand(a); there = true; a.setGiMode("nogi"); assert.equal(a._againGo, null, "pressed back: the first wait is over"); assert.deepEqual(hand(a), now);
  assert.ok(a.drawn <= n + 1); a._optPick(a._optList[0]); assert.equal(played.length, 1, "and its cards play again");
});

test("win chances that do not come: the hand is dealt when the wait is over, as a landing's is", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const a = await app(), mount = seatOf(a, "Mount Top", "top"); sit(a, mount, "top"); const drawn = a.drawn;
  a._odds = { ready: () => false, want: () => {} }; a.isTest = () => false; a.setGiMode("nogi"); t.mock.timers.tick(1400); assert.equal(a.drawn, drawn, "1.4 s: still waiting");
  t.mock.timers.tick(200); assert.equal(a.drawn, drawn + 1, "1.6 s: dealt"); t.mock.timers.tick(5000); assert.equal(a.drawn, drawn + 1, "once");
  a.setGiMode("gi"); a._optList = a._optPick = a._decision = null; t.mock.timers.tick(5000); assert.equal(a.drawn, drawn + 1, "a hand gone meanwhile is not dealt again");
});

test("a card taken from the hand dealt again is played, once", async () => {
  const a = await app(), mount = seatOf(a, "Mount Top", "top"); sit(a, mount, "top"); const old = a._optPick;
  const played = []; a.executionCard = () => null; a.clearOptions = () => {}; a.setPaused = () => {}; a.enterAttempt = (o) => played.push(o);
  a.setGiMode("nogi"); const card = a._optList[1], pick = a._optPick; assert.notEqual(pick, old, "premise: a new hand");
  pick(card); pick(card); assert.deepEqual(played, [card], "once"); assert.equal(a._optList, null, "and the hand is gone");
});

test("no hand is dealt in the middle of a move, nor over the escapes of a finish", async () => {
  const a = await app(), mount = seatOf(a, "Mount Top", "top"); sit(a, mount, "top");
  a._optPick = a._optList = a._decision = null; const drawn = a.drawn;   // a card has been taken: the move runs
  a.setGiMode("nogi"); assert.equal(a.drawn, drawn, "nothing is dealt into a move under way"); assert.equal(a._optList, null);
  a.setGiMode("gi"); const sub = a.nodes.find((n) => n.ty === "submissions" && n.rep && a.rsAllowsIdx(n.idx) && n.fromRole === "top" && a.submissionDefenses(n).length > 1);
  a.playerRole = "bottom"; a.enterDefense(sub.idx); const escapes = hand(a), n = a.drawn; assert.ok(escapes.length > 1, "premise: escapes on the table");
  a.setGiMode("nogi"); assert.equal(a.drawn, n, "the escapes stay"); assert.deepEqual(hand(a), escapes);
});

// THE ESCAPES ARE NOT DEALT AGAIN, SO THEIR NUMBERS MUST CHANGE WHERE THEY LIE. `_handOld` keeps the new ruleset's sum away from cards that
// will be dealt again or are about to leave with their seat; the escapes are neither. MUTANT: `_handOld` without `_defendSub`.
test("caught in a finish at the switch: the escapes stay and take the new ruleset's numbers, and so they do after an answer", async () => {
  const a = await app(), sub = a.nodes.find((n) => n.ty === "submissions" && n.rep && a.rsAllowsIdx(n.idx) && n.fromRole === "top" && a.submissionDefenses(n).length > 1);
  sit(a, seatOf(a, "Mount Top", "bottom"), "bottom"); a.playerRole = "bottom"; a.enterDefense(sub.idx);
  const laid = (frame) => { a._handFrame = frame; a._choiceDealt = new Map(a._optList.map((o, i) => [o, i])); a._optionCards = a._optList.map((opt) => ({ opt })); };   // as `renderChoiceGroups` does
  laid("gi");
  const read = []; a._readHand = () => read.push(a._giMode); a.paintChoiceValues = a._afterFirstHand = () => {};
  a.setGiMode("nogi"); a.refreshChoiceValues(); await null; assert.deepEqual(read, ["nogi"], "the switch");
  a.refreshChoiceValues(); await null; assert.deepEqual(read, ["nogi", "nogi"], "an answer after it");
  sit(a, seatOf(a, "Mount Top", "top"), "top"); laid("nogi"); a._giMode = "gi";
  a.refreshChoiceValues(); await null; assert.equal(read.length, 2, "a hand of your own waits for the hand that is dealt again");
});

// CARDS DEALT UNDER THE PLAYER'S HAND (v1.429.0): the hand dealt again can come after Settings has closed, onto cards the player is about
// to press. It takes no press for NG_FRESH_HAND_MS, by finger, mouse or key; and an old card pressed meanwhile starts nothing, the clock neither.
test("the hand dealt again late takes no press at first, by any hand; its old cards start nothing, the roll's clock neither", async (t) => {
  let now = 1000; t.mock.method(performance, "now", () => now);
  const a = await app(); sit(a, seatOf(a, "Mount Top", "top"), "top"); let there = false; const played = [], clock = [];
  a._odds = { ready: () => there, want: () => {} }; a.isTest = () => false; a._playState = () => "play"; a.setPaused = (p) => clock.push(p);
  a.executionCard = () => null; a.clearOptions = () => {}; a.enterAttempt = (o) => played.push(o);
  a.setGiMode("nogi"); a.activateOption(a._optList[0], a._optPick); assert.deepEqual([played, clock], [[], []], "an old card, while the new hand is on its way");
  there = true; a._againGo(); now += 390; a.activateOption(a._optList[0], a._optPick); assert.deepEqual([played, clock], [[], []], "0.39 s after the new cards came");
  now += 20; a.activateOption(a._optList[0], a._optPick); assert.deepEqual([played.length, clock[0]], [1, false], "0.41 s after");
  sit(a, seatOf(a, "Mount Top", "top"), "top"); a.activateOption(a._optList[0], a._optPick); assert.equal(played.length, 2, "a landing's hand takes a press at once, as ever");
});

// THE SEAT THE NEW RULESET DOES NOT HAVE (12 guards that need the gi, and the gi finishes): its cards stay until Settings is closed, then a
// new roll begins and the app says why, in the sentence a refused seat always had. The new roll is `startRoll`, the one the player's own
// New roll starts (`resetRoll`): it cancels a belt test and writes nothing, so a switch leaves a test exactly as a new roll by hand does.
// The player did not ask for it, so it keeps what the drawer shows, a practice or a unit's quiz (`keepShownSession`), and the clock that
// reading had stopped goes on, as after New roll. Only the first close after a switch asks (`_seatGone`): a way into Practice closes windows too.
function modal(a) { a.modalRef = { current: { style: { display: "flex" } } }; a.rolls = []; a.said = []; a.startRoll = (...x) => { a.rolls.push(x); a._optList = a._optPick = a._decision = null; }; a.setEvent = (k, t) => a.said.push(k + " " + t); a.clock = []; a.setPaused = (p) => { a.clock.push(p); a.paused = p; }; }
const KEEPS = [undefined, true];   // `startRoll`'s arguments: no opening, and what the drawer shows stays

test("a seat the new ruleset does not have: nothing at the press, a new roll and the sentence when Settings closes; pressed back before that, nothing", async () => {
  const a = await app(); modal(a); let guards = 0, finishes = 0; const seen = new Set();
  for (const n of a.nodes) if (n.ty !== "transitions") for (const role of ["top", "bottom"]) {
    a.setGiMode("gi"); if (!a.rsAllowsIdx(n.idx)) continue;
    const c = a.canonicalState(n.idx, role), sub = a.submissionNode(a.nodes[c]); if (sub && role !== sub.fromRole) continue;
    const i = sub ? sub.idx : c; if (seen.has(i + role)) continue; seen.add(i + role);
    a.setGiMode("nogi"); if (a.rsAllowsIdx(i)) continue; a.setGiMode("gi");
    sit(a, i, role); const gi = hand(a), drawn = a.drawn, at = a.nodes[i].t; a.rolls.length = a.said.length = 0;
    a.setGiMode("nogi"); assert.deepEqual([a.drawn, hand(a), a.rolls.length, a.said], [drawn, gi, 0, []], at + ": the press alone changes nothing");
    a.setGiMode("gi"); a.closeModal(); assert.deepEqual([hand(a), a.rolls.length, a.said], [gi, 0, []], at + ": back to gi, closed: nothing has happened");
    a.setGiMode("nogi"); a.closeModal(); assert.deepEqual(a.rolls, [KEEPS], at + ": one new roll, and what the drawer shows stays");
    assert.deepEqual(a.said, [a.displayName(a.nodes[i]) + " is gi-only \u2014 you are training no-gi"], at + ": and it says why");
    a.closeModal(); assert.equal(a.rolls.length, 1, "closing anything later begins no other");
    if (a.nodes[i].ty === "positions") guards++; else finishes++;
  }
  assert.ok(guards > 10 && finishes > 10, `premise: guards ${guards}, finishes ${finishes}`);
});

test("closing Settings on a seat the ruleset has begins no roll; nor on a place opened and not yet played", async () => {
  const a = await app(); modal(a); sit(a, seatOf(a, "Mount Top", "top"), "top");
  a.closeModal(); a.setGiMode("nogi"); a.closeModal(); assert.equal(a.rolls.length, 0, "Mount is in both"); assert.ok(a._optList.length);
  a.setGiMode("gi"); const lasso = seatOf(a, "Lasso Guard Top", "bottom"); sit(a, lasso, "bottom"); Object.assign(a, { _staged: lasso, _played: false, paused: true });
  const gi = hand(a); a.setGiMode("nogi"); a.closeModal(); assert.equal(a.rolls.length, 0, "a page being read keeps its board"); assert.deepEqual(hand(a), gi);
  // the page is played since (its question answered), and a window closes on the way to something else, as `openPlanSession` does it
  a._played = true; a.paused = false; a.closeModal(); assert.equal(a.rolls.length, 0, "Settings asked once: no later window ends the roll"); assert.deepEqual(hand(a), gi);
  a._optPick = a._optList = a._decision = null; a.enterLand(false); assert.deepEqual(a.rolls, [KEEPS], "its card's landing is checked as any other");
});

test("the new roll's clock runs: reading had stopped it, and it goes on; under an open drawer, when the drawer closes", async () => {
  const a = await app(); modal(a); const lasso = seatOf(a, "Lasso Guard Top", "bottom");
  const go = (state) => { a.setGiMode("gi"); sit(a, lasso, "bottom"); Object.assign(a, { paused: false, deckShown: false, _paneAutoPaused: false }, state); a.rolls.length = a.clock.length = 0; a.setGiMode("nogi"); a.closeModal(); assert.equal(a.rolls.length, 1, "premise: a new roll"); return [a.clock.slice(), a._paneAutoPaused]; };
  assert.deepEqual(go({ paused: true }), [[false], false], "stopped by reading, no drawer: it goes on at once");
  assert.deepEqual(go({ paused: true, deckShown: true }), [[], true], "stopped by reading, then the drawer opened: the drawer gives it back when it closes");
  assert.deepEqual(go({ paused: true, deckShown: true, _paneAutoPaused: true }), [[], true], "stopped by the drawer: as it was");
  assert.deepEqual(go({}), [[], false], "running: left alone");
});

test("a belt test that ends this way: the sentence says so", async () => {
  const a = await app(); modal(a); const lasso = seatOf(a, "Lasso Guard Top", "bottom"), said = a.displayName(a.nodes[lasso]) + " is gi-only \u2014 "; sit(a, lasso, "bottom");
  a._beltTest = { belt: "white" }; a.startRoll = () => { a._beltTest = null; a._optList = null; }; a.setGiMode("nogi"); a.closeModal();
  assert.deepEqual(a.said, [said + "the belt test is over and does not count"]);
  a.said.length = 0; a.setGiMode("gi"); sit(a, lasso, "bottom"); a.setGiMode("nogi"); a.closeModal(); assert.deepEqual(a.said, [said + "you are training no-gi"], "no test: as ever");
});

test("the real new roll: what the drawer shows stays only where the caller says so and the drawer is open; the old roll's aim goes with it", async () => {
  const a = await app(); a.quiz = 0; a._cancelCheckpoint = () => { if (a._checkpoint) { a.quiz++; a._checkpoint = null; } }; a.startFrom = () => "anywhere"; a._reader = null; a.wrapRef = a.evCenterRef = { current: null }; a.curriculum = null;
  const go = (args, state) => { sit(a, seatOf(a, "Mount Top", "top"), "top"); Object.assign(a, { deckShown: true, _session: null, _sessionNodes: null, _inSession: false, _checkpoint: null, _pendingIntent: { actor: "you", idx: 1, via: 2 } }, state); a.startRoll(...args); assert.equal(a._pendingIntent, null, "the old roll's aim is not the new roll's"); return [!!a._session, !!a._checkpoint, a._inSession]; };
  const practice = { _session: { practice: true }, _inSession: true }, quiz = { _checkpoint: { i: 1 }, _inSession: true };
  assert.deepEqual(go(KEEPS, practice), [true, false, true], "a practice in the open drawer stays"); assert.deepEqual(go(KEEPS, quiz), [false, true, true], "and so does a quiz, whole");
  assert.deepEqual(go([], practice), [false, false, false], "New roll ends a practice"); assert.deepEqual(go([], quiz), [false, false, false], "and a quiz, as ever");
  assert.deepEqual(go(KEEPS, { ...practice, deckShown: false }), [false, false, false], "a drawer that is shut shows none"); assert.deepEqual(go(KEEPS, { ...quiz, deckShown: false }), [false, false, false]);
  // the new roll's first landing builds the drawer's page for its place: a quiz keeps its card in that very slot, a practice in its session
  delete a.buildDrillPanel; a.applyDeckVisibility = a.renderDrillHome = () => {}; const card = [{ quiz: true }], slot = () => [a.drillEntries === card, a._posKey, a.deckIdx, a.revealed], own = { drillEntries: card, _posKey: "Quiz|Top", deckIdx: 3, revealed: true };
  go(KEEPS, quiz); Object.assign(a, own); a.buildDrillPanel(a.currentPos, undefined, true); assert.deepEqual(slot(), [true, "Quiz|Top", 3, true], "the quiz's card is still its card"); assert.ok(a._checkpoint);
  go(KEEPS, practice); Object.assign(a, own); a.buildDrillPanel(a.currentPos, undefined, true); assert.deepEqual([a.drillEntries === card, a._posKey], [false, a.deckKeyFor(a.nodes[a.currentPos]).key], "under a practice the slot is the place's"); assert.ok(a._session);
  go(KEEPS, quiz); Object.assign(a, own); a.buildDrillPanel(a.currentPos); assert.equal(slot()[0], false, "a landing after a move takes the slot, as ever");
});

test("the hand dealt again: a clip playing on a card is closed, the row stands at its start, and under a film no card can be pressed", async () => {
  const a = await app(); sit(a, seatOf(a, "Mount Top", "top"), "top"); let clips = 0; a._closeChoiceWatch = () => clips++;
  const row = a.optionsRef.current = { style: { pointerEvents: "auto" }, innerHTML: "", scrollLeft: 80 };
  a.setGiMode("nogi"); assert.deepEqual([clips, row.scrollLeft, row.style.pointerEvents], [1, 0, "auto"], "a hand on the table");
  row.style.pointerEvents = "none"; a._traySup = true; a.setGiMode("gi"); assert.equal(row.style.pointerEvents, "none", "a film over it: the cards wait");
});

test("a move under way at the switch that lands in a place the new ruleset does not have: a new roll at once, and the sentence", async () => {
  const a = await app(); modal(a); const lasso = seatOf(a, "Lasso Guard Top", "bottom"); sit(a, lasso, "bottom"); const logged = a.rollLog.length;
  a._optPick = a._optList = a._decision = null; a.setGiMode("nogi"); assert.equal(a.rolls.length, 0, "the move runs on");
  a.enterLand(false); assert.deepEqual([a.rolls, a.rollLog.length], [[KEEPS], logged], "one new roll, and the place is not written in the log");
  assert.deepEqual(a.said, [a.displayName(a.nodes[lasso]) + " is gi-only \u2014 you are training no-gi"]);
  a.rolls.length = 0; a.currentPos = seatOf(a, "Mount Top", "top"); a.playerRole = "top"; a.enterLand(false); assert.equal(a.rolls.length, 0, "a place no-gi has is landed in as always"); assert.ok(a._optList.length);
});

test("no-gi to gi: every seat of no-gi is in gi, and every hand is dealt again with gi's cards", async () => {
  const a = await app(); modal(a); let swept = 0; const seen = new Set();
  for (const n of a.nodes) if (n.ty !== "transitions") for (const role of ["top", "bottom"]) {
    a.setGiMode("nogi"); if (!a.rsAllowsIdx(n.idx)) continue;
    const c = a.canonicalState(n.idx, role), sub = a.submissionNode(a.nodes[c]); if (sub && role !== sub.fromRole) continue;
    const i = sub ? sub.idx : c; if (seen.has(i + role)) continue; seen.add(i + role);
    sit(a, i, role); const nogi = hand(a); a.setGiMode("gi"); a.closeModal(); assert.equal(a.rolls.length, 0, a.nodes[i].t + ": gi has it");
    assert.deepEqual(hand(a), a.optionsFor(a.currentPos).map((o) => label(a, o)), a.nodes[i].t + ": gi's hand"); assert.ok(hand(a).length);
    a.setGiMode("nogi"); assert.deepEqual(hand(a), nogi, a.nodes[i].t + ": and back"); swept++;
  }
  assert.ok(swept > 600, `premise: hands swept ${swept}`);
});
