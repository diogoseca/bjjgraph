// WORD1: THE QUESTION-LENGTH RATCHET, scripts/check_question_length.py (ci-validate), run on fixture git repositories: a
// base commit holding content and a baseline, then an edit in the working tree, then the gate.
//   · the count of playable questions over 70 must EQUAL the baseline: a rise fails and names each new long card against
//     the base; a fall fails too until it is locked in with --accept --reason (a fall left unrecorded is room a later
//     long card spends silently);
//   · --accept refuses a short reason and a count that has not moved, and records the move with its reason;
//   · only the three playable categories count (Principles and Systems cards are not dealt), once per copy, by code
//     points: exactly 70 is not over, an em dash is one character;
//   · ABSENCE IS NEVER A PASS: fewer cards than the floor, no baseline, an unreadable content file, or a base that is not a
//     commit, each FAILS;
//   · the repository's own tree passes, and the gate's categories are the batch tool's.
// MUTANTS (the gate's header; each red here): `>` made `>=` → "exactly 70 characters is not over"; the fall branch removed
// → "a fall fails until it is accepted"; the floor removed → "fewer cards than the floor"; the categories widened to all of
// content/ → "Principles and Systems cards are not counted"; length in UTF-8 bytes → "exactly 70 characters is not over" (its
// em dash card); the naming removed → "a rise fails and names the new card"; a long card copied in its own file compared
// by set instead of by count → the same test (its copied card); a reason not required → "--accept refuses a short
// reason"; an unknown base skipped → "a base that is not a commit".
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GATE = resolve(ROOT, "scripts/check_question_length.py");
const BASELINE = "tests/artifacts/question_length_baseline.json";
const ENV = { ...process.env, GIT_AUTHOR_NAME: "fixture", GIT_AUTHOR_EMAIL: "", GIT_COMMITTER_NAME: "fixture", GIT_COMMITTER_EMAIL: "" };
const q = (len, head = "Mount: what") => { const s = `${head} ${"x".repeat(200)}`.slice(0, len - 1) + "?"; assert.equal([...s].length, len); return s; };
const card = (question) => ({ question, answer: "An answer, said at length." });
const SHORT = q(40), LONG = q(85), LONG2 = q(90, "Armbar: why");
const A = "content/Positions/Alpha.json", T = "content/Transitions/Tau.json";
const base = () => ({
  [A]: { name: "Alpha", top: { flashcards: [card(SHORT), card(LONG)] }, flashcards_position: [card(q(50))] },
  [T]: { name: "Tau", attacker: { flashcards: [card(LONG2), card(q(60))] } },
});
const line = (over, floor = 3) => ({ _meta: {}, over_target: over, min_cards: floor, moves: [] });

/** a repository whose base commit holds `files` and the baseline `bl` (null: none); `edit(files)` returns the working
 * tree's files ({path: record | null to delete | a string written raw}) */
