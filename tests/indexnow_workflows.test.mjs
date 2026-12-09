// The IndexNow WIRING in the two deploy workflows (v1.393.2, INDEXNOW1 review M1). tests/indexnow_submit.test.mjs pins
// what the script does; this pins how the workflows call it, because one line there undoes the PR with every script
// test green: `continue-on-error: true` (deploy.yaml already uses it four times, for "the site is live, don't stop the
// rest") or `--dry-run` turns every refusal green again, which is the 7 Dec fault restored, and a preview that drops
// --check-key-only would ping production URLs from dev.
//
// It reads EVERY workflow under .github/workflows with PyYAML (as scripts/check_build_chains.py and
// tests/bot_workflows_test.py do; ci-validate installs it) and asserts:
//   - only deploy.yaml and deploy-dev.yaml call scripts/indexnow_submit.py, each exactly once;
//   - deploy.yaml: the call is the `indexnow` job's, which needs `deploy`; neither the job nor its step has an `if` or
//     `continue-on-error`; the line is exactly SUBMIT (so `--base auto`, no `--dry-run`); the job holds `actions: read`,
//     the step has GH_TOKEN, and the checkout has fetch-depth 0 (the diff reaches back to the last deploy);
//   - deploy-dev.yaml: the one call is exactly PREVIEW (`--check-key-only`, no `--base`), with no `if` on the step and
//     no `continue-on-error` on the step or its job.
// Mutants: the second test applies each to a parsed copy and requires check() to name it (16, all red, 8 Dec 2026).
// Two were also applied to the real files, each alone, and turned the first test red: `continue-on-error: true` on
// deploy.yaml's indexnow job, and `--check-key-only` deleted from deploy-dev.yaml's line.
// Not covered: what GitHub does with these keys at run time (actionlint checks the syntax; nothing here runs Actions).
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const PROD = ".github/workflows/deploy.yaml"
const DEV = ".github/workflows/deploy-dev.yaml"
const SUBMIT = "python3 scripts/indexnow_submit.py --site https://bjjgraph.org --base auto"
const PREVIEW = 'python3 scripts/indexnow_submit.py --check-key-only --site "$DEPLOYMENT_URL"'

