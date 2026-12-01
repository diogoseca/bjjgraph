// SHARE1 (v1.329.0): THE SHARED-QUESTION GATE, scripts/check_shared_questions.py (ci-validate), run on fixture trees: a
// content/ folder and a reviewed list, then the gate.
//   · cards sharing a question with ONE answer are an honest share: counted, never failed;
//   · cards sharing a question, or a KEY, with different answers FAIL unless a reviewed row names exactly their copies;
//   · a split copy given back the old key fails here (the card-key gate and the emitter both pass it);
//   · a reviewed text copied onto one more card fails; a row that matches nothing fails;
//   · a reviewed row stores each copy's answer line and the key it reviewed: a copy whose answer was rewritten into another
//     fact, or that took an id of its own, fails until reviewed again (the PR #484 reader's fault, v1.329.0);
//   · ABSENCE IS NEVER A PASS: no content at all, or no reviewed list, FAILS;
//   · the repository's own content passes.
// MUTANTS (the gate's header; each red here): grouping by key removed → "a split copy given back the old key"; grouping by
// text removed → "a question copied onto a card with an id of its own"; a row matched by any overlap instead of its exact
// copies → "a reviewed text copied onto one more card"; the stale-row check removed → "a row that matches nothing"; the
// zero-card floor removed → "no content at all"; the stored answer line not compared → "a reviewed copy's answer
// rewritten"; the reviewed key not compared → its second case; a list without a rows array read as empty → "no content
// at all" (its no-rows case).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { ngKnowledgeQuestionHash as H } from "../neural/src/knowledge-profile.src.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GATE = resolve(ROOT, "scripts/check_shared_questions.py");
const LIST = "tests/artifacts/shared_questions.json";
const T = "What is the primary escape your opponent will attempt?";
const card = (question, line, extra = {}) => ({ question, answer: `${line}, said at length.`, answer_line: line, ...extra });
const pos = (name, cards) => ({ name, top: { flashcards: [card(`What does ${name} teach first?`, "Its own first thing"), ...cards] } });
const row = (...copies) => ({ key: H(T), question: T, verdict: "one fact", reason: "fixture review",
  copies: copies.map(([file, index, answer_line]) => ({ file, array: "top/flashcards", index, answer_line })) });
const A = "content/Positions/Alpha.json", B = "content/Positions/Beta.json", C = "content/Positions/Gamma.json";

/** a tree holding `files` ({path: record}) and the reviewed list `rows` (null: no list file at all; "no rows": a list
 * file without a rows array) */
