// Runs tests/page_sources_test.py: scripts/check_page_sources.py on small trees and on the real content/ (no build).
// Its header names what each test pins and the mutants that turn it red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
test("page sources: a page whose source is gone fails, by name", () => {
  const result = spawnSync("python3", ["-B", "tests/page_sources_test.py"], { cwd: root, encoding: "utf8", timeout: 60000 });
  const output = result.stdout + result.stderr;
  assert.equal(result.status, 0, output);
  const ran = output.match(/^Ran (\d+) tests? in /m);
  assert.ok(ran, "the Python suite reports how many tests ran");
  assert.ok(Number(ran[1]) >= 13, `${ran[1]} tests ran, fewer than the 13 it holds: a suite that read nothing is not a pass`);
  assert.doesNotMatch(output, /skipped=/, "no silently skipped fixtures");
  console.log(ran[0]);
});
