// A STUDY EARNS NO COIN (OFF6, v1.401.2; the OFF5 finding, 14 Dec 2026, then the reader's H1 on PR #534, ruled 15 Dec: nothing
// pays a coin on a beat marked study). A study is the opponent's Off (`_studyRoll`, OFF1); `noteChallenges` marks every beat it
// sends the engine (`study`), and `ngRewardChanges` pays no coin on one.
// Test 1, the sequences (challenge-definitions.src.js, `sequence:`): Tap and Carry On (a lost `roll_end` arms `afterLoss`, the
// next `roll_staged` pays it) and Research Position (three `sheet_opened`, then a `commit`). Before OFF6 a study staged after a
// lost Normal roll paid Tap and Carry On: `roll_staged` counts in a study (the Roam challenge reads it anywhere). The claim: a
// lost roll arms it; a study staged next, with Research Position's whole sequence inside it, pays no coin and stores none, and
// leaves the coin armed; the next roll staged in Normal pays it, once, and the same videos and move there pay Research Position.
// Test 2, the coins tied to a challenge (`sourceChallenge:`), read from the challenge state on every call: a coin finished before
// the study and never paid (Houdini) is not paid by the study's beats nor by a snapshot taken mid-study (`_refreshChallengeEvidence`,
// which does not pass through `fx`); twelve videos in the study finish Oss and Found's challenge and pay nothing; the next real
// roll's first beat pays both, once. Both on the app's own `fx` -> `noteChallenges` with the engine and the catalogue loaded as
// the bundle has them; an engine error `fx` swallows with a warning fails here.
// MUTANTS (each alone on the source, against a green run; this file red at the named assertion): Tap and Carry On's `!study`
// term removed (U1) -> test 1 "the armed coin waits" (the skip below still stops the payment; the armed coin is cleared, lost);
// a study's `roll_staged` clearing `afterLoss` (U3) -> test 1 "the armed coin waits"; the skip of every coin on a study's beat
// removed (U5) -> test 2 "a study: no coin (Houdini, ...)"; the mark put back in `fx` only (U6, the snapshot unmarked) -> test 2
// "a study's snapshot: no coin"; no mark at all (U7) -> test 1 "a study: no coin" and test 2; dev's code (U0) -> both.
// NON-KILL, recorded: "commit" dropped from NG_STUDY_UNCOUNTED (U4) is green here, because the skip also stops Research Position
// in a study; tests/study_uncounted.test.mjs test 1 kills it ("an event in neither list"). The journey half is
// e2e/journeys/off-no-coins.spec.ts (Tap and Carry On through the real map and Settings).
// Test 3 (COIN5, v1.401.6; the reader's L5 on PR #534): a coin earned in a study can be paid by a snapshot (a reload whose
// flashcards arrive before the first roll), and `noteChallenges` kept every announcement off a snapshot, so it was stored with
// no beat, no Mat Coin card and no `neural_coin_earned`. The claim: that snapshot announces the coin (its beat, its card, its
// event) once, while the challenge it completes and the patch it gives in the same call stay silent, as a snapshot's always
// have. MUTANTS (each alone, against a green run; test 3 red, tests 1-2 green): dev's code (the coin loop inside the
// snapshot guard) -> "a snapshot's coin: its beat, and nothing else spoken"; the guard dropped (everything announced on a
// snapshot) -> the same assertion; the coin's card dropped -> "a snapshot's coin: its Mat Coin card"; its event dropped ->
// "a snapshot's coin: neural_coin_earned".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const knowledge = read("neural/src/knowledge-profile.src.js");

