// EKEY1 (v1.334.0): THE ESCAPE HALF OF THE CARD-KEY GATE, scripts/check_card_keys.py (ci-validate: `--baseline-ref HEAD^1`),
// run on fixture git repositories that hold their OWN copy of the escape code (scripts/submission_choices.py and what it
// imports): a base commit, then an edit in the working tree, then the gate.
// A player's answers on an escape card are filed under "e" + the escape's key: its `k` (an authored `id` that differs from
// the label's hash) or else the hash of its printed label, which `short_response` clips from the option's `action`.
//   · a label reworded without its id FAILS and names both ways out (the old key; or, for a new escape, its own label's
//     hash); with `id: <the old label's hash>` it passes, and the card counts as reworded with its id;
//   · FAIL CLOSED BY DESTINATION (the PR #483 read, F1): an option inserted, deleted or moved before a rewording among a
//     shared destination (821 of the 1,049 escapes share one) fails, and a reordered list names each card's own id;
//   · THE ID RULE (F2): an id is a key the submission's escapes held at the base, or the escape's own label hash; a wrong
//     first id and an id changed or dropped on a later rewording FAIL; reworded again with the id kept, or back, passes;
//   · a reworded card's clip row must follow its label (renamed in the same edit); left behind or deleted, it FAILS;
//   · a change to `short_response` ITSELF, which re-keys every card, FAILS: each side is compiled by its own code;
//   · a REPLACEMENT is explicit (the re-check, N1): a new escape in a deleted one's place passes only when the author has
//     recorded it, with a reason, in tests/artifacts/escape_replacements.json (`--accept-escape-replacement`); a new escape
//     needs no id, and an id equal to its own label's hash (R1's way out, which a rewording could take: J) is refused;
//     added or deleted alone passes;
//   · the emitter's refusals reach the gate: a malformed id (one ending in a newline too, M1), two escapes under one key;
//   · an override row (a label authored in neural/submission-states.json) is gated as an option is;
//   · ABSENCE IS NEVER A PASS: submission records with no code to compile them, a base without that code, no escape card
//     compiled at all, nothing compared against the base: each FAILS. A tree with neither (the card half's own fixtures)
//     is skipped, and says so.
// MUTANTS (each alone, each red here, named in the archive's v1.334.0 entry, 21 with the app's, the emitter's and the
// bot's): the base compiled by the working tree's code → "short_response"; step 0 (the same label) removed → "an id
// dropped"; the id rule removed → "F2"; the destination step removed → "F1", "reworded without its id"; the clip-follow
// check removed → "the clip row"; the compile floor and the compared floor removed → "absence"; the escape pattern back
// to `$` → "a newline"; (R2) the own-label-hash exception put back → "F2" (J), "a replacement"; the record ignored →
// "a replacement"; the CLI's reason check removed → "the replacement record".
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { ngKnowledgeQuestionHash as H } from "../neural/src/knowledge-profile.src.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GATE = resolve(ROOT, "scripts/check_card_keys.py");
const ENV = { ...process.env, GIT_AUTHOR_NAME: "fixture", GIT_AUTHOR_EMAIL: "", GIT_COMMITTER_NAME: "fixture", GIT_COMMITTER_EMAIL: "" };
const CODE = ["scripts/submission_choices.py", "scripts/_slug.py", "scripts/_neural_content.py", "scripts/_ruleset.py"];
const SUB = "content/Submissions/Fixture Choke.json";
const CARDS = "content/Positions/Fixture.json";
const REC = "tests/artifacts/escape_replacements.json";
const opt = (action, to, extra = {}) => ({ action, when_to_use: "When the fixture says so.", targets_outcome: to, ...extra });
// three escapes; their labels are what short_response keeps of each action
const sub = () => ({
  name: "Fixture Choke", outcomes: [{ to: "game-over", probability: { gi: 60, nogi: 60 }, result: "success" }],
  defender: {
    defensive_options: [opt("Frame on the hip by turning in", "Mount/Top"), opt("Bridge and roll", "Side Control/Bottom"), opt("Hand fight first", "Mount/Top")],
    escape_clips: [{ escape: "Frame on the hip", clips: [{ id: "abcdefghijk", start: 3 }] }],
  },
});
const LABELS = ["Frame on the hip", "Bridge and roll", "Hand fight first"];
const card = (i) => ({ question: `What does the fixture card number ${i} ask?`, answer: `The fixture card number ${i} answers at length.` });

/** a repository whose base holds the escape code, `base` (a submission record) and one card file; the working tree then
 *  holds `edit(clone of base)` (null: the record removed) and, with `code`, an edited submission_choices.py */
