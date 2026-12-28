// THE LANDING'S OWN FILE IS ASKED FOR ON THE WAY THERE (its article's parts and its film), and a landing never inherits the last one's pin.
// The real wire and the app's real journeys (`enterSuccessCal`, `enterFailCal`, `opponentDefend`, `enterAttempt`): every one is run to its
// landing, and the file asked for before the arrival is compared with the file that very landing reads. "One place, the one that is
// known": a journey that ends in no landing of the player's (the round's last move, a miss the opponent answers) asks for nothing.
// What a player sees of it is e2e/journeys/late-film.spec.ts. LANDING_FILE_APP runs a mutant (tests/artifacts/landing_file_mutants.mjs).
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const WIRE = JSON.parse(read("../source/quartz/static/neural/graph-data.json"));
const src = process.env.LANDING_FILE_APP ? readFileSync(process.env.LANDING_FILE_APP, "utf8") : read("../neural/src/app.src.jsx");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
globalThis.window ??= { __NEURAL_TEST__: true };

let pairs = 0;   // journeys whose questions were compared with their landing's
/** The app with its journeys real and its surfaces quiet. `run(go)` returns what was asked for before the arrival and what the landing reads. */
function app({ layers = { card: true, film: true } } = {}) {
  const a = new Component({}), quiet = ["clearExecution", "executionEvent", "setEvent", "_chainOn", "_chainLine", "_chainFrame", "_chainBack", "_chainEnd", "flare", "flashFx", "fx",
    "endRound", "track", "_saveProgress", "_studyFinish"];
  Object.assign(a, { props: {}, settings: {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {} });
  for (const k of quiet) a[k] = () => {};
  a.ingest(structuredClone(WIRE));
  Object.assign(a, { now: 10, moveCount: 0, maxMoves: 99, _journeyId: 1, paused: false });
  a._layerOn = (name) => layers[name] !== false;
  let asked = [], decks = [], arrive = null, landed = null, card = null;
  a._hydrateContent = (key) => { asked.push(key); };
  // every deck of the wire is there to be asked for, none is in
  a.flashcards = { decks: new Proxy({}, { get: (_t, k) => (typeof k === "string" ? { n: 5 } : undefined) }) };
  a.hydrateDeck = (key) => { decks.push(key); return Promise.resolve(null); };
  a.startTravel = (_path, done) => { arrive = done; };
  a.after = (_s, done) => done();
  const key = (n) => (n.ty === "positions" ? a.deckKeyFor(n).key : n.t);
  a.enterLand = () => { landed = card = a.nodes[a.canonicalState(a.currentPos, a.playerRole)]; };
  a.enterDefense = (idx) => { landed = a.submissionNode(a.nodes[idx]); card = landed.pi >= 0 ? a.nodes[landed.pi] : landed; };   // its card is drawn with the defender's half
  const run = (go) => {
    asked = []; decks = []; arrive = landed = card = null; go();
    const before = asked.slice(), travelled = !!arrive, questions = [...new Set(decks)];
    if (arrive) { const f = arrive; arrive = null; f(); }
    // THE QUESTIONS GO WITH THE FILE: whatever is asked for ahead, its questions are too, those the landing's card shows, and no others
    const shows = card ? a.deckKeyFor(card).key : null;
    if (layers.card !== false) assert.deepEqual(before.length ? questions : [], before.length ? [shows] : [], `the questions asked for on the way to ${landed ? landed.t : "no landing"}`), before.length && pairs++;
    else assert.deepEqual(questions, [], "no card, no questions");
    return { before, travelled, reads: landed ? key(landed) : null, after: asked.slice(before.length) };
  };
  const asks = () => ({ files: asked.slice(), questions: [...new Set(decks)] });
  const lands = (go) => { asked = []; decks = []; arrive = landed = card = null; go(); if (arrive) { const g = arrive; arrive = null; g(); } return landed && { file: key(landed), questions: a.deckKeyFor(card).key }; };
  const seats = a.nodes.filter((n) => n.ty === "positions" && (n.role === "top" || n.role === "bottom"));
  const sit = (n) => Object.assign(a, { currentPos: n.idx, playerRole: n.role, moveCount: 0, maxMoves: 99, _studyRoll: false });
  return { a, run, asks, lands, seats, sit };
}
/** the parts of a press that are no journey, put away */
function quietPress(a) {
  for (const k of ["_declineLandQ", "clearLandCard", "frameNodes", "buildDrillPanel", "showVignette", "renderLandCard", "clearTimers", "clearOptions", "killVignette", "_syncHandLayer", "setPaused", "releaseCamera",
    "_syncDangerAnimation", "executionCard", "_syncUrl", "startLandRipple", "holdCamera", "_armLandClock", "_noteFlow"]) a[k] = () => {};
  a.startExecution = () => { a._execution = {}; };
}
/** every move the player is dealt, with every row of its own table */
function* attempts({ a, seats, sit }) {
  for (const n of seats) {
    sit(n);
    for (const opt of a.optionsFor(n.idx)) for (const row of a._actOf(opt)?.cal?.outcomes || []) yield { n, opt, row };
  }
}

/** One move of yours from the needle to its verdict: what was asked for while the needle ran, and the file its landing reads. `press`: from the
 *  press on (a study: no needle). The hand comes with the verdict (v1.433.0), so whatever is asked for after it is no longer ahead. */
function needle(f, opt, row, { hits = true, press = false } = {}) {
  const { a } = f; let ahead = null; a.rng = (tag) => (tag === "resolve" && !hits ? 0.9999999 : 0); a.moveChance = () => 0.5; a.drawOutcome = () => row; a._noteFlow = () => {}; a._reducedMotion = () => true;
  a.fx = (beat) => { if (beat === "sweep_land" || beat === "study_land") ahead = f.asks(); }; a.opponentDefend = () => {};
  const reads = f.lands(() => (press ? a.enterAttempt(opt) : a.tensionSweep(opt))); delete a.opponentDefend;
  return { ahead, reads };
}

test("a move of yours that lands asks, as its needle sets off, for the file of the place it lands in; a miss and a finish ask for nothing", () => {
  const f = app(); let landings = 0, others = 0, misses = 0, finishes = 0, sides = new Set();
  for (const { n, opt, row } of attempts(f)) {
    f.sit(n); const act = f.a._actOf(opt), first = act.cal.outcomes.find((o) => o.result === "success");
    if (row.result !== "success") { const r = needle(f, opt, row, { hits: false }); assert.deepEqual(r.ahead.files, [], `${opt.node.t} misses`); misses++; continue; }
    const r = needle(f, opt, row);
    if (act.ty === "submissions") { assert.deepEqual([r.ahead.files, r.reads], [[], null], `${opt.node.t}: a finish ends the round, nothing is asked`); finishes++; continue; }
    // WHERE it lands is drawn at the verdict. A table with several landings (149 of 1,110 dealt) has its first asked for: right 96 times in 100
    if (row !== first) { others++; assert.equal(r.ahead.files.length, 1, `${opt.node.t}: one place`); continue; }
    assert.deepEqual([r.ahead.files, r.ahead.questions], [[r.reads.file], [r.reads.questions]], `${opt.node.t} from ${n.t}/${n.role}`); landings++; pairs++; sides.add(r.reads.file.split("|")[1]);
  }
  assert.ok(landings > 1000 && misses > 1500 && finishes > 200 && others > 50 && others < 200, `positive coverage: ${landings} landings, ${others} at another row, ${misses} misses, ${finishes} finishes`);
  assert.ok(sides.has("Top") && sides.has("Bottom"), "both sides of a place were asked for");
});

test("a miss the opponent answers asks for nothing; one that puts you in a submission asks for its defence", () => {
  const f = app(); let misses = 0, caught = 0, yours = 0;
  const landHere = () => { const s = f.a.submissionNode(f.a.nodes[f.a.currentPos]); if (s && f.a.playerRole !== s.fromRole) f.a.enterDefense(s.idx); };
  f.a.opponentDefend = landHere;   // its first lines: caught, the defence begins at once; else the opponent moves
  for (const { n, opt, row } of attempts(f)) {
    if (row.result === "success") continue;
    f.sit(n); if (f.a.submissionNode(f.a.nodes[f.a.canonicalState(n.idx, n.role)])) continue;
    const r = f.run(() => f.a.enterFailCal(opt, row));
    assert.deepEqual(r.before, r.reads ? [r.reads] : [], `${opt.node.t} from ${n.t}/${n.role}`); misses++;
    if (r.reads) caught++; else if (f.a.submissionNode(f.a.nodes[f.a.currentPos])) yours++;
  }
  assert.ok(misses > 1500 && caught > 20, `positive coverage: ${misses} misses, ${caught} into a defence, ${yours} into a submission of yours`);
});

test("the opponent's turn asks for the one place it ends in, once his move is drawn", () => {
  const f = app(); let moves = 0, catches = 0, stays = 0;
  for (const n of f.seats) for (const finish of [0, 0.9999]) for (const pick of [0, 0.5, 0.99]) for (const out of [0, 0.5, 0.97]) {
    f.sit(n);
    if (f.a.submissionNode(f.a.nodes[f.a.canonicalState(n.idx, n.role)])) continue;
    f.a.rng = (tag) => (tag === "opp-finish" ? finish : tag === "opp-pick" || tag === "opp-sub-pick" ? pick : out);
    const at = f.a.currentPos, r = f.run(() => f.a.opponentDefend());
    if (!r.travelled) continue;
    assert.deepEqual(r.before, [r.reads], `from ${n.t}/${n.role}, finish ${finish}, pick ${pick}, draw ${out}`);
    if (r.reads.includes("|")) { moves++; if (f.a.currentPos === at) stays++; } else catches++;
  }
  assert.ok(moves > 1000 && catches > 300 && stays > 50, `positive coverage: ${moves} places, ${catches} catches, ${stays} where you stay`);
});

test("the round's last move asks for nothing, and a study's does, at the press", () => {
  const f = app(); let last = 0; quietPress(f.a);
  for (const { n, opt, row } of attempts(f)) {
    if (row.result !== "success" || last >= 200) continue;
    f.sit(n); const act = f.a._actOf(opt); if (act.ty === "submissions" || row !== act.cal.outcomes.find((o) => o.result === "success")) continue;
    f.a.maxMoves = 1;
    let r = needle(f, opt, row);
    assert.deepEqual([r.ahead.files, r.reads], [[], null], `${opt.node.t}: the round ends there`); last++;
    f.sit(n); f.a.maxMoves = 1; f.a._studyRoll = true;
    r = needle(f, opt, row, { press: true });
    assert.deepEqual(r.ahead.files, [r.reads.file], `${opt.node.t}: a study has no last move, and is certain to land`);
  }
  let his = 0;
  for (const n of f.seats) {
    f.sit(n); f.a.maxMoves = 1; if (f.a.submissionNode(f.a.nodes[f.a.canonicalState(n.idx, n.role)])) continue;
    f.a.rng = (tag) => (tag === "opp-finish" ? 0.9999 : 0);
    const r = f.run(() => f.a.opponentDefend()); if (!r.travelled || r.reads) continue;
    assert.deepEqual(r.before, [], `from ${n.t}/${n.role}: his move ends the round`); his++;
  }
  assert.ok(last === 200 && his > 100, `positive coverage: ${last} of yours, ${his} of his`);
});

test("a player who shows neither the card nor the film is asked nothing for", () => {
  const f = app({ layers: { card: false, film: false } }); let seen = 0;
  for (const { n, opt, row } of attempts(f)) {
    if (row.result !== "success" || seen >= 50 || f.a._actOf(opt).ty === "submissions") continue;
    f.sit(n); const r = needle(f, opt, row);
    assert.ok(r.reads, "premise: it lands"); assert.deepEqual(r.ahead, { files: [], questions: [] }, opt.node.t); seen++;
  }
  assert.equal(seen, 50);
});

test("in and out of a submission: your entry, his escape from yours, and your own escape at its verdict", async () => {
  const f = app(), { a } = f, subs = a.nodes.filter((n) => n.rep && n.ty === "submissions");
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(read("../source/quartz/static/neural/" + String(url).split("/static/neural/").pop().split("?")[0])) });
  await Promise.all(subs.map((n) => a.loadSubmissionChoices(n)));
  let entries = 0, his = 0, yours = 0, tapped = 0;
  const enterDefense = Component.prototype.enterDefense;
  quietPress(a);
  a.renderChoiceGroups = (_el, opts) => opts;   // the hand as it is laid down (v1.429.0), here as dealt
  a._deckHasCards = () => true; a.optionsRef = { current: { innerHTML: "", style: {} } };
  for (const sub of subs) {
    const attacker = sub.fromRole, defender = attacker === "top" ? "bottom" : "top";
    // his escape from the submission you hold
    for (const pick of [0, 0.5, 0.99]) {
      Object.assign(a, { currentPos: sub.idx, playerRole: attacker, moveCount: 0, maxMoves: 99 }); a.rng = () => pick;
      const r = f.run(() => a.opponentDefend()); if (!r.travelled) continue;
      assert.deepEqual(r.before, [r.reads], `his escape from ${sub.t}, pick ${pick}`); his++;
    }
    // your entry to it, from another submission or a place that deals it
    Object.assign(a, { currentPos: sub.idx, playerRole: attacker });
    for (const opt of a.optionsFor(sub.idx).filter((o) => o.node.ty === "submissions" && o.action !== "finish")) {
      Object.assign(a, { currentPos: sub.idx, playerRole: attacker, paused: false, _optPick: null });
      const r = f.run(() => a.enterAttempt(opt)); if (!r.travelled) continue;
      assert.deepEqual(r.before, [r.reads], `entry to ${opt.node.t} from ${sub.t}`); entries++;
    }
    // your escape: whether it lands is drawn on arrival, so nothing is asked before that
    for (const draw of [0, 0.9999]) {
      Object.assign(a, { currentPos: sub.pi >= 0 ? sub.pi : sub.idx, playerRole: defender, _optList: null });
      a.rng = () => draw;
      enterDefense.call(a, sub.idx); const o = a._optList?.find((q) => !q.threat); if (!o) continue;
      const r = f.run(() => a._optPick(o));
      assert.deepEqual(r.before, [], `${sub.t}: ${o.label} is not decided yet`);
      if (draw) { assert.deepEqual([r.after, r.reads], [[], null], `${sub.t}: tapped, no landing`); tapped++; }
      else { assert.deepEqual(r.after, [r.reads], `${sub.t}: ${o.label} got out`); yours++; }
    }
  }
  assert.ok(entries > 30 && his > 300 && yours > 150 && tapped > 150, `positive coverage: ${entries} entries, ${his} of his escapes, ${yours} of yours, ${tapped} taps`);
});

