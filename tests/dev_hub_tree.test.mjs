// SCREENS1: the two dev-hub checks that need no build, run on the REAL tree in the complete unit replay (ci:validate runs
// test:units; no workflow lists either check by name). Each must also print a positive count of what it read, so a check
// that found nothing to look at cannot pass as one that looked and found nothing wrong.
//   - scripts/check_dev_hub_private.py --source (validate:dev-hub:source): the app's tracked build inputs name nothing of
//     the hub, every hub page carries noindex, the gallery fits its budget and every picture is named by a row.
//     Its BUILT half needs a built site and is run by hand (`npm run validate:dev-hub`).
//   - scripts/check_forward_catalog.mjs (validate:forward): every frame of the /dev catalog renders.
import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8" })
  return { status: r.status, out: (r.stdout || "") + (r.stderr || "") }
}
const count = (out, re) => Number(out.match(re)?.[1] || 0)

test("the dev hub's source half passes on this tree, and says what it read", () => {
  const { status, out } = run("python3", ["-B", "scripts/check_dev_hub_private.py", "--source"])
  assert.equal(status, 0, out)
  const inputs = count(out, /source: (\d+) app build inputs read/)
  const pages = count(out, /source: (\d+) hub pages read for noindex/)
  const pictures = count(out, /source: gallery (\d+) pictures/)
  assert.ok(inputs >= 10, `app build inputs read: ${inputs}\n${out}`)
  assert.ok(pages >= 1, `hub pages read: ${pages}\n${out}`)
  assert.ok(pictures >= 1, `gallery pictures read: ${pictures}\n${out}`)
  console.log(`dev hub (source): ${inputs} app inputs, ${pages} hub pages, ${pictures} gallery pictures`)
})

test("every frame of the /dev catalog renders (validate:forward)", () => {
  const { status, out } = run(process.execPath, ["scripts/check_forward_catalog.mjs"])
  assert.equal(status, 0, out)
  const m = out.match(/OK — (\d+) use cases, (\d+) journeys, (\d+) screens, (\d+) components/)
  assert.ok(m, `no OK line with its counts:\n${out}`)
  assert.ok(m.slice(1).every((n) => Number(n) > 0), `a catalog part rendered nothing: ${m[0]}`)
  console.log(`dev hub (catalog): ${m[0]}`)
})
