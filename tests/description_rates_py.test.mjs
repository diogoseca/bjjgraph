// `test:units` collects only tests/*.test.mjs, so this wrapper is what makes tests/description_rates_test.py a gate.
import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const run = (...args) => {
  const result = spawnSync("python3", ["-B", "tests/description_rates_test.py", "-v", ...args], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  })
  return { status: result.status, output: result.stdout + result.stderr }
}

test("no description carries a rate", () => {
  const { status, output } = run()
  assert.equal(status, 0, output)
  assert.match(output, /Ran 4 tests/)
  assert.doesNotMatch(output, /skipped=\d+/)
  assert.match(output, /description rates: \d{4,} live descriptions read, 0 with a rate/)
})

test("without the check, a planted rate passes and the named case is red", () => {
  const { status, output } = run("--mutate-no-check", "DescriptionsCarryNoRate.test_the_file_check_blocks_a_rate")
  assert.equal(status, 1, output)
  assert.match(output, /FAIL: test_the_file_check_blocks_a_rate/)
  assert.match(output, /FAILED \(failures=1\)/)
})
