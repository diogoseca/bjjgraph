// A HUNG CHECKOUT GETS ONE SECOND TRY (v1.435.5): the wiring, in every job of the four workflows a pull request, a push to dev
// and a promotion wait for. The reason, the measured times and what a slow fetch does stand at e2e-full.yml's first checkout.
//
// Held here, for each checkout of those files: the first try has a limit and lets the job go on; the second runs only when the
// first did not succeed, right after it, with the same pinned action and the same inputs; it has a limit too, and nothing excuses
// it, so a second hang is red. And the limits leave the job time to finish inside its own. Each mutant below is one of those taken
// away, on the real files.
//
// NOT HELD HERE: that a step which ran out of time counts as failed. That is the runner's (StepsRunner.cs sets the result to
// Failed, then applies continue-on-error).
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const FILES = ["e2e-full.yml", "ci-validate.yml", "deploy-dev.yaml", "deploy.yaml"]
// The slowest of 341 healthy checkouts took 57 s (29 Dec 2026). A limit near that would end healthy ones.
const AT_LEAST = 3, AT_MOST = 6
const dir = fileURLToPath(new URL("../.github/workflows/", import.meta.url))
const load = () => {
  const r = spawnSync("python3", ["-B", "-c", "import json,sys,yaml\nprint(json.dumps({n: yaml.safe_load(open(sys.argv[1]+n)) for n in sys.argv[2:]}, default=str))", dir, ...FILES], { encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(r.stdout)
}
const isCheckout = (s) => String(s?.uses ?? "").startsWith("actions/checkout@")

function check(wf) {
  const problems = []
  let pairs = 0
  for (const [file, doc] of Object.entries(wf)) for (const [name, job] of Object.entries(doc.jobs)) {
    const steps = job.steps ?? [], at = steps.flatMap((s, i) => (isCheckout(s) ? [i] : [])), say = (m) => problems.push(`${file} ${name}: ${m}`)
    if (!at.length) continue
    if (at.length !== 2 || at[1] !== at[0] + 1) { say("one checkout and its second try, right after it"); continue }
    const [a, b] = at.map((i) => steps[i]), limit = (s) => s["timeout-minutes"]
    if (![a, b].every((s) => limit(s) >= AT_LEAST && limit(s) <= AT_MOST)) say(`each try has a limit of ${AT_LEAST} to ${AT_MOST} minutes`)
    if (a["continue-on-error"] !== true || "if" in a) say("the first try always runs, and its failure lets the job go on")
    if (!a.id || b.if !== `steps.${a.id}.outcome != 'success'`) say("the second try runs when the first did not succeed, and only then")
    if ("continue-on-error" in b) say("a second hang must stay red")
    if (b.uses !== a.uses) say("both tries use the same pinned action")
    try { assert.deepEqual(b.with, a.with) } catch { say("both tries have the same inputs") }
    if (job["timeout-minutes"] && job["timeout-minutes"] < 2 * AT_MOST) say("two tries do not fit into the job's own limit")
    pairs++
  }
  return { problems, pairs }
}

test("every checkout a merge, a deploy or a promotion waits for has a limit and one second try", () => {
  const { problems, pairs } = check(load())
  assert.deepEqual(problems, [])
  assert.equal(pairs, 9, "positive coverage: three in e2e-full, one in ci-validate, one in deploy-dev, four in deploy")
})

test("its mutants on the real files are red, in each file", () => {
  const MUTANTS = [
    ["no limit on the first try", (a) => { delete a["timeout-minutes"] }, /limit/],
    ["no limit on the second", (a, b) => { delete b["timeout-minutes"] }, /limit/],
    ["a limit healthy fetches run into", (a) => { a["timeout-minutes"] = 1 }, /limit/],
    ["the first try's failure ends the job", (a) => { delete a["continue-on-error"] }, /lets the job go on/],
    ["the second try always runs", (a, b) => { delete b.if }, /only then/],
    ["the second try never runs", (a, b) => { b.if = "steps.chekout.outcome == 'failure'" }, /only then/],
    ["a second hang is excused", (a, b) => { b["continue-on-error"] = true }, /stay red/],
    ["the second try on another version", (a, b) => { b.uses = "actions/checkout@v4" }, /same pinned action/],
    ["the second try with other inputs", (a, b) => { b.with = { ...b.with, "fetch-depth": 1 } }, /same inputs/],
    ["no second try", (a, b, job) => { job.steps.splice(job.steps.indexOf(b), 1) }, /its second try/],
    ["a job too short for two tries", (a, b, job) => { job["timeout-minutes"] = 10 }, /do not fit/],
  ]
  const real = load()
  let red = 0
  for (const file of FILES) for (const [name, edit, why] of MUTANTS) {
    const one = structuredClone({ [file]: real[file] }), job = Object.values(one[file].jobs).find((j) => (j.steps ?? []).some(isCheckout))
    const [a, b] = job.steps.filter(isCheckout)
    edit(a, b, job)
    assert.match(check(one).problems.join("\n"), why, `${file}: ${name}`)
    red++
  }
  assert.equal(red, FILES.length * MUTANTS.length)
})
