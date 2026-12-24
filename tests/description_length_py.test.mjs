// `test:units` collects only tests/*.test.mjs, so this wrapper is what makes tests/description_length_test.py a gate.
import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const run = (...args) => {
  const result = spawnSync("python3", ["-B", "tests/description_length_test.py", "-v", ...args], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  })
  return { status: result.status, output: result.stdout + result.stderr }
}
const NAMED = "DescriptionsFitASearchResult.test_one_character_too_many_blocks_on_every_side_of_every_category"

test("no description is longer than a search result shows", () => {
  const { status, output } = run()
  assert.equal(status, 0, output)
  assert.match(output, /Ran 4 tests/)
  assert.doesNotMatch(output, /skipped=\d+/)
  assert.match(output, /description length: \d{4,} live descriptions read, 0 over 160/)
})

// The schemas alone would still stop a long page line with their own message; the named case counts only this check's.
test("without the check, a line one character too long passes and the named case is red", () => {
  const { status, output } = run("--mutate-no-check", NAMED)
  assert.equal(status, 1, output)
  assert.match(output, /FAIL: test_one_character_too_many/)
  assert.match(output, /FAILED \(failures=13\)/)
})

test("with the check on the page alone, as the schemas had it, the roles are red", () => {
  const { status, output } = run("--mutate-page-only", NAMED)
  assert.equal(status, 1, output)
  assert.match(output, /side='attacker'/)
  assert.match(output, /side='bottom'/)
  assert.match(output, /FAILED \(failures=6\)/)
})