function run(files, rows = []) {
  const dir = mkdtempSync(join(tmpdir(), "shared-q-"));
  try {
    mkdirSync(join(dir, "content/Positions"), { recursive: true });
    mkdirSync(join(dir, "tests/artifacts"), { recursive: true });
    for (const [p, rec] of Object.entries(files)) writeFileSync(join(dir, p), JSON.stringify(rec, null, 2));
    if (rows !== null) writeFileSync(join(dir, LIST), JSON.stringify(rows === "no rows" ? { _meta: {} } : { _meta: {}, rows }, null, 1));
    const r = spawnSync("python3", ["-B", GATE, "--root", dir], { cwd: ROOT, encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const pass = (r, what) => assert.equal(r.status, 0, `${what}: should pass\n${r.out}`);
const fail = (r, re, what) => { assert.equal(r.status, 1, `${what}: should fail\n${r.out}`); assert.match(r.out, re, what); };

test("one question with ONE answer on two cards is an honest share: counted, and passes (a positive count)", () => {
  const r = run({ [A]: pos("Alpha", [card(T, "Pin the head")]), [B]: pos("Beta", [card(T, "Pin the head")]) });
  pass(r, "one answer");
  assert.match(r.out, /4 cards in 2 flashcards arrays of 2 files/);
  assert.match(r.out, /1 groups of 2\+ cards \(by question or key\): 1 give one answer, 0 give different answers/);
});

test("one question with two answers fails, naming both copies; a reviewed row naming exactly them passes", () => {
  const files = { [A]: pos("Alpha", [card(T, "Pin the head")]), [B]: pos("Beta", [card(T, "Inward elbow pressure")]) };
  fail(run(files), /share a key and a question but give different answers.*Alpha\.json top\/flashcards\[1\].*Beta\.json/s, "unreviewed");
  pass(run(files, [row([A, 1, "Pin the head"], [B, 1, "Inward elbow pressure"])]), "reviewed");
});

test("a split copy given back the old key fails (the card-key gate and the emitter pass it)", () => {
  // the split as shipped: each copy names its move; Alpha keeps the old key, Beta takes an id of its own
  const ok = { [A]: pos("Alpha", [card("Alpha: how do you stop their escape?", "Pin the head", { id: H(T) })]),
    [B]: pos("Beta", [card("Beta: how do you stop their escape?", "Inward elbow pressure", { id: H("Beta: how do you stop their escape?") })]) };
  pass(run(ok), "the split");
  const bad = JSON.parse(JSON.stringify(ok));
  bad[B].top.flashcards[1].id = H(T);
  fail(run(bad), /share a key but give different answers/, "Beta back on the old key");
});

test("a question copied onto a card with an id of its own fails (grouped by text, not only by key)", () => {
  const files = { [A]: pos("Alpha", [card(T, "Pin the head")]), [B]: pos("Beta", [card(T, "Inward elbow pressure", { id: "0badc0de" })]) };
  fail(run(files), /share a question but give different answers/, "copied text, own key");
});

test("a reviewed text copied onto one more card fails: a row names its copies exactly", () => {
  const files = { [A]: pos("Alpha", [card(T, "Pin the head")]), [B]: pos("Beta", [card(T, "Inward elbow pressure")]),
    [C]: pos("Gamma", [card(T, "Chest pressure on the knee")]) };
  fail(run(files, [row([A, 1, "Pin the head"], [B, 1, "Inward elbow pressure"])]), /no reviewed row names exactly them/, "a third copy");
});

test("a reviewed copy's answer rewritten into another fact fails, and so does a reviewed copy given an id of its own", () => {
  const reviewed = [row([A, 1, "Pin the head"], [B, 1, "Inward elbow pressure"])];
  const files = { [A]: pos("Alpha", [card(T, "Pin the head")]), [B]: pos("Beta", [card(T, "Inward elbow pressure")]) };
  pass(run(files, reviewed), "as reviewed");
  // the reader's scenario: the places still match the row, the answer is now a second fact under the same key
  const rewritten = { ...files, [B]: pos("Beta", [card(T, "Release the grip and stand up")]) };
  fail(run(rewritten, reviewed), /row 0: .*Beta\.json top\/flashcards\[1\] moved since it was reviewed.*re-review/s, "answer rewritten");
  // same text, same answers, but one copy now files its credit under a key the row never reviewed
  const rekeyed = { ...files, [B]: pos("Beta", [card(T, "Inward elbow pressure", { id: "0badc0de" })]) };
  fail(run(rekeyed, reviewed), /row 0: .*Beta\.json.*key [0-9a-f]{8} → 0badc0de.*re-review/s, "key moved");
});

test("a row that matches nothing fails (stale), and so does a row without a verdict and a reason", () => {
  const files = { [A]: pos("Alpha", [card(T, "Pin the head")]) };
  fail(run(files, [row([A, 1, "Pin the head"], [B, 1, "Inward elbow pressure"])]), /match no group of cards that give different answers/, "stale row");
  const two = { [A]: pos("Alpha", [card(T, "Pin the head")]), [B]: pos("Beta", [card(T, "Inward elbow pressure")]) };
  const needs = /needs a key, copies each with its answer line, verdict "one fact" and a reason/;
  fail(run(two, [{ ...row([A, 1, "Pin the head"], [B, 1, "Inward elbow pressure"]), reason: "" }]), needs, "no reason");
  fail(run(two, [row([A, 1, "Pin the head"], [B, 1])]), needs, "a copy without its answer line");
});

test("no content at all fails, and so does a missing reviewed list: a gate that read nothing never passes", () => {
  fail(run({}), /no card was read/, "no content");
  fail(run({ [A]: pos("Alpha", []) }, null), /cannot be read/, "no list");
  fail(run({ [A]: pos("Alpha", []) }, "no rows"), /cannot be read/, "a list without a rows array");
});

test("the repository's own content passes, every card read", () => {
  const r = spawnSync("python3", ["-B", GATE], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /shared questions: [\d,]+ cards in [\d,]+ flashcards arrays/);
  assert.doesNotMatch(r.stdout, /shared questions: 0 cards/);
});
