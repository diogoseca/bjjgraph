// EKEY1 (v1.334.0; the owner's U220 a, "cards that last for years"): AN ESCAPE CARD KEEPS ITS KEY.
//
// A player's answers on an escape card (the defender's way out of a submission) are ONE cell of the `moves` record,
// `moves["<submission ordinal>/<role>"]["e" + key]`: the answer [3], the schedule [0-2] with its pair, and the late mark,
// all in one row. The key is the wire choice's `k` when it carries one, else the FNV-1a of the printed label, which
// `short_response` clips from the option's action (`_moveKey`, `cardKey`'s own rule). The emitter writes `k` only for an
// option whose authored `id` differs from its label's hash: a label reworded, keeping the key of the label it replaced.
// No content file carries an id yet, so every key is the label's hash, as before.
//   1. TODAY'S KEY, EVERY ESCAPE: every escape the app deals from the real wire files under "e" + its label's hash.
//   2. ONE RULE, THREE PLACES: the app's `_moveKey`, the gate's `_escape_key` and the emitter's `escape_k` agree, and the
//      emitter writes `k`, never `id` (the MDP producer would take an `id` as the defense id; the host hashes the choice).
//   3. PROOF 2: an escape answered Yes on its old label (its row carrying a late mark), then reworded on the wire WITH
//      its key: on this build it keeps its row, its state and its seal; the record saves back unchanged; its next answer
//      files under the key and the journal carries the key; its clip, its row renamed with the label (the gate requires
//      it), reaches the card. THE CONTROL: the same rewording WITHOUT a key reads as new and files under the new label.
// MUTANTS (each red here): `_moveKey` ignoring `k` → 2, 3; `_moveKey` keyed by `cardKey(opt.label)` (the text alone) → 2,
// 3; the emitter's `k` on every id (also one equal to its label's hash) → 2; the wire field named `id` → 2 (and the MDP
// ids disagree).
// What an OLDER build does with a keyed escape (production v1.306.2: load, save, pull, merge, guest join, a second tab)
// is tests/artifacts/_old_escape_key.mjs: it reads release commits, which CI's shallow checkout lacks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { ngKnowledgeQuestionHash as H } from "../neural/src/knowledge-profile.src.js";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = resolve(ROOT, "source/quartz/static/neural");
const rd = (p) => readFileSync(resolve(ROOT, p), "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const { Component } = new Function("DCLogic", "React", [
  knowledgeSource, strip(rd("neural/src/progress-owner.src.js")), strip(rd("neural/src/lists-codec.src.js")), strip(rd("neural/src/lists.src.js")),
  rd("neural/src/challenge-definitions.src.js"), rd("neural/src/challenge-engine.src.js"), rd("neural/src/app.src.jsx"), rd("neural/src/challenge-ui.src.js"),
].join("\n") + "\nreturn { Component };")(class DCLogic {}, { createRef: () => ({ current: null }) });
const { ngMdpDefenseId } = createRequire(import.meta.url)("../neural/src/mdp-identity.src.js");
const WIRE = JSON.parse(readFileSync(resolve(DIR, "graph-data.json"), "utf8"));
const DETAILS = {};
for (const f of readdirSync(resolve(DIR, "submission-details")).sort()) Object.assign(DETAILS, JSON.parse(readFileSync(resolve(DIR, "submission-details", f), "utf8")));
globalThis.window = globalThis.window || {};
const DAY = 20402;
globalThis.window.__NG_EPOCH_DAY__ = DAY;
const py = (code, input) => {
  const r = spawnSync("python3", ["-B", "-c", "import json,sys; sys.path.insert(0,'scripts')\n" + code], { cwd: ROOT, input: JSON.stringify(input), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

/** the app on the real wire, loaded from `blob` by its own load; the roll stands on `at` */
function boot(blob) {
  const a = Object.create(Component.prototype);
  Object.assign(a, { settings: {}, _settingsAt: {}, beats: [], viewToggleRef: { current: null }, explorerListRef: { current: null } });
  for (const k of ["_saveProgress", "_flushSave", "track", "fx", "renderTutorial", "setEvent", "setDeckOpen", "_applyLayers", "_gameValueChanged", "_publishKnowledge", "_sealCard"]) a[k] = () => {};
  a._progressCurrent = () => true; a.get = (_k, d) => d; a.set = () => {};
  a.curriculum = { belts: [], weights: {} }; a._syncBelt = () => {};
  a.ingest(clone(WIRE)); a._giMode = "gi"; a.playerRole = "bottom";
  a._journal = (rows) => { (a.__journal = a.__journal || []).push(...clone(rows)); return []; };
  a._hydrateProgressBlob({ v: 2, ...clone(blob) });
  a._progressLoaded = true;
  return a;
}
/** the escapes the app deals at `sub` from a wire body (`body.choices` as shipped, or as reworded), standing on `sub` */
const dealt = (a, sub, body) => {
  const s = a.submissionNode(sub);
  s.cal.defenses = clone(body.choices); s._defenseDetails = clone(body.details || []);
  a._hmAt = s.idx; a.currentPos = s.idx;
  return a.submissionDefenses(s);
};
const subs = (a) => [...new Map(a.nodes.filter((n) => n.ty === "submissions").map((n) => a.submissionNode(n)).filter((s) => s && DETAILS[s.t]).map((s) => [s.idx, s])).values()];

/** THE ESCAPES THAT KEEP AN OLD KEY: reworded since they were first dealt, so the wire carries `k` = the hash of the name a player learned them under.
    The exact list, as LEFT in card_carry.test.mjs: a name that changes without its line here is red, and so is a line that keeps nothing. */
const KEPT = [
  ["Toe Hold from Honey Hole", "Curl toes and maximally plantar flex foot", "Pull the foot up toward your shin, toes curled"],   // v1.426.0: pointing the toes helps the lock
  ["Toe Hold from Kneebar Control", "Straighten leg explosively", "Straighten the leg briefly, then bend it again"],   // v1.426.0: no burst out of a lock that is closing
  ["Estima Lock from Estima Lock Control", "Counter-rotate ankle", "Establish frames on attacker's hips"],   // v1.427.3: the frames, not the ankle turned against the lock
  ["Outside Heel Hook from Saddle", "Counter-rotate your body in the opposite direction of the…", "Turn your body the same way the heel is turned"],   // v1.427.3: the turn goes with the twist, never against it
  ["Spine Lock from Truck", "Forward roll through the compression", "Early forward roll"],   // v1.427.4: the roll is over before the weight presses, never through it
  ["Triangle Choke from De La Riva", "Stand up explosively", "Stand up early"],   // v1.427.4: no burst upwards with the neck held: it ends in a fall or a slam
  ["Von Flue Choke from Side Control", "Turn your body", "Turn in with the guillotine released"],   // v1.427.4: the guillotine held is half of the choke
];

test("every escape's key: each escape the app deals from the real wire files under \"e\" + its label's hash, but for the ones that keep an old key", () => {
  const a = boot({});
  const kept = new Map(KEPT.map(([t, was, now]) => [t + "|" + now, H(was)]));
  let n = 0, wire = 0, old = 0;
  for (const s of subs(a)) {
    wire += DETAILS[s.t].choices.length;
    for (const o of dealt(a, s, DETAILS[s.t])) {
      const k = a._moveKey(o);
      assert.ok(k, `${s.t}: ${o.label} has a key`);
      const was = kept.get(s.t + "|" + o.label);
      assert.equal(k[1], "e" + (was || H(o.label)), `${s.t}: ${o.label}`);
      if (was) old++;
      n++;
    }
  }
  const shipped = Object.values(DETAILS).reduce((t, b) => t + b.choices.length, 0);
  assert.equal(wire, shipped, "every submission the wire ships is a node the app reads");
  assert.ok(n > 0.9 * shipped, `premise: the app deals most escapes in gi (${n} of ${shipped}; the rest lead where gi does not go)`);
  assert.equal(old, KEPT.length, "every escape that keeps an old key is dealt, under that key");
  const keyed = Object.entries(DETAILS).flatMap(([t, b]) => b.choices.filter((c) => "k" in c).map((c) => [t, c.label, c.k]));
  assert.deepEqual(keyed.sort(), KEPT.map(([t, was, now]) => [t, now, H(was)]).sort(), "the wire carries a key on exactly these, and no other");
  assert.ok(Object.values(DETAILS).every((b) => b.choices.every((c) => !("id" in c))), "no choice on the wire carries an id");
});

test("one rule, three places: the app's _moveKey, the gate's _escape_key and the emitter's escape_k agree; the wire field is k, never id", () => {
  const a = boot({}), s = subs(a).find((x) => x.t === "Americana from Mount");
  assert.ok(s, "premise: Americana from Mount is a node");
  const L = "Bridge high and roll toward the trapped arm";
  const choices = [{ label: "Bridge", to: "closed-guard/top", detail: 1 }, { label: L, to: "closed-guard/top", detail: 1, k: H("Bridge") },
    { label: L, to: "closed-guard/top", detail: 1, k: H(L) }, { label: "Grip fight", to: "mount/bottom", detail: 0, k: "0BADC0DE" }];
  const app = choices.map((c) => { a._hmAt = s.idx; return a._moveKey({ action: "escape", label: c.label, defense: c, node: s, idx: s.idx })[1]; });
  const gate = py("import check_card_keys as G; print(json.dumps(['e' + G._escape_key(c) for c in json.load(sys.stdin)]))", choices);
  assert.deepEqual(app, gate, "the app and the gate");
  assert.deepEqual(app, ["e" + H("Bridge"), "e" + H("Bridge"), "e" + H(L), "e" + H("Grip fight")], "a k is the key; no k, or a malformed one, is the label's hash");
  // the emitter: `k` only when the id differs from the label's hash, and never `id` on the wire
  const src = { name: "Fixture Choke", defender: { defensive_options: [
    { action: "Bridge high and roll toward the trapped arm", targets_outcome: "Closed Guard/Top", id: H("Bridge") },
    { action: "Grip fight", targets_outcome: "Mount/Top", id: H("Grip fight") },
    { action: "Turn in", targets_outcome: "Mount/Top" }] } };
  const out = py("from submission_choices import compile_defenses; print(json.dumps(compile_defenses(json.load(sys.stdin), None, {'defense_overrides': {}})))", src);
  assert.deepEqual(out.map((c) => [c.label, c.k, "id" in c]), [[L, H("Bridge"), false], ["Grip fight", undefined, false], ["Turn in", undefined, false]],
    "k only where the id differs from the label's hash; no id on the wire");
  // the MDP: the producer and the host give a keyed choice ONE defense id (a choice's `id` would be the producer's id outright)
  const body = { choices: out, details: src.defender.defensive_options };
  const prod = py("from _mdp_mechanics import response_identity as R; b=json.load(sys.stdin); print(json.dumps([R('x', c, b)['id'] for c in b['choices']]))", body);
  assert.deepEqual(prod, out.map((c) => ngMdpDefenseId(c, body.details[c.detail])), "one defense id on both MDP sides");
});

test("proof 2: an escape reworded WITH its key keeps its row (and late mark), its state, its next answer and its clip; without, it reads as new", () => {
  const body = DETAILS["Americana from Mount"], OLD = "Bridge", NEW = "Bridge high and roll toward the trapped arm";
  assert.ok(body && body.choices.some((c) => c.label === OLD), "premise: the escape 'Bridge' is on the wire");
  const probe = boot({}), s = subs(probe).find((x) => x.t === "Americana from Mount"), [st, mvOld] = probe._moveKey(dealt(probe, s, body).find((o) => o.label === OLD));
  // a Yes on the old label, answered a day late: the late rule's mark rides on the row (tests/moves_account_safety.test.mjs R4/R5)
  const ROW = [DAY + 8, 7, DAY, 1, 0, 0, 7, 8, DAY];
  const record = { moves: { [st]: { [mvOld]: ROW } } };
  const reworded = (withKey) => ({ ...body, choices: body.choices.map((c) => (c.label === OLD ? { ...c, label: NEW, ...(withKey ? { k: H(OLD) } : {}) } : c)) });
  // on the old wire, and on the reworded wire with its key: the same row, state and key
  const before = boot(record), ob = dealt(before, s, body).find((o) => o.label === OLD);
  const after = boot(record), oa = dealt(after, s, reworded(true)).find((o) => o.label === NEW);
  assert.deepEqual(after._moveKey(oa), [st, mvOld], "the reworded escape files under its old key");
  assert.deepEqual(after._moveRow(oa), ROW, "its row, the late mark with it");
  assert.equal(after._moveState(oa), before._moveState(ob), "the same state");
  assert.equal(after._moveMastered(oa), true, "still known: its seal stays");
  assert.deepEqual(after._progressBlob().moves, record.moves, "the record saves back unchanged");
  // its next answer: a No, filed under the key; nothing under the new label's hash; the journal carries the key
  after._gradeMove(oa, false, {});
  assert.equal(after.moves[st][mvOld][3], 0, "the No is on the key's row");
  assert.ok(!(("e" + H(NEW)) in after.moves[st]), "nothing filed under the new label's hash");
  assert.deepEqual(after.__journal.map((l) => [l[1], l[2]]), [[st, mvOld]], "the journal row carries the key");
  // the clip: the content row renamed with its label (the gate fails a rewording that leaves it), the dossier carries it
  // under the new label, and the card finds it
  const record0 = JSON.parse(rd("content/Submissions/Americana/from Mount.json")).defender;
  const dfn = clone(record0);
  dfn.defensive_options[1] = { ...dfn.defensive_options[1], action: NEW + " - explosively", id: H(OLD) };
  dfn.escape_clips = dfn.escape_clips.map((r) => (r.escape === OLD ? { ...r, escape: NEW } : r));
  const esc = py("from _neural_content import _perspective_defender as P; print(json.dumps(P(json.load(sys.stdin)).get('escapes', {})))", dfn);
  const was = py("from _neural_content import _perspective_defender as P; print(json.dumps(P(json.load(sys.stdin)).get('escapes', {})))", record0);
  assert.ok(was[OLD] && was[OLD][0], "premise: the escape has a clip on the wire today");
  assert.deepEqual(esc[NEW], was[OLD], "the dossier carries the same clips under the new label");
  const front = after._choiceFront(after._choiceMediaTarget(oa), { perspectives: { defender: { escapes: esc } } });
  assert.equal(was[OLD][0].front, true, "premise: that clip is an approved front, shown on the card");
  assert.deepEqual(front, was[OLD][0], "the card shows the same clip");
  // THE CONTROL: the same rewording without its key
  const bare = boot(record), on = dealt(bare, s, reworded(false)).find((o) => o.label === NEW);
  assert.ok(bare._moveRow(on) == null, "control: no row");
  assert.equal(bare._moveState(on), "new", "control: the card reads as new");
  bare._gradeMove(on, true, {});
  assert.ok(bare.moves[st]["e" + H(NEW)], "control: its answer files under the new label's hash");
  assert.deepEqual(bare.moves[st][mvOld], ROW, "control: the old row is left as it was, unread (nothing deletes a moves cell)");
});

test("the emitter: an override row's id ships as k (never id); a malformed id, two escapes under one key, a keyed option vanishing into another's label: refused", () => {
  const over = { defense_overrides: { "Fixture Choke": [{ label: "Posture up", to: "open-guard/top", action: "Recover posture.", id: H("Sit up") },
    { label: "Stack escape", to: "half-guard/top", action: "Stack." }] } };
  const out = py("from submission_choices import compile_defenses as C; d=json.load(sys.stdin); print(json.dumps(C({'name': 'Fixture Choke'}, None, d)))", over);
  assert.deepEqual(out, [{ label: "Posture up", to: "open-guard/top", action: "Recover posture.", k: H("Sit up") }, { label: "Stack escape", to: "half-guard/top", action: "Stack." }],
    "an override row IS a wire choice: its id ships as k, and nothing else about it moves");
  const plain = py("import copy; from submission_choices import compile_defenses as C; d=json.load(sys.stdin); a=d['defense_overrides']['Fixture Choke']; print(json.dumps(C({'name': 'Fixture Choke'}, None, d) is a))",
    { defense_overrides: { "Fixture Choke": [{ label: "Posture up", to: "open-guard/top" }] } });
  assert.equal(plain, true, "with no id an override list ships as it always did, the same object");
  const refuse = (src) => spawnSync("python3", ["-B", "-c", "import json,sys; sys.path.insert(0,'scripts')\nfrom submission_choices import compile_defenses as C\nC(json.load(sys.stdin), None, {'defense_overrides': {}})"],
    { cwd: ROOT, input: JSON.stringify(src), encoding: "utf8" });
  const opts = (...o) => ({ name: "Fixture Choke", defender: { defensive_options: o } });
  assert.match(refuse(opts({ action: "Frame", targets_outcome: "Mount/Top", id: "XYZ" })).stderr, /not 8 lowercase hex digits/, "malformed");
  assert.match(refuse(opts({ action: "Frame", targets_outcome: "Mount/Top", id: H("Bridge") }, { action: "Bridge", targets_outcome: "Mount/Top" })).stderr, /under one key/, "two under one key");
  assert.match(refuse(opts({ action: "Frame", targets_outcome: "Mount/Top" }, { action: "Frame: from the hip", targets_outcome: "Mount/Top", id: H("Frame up") })).stderr, /would vanish/,
    "a keyed option whose label collapses onto another's");
  assert.equal(refuse(opts({ action: "Frame", targets_outcome: "Mount/Top" }, { action: "Frame: from the hip", targets_outcome: "Mount/Top" })).status, 0,
    "the same collapse with no id stays as it was: one card, no refusal (0 in this corpus)");
});