function run({ files = base(), bl = line(2), edit = null, args = ["--baseline-ref", "HEAD"], after = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "q-length-"));
  try {
    const git = (...a) => { const r = spawnSync("git", a, { cwd: dir, env: ENV, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r; };
    git("init", "-q");
    for (const d of ["content/Positions", "content/Transitions", "content/Submissions", "content/Principles", "content/Systems", "tests/artifacts"])
      mkdirSync(join(dir, d), { recursive: true });
    const write = (fs) => {
      for (const [p, rec] of Object.entries(fs)) {
        if (rec === null) rmSync(join(dir, p), { force: true });
        else writeFileSync(join(dir, p), typeof rec === "string" ? rec : JSON.stringify(rec, null, 2));
      }
    };
    write(files);
    if (bl !== null) writeFileSync(join(dir, BASELINE), JSON.stringify(bl, null, 2));
    writeFileSync(join(dir, "README.md"), "fixture\n");
    git("add", "-A"); git("commit", "-q", "-m", "base");
    if (edit) write(edit(JSON.parse(JSON.stringify(files))));
    const r = spawnSync("python3", ["-B", GATE, "--root", dir, ...args], { cwd: ROOT, encoding: "utf8" });
    const out = { status: r.status, out: r.stdout + r.stderr };
    if (after) after(dir, out);
    return out;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const pass = (r, what) => assert.equal(r.status, 0, `${what}: should pass\n${r.out}`);
const fail = (r, re, what) => { assert.equal(r.status, 1, `${what}: should fail\n${r.out}`); assert.match(r.out, re, what); };

test("the count as the baseline holds passes, with a positive count of what was read", () => {
  const r = run();
  pass(r, "unchanged");
  assert.match(r.out, /5 playable cards in 3 flashcards arrays of 2 files \(Positions, Submissions, Transitions\); 2 over 70 characters \(2 texts\); baseline 2/);
});

test("a rise fails and names the new card against the base; an old long card is not named", () => {
  const NEW = q(77, "Kimura from Mount: what");
  const r = run({ edit: (f) => { f[T].attacker.flashcards.push(card(NEW)); return f; } });
  fail(r, /1 more playable question\(s\) over 70 characters than the baseline allows/, "rise");
  assert.match(r.out, /1 card\(s\) over 70 that HEAD did not hold over 70 in the same file:/);
  assert.ok(r.out.includes(`content/Transitions/Tau.json: (77) ${NEW}`), r.out);
  assert.ok(!r.out.includes(`: (90) ${LONG2}`) && !r.out.includes(`: (85) ${LONG}`), `old long cards named as new\n${r.out}`);
  // a long text copied once more inside its own file is one new card, and a new file's long cards are all new
  const r2 = run({ edit: (f) => { f[A].top.flashcards.push(card(LONG)); f["content/Submissions/Sigma.json"] = { name: "Sigma", flashcards_family: [card(LONG2)] }; return f; } });
  fail(r2, /2 more playable question\(s\)/, "copied and new-file long cards");
  assert.ok(r2.out.includes(`content/Positions/Alpha.json: (85) ${LONG}`) && r2.out.includes(`content/Submissions/Sigma.json: (90) ${LONG2}`), r2.out);
  // without a base it still fails, and says how to name them
  fail(run({ edit: (f) => { f[T].attacker.flashcards.push(card(NEW)); return f; }, args: [] }), /run with --baseline-ref <the base commit> to name them/, "rise, no base");
});

test("a fall fails until it is accepted, and --accept records it with its reason", () => {
  const shorten = (f) => { f[A].top.flashcards[1].question = q(64); return f; };
  fail(run({ edit: shorten }), /1 fewer than the baseline: lock the gain in this same change with[\s\S]*--accept --reason/, "unrecorded fall");
  run({
    edit: shorten, args: ["--accept", "--reason", "fixture: one card reworded to 64"],
    after: (dir, r) => {
      pass(r, "accept the fall");
      assert.match(r.out, /ACCEPTED — the baseline moves 2 -> 1 \(fixture: one card reworded to 64\)/);
      const b = JSON.parse(readFileSync(join(dir, BASELINE), "utf8"));
      assert.equal(b.over_target, 1);
      assert.equal(b.moves.length, 1);
      assert.deepEqual([b.moves[0].from, b.moves[0].to, b.moves[0].reason], [2, 1, "fixture: one card reworded to 64"]);
      assert.match(b.moves[0].date, /^\d{4}-\d{2}-\d{2}$/);
      const again = spawnSync("python3", ["-B", GATE, "--root", dir], { cwd: ROOT, encoding: "utf8" });
      assert.equal(again.status, 0, `after the accept the gate passes\n${again.stdout}${again.stderr}`);
    },
  });
});

test("--accept refuses a short reason, and a count that has not moved", () => {
  const grow = (f) => { f[T].attacker.flashcards.push(card(q(80))); return f; };
  fail(run({ edit: grow, args: ["--accept"] }), /REFUSED — --accept needs --reason/, "no reason");
  fail(run({ edit: grow, args: ["--accept", "--reason", "because"] }), /REFUSED — --accept needs --reason/, "a 7-character reason");
  fail(run({ args: ["--accept", "--reason", "nothing moved at all"] }), /REFUSED — nothing to accept: the count is the baseline's, 2/, "unmoved");
  // a rise is accepted only the same way, and says so
  const r = run({ edit: grow, args: ["--accept", "--reason", "fixture: a card that cannot be shorter"] });
  pass(r, "accepted rise"); assert.match(r.out, /2 -> 3 \(a RISE: fixture/);
});

test("exactly 70 characters is not over, and an em dash is one character", () => {
  const seventy = q(70), dash = q(70, "Mount — what");
  assert.ok(Buffer.byteLength(dash) > 70);
  pass(run({ edit: (f) => { f[A].top.flashcards.push(card(seventy), card(dash)); return f; } }), "two 70-character cards");
  fail(run({ edit: (f) => { f[A].top.flashcards.push(card(q(71))); return f; } }), /1 more playable question/, "71 is over");
});

test("Principles and Systems cards are not counted; every copy of a playable text is", () => {
  const r = run({ edit: (f) => {
    f["content/Principles/Pi.json"] = { name: "Pi", flashcards: [card(q(95))] };
    f["content/Systems/Sys.json"] = { name: "Sys", flashcards: [card(q(95))] };
    return f;
  } });
  pass(r, "non-playable long cards");
  assert.match(r.out, /5 playable cards in 3 flashcards arrays of 2 files/);
  fail(run({ edit: (f) => { f[T].attacker.flashcards.push(card(LONG)); return f; } }), /1 more playable question/, "a second copy of a long text");
});

test("fewer cards than the floor fails; so does no content at all", () => {
  fail(run({ bl: line(2, 6) }), /5 cards read, under the floor of 6/, "under the floor");
  fail(run({ files: {}, bl: line(0, 1) }), /0 cards read, under the floor of 1/, "no content");
});

test("no baseline, a malformed one, an unreadable content file, and a base that is not a commit each fail", () => {
  fail(run({ bl: null }), /the baseline tests\/artifacts\/question_length_baseline.json is missing or malformed/, "no baseline");
  fail(run({ bl: { over_target: "2", min_cards: 3, moves: [] } }), /missing or malformed/, "a string count");
  fail(run({ edit: (f) => { f[A] = "{ not json"; return f; } }), /content\/Positions\/Alpha.json: unreadable[\s\S]*FAILED — a content file could not be read/, "unreadable");
  fail(run({ args: ["--baseline-ref", "no-such-ref"] }), /the base 'no-such-ref' is not a commit here \(fetch it\): never skipped/, "unknown base");
});

test("the repository's own tree passes, and the gate's categories are the batch tool's", () => {
  const r = spawnSync("python3", ["-B", GATE], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const n = Number((r.stdout.match(/question length: ([\d,]+) playable cards/) || [])[1]?.replace(/,/g, ""));
  assert.ok(n > 10000, `premise: the playable cards read (${n})`);
  const cats = spawnSync("python3", ["-B", "-c",
    "import sys; sys.path.insert(0, 'scripts'); import check_question_length as g, rewrite_questions as w; print(g.CATEGORIES == w.CATEGORIES, g.TARGET)"],
  { cwd: ROOT, encoding: "utf8" });
  assert.equal(cats.stdout.trim(), "True 70", cats.stdout + cats.stderr);
});
