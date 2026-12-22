// SCREENS1: the dev hub stays out of the app and unknown to normal users. scripts/check_dev_hub_private.py's claims, each
// turned red by its own mutant on a fixture tree, run in the complete unit replay without a built site.
import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

test("check_dev_hub_private.py fails naming the offender for every way the hub could leak", () => {
  const result = spawnSync("python3", ["-B", "tests/dev_hub_private_test.py", "-v"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  })
  const output = result.stdout + result.stderr
  assert.equal(result.status, 0, output)
  const cases = Number(output.match(/Ran (\d+) tests?/)?.[1] || 0)
  assert.ok(cases > 0, "the dev-hub cases did not run")
  assert.doesNotMatch(output, /skipped=\d+/, "a skipped dev-hub check cannot pass CI")
  const reds = output.match(/\[dev-hub\] RED .*/g) || []
  assert.ok(reds.length >= 24, `every mutant must print its kill (18 built-half, 6 source-half); saw ${reds.length}`)
  console.log(`dev hub: ${cases} Python cases; ${reds.length} mutant kills`)
})
