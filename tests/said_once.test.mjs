// THREE PIECES OF THE FIRST DOWNLOAD STOOD THERE TWICE OR MORE, FAR APART, AND ARE SAID ONCE (v1.437.0). This is what each had to do in every
// place it stood; written and green on the copies, before they were folded.
//   1. the number, its colour and the edge on an opponent's card: `refreshOptionOdds`, and in a defence `refreshEscapeOdds`
//   2. the places a Principle or a System names: `conceptNodeIdxs`, `systemNodeIdxs`
//   3. the next reward's notice, in a microtask: five ends of what had held it (`_rewardSoon`)
// MUTANTS, each red here: 1 `_paintThreatOdds` does nothing, or takes a player's own card too; 2 `systemNodeIdxs` gives none, a member the ruleset
// takes out stays, one named twice counts twice; 3 `_rewardSoon` does nothing, or shows it at once, or over a notice that stands.
import test from "node:test";
import assert from "node:assert/strict";
import { appFor } from "./_hand_odds_harness.mjs";

const app = appFor("nogi"), on = (more) => Object.assign(Object.create(app), { _gameValueChanged() {}, _residencyHold: null }, more);
const card = (threat) => { const el = { textContent: "old", style: { color: "old" } }; return { el, opt: { idx: 1, threat }, card: { querySelector: (q) => q === ".ngodds" ? el : null } }; };

for (const [name, sub] of [["refreshOptionOdds", null], ["refreshOptionOdds", 7], ["refreshEscapeOdds", 7]])
  test(`${name}${sub == null ? "" : ", in a defence"}: an opponent's card gets its number, colour and edge, a player's own none of them`, () => {
    const theirs = card(true), none = card(true), mine = card(false), edges = [];
    const a = on({ _defendSub: sub, _optionCards: [mine, theirs, none], choiceChance: (o) => o === none.opt ? null : 0.426, choiceOddsColor: (pct, threat) => `${pct} ${threat}`, _paintEdge: (oc) => edges.push(oc) });
    a[name]();
    assert.deepEqual([theirs.el.textContent, theirs.el.style.color, none.el.textContent], ["43", "43 true", "—"]);
    assert.deepEqual([mine.el.textContent, mine.el.style.color], ["old", "old"], "a player's own number is the choice view's");
    assert.deepEqual(edges, [theirs, none]);
  });

test("no defence: refreshEscapeOdds paints nothing", () => {
  const theirs = card(true); on({ _defendSub: null, _optionCards: [theirs], _paintEdge() { throw Error("painted"); } }).refreshEscapeOdds(); assert.equal(theirs.el.textContent, "old");
});

for (const name of ["conceptNodeIdxs", "systemNodeIdxs"])
  test(`${name}: each place once, in the author's order, none the ruleset takes out, and looked up once`, () => {
    const index = new Map([["a", 3], ["b", 5], ["gi only", 8]]), a = on({ _idIndex: index, nodes: app.nodes, rsAllowsIdx: (i) => i !== 8, rsAllows: (n) => n.idx !== 8 });
    const item = { nodes: ["b", "gi only", "a", "nobody", "b"] }, got = a[name](item);
    assert.deepEqual(got, [5, 3]); index.clear(); assert.equal(a[name](item), got, "kept on the item");
    assert.deepEqual([a[name](null), a[name]({})], [[], []]);
  });

for (const [what, act] of [["a move that has landed", (a) => { a._execution = { card: null }; a.clearExecution(); }], ["a roll that begins", (a) => { a._rewardBare = true; a._noticesBack(); }]])
  test(`${what}: the reward it held is shown next, in a microtask, and never over one that stands`, async () => {
    for (const stands of [null, { id: "x" }]) {
      let shown = 0; const a = on({ _challengeRewardActive: stands, _lineGoes() {}, showNextChallengeReward() { shown++; } });
      act(a); assert.equal(shown, 0, "not in the same breath: what begins there can still hold it"); await null; assert.equal(shown, stands ? 0 : 1);
    }
  });