function load() {
  const names = fs.readdirSync(path.join(ROOT, ".github/workflows"))
    .filter((n) => /\.ya?ml$/.test(n)).map((n) => `.github/workflows/${n}`)
  const py = "import json,sys,yaml\nprint(json.dumps({n: yaml.safe_load(open(n)) for n in sys.argv[1:]}, default=str))"
  const r = spawnSync("python3", ["-B", "-c", py, ...names], { cwd: ROOT, encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(r.stdout)
}

// Every step, in any job, whose run line names the script.
function calls(doc) {
  const out = []
  for (const [jobName, job] of Object.entries(doc?.jobs ?? {}))
    for (const step of job?.steps ?? [])
      if (typeof step?.run === "string" && step.run.includes("indexnow_submit")) out.push({ jobName, job, step })
  return out
}

const args = (run) => run.trim().split(/\s+/)

function check(wf) {
  const problems = []
  for (const [name, doc] of Object.entries(wf))
    if (name !== PROD && name !== DEV && calls(doc).length)
      problems.push(`${name} calls scripts/indexnow_submit.py; only deploy.yaml (submit) and deploy-dev.yaml (key check) may`)

  const prod = calls(wf[PROD])
  if (prod.length !== 1) problems.push(`deploy.yaml must call scripts/indexnow_submit.py exactly once; found ${prod.length}`)
  for (const { jobName, job, step } of prod) {
    if (jobName !== "indexnow") problems.push(`deploy.yaml: the submission moved out of the indexnow job (into ${jobName})`)
    if (!(job.needs ?? []).includes("deploy")) problems.push("deploy.yaml: the indexnow job must needs deploy (it pings the live site)")
    for (const [what, part] of [["job", job], ["step", step]]) {
      if ("if" in part) problems.push(`deploy.yaml: the indexnow ${what} has an if (${part.if}); a skipped ping is a silent one`)
      if ("continue-on-error" in part) problems.push(`deploy.yaml: the indexnow ${what} is continue-on-error; a refusal must turn the run red`)
    }
    const argv = args(step.run)
    if (argv.includes("--dry-run")) problems.push("deploy.yaml: the submit line carries --dry-run; production would post nothing")
    if (argv[argv.indexOf("--base") + 1] !== "auto" || !argv.includes("--base"))
      problems.push("deploy.yaml: the submit line must use --base auto (the last successful run, so a red week is resubmitted)")
    if (step.run.trim() !== SUBMIT) problems.push(`deploy.yaml: the submit line must read exactly '${SUBMIT}'; found '${step.run.trim()}'`)
    if (job.permissions?.actions !== "read") problems.push("deploy.yaml: the indexnow job needs permissions actions: read (--base auto reads the runs API)")
    if (!step.env?.GH_TOKEN) problems.push("deploy.yaml: the submit step needs GH_TOKEN (--base auto reads the runs API)")
    const checkout = (job.steps ?? []).find((s) => String(s?.uses ?? "").startsWith("actions/checkout@"))
    if (checkout?.with?.["fetch-depth"] !== 0) problems.push("deploy.yaml: the indexnow checkout needs fetch-depth: 0 (the diff reaches back to the last deploy)")
  }

  const dev = calls(wf[DEV])
  if (dev.length !== 1) problems.push(`deploy-dev.yaml must call scripts/indexnow_submit.py exactly once, the key check; found ${dev.length}`)
  for (const { job, step } of dev) {
    const argv = args(step.run)
    if (!argv.includes("--check-key-only")) problems.push("deploy-dev.yaml: the preview calls the script without --check-key-only; it must never submit")
    if (argv.includes("--base")) problems.push("deploy-dev.yaml: the preview passes --base; it must never reach BASE")
    if (step.run.trim() !== PREVIEW) problems.push(`deploy-dev.yaml: the key check must read exactly '${PREVIEW}'; found '${step.run.trim()}'`)
    if ("if" in step) problems.push(`deploy-dev.yaml: the key check has an if (${step.if})`)
    for (const [what, part] of [["job", job], ["step", step]])
      if ("continue-on-error" in part) problems.push(`deploy-dev.yaml: the key check's ${what} is continue-on-error; a missing root key must turn the preview red`)
  }
  return problems
}

test("the deploy workflows call the IndexNow script as the PR says, and nothing else calls it", () => {
  const wf = load()
  assert.ok(Object.keys(wf).length >= 10, `expected every workflow, read ${Object.keys(wf).length}`)
  assert.equal(calls(wf[PROD]).length, 1, "positive coverage: deploy.yaml's submit step")
  assert.equal(calls(wf[DEV]).length, 1, "positive coverage: deploy-dev.yaml's key check")
  assert.deepEqual(check(wf), [])
  console.log(`indexnow wiring: ${Object.keys(wf).length} workflows read; 1 submit call (deploy.yaml), 1 key check (deploy-dev.yaml)`)
})

test("each way of undoing the wiring is named", () => {
  const real = load()
  const prodStep = (wf) => calls(wf[PROD])[0]
  const devStep = (wf) => calls(wf[DEV])[0]
  const mutants = [
    ["an if on the indexnow job", (wf) => { wf[PROD].jobs.indexnow.if = "false" }, /indexnow job has an if/],
    ["an if on the submit step", (wf) => { prodStep(wf).step.if = "always()" }, /indexnow step has an if/],
    ["continue-on-error on the job", (wf) => { wf[PROD].jobs.indexnow["continue-on-error"] = true }, /indexnow job is continue-on-error/],
    ["continue-on-error on the step", (wf) => { prodStep(wf).step["continue-on-error"] = true }, /indexnow step is continue-on-error/],
    ["--dry-run on the submit line", (wf) => { prodStep(wf).step.run += " --dry-run" }, /carries --dry-run/],
    ["a fixed --base", (wf) => { prodStep(wf).step.run = prodStep(wf).step.run.replace("--base auto", "--base HEAD~1") }, /must use --base auto/],
    ["no actions: read", (wf) => { delete wf[PROD].jobs.indexnow.permissions.actions }, /actions: read/],
    ["no GH_TOKEN", (wf) => { delete prodStep(wf).step.env }, /needs GH_TOKEN/],
    ["a shallow checkout", (wf) => { delete wf[PROD].jobs.indexnow.steps[0].with["fetch-depth"] }, /fetch-depth: 0/],
    ["the ping before the deploy", (wf) => { wf[PROD].jobs.indexnow.needs = ["lighthouse-ci"] }, /must needs deploy/],
    ["the submit step deleted", (wf) => { wf[PROD].jobs.indexnow.steps.pop() }, /deploy\.yaml must call .* exactly once; found 0/],
    ["the preview submits", (wf) => { devStep(wf).step.run = devStep(wf).step.run.replace("--check-key-only", "--base auto") }, /without --check-key-only/],
    ["the preview's key check ignored", (wf) => { devStep(wf).step["continue-on-error"] = true }, /key check's step is continue-on-error/],
    ["the preview's key check deleted", (wf) => { const j = wf[DEV].jobs[devStep(wf).jobName]; j.steps = j.steps.filter((s) => s !== devStep(wf).step) }, /deploy-dev\.yaml must call .* found 0/],
    ["a second preview call that submits", (wf) => { const { job } = devStep(wf); job.steps.push({ run: SUBMIT }) }, /found 2/],
    ["another workflow calls the script", (wf) => { wf[".github/workflows/ci-validate.yml"].jobs.validate ??= { steps: [] }; wf[".github/workflows/ci-validate.yml"].jobs.validate.steps.push({ run: SUBMIT }) }, /ci-validate\.yml calls scripts\/indexnow_submit\.py/],
  ]
  for (const [name, mutate, named] of mutants) {
    const wf = structuredClone(real)
    mutate(wf)
    const problems = check(wf)
    assert.ok(problems.some((p) => named.test(p)), `mutant "${name}" was not named: ${JSON.stringify(problems)}`)
  }
  console.log(`indexnow wiring: ${mutants.length} mutants, each named`)
})
