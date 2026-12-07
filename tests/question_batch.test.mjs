// WORD1 Stage 2 (v1.316.0): rewrite_questions.py's batch steps (select most-met first, one rewrite per text, the refused
// shared texts, propose, judge, sheet, apply with every key kept, verify against git). The cases are tests/question_batch.py's,
// on fixture trees; no model is called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("the question batch steps keep every key and refuse what they cannot do safely (WORD1)", () => {
  const result = spawnSync("python3", ["-B", "tests/question_batch.py"], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Ran 12 tests/, "premise: all twelve cases ran");
});