function run(edit, { base = sub(), args = ["--baseline-ref", "HEAD"], code = null, withCode = true, baseCode = true, states = { defense_overrides: {} }, editStates = null, extra = {}, replacements = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "escape-keys-"));
  try {
    const git = (...a) => { const r = spawnSync("git", a, { cwd: dir, env: ENV, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r; };
    git("init", "-q");
    for (const d of ["scripts", "neural", "content/Submissions", "content/Positions"]) mkdirSync(join(dir, d), { recursive: true });
    if (baseCode) for (const f of CODE) copyFileSync(join(ROOT, f), join(dir, f));
    writeFileSync(join(dir, "neural/submission-states.json"), JSON.stringify(states));
    for (const [f, rec] of Object.entries(extra)) writeFileSync(join(dir, f), JSON.stringify(rec, null, 2));
    writeFileSync(join(dir, CARDS), JSON.stringify({ name: "Fixture", flashcards: [card(1), card(2)] }));
    if (base) writeFileSync(join(dir, SUB), JSON.stringify(base, null, 2));
    git("add", "-A"); git("commit", "-q", "-m", "base");
    if (!baseCode && withCode) for (const f of CODE) copyFileSync(join(ROOT, f), join(dir, f));
    if (baseCode && !withCode) rmSync(join(dir, "scripts/submission_choices.py"));
    if (edit) {
      const now = edit(JSON.parse(JSON.stringify(base || {})));
      if (now === null) rmSync(join(dir, SUB), { force: true });
      else writeFileSync(join(dir, SUB), JSON.stringify(now, null, 2));
    }
    if (code) { const p = join(dir, "scripts/submission_choices.py"); writeFileSync(p, code(readFileSync(p, "utf8"))); }
    if (editStates) writeFileSync(join(dir, "neural/submission-states.json"), JSON.stringify(editStates(JSON.parse(JSON.stringify(states)))));
    if (replacements) { mkdirSync(join(dir, "tests/artifacts"), { recursive: true }); writeFileSync(join(dir, REC), typeof replacements === "string" ? replacements : JSON.stringify({ replacements })); }
    const r = spawnSync("python3", ["-B", GATE, "--root", dir, ...args], { cwd: ROOT, encoding: "utf8" });
    let rec = null; try { rec = JSON.parse(readFileSync(join(dir, REC), "utf8")); } catch { /* no record */ }
    return { status: r.status, out: r.stdout + r.stderr, rec };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const pass = (r, what) => assert.equal(r.status, 0, `${what}: should pass\n${r.out}`);
const fail = (r, re, what) => { assert.equal(r.status, 1, `${what}: should fail\n${r.out}`); assert.match(r.out, re, what); };
const reword = (d, i, action) => { d.defender.defensive_options[i].action = action; return d; };

test("unchanged: every escape compiled by its own code, compared and kept (a positive count)", () => {
  const r = run((d) => d);
  pass(r, "unchanged");
  assert.match(r.out, /escape keys: 3 escape cards in 1 submissions \(0 carry a key of their own\)/);
  assert.match(r.out, /3 escape cards compared in 1 submissions \(3 kept by their key, 0 of them reworded/);
});

test("a label reworded without its id fails and names the id; with it (and its clip row renamed), it passes", () => {
  const r = run((d) => reword(d, 1, "Bridge high and roll over"));
  fail(r, /its label was reworded without its id, or it was replaced: 'Bridge and roll' is gone and 'Bridge high and roll over' appeared/, "reworded");
  assert.ok(r.out.includes(`"id": "${H("Bridge and roll")}"`), "the message names the id to write");
  // R2 (the re-check, N1): the way out for a new escape is a RECORDED replacement, never a hash an author could copy
  assert.ok(!r.out.includes(H("Bridge high and roll over")), "no hash of the new label is printed");
  assert.match(r.out, /a new escape needs no id\), record the replacement: python3 scripts\/check_card_keys\.py --accept-escape-replacement "Fixture Choke" [0-9a-f]{8} --reason/, "the replacement's command");
  // TWO cards to one destination (both lead to Mount/Top) reworded at once: each is named with its OWN key (the closest label)
  const both = run((d) => { reword(d, 0, "Frame on the far hip by turning in"); return reword(d, 2, "Hand fight late, then frame"); });
  fail(both, new RegExp(`'Hand fight first' is gone and 'Hand fight late, then frame' appeared[^\\n]*"id": "${H("Hand fight first")}"`), "two reworded, one destination");
  assert.match(both.out, new RegExp(`'Frame on the hip' is gone and 'Frame on the far hip' appeared[^\\n]*"id": "${H("Frame on the hip")}"`), "and the other, with its own id");
  const ok = run((d) => { reword(d, 1, "Bridge high and roll over"); d.defender.defensive_options[1].id = H("Bridge and roll"); return d; });
  pass(ok, "reworded with its id");
  assert.match(ok.out, /3 kept by their key, 1 of them reworded with their id/);
  assert.match(ok.out, /1 carry a key of their own/);
  const clipped = run((d) => {
    reword(d, 0, "Frame on the far hip by turning in"); d.defender.defensive_options[0].id = H("Frame on the hip");
    d.defender.escape_clips[0].escape = "Frame on the far hip"; return d;
  });
  pass(clipped, "a clipped card reworded with its id, its clip row renamed with it");
});

test("F1 (the PR #483 read): an option inserted, deleted or moved before a rewording sharing a destination still fails", () => {
  // C2: a new option inserted FIRST (every index shifts), and the third (Mount/Top, shared) reworded with no id
  const c2 = run((d) => { reword(d, 2, "Hand fight late, then frame"); d.defender.defensive_options.unshift(opt("Turn to your knees", "Mount/Top")); return d; });
  fail(c2, new RegExp(`'Hand fight first' is gone and 'Hand fight late, then frame' appeared[^\\n]*"id": "${H("Hand fight first")}"`), "inserted first, a shared-destination escape reworded");
  assert.doesNotMatch(c2.out, /'Turn to your knees' appeared/, "the inserted option is counted as added, never named for another card's id");
  // I: one Mount/Top option deleted, the other reworded with no id
  fail(run((d) => { reword(d, 2, "Hand fight late, then frame"); d.defender.defensive_options.splice(0, 1); d.defender.escape_clips = []; return d; }),
    /'Hand fight first' is gone and 'Hand fight late, then frame' appeared/, "one of a shared destination deleted, the other reworded");
  // C: reversed, and both Mount/Top cards reworded: each named with its own key
  const c = run((d) => { reword(d, 0, "Frame on the far hip by turning in"); reword(d, 2, "Hand fight late, then frame"); d.defender.escape_clips[0].escape = "Frame on the far hip"; d.defender.defensive_options.reverse(); return d; });
  fail(c, new RegExp(`'Frame on the hip' is gone and 'Frame on the far hip' appeared[^\\n]*"id": "${H("Frame on the hip")}"`), "reordered: the right id for each");
  // the controls: an option added or deleted alone passes
  pass(run((d) => { d.defender.defensive_options.unshift(opt("Turn to your knees", "Mount/Top")); return d; }), "inserted first, nothing reworded");
  pass(run((d) => { d.defender.defensive_options.splice(2, 1); return d; }), "one of a shared destination deleted, nothing reworded");
});

test("F2 (the PR #483 read): an id is the card's key at the base and never changes; a wrong or changed id fails", () => {
  // A: a first rewording with a WRONG id
  fail(run((d) => { reword(d, 1, "Bridge high and roll over"); d.defender.defensive_options[1].id = "12345678"; return d; }),
    new RegExp(`carries the id 12345678, which no escape of this submission held at the base[^\\n]*"id": "${H("Bridge and roll")}"`), "a wrong first id");
  // B: reworded twice, the id replaced by the hash of the label the second rewording replaces
  const base = sub(); Object.assign(base.defender.defensive_options[1], { action: "Bridge high and roll over", id: H("Bridge and roll") });
  fail(run((d) => { reword(d, 1, "Bridge, then roll to your knees"); d.defender.defensive_options[1].id = H("Bridge high and roll over"); return d; }, { base }),
    new RegExp(`carries the id ${H("Bridge high and roll over")}[^\\n]*"id": "${H("Bridge and roll")}"`), "an id changed on a later rewording");
  // B'': the id dropped on a later rewording
  fail(run((d) => { reword(d, 1, "Bridge, then roll to your knees"); delete d.defender.defensive_options[1].id; return d; }, { base }),
    /carried the id [0-9a-f]{8} and is gone[^\n]*an id never changes/, "an id dropped on a later rewording");
  // J (the re-check, N1): reworded, its id the hash of its NEW label: R1 read that as a new escape declaring itself
  const j = run((d) => { reword(d, 1, "Bridge high and roll over"); d.defender.defensive_options[1].id = H("Bridge high and roll over"); return d; });
  fail(j, new RegExp(`carries the id ${H("Bridge high and roll over")}, which no escape of this submission held at the base[^\\n]*"id": "${H("Bridge and roll")}"; a new escape needs no id`),
    "an id equal to its own new label's hash");
  // the controls: reworded again with the id kept; reworded back to its first label with the id kept
  pass(run((d) => reword(d, 1, "Bridge, then roll to your knees"), { base }), "reworded twice, the id kept");
  pass(run((d) => reword(d, 1, "Bridge and roll"), { base }), "reworded back to its first label, the id kept");
});

test("an id ending in a newline is refused (Python's $ matched before it; the app's pattern does not)", () => {
  fail(run((d) => { reword(d, 1, "Bridge high and roll over"); d.defender.defensive_options[1].id = H("Bridge and roll") + "\n"; return d; }),
    /is not 8 lowercase hex digits/, "an escape id with a trailing newline");
});

test("the clip row must follow a reworded label: left behind or deleted, it fails", () => {
  const moved = (d) => { reword(d, 0, "Frame on the far hip by turning in"); d.defender.defensive_options[0].id = H("Frame on the hip"); return d; };
  fail(run((d) => moved(d)), /its escape_clips row did not follow: rename that row's "escape" to 'Frame on the far hip'/, "the clip row left behind");
  fail(run((d) => { moved(d); delete d.defender.escape_clips; return d; }), /escape_clips row did not follow/, "the clip row deleted");
});

test("an id dropped or changed on an unchanged label fails", () => {
  const base = sub(); Object.assign(base.defender.defensive_options[1], { action: "Bridge high and roll over", id: H("Bridge and roll") });
  fail(run((d) => { delete d.defender.defensive_options[1].id; return d; }, { base }), /its id was dropped or changed/, "an id dropped");
  fail(run((d) => { d.defender.defensive_options[1].id = "0badc0de"; return d; }, { base }), /its id was dropped or changed/, "an id changed");
  pass(run((d) => d, { base }), "kept");
});

test("a change to short_response itself re-keys every card: it fails, each side compiled by its own code", () => {
  const r = run((d) => d, { code: (t) => t.replace('return text[:1].upper() + text[1:]', 'return text.upper()') });
  fail(r, /its label was reworded without its id, or it was replaced: 'Frame on the hip' is gone and 'FRAME ON THE HIP' appeared/, "short_response");
  assert.equal((r.out.match(/reworded without its id/g) || []).length, 3, "all three cards named");
});

test("added, deleted, and a replacement at a deleted one's destination, which must be RECORDED: pass, counted", () => {
  const add = run((d) => { d.defender.defensive_options.push(opt("Turn to your knees", "Mount/Top")); return d; });
  pass(add, "added"); assert.match(add.out, /0 deleted \(0 by a recorded replacement\), 1 added/);
  const del = run((d) => { d.defender.defensive_options.splice(2, 1); return d; });
  pass(del, "deleted"); assert.match(del.out, /1 deleted \(0 by a recorded replacement\), 0 added/);
  const replace = (d) => { d.defender.defensive_options[2] = opt("Shrimp out to the knees", "Mount/Top"); return d; };
  fail(run(replace), /its label was reworded without its id, or it was replaced[^\n]*--accept-escape-replacement "Fixture Choke"/,
    "a replacement not recorded reads as a rewording, and names the record that would make it a replacement");
  const recorded = run(replace, { replacements: [{ submission: "Fixture Choke", old_key: H("Hand fight first"), reason: "a new escape, not a rewording" }] });
  pass(recorded, "the same replacement, recorded");
  assert.match(recorded.out, /1 escape replacement\(s\) recorded/);
  assert.match(recorded.out, /1 deleted \(1 by a recorded replacement\), 1 added/);
  // R1's way out is gone (the re-check, N1): a new escape's own label hash as its id is refused, as is any other id
  fail(run((d) => { d.defender.defensive_options[2] = opt("Shrimp out to the knees", "Mount/Top", { id: H("Shrimp out to the knees") }); return d; }),
    /carries the id [0-9a-f]{8}, which no escape of this submission held at the base/, "a new escape needs no id: its own label's hash is refused");
  fail(run((d) => { d.defender.defensive_options[2] = opt("Shrimp out to the knees", "Mount/Top", { id: "0badc0de" }); return d; }),
    /carries the id 0badc0de, which no escape of this submission held at the base/, "any other id is refused");
});

test("the replacement record: written by --accept-escape-replacement with a reason, refused without one; a bad record fails the gate", () => {
  const key = H("Hand fight first");
  const w = run(null, { args: ["--accept-escape-replacement", "Fixture Choke", key, "--reason", "a new escape, not a rewording"] });
  pass(w, "recorded");
  assert.deepEqual(w.rec.replacements, [{ submission: "Fixture Choke", old_key: key, reason: "a new escape, not a rewording" }], "the entry, as written");
  const noReason = run(null, { args: ["--accept-escape-replacement", "Fixture Choke", key] });
  assert.equal(noReason.status, 2, noReason.out); assert.match(noReason.out, /needs --reason/); assert.equal(noReason.rec, null, "nothing written");
  const badKey = run(null, { args: ["--accept-escape-replacement", "Fixture Choke", key + "\n", "--reason", "x"] });
  assert.equal(badKey.status, 2, badKey.out); assert.equal(badKey.rec, null, "nothing written");
  fail(run((d) => d, { replacements: [{ submission: "Fixture Choke", old_key: key }] }), /is not a valid record: an entry needs a submission, an 8-hex old_key and a reason/, "an entry with no reason");
  fail(run((d) => d, { replacements: "{ not json" }), /is not a valid record: unreadable/, "an unreadable record");
});

test("the emitter's refusals reach the gate: a malformed id, two escapes under one key", () => {
  fail(run((d) => { d.defender.defensive_options[0].id = "0BADC0DE"; return d; }, { args: [] }), /not 8 lowercase hex digits/, "malformed");
  fail(run((d) => { reword(d, 0, "Frame on the far hip by turning in"); d.defender.defensive_options[0].id = H("Bridge and roll"); return d; }, { args: [] }),
    /under one key/, "an id equal to another escape's label hash");
});

test("absence is never a pass: records without the code, a base without it, nothing compiled", () => {
  fail(run((d) => d, { withCode: false }), /scripts\/submission_choices\.py is missing/, "records, no code");
  fail(run((d) => d, { baseCode: false }), /holds no scripts\/submission_choices\.py/, "a base without the code");
  const family = { name: "Fixture Family", is_family: true };
  fail(run((d) => d, { base: family, args: [] }), /no escape card was compiled/, "nothing compiled");
  // compiled at the head, but nothing to compare at the base (the base holds no escape card): the compared floor
  const famBase = { name: "Fixture Family", is_family: true };
  fail(run(() => sub(), { base: famBase }), /no escape card was compared against the base/, "nothing compared");
  const none = run(null, { base: null, withCode: false, baseCode: false, args: [] });
  pass(none, "no records and no code: the card half's fixtures");
  assert.match(none.out, /escape keys: skipped/);
});

test("an override row (a label authored in neural/submission-states.json) is gated as an option is", () => {
  const states = { defense_overrides: { "Override Choke": [{ label: "Posture up", to: "open-guard/top", action: "Recover posture." }, { label: "Stack escape", to: "half-guard/top" }] } };
  const extra = { "content/Submissions/Override Choke.json": { name: "Override Choke", outcomes: [{ to: "game-over", probability: { gi: 50, nogi: 50 }, result: "success" }], defender: {} } };
  const reworded = (withId) => (c) => { c.defense_overrides["Override Choke"][0].label = "Posture up tall"; if (withId) c.defense_overrides["Override Choke"][0].id = H("Posture up"); return c; };
  fail(run((d) => d, { states, extra, editStates: reworded(false) }), /'Posture up' is gone and 'Posture up tall' appeared/, "an override label reworded without its id");
  const ok = run((d) => d, { states, extra, editStates: reworded(true) });
  pass(ok, "with its id");
  assert.match(ok.out, /5 kept by their key, 1 of them reworded with their id/);
});

test("the labels the gate compiles are the game's: the real corpus, every escape, the same set the wire ships", () => {
  const r = spawnSync("python3", ["-B", GATE], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const m = r.stdout.match(/escape keys: ([\d,]+) escape cards in ([\d,]+) submissions/);
  assert.ok(m, r.stdout);
  // the emitted submission-details (source/quartz/static/neural, as tests/card_key.test.mjs reads the wire): every choice
  const dir = resolve(ROOT, "source/quartz/static/neural/submission-details");
  let wire = 0, subs = 0;
  for (const f of readdirSync(dir)) for (const body of Object.values(JSON.parse(readFileSync(join(dir, f), "utf8")))) { subs++; wire += body.choices.length; }
  assert.ok(wire > 0, "premise: the wire ships escape cards");
  assert.deepEqual([+m[1].replace(/,/g, ""), +m[2].replace(/,/g, "")], [wire, subs], "the gate compiles every escape card the wire ships, in every submission");
});
