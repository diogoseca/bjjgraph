// EKEY1 (v1.323.0): the content bot's `restore_escape_labels` puts back every existing escape card's label (the cases are
// tests/escape_restore.py's, on a recorded content file; the bot itself is never run here).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("the content bot puts back every existing escape card label the model changed (EKEY1)", () => {
  const result = spawnSync("python3", ["-B", "tests/escape_restore.py"], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /Ran 11 tests/, "premise: all eleven cases ran (seven, and four from the PR #483 read)");
});
