// LOSS1 (v1.360.0; the owner's U229 c): "A LOSS COUNTS AS N WINS", A SETTING. Master the game picks NEW material by the gain a
// right answer brings to `win − λ·loss` over a roll from standing (practice-queue.src.js, BLEND1). λ was NG_PQ_LOSS, 3, for
// everyone; it is now the player's `lossWeight` (app.src.jsx `lossWeight`, whole steps 1 to 5, default 3, read through a clamp),
// handed to the plan as its worth's `lam` (`planSummary`). Pinned here, on the real wire:
//   1. the read: 1 to 5 kept, anything else (a missing key, 0, 6, 9, 2.5, "4", null, true, NaN) reads 3, and reading writes nothing;
//   2. the plan plays it: the value order's record, the plan's own sentence ("a loss counting as 1 win" / "N wins") and what it
//      asks first; nothing stored, a stored 3 and a stored oddity are TODAY'S PLAN, bit for bit (tests/artifacts/
//      plan_value_first20.json, frozen by BLEND1 before the setting existed);
//   3. a new weight is priced afresh in the same app, and going back gives the first plan again (the order and value memos key
//      on `lam`, never a stale order);
//   4. the weight is a setting, never practice: the practice key (`ngProgressPracticeKey`, "your practice from before you
//      signed in is saved") is the same with or without it;
//   5. the plan is its one reader: nothing else in the app reads the key or the weight (Win %, a hand's order, the weak spots
//      and the rating keep their own λ or none).
// Elsewhere: the Settings row (tests/settings_presentation.test.mjs, "the Practice tab's loss weight"), two tabs one value
// (tests/mods_sync.test.mjs 18b), the guest join keeping the account's weight (tests/guest_join_safety.test.mjs 7).
// MUTANTS (each applied alone to the source, 4 Dec 2026; every touched file restored byte for byte; reports/planner.md, "LOSS1"),
// run against this file, tests/settings_presentation.test.mjs and tests/mods_sync.test.mjs; each red on the named tests:
//   L1 the read takes `lossAversion` instead of `lossWeight`      -> 1, 2, 3, 5 here; mods_sync 18b; settings_presentation "loss weight"
//   L2 the read accepts up to 9                                    -> 1, 2 here; settings_presentation "loss weight"
//   L3 the weight read but not handed to the plan (`lam` dropped)  -> 2, 3, 5 here
//   L4 the default written at the read (a write at boot)           -> 1, 5 here; settings_presentation "loss weight" and 6 more of
//                                                                     its tests (rendering Settings wrote the key)
//   L5 a stored oddity read as itself (no clamp: `v || 3`)         -> 1, 2 here; settings_presentation "loss weight"
//   L6 the sentence says "1 wins"                                  -> 2 here
//   L7 the redraw drops focus from a pressed weight button         -> settings_presentation "loss weight" ("focus is on the redrawn 5")
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { gameplanAppSource, gameplanRuntime } from "./_gameplan_harness.mjs";
import { ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart } from "../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";
import { ngProgressPracticeKey } from "../neural/src/progress-owner.src.js";

const R = (p) => resolve(dirname(fileURLToPath(import.meta.url)), "..", p), DIR = R("source/quartz/static/neural");
const j = (f) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const WIRE = j("graph-data.json"), MANIFEST = j("flashcards/_index.json"), CURR = j("curriculum.json");
const Comp = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${gameplanAppSource}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) },
  ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);
// plan_blend.test.mjs's app(), with the store the test seeds and a record of every write
function app(frame, rec = {}, store = {}) {
  const a = Object.create(Comp.prototype);
  a.settings = store; a._settingsAt = {}; a.beats = []; a.writes = []; a.track = () => {}; a._saveProgress = () => {}; a.noteChallenges = () => {};
  a.get = (k, d) => (store[k] == null ? d : store[k]); a.set = (k, v) => { a.writes.push(k); store[k] = v; };
  a.fx = (n, d) => a.beats.push([n, d]); a._refreshGameplanUI = () => {};
  a._giMode = frame; a.ingest(JSON.parse(JSON.stringify(WIRE))); a._ingestDeckManifest(JSON.parse(JSON.stringify(MANIFEST)));
  a.curriculum = JSON.parse(JSON.stringify(CURR));
  a.prep = rec.prep || {}; a.stage = rec.stage || {}; a.rec = {}; a.srs = rec.srs || {}; a.moves = rec.moves || {}; a._movesRev = rec.moves ? 1 : 0; a.flow = {}; a._exploredKeys = new Set(); a._days = {};
  a.setGameplanRuntime(gameplanRuntime);
  return a;
}
async function settled(a) {   // plan_blend.test.mjs's: the app is lazy, its solves run after the call
  let p = a.planSummary();
  for (let i = 0; i < 4000 && p && p.value && p.value.status === "pending"; i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (!gameplanRuntime.ngPracticeCounts().pending) p = a.planSummary();
  }
  return p;
}
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); };
// plan_blend's "one": a new player after their first answer (a brand-new player gets the weak spots' order, which this never moves)
const one = (a) => { const day = a._epochDay(); return { prep: { "Mount|Bottom": 1 }, stage: { "Mount|Bottom": { [fnv("one")]: 1 } }, srs: { "Mount|Bottom": { [fnv("one")]: [day + 2, 3, day - 1] } } }; };
const asksOf = (plan) => plan.visits.flatMap((v) => [...(v.moves || []).map((id) => "move " + id.split(":")[2] + " @ " + v.seat),
  ...plan.due.concat(plan.fresh).filter((r) => v.keys.includes(r.key)).flatMap((r) => Array(r.count).fill("card " + r.key))]);