// wire-keys.src.js leads the prelude as in the bundle (as in study_uncounted.test.mjs); then the catalogue, the engine, the app.
const Engined = new Function("DCLogic", "React", [read("neural/src/wire-keys.src.js"), knowledge, read("neural/src/challenge-definitions.src.js"),
  read("neural/src/challenge-engine.src.js"), read("neural/src/app.src.jsx")].map((s) => s.replace(/^export /gm, "")).join("\n") +
  "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });

test("OFF6: a study pays no sequence coin; Tap and Carry On armed by a lost roll waits through it, and the next roll staged in Normal pays it", () => {
  const warns = [], warn = console.warn;
  console.warn = (...m) => warns.push(m.map(String).join(" "));   // `fx` swallows an engine error with a warning: a silent pass otherwise
  try {
    const a = Object.create(Engined.prototype);
    let saves = 0;
    Object.assign(a, { beats: [], now: 0, challenges: {}, badges: {}, coins: {}, _challengeRuntime: {}, _progressLoaded: true, tut: { done: {} },
      requestFrame() {}, track() {}, renderTutorial() {}, _syncWhiteChallengeCompatibility: () => false, _saveProgress: () => saves++ });
    const paid = () => a.beats.filter((b) => b.beat === "coin_earned").map((b) => b.id);
    const roll = (study) => { a._studyRoll = study; a.fx("land", {}); a.fx("roll_staged", { position: "Side Control" }); };
    const research = () => { for (let i = 0; i < 3; i++) a.fx("sheet_opened", {}); a.fx("commit", { technique: "Americana from Side Control" }); };
    // a Normal roll, lost: the coin is armed, and nothing is paid yet
    roll(false);
    a.fx("roll_end", { outcome: "lose" });
    assert.equal(a._challengeRuntime.afterLoss, true, "premise: a lost roll arms Tap and Carry On");
    assert.deepEqual(paid(), [], "premise: nothing paid before");
    // a study staged from the map (the opponent's Off), and Research Position's whole sequence inside it: three videos, then a move
    roll(true);
    research();
    assert.deepEqual(paid(), [], "a study: no coin");
    assert.deepEqual(Object.keys(a.coins), [], "a study: no coin stored");
    assert.equal(a._challengeRuntime.afterLoss, true, "the armed coin waits");
    assert.ok(a.beats.some((b) => b.beat === "roll_staged") && a.beats.filter((b) => b.beat === "sheet_opened").length === 3, "premise: the study's beats were sent");
    // the next roll staged in Normal pays it, once; then the same videos and move pay Research Position (the control: the rig of the study above)
    roll(false);
    assert.deepEqual(paid(), ["tap-and-carry-on"], "the next Normal staging: Tap and Carry On");
    assert.ok(a.coins["tap-and-carry-on"], "stored");
    assert.equal(a._challengeRuntime.afterLoss, false, "and disarmed");
    research();
    assert.deepEqual(paid(), ["tap-and-carry-on", "research-position"], "a real roll: Research Position");
    roll(false);
    assert.deepEqual(paid(), ["tap-and-carry-on", "research-position"], "never twice");
    assert.ok(saves >= 2, "premise: each coin was saved");
    assert.deepEqual(warns, [], "no engine error was swallowed");
  } finally {
    console.warn = warn;
  }
});

test("OFF6 (H1): a study's beat pays no coin of any kind; one finished in the study, or before it and never paid, arrives on the next real roll's first beat, once", () => {
  const warns = [], warn = console.warn;
  console.warn = (...m) => warns.push(m.map(String).join(" "));
  try {
    const a = Object.create(Engined.prototype);
    // Houdini's challenge finished before this session and its coin never paid (the reader's case: an account from before the coin)
    Object.assign(a, { beats: [], now: 0, challenges: { "blue.escape-three": { progress: 3, done: true, t: 1 } }, badges: {}, coins: {},
      _challengeRuntime: {}, _progressLoaded: true, tut: { done: {} },
      requestFrame() {}, track() {}, renderTutorial() {}, _syncWhiteChallengeCompatibility: () => false, _saveProgress() {} });
    const seen = [], note = a.noteChallenges;
    a.noteChallenges = function (beat, props) { seen.push(beat); return note.call(this, beat, props); };
    const paid = () => a.beats.filter((b) => b.beat === "coin_earned").map((b) => b.id).sort();
    const held = () => Object.keys(a.coins).sort();   // the store is this claim (test 3 holds what a snapshot's coin says)
    // a study staged (the opponent's Off): its first beats reach the engine
    a._studyRoll = true;
    a.fx("land", {});
    a.fx("roll_staged", { position: "Side Control" });
    assert.deepEqual(paid(), [], "a study: no coin (Houdini, finished before it and never paid)");
    assert.deepEqual(held(), [], "a study: no coin stored (Houdini)");
    // a snapshot mid-study (the flashcards, a sign-in merge, a guest join or the curriculum arriving): `fx` is not on this path
    a._refreshChallengeEvidence();
    assert.ok(seen.includes("challenge_snapshot"), "premise: the snapshot reached the engine");
    assert.deepEqual(held(), [], "a study's snapshot: no coin");
    // twelve videos in the study finish Oss and Found's challenge (`sheet_opened` counts in a study, OFF1) and pay nothing
    for (let i = 0; i < 12; i++) a.fx("sheet_opened", {});
    assert.equal(a.challenges["reward.sheet-twelve"] && a.challenges["reward.sheet-twelve"].done, true, "premise: twelve videos finish Oss and Found's challenge");
    assert.deepEqual(paid(), [], "a study: no coin (Oss and Found, twelve videos)");
    assert.deepEqual(held(), [], "a study: no coin stored");
    // the next real roll: its first beat pays both, once
    a._studyRoll = false;
    a.fx("land", {});
    assert.deepEqual(paid(), ["houdini", "oss-and-found"], "the next real roll: both coins arrive");
    assert.deepEqual(held(), ["houdini", "oss-and-found"], "stored");
    a.fx("roll_staged", { position: "Side Control" });
    a.fx("sheet_opened", {});
    a._refreshChallengeEvidence();
    assert.deepEqual(paid(), ["houdini", "oss-and-found"], "once");
    assert.deepEqual(held(), ["houdini", "oss-and-found"], "once, stored");
    assert.deepEqual(warns, [], "no engine error was swallowed");
  } finally {
    console.warn = warn;
  }
});

test("COIN5 (L5): a coin a snapshot pays is announced (its beat, its Mat Coin card, neural_coin_earned), once; the snapshot's challenge and patch stay silent", () => {
  const warns = [], warn = console.warn;
  console.warn = (...m) => warns.push(m.map(String).join(" "));
  try {
    const a = Object.create(Engined.prototype);
    const tracked = [], cards = [];
    Object.assign(a, { beats: [], now: 0, challenges: {}, badges: {}, coins: {}, _challengeRuntime: {}, _progressLoaded: true, tut: { done: {} },
      requestFrame() {}, renderTutorial() {}, _syncWhiteChallengeCompatibility: () => false, _saveProgress() {},
      track(name, props) { tracked.push([name, props]); }, queueChallengeReward(kind, id) { cards.push([kind, id]); } });
    // the reader's case: twelve videos in a study finish Oss and Found's challenge and pay nothing (OFF6)
    a._studyRoll = true;
    for (let i = 0; i < 12; i++) a.fx("sheet_opened", {});
    assert.equal(a.challenges["reward.sheet-twelve"] && a.challenges["reward.sheet-twelve"].done, true, "premise: twelve videos finish Oss and Found's challenge");
    assert.deepEqual(Object.keys(a.coins), [], "premise: the study paid nothing");
    // a reload: the flag is unset at boot, and the first beat without the mark is a snapshot (the flashcards arrive before the
    // first roll). The same snapshot also measures a checkpoint passed (blue.checkpoint completes) and finds Thirty From Memory's
    // challenge done with its patch never given: both are re-measured evidence, silent as ever
    a._studyRoll = undefined;
    a.units = { "blue/guard-retention": { checkpoint: true, t: 1 } };
    a.challenges["brown.recall-thirty"] = { progress: 30, done: true, t: 1 };
    const n = a.beats.length, t0 = tracked.length;
    a._refreshChallengeEvidence();
    const since = a.beats.slice(n).map((b) => b.beat + (b.id ? ":" + b.id : ""));
    assert.equal(a.challenges["blue.checkpoint"] && a.challenges["blue.checkpoint"].done, true, "premise: the snapshot completed a challenge");
    assert.ok(a.badges["thirty-from-memory"], "premise: the snapshot gave a patch");
    assert.deepEqual(Object.keys(a.coins), ["oss-and-found"], "premise: the snapshot paid the coin");
    assert.deepEqual(since, ["coin_earned:oss-and-found"], "a snapshot's coin: its beat, and nothing else spoken (no challenge, no patch)");
    assert.deepEqual(tracked.slice(t0), [["neural_coin_earned", { coin_id: "oss-and-found" }]], "a snapshot's coin: neural_coin_earned, and no challenge or patch event");
    assert.deepEqual(cards, [["coin", "oss-and-found"]], "a snapshot's coin: its Mat Coin card, and no patch card");
    // once: a second snapshot and a real roll's beat pay and say nothing more
    a._refreshChallengeEvidence();
    a.fx("land", {});
    assert.deepEqual(a.beats.filter((b) => b.beat === "coin_earned").map((b) => b.id), ["oss-and-found"], "once");
    assert.deepEqual(cards, [["coin", "oss-and-found"]], "one card");
    assert.deepEqual(warns, [], "no engine error was swallowed");
  } finally {
    console.warn = warn;
  }
});