test("wherever the file was asked for ahead, the landing's questions were too", () => assert.ok(pairs > 3000, `positive coverage: ${pairs} journeys`));

/** The real first lines of a landing (`enterLand` or `enterDefense`, stopped right after the line that lets the last request go), the real
 *  `_queueReader`, and the real `_readerHold` asked every 50 ms until it lets the hand out, with an article that never comes; the next
 *  landing `gap` ms after that. (300: within 0.8 s of the last one, where the third landing waited 500 ms until v1.430.15; 6 s apart hid it.) */
function landings(t, door, times, gap) {
  let T = 1000; const a = app().a, STOP = new Error("stop"), clock = t.mock.method(performance, "now", () => T), timers = t.mock.method(globalThis, "setTimeout", () => 0);
  const kept = { raf: globalThis.requestAnimationFrame, location: globalThis.location };
  globalThis.requestAnimationFrame = () => 0; globalThis.location = { href: "https://x.test/", origin: "https://x.test" };
  try {
    const el = () => { const on = new Set(); return { hasAttribute: (k) => on.has(k), toggleAttribute: (k, v) => { v ? on.add(k) : on.delete(k); }, querySelector: () => ({}) }; };
    const sub = door === "enterDefense" && a.nodes.find((n) => n.ty === "submissions" && n.fromRole === "top" && !n.isFam), n = sub ? a.nodes[sub.pi >= 0 ? sub.pi : sub.idx] : a.nodes.find((q) => q.ty === "positions" && q.t === "Mount Top");
    for (const k of ["_flushLandSkipDebt", "_afterFirstHand", "releaseCamera"]) a[k] = () => {};
    Object.assign(a, { optionsRef: { current: el() }, currentPos: n.idx, playerRole: n.role, _handShown: () => true, _filmPending: () => false, _waitForOdds: () => false, waitForSubmissionChoices: () => false, rsAllowsIdx: () => true });
    a[sub ? "_declineLandQ" : "_prefetchLandDeck"] = () => { throw STOP; };
    const real = Component.prototype[door], path = a._articlePath(n, null), out = [];
    const r = a._reader = { turn() {}, layout() {}, sync() {}, path, mediaHome: el(), root: { dataset: { readerReady: "false" } } };
    for (let i = 0; i < times; i++) {
      assert.throws(() => real.call(a, sub ? sub.idx : false), STOP, "premise: the landing got as far as its first lines");
      a._landIdx = n.idx; a._landEl = {}; a._queueReader(n, null);
      const since = T; while (a._readerHold(r, 390, 631) > 0) T += 50;
      out.push({ wait: T - since, request: a._readerQueued, pin: a._readerPin?.q }); T += gap;
    }
    return out;
  } finally { clock.mock.restore(); timers.mock.restore(); Object.assign(globalThis, { requestAnimationFrame: kept.raf, location: kept.location }); }
}

test("in one place an article that never comes is waited for once, and every landing has a request of its own", (t) => {
  for (const door of ["enterLand", "enterDefense"]) for (const gap of [6000, 300]) {
    const L = landings(t, door, 3, gap);
    assert.equal(L[0].wait, 800, `${door}: the first landing waits its 0.8 s`);
    assert.deepEqual(L.slice(1).map((l) => l.wait), [0, 0], `${door}, ${gap} ms apart: the next two show their hand at once`);
    assert.equal(new Set(L.map((l) => l.request)).size, 3, `${door}: three landings, three requests`);
    assert.deepEqual(L.map((l) => l.pin === l.request), [true, true, true], `${door}: each held by a pin of its own, never by the last one's`);
  }
});