const said = (plan) => /a loss counting as (\d) (wins?)/.exec(plan.why || "")?.slice(1).join(" ");
const FROZEN = JSON.parse(readFileSync(R("tests/artifacts/plan_value_first20.json"), "utf8")).players;

test("1. the read: whole steps 1 to 5 are kept, anything else reads 3, and reading writes nothing", () => {
  for (const v of [1, 2, 3, 4, 5]) { const a = app("gi", {}, { lossWeight: v }); assert.equal(a.lossWeight(), v); assert.deepEqual(a.writes, []); }
  const none = app("gi"); assert.equal(none.lossWeight(), 3, "a missing key reads 3"); assert.deepEqual(none.writes, [], "the default is a read, never a write");
  assert.equal("lossWeight" in none.settings, false);
  for (const odd of [0, 6, 9, 2.5, "4", "3", null, true, NaN, -1, Infinity, [3], { v: 3 }]) {
    const a = app("gi", {}, { lossWeight: odd }); assert.equal(a.lossWeight(), 3, `stored ${JSON.stringify(odd)} reads 3`); assert.deepEqual(a.writes, []);
  }
  assert.equal(none.lossWeight(9), 3, "and so does an argument");
});

test("2. the plan plays the player's weight; nothing stored, a stored 3 and a stored oddity are today's plan, bit for bit", async () => {
  for (const frame of ["gi", "nogi"]) {
    const rec = one(app(frame)), plans = {};
    for (const [name, store] of [["none", {}], ["3", { lossWeight: 3 }], ["odd", { lossWeight: 9 }], ["1", { lossWeight: 1 }], ["5", { lossWeight: 5 }]]) {
      const p = await settled(app(frame, rec, store));
      assert.equal(p.order, "worth", `${frame} ${name}: the value order`); assert.equal(p.value.status, "ok", `${frame} ${name}`);
      plans[name] = { lam: p.value.lam, said: said(p), first20: asksOf(p).slice(0, 20) };
    }
    for (const name of ["none", "3", "odd"]) {
      assert.equal(plans[name].lam, 3, `${frame} ${name}: λ 3`); assert.equal(plans[name].said, "3 wins", `${frame} ${name}: the sentence`);
      assert.deepEqual(plans[name].first20, FROZEN[frame + " one"].first20, `${frame} ${name}: today's plan (BLEND1's frozen first 20)`);
    }
    assert.deepEqual([plans["1"].lam, plans["1"].said], [1, "1 win"], `${frame}: weight 1, and its sentence in the singular`);
    assert.deepEqual([plans["5"].lam, plans["5"].said], [5, "5 wins"], `${frame}: weight 5`);
    // measured 4 Dec 2026 (reports/planner.md, LOSS1): weight 1 asks a different first 20 for this player in both rulesets
    assert.notDeepEqual(plans["1"].first20, plans["3"].first20, `${frame}: weight 1 changes what is asked first`);
  }
});

test("3. a new weight is priced afresh in the same app, and going back gives the first plan again", async () => {
  const a = app("gi", one(app("gi")));
  const at3 = await settled(a), first = asksOf(at3).slice(0, 20);
  assert.equal(at3.value.lam, 3);
  a.set("lossWeight", 1);
  const at1 = await settled(a);
  assert.equal(at1.value.lam, 1, "the next plan reads the new weight"); assert.equal(at1.value.status, "ok", "priced, not a stale order");
  assert.notDeepEqual(asksOf(at1).slice(0, 20), first, "and asks by it");
  a.set("lossWeight", 3);
  const back = await settled(a);
  assert.equal(back.value.lam, 3); assert.deepEqual(asksOf(back).slice(0, 20), first, "back at 3, the first plan");
});

test("4. the weight is a setting, never practice: the practice key does not move", () => {
  const blob = { v: 2, prep: { "Mount|Top": 2 }, srs: {}, settings: { dailyGoal: 20 }, settingsAt: { dailyGoal: 5 } };
  const withWeight = { ...blob, settings: { ...blob.settings, lossWeight: 5 }, settingsAt: { ...blob.settingsAt, lossWeight: 9e12 } };
  assert.equal(ngProgressPracticeKey(withWeight), ngProgressPracticeKey(blob));
  const bare = { v: 2 }, chose = { v: 2, settings: { lossWeight: 1 }, settingsAt: { lossWeight: 9e12 } };
  assert.equal(ngProgressPracticeKey(chose), ngProgressPracticeKey(bare), "a guest who only chose a weight has no practice to save");
});

test("5. the plan is the weight's one reader: nothing else in the app reads the key or the weight", () => {
  const src = readFileSync(R("neural/src/app.src.jsx"), "utf8"), count = (re) => (src.match(re) || []).length;
  assert.equal(count(/"lossWeight"/g), 1, "the key is read in one place (the read itself)");
  assert.equal(count(/this\.lossWeight\(\)/g), 1, "and the weight read by one caller");
  assert.match(src, /worth: \{[^\n]*lam: this\.lossWeight\(\)/, "the plan's worth");
  const ui = readFileSync(R("neural/src/settings-ui.src.js"), "utf8");
  assert.equal((ui.match(/"lossWeight"/g) || []).length, 1, "Settings writes it in one place, on a press");
  // no other module reads the key or calls the read, as code: a quoted key or `.lossWeight` (a comment may name it in backticks).
  // The EV frames' word is `lossAversion`, never this key
  for (const f of ["practice-queue.src.js", "gameplan.src.js", "flow.src.js", "knowledge-profile.src.js", "mdp-adapter.src.js", "progress-owner.src.js"])
    assert.ok(!/["']lossWeight["']|\.lossWeight\b/.test(readFileSync(R("neural/src/" + f), "utf8")), f + " never reads it");
});
