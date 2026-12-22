// Runs tests/enrich_clip_dates_test.py, the real Python code on hand-written fixtures (no network, no build). Its header names
// what it pins and the mutants each test kills.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
test("the clip-date pass reads only the date, stops at the first refusal, resumes, and adds one key", () => {
  const result = spawnSync("python3", ["-B", "tests/enrich_clip_dates_test.py"], { cwd: root, encoding: "utf8", timeout: 60000 });
  const output = result.stdout + result.stderr;
  assert.equal(result.status, 0, output);
  const ran = output.match(/^Ran (\d+) tests? in /m);
  assert.ok(ran, "the Python suite reports how many tests ran");
  assert.ok(Number(ran[1]) >= 23, `${ran[1]} tests ran, fewer than the 23 it holds: a suite that read nothing is not a pass`);
  assert.doesNotMatch(output, /skipped=/, "no silently skipped fixtures");
  console.log(ran[0]);
});
