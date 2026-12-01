// EKEY1 (v1.310.0): THE ESCAPE HALF OF THE CARD-KEY GATE, scripts/check_card_keys.py (ci-validate: `--baseline-ref HEAD^1`),
// run on fixture git repositories that hold their OWN copy of the escape code (scripts/submission_choices.py and what it
// imports): a base commit, then an edit in the working tree, then the gate.
// A player's answers on an escape card are filed under "e" + the escape's key: its `k` (an authored `id` that differs from
// the label's hash) or else the hash of its printed label, which `short_response` clips from the option's `action`.
//   · a label reworded without its id FAILS and names the id to write; with `id: <the old label's hash>` it passes, and the
//     card counts as reworded with its id;
//   · a reworded card's clip row must follow its label (renamed in the same edit); left behind or deleted, it FAILS;
//   · an id dropped or changed on an unchanged label FAILS;
//   · a change to `short_response` ITSELF, which re-keys every card, FAILS: each side is compiled by its own code;
//   · a new escape with an id of its own in a deleted one's place passes; an escape added or deleted passes, counted;
//   · the emitter's refusals reach the gate: a malformed id, two escapes under one key;
//   · ABSENCE IS NEVER A PASS: submission records with no code to compile them, a base without that code, no escape card
//     compiled at all: each FAILS. A tree with neither (the card half's own fixtures) is skipped, and says so.
// MUTANTS (each red here, named in the archive's v1.310.0 entry): the base compiled by the working tree's code → "short_response";
// step 1 (the same row and destination) removed from `pair_escapes` → "reworded without its id"; step 0 (the same label)
// removed → "an id dropped"; the clip-follow check removed → "the clip row"; the zero floor removed → "nothing compiled".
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
function run(edit, { base = sub(), args = ["--baseline-ref", "HEAD"], code = null, withCode = true, baseCode = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "escape-keys-"));
  try {
    const git = (...a) => { const r = spawnSync("git", a, { cwd: dir, env: ENV, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r; };
    git("init", "-q");
    for (const d of ["scripts", "neural", "content/Submissions", "content/Positions"]) mkdirSync(join(dir, d), { recursive: true });
    if (baseCode) for (const f of CODE) copyFileSync(join(ROOT, f), join(dir, f));
    writeFileSync(join(dir, "neural/submission-states.json"), JSON.stringify({ defense_overrides: {} }));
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
    const r = spawnSync("python3", ["-B", GATE, "--root", dir, ...args], { cwd: ROOT, encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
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
  fail(r, /its label was reworded without its id: 'Bridge and roll' -> 'Bridge high and roll over'/, "reworded");
  assert.ok(r.out.includes(`"id": "${H("Bridge and roll")}"`), "the message names the id to write");
  // TWO cards to one destination (both lead to Mount/Top) reworded at once: only their own rows (step 1) pair them; by
  // destination alone (step 2) neither is unique, and both would pass as one card deleted and one added
  const both = run((d) => { reword(d, 0, "Frame on the far hip by turning in"); return reword(d, 2, "Hand fight late, then frame"); });
  fail(both, /its label was reworded without its id: 'Hand fight first' -> 'Hand fight late, then frame'/, "two reworded, one destination");
  assert.match(both.out, /its label was reworded without its id: 'Frame on the hip' -> 'Frame on the far hip'/, "and the other one");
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
  fail(r, /its label was reworded without its id: 'Frame on the hip' -> 'FRAME ON THE HIP'/, "short_response");
  assert.equal((r.out.match(/reworded without its id/g) || []).length, 3, "all three cards named");
});

test("added, deleted, and a new escape with an id of its own in a deleted one's place: pass, counted", () => {
  const add = run((d) => { d.defender.defensive_options.push(opt("Turn to your knees", "Mount/Top")); return d; });
  pass(add, "added"); assert.match(add.out, /0 deleted, 1 added/);
  const del = run((d) => { d.defender.defensive_options.splice(2, 1); return d; });
  pass(del, "deleted"); assert.match(del.out, /1 deleted, 0 added/);
  const own = run((d) => { d.defender.defensive_options[2] = opt("Shrimp out to the knees", "Mount/Top", { id: "0badc0de" }); return d; });
  pass(own, "a new escape with an id of its own");
  fail(run((d) => { d.defender.defensive_options[2] = opt("Shrimp out to the knees", "Mount/Top"); return d; }),
    /its label was reworded without its id/, "the same replacement without an id reads as a rewording (its way out: an id of its own)");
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
  const none = run(null, { base: null, withCode: false, baseCode: false, args: [] });
  pass(none, "no records and no code: the card half's fixtures");
  assert.match(none.out, /escape keys: skipped/);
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
