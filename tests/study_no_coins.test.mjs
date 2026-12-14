// A STUDY EARNS NO COIN FROM THE BUILT-IN SEQUENCES (OFF6, v1.401.2; the OFF5 finding, 14 Dec 2026).
// A study is the opponent's Off (`_studyRoll`, OFF1). The engine has two coins that are SEQUENCES, not one event
// (challenge-definitions.src.js, `sequence:`; challenge-engine.src.js, `ngRewardChanges`): Tap and Carry On (a lost `roll_end`
// arms `afterLoss`, the next `roll_staged` pays it) and Research Position (three `sheet_opened`, then a `commit`). Before OFF6 a
// study staged after a lost Normal roll paid Tap and Carry On: `roll_staged` counts in a study (the Roam challenge reads it
// anywhere), so the armed coin was paid for a roll nobody played.
// The claim, on the app's own `fx` -> `noteChallenges` with the engine and the catalogue loaded as the bundle has them:
//   a lost roll arms Tap and Carry On; a study staged next, with Research Position's whole sequence inside it, pays no coin and
//   stores none, and leaves the coin armed; the next real roll pays it, once, and the same videos and move in a real roll pay
//   Research Position (the control, the same rig as the study). An engine error `fx` swallows with a warning fails here.
// MUTANTS (each alone on the source, against a green run; this file red at the named assertion): the engine paying a study's
// `roll_staged` (the `props.study` term removed) -> "a study: no coin"; `fx` no longer marking a study's beats -> "a study: no
// coin"; a study's `roll_staged` clearing `afterLoss` (the coin lost, not waiting) -> "the armed coin waits"; "commit" dropped
// from NG_STUDY_UNCOUNTED (Research Position paid in a study) -> "a study: no coin". On dev's code (both halves of the fix out)
// -> "a study: no coin". The journey half is e2e/journeys/off-no-coins.spec.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const knowledge = read("neural/src/knowledge-profile.src.js");

// wire-keys.src.js leads the prelude as in the bundle (as in study_uncounted.test.mjs); then the catalogue, the engine, the app.
const Engined = new Function("DCLogic", "React", [read("neural/src/wire-keys.src.js"), knowledge, read("neural/src/challenge-definitions.src.js"),
  read("neural/src/challenge-engine.src.js"), read("neural/src/app.src.jsx")].map((s) => s.replace(/^export /gm, "")).join("\n") +
  "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });

test("OFF6: a study pays no sequence coin; Tap and Carry On armed by a lost roll waits through it, and the next real roll pays it", () => {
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
    // the next real roll pays it, once; then the same videos and move pay Research Position (the control: the rig of the study above)
    roll(false);
    assert.deepEqual(paid(), ["tap-and-carry-on"], "the next real roll: Tap and Carry On");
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
