// scripts/indexnow_submit.py, the production deploy's change ping (v1.393.2, INDEXNOW1).
//
// Each test copies the script, scripts/_indexnow.py and scripts/_slug.py into a temp ROOT with its own git history
// (base: 6 pages; head: one modified, one added, one deleted, the noindex page modified) and runs the real CLI against
// a fake site, a fake IndexNow endpoint and a fake runs API on one local server. Nothing reaches the network.
//
// Claims and what pins them:
//   - it submits EXACTLY the deployed diff's listed pages, sorted, naming the ROOT key file as keyLocation, with the
//     site's host (the diff, not a lastmod window: the reason this replaced the action);
//   - a refused submission (403, 422) FAILS, and 200 and 202 pass;
//   - the key URL must answer 200 WITH the key, or nothing is posted (the 7 Dec failure was a 404 page there);
//   - the key is never printed, even when an endpoint echoes it back;
//   - --check-key-only (the preview) reads only the key URL: no sitemap, no runs API, no POST;
//   - JOIN fails on a content page that is neither in the sitemap nor noindex, and posts nothing;
//   - --base auto skips this run's own id, needs an earlier success, and refuses a non-ancestor;
//   - nothing changed: a pass that says so, and no POST; --dry-run posts nothing;
//   - batches never exceed --batch (the protocol's 10,000 by default, and a larger value is refused);
//   - KEY: exactly one key file; a sitemap <loc> off the site's origin fails.
//
// Mutants, each applied alone to the copied script and run against this file (all red, 8 Dec 2026):
//   N1 `status not in (200, 202)` -> `status >= 500` (a refusal passes):            "a refused submission fails"
//   N2 check_key compares status only, not the body:                                "the key URL must answer the key"
//   N3 keyLocation built from /static/ (the old location):                         "submits exactly the deployed diff"
//   N4 the 403 body printed without the key redacted:                              "never prints the key"
//   N5 changed() submits every sitemap URL (no diff):                              "submits exactly the deployed diff"
//   N6 join() drops the noindex test (stray = unmapped):                           "submits exactly the deployed diff"
//   N7 join() never fails (stray = []):                                            "JOIN fails on an unlisted page"
//   N8 auto_base keeps the current run (no GITHUB_RUN_ID filter):                  "base auto skips this run"
//   N9 check_base without the ancestor test:                                       "base auto refuses a non-ancestor"
//   N10 submit() posts the whole list in one request (batch ignored):              "batches stay inside --batch"
//   N11 --check-key-only's `return 0` dropped (falls through to BASE):           "check-key-only reads only the key"
//   N12 the dry run posts:                                                        "nothing changed, and the dry run, post nothing"
//   N13 scripts/_indexnow.py without the body == name test:                       "KEY: exactly one key file"
// And in the emitter, killed elsewhere: N14 regenerate_agent_discovery.py's root copy deleted turns
// tests/agent_discovery_test.py (test_published_article_export_and_root_discovery) and the postprocessor contract red.
// Not covered here: the live GitHub runs API's real filter semantics (`status=success`, `branch=main`), checked by hand
// against the repository on 8 Dec (the newest success was the 7 Dec production run, c92a80bc6).
import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import http from "node:http"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFile, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const KEY = "fixturekey0123456789abcdef012345"

let tmp, server, site, base, head, side
const state = {}
const log = []

function reset(over = {}) {
  Object.assign(state, { keyStatus: 200, keyBody: KEY + "\n", submitStatus: 200, submitBody: "", skipLoc: null, offOrigin: false, runs: null }, over)
  log.length = 0
}

function git(...args) {
  const r = spawnSync("git", args, { cwd: tmp, encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim()
}

function write(rel, text) {
  fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
  fs.writeFileSync(path.join(tmp, rel), text)
}

const LISTED = ["", "Positions/Mount", "Positions/Side-Control", "Transitions/100-percent-Sweep", "Positions/Knee-Cut"]

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "indexnow-"))
  for (const f of ["indexnow_submit.py", "_indexnow.py", "_slug.py"]) write("scripts/" + f, fs.readFileSync(path.join(ROOT, "scripts", f)))
  write(`source/quartz/static/${KEY}.txt`, KEY + "\n")
  write("source/quartz/static/robots.txt", "User-agent: *\n")
  git("init", "-q", "-b", "main")
  git("config", "user.name", "fixture")
  git("config", "user.email", "fixture@example.invalid")
  write("content/index.md", "home\n")
  write("content/Positions/Mount.md", "mount v1\n")
  write("content/Positions/Side Control.md", "side\n")
  write("content/Transitions/100% Sweep.md", "sweep\n")
  write("content/Game Over.md", "---\nnoindex: true\n---\nend v1\n")
  write("content/Old Page.md", "old\n")
  git("add", "-A")
  git("commit", "-q", "-m", "base")
  base = git("rev-parse", "HEAD")
  git("checkout", "-q", "-b", "side")
  write("content/Side Note.md", "side branch\n")
  git("add", "-A")
  git("commit", "-q", "-m", "side")
  side = git("rev-parse", "HEAD")
  git("checkout", "-q", "main")
  write("content/Positions/Mount.md", "mount v2\n")
  write("content/Positions/Knee Cut.md", "knee\n")
  fs.rmSync(path.join(tmp, "content/Old Page.md"))
  write("content/Game Over.md", "---\nnoindex: true\n---\nend v2\n")
  git("add", "-A")
  git("commit", "-q", "-m", "head")
  head = git("rev-parse", "HEAD")

  server = http.createServer((req, res) => {
    let body = ""
    req.on("data", (c) => (body += c))
    req.on("end", () => {
      log.push({ method: req.method, url: req.url, body })
      const send = (status, text, type = "text/plain") => {
        res.writeHead(status, { "Content-Type": type })
        res.end(text)
      }
      if (req.url === `/${KEY}.txt`) return send(state.keyStatus, state.keyBody, state.keyStatus === 200 ? "text/plain" : "text/html")
      if (req.url === "/sitemap.xml") {
        const origin = state.offOrigin ? "https://elsewhere.invalid" : site
        const locs = LISTED.filter((p) => p !== state.skipLoc).map((p) => `<url><loc>${origin}/${p}</loc></url>`).join("")
        return send(200, `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs}</urlset>`, "application/xml")
      }
      if (req.url === "/indexnow" && req.method === "POST") return send(state.submitStatus, state.submitBody)
      if (req.url.startsWith("/api/repos/o/r/actions/workflows/deploy.yaml/runs")) {
        const runs = state.runs ?? [
          { id: 42, head_sha: head, updated_at: "now" },
          { id: 41, head_sha: base, updated_at: "last week" },
        ]
        return send(200, JSON.stringify({ workflow_runs: runs }), "application/json")
      }
      send(404, "<html>not found</html>", "text/html")
    })
  })
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  site = `http://127.0.0.1:${server.address().port}`
})

after(() => {
  server?.close()
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
})

function run(...args) {
  const env = { ...process.env, GITHUB_API_URL: `${site}/api`, GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "42", GH_TOKEN: "fixture-token" }
  const argv = [path.join(tmp, "scripts/indexnow_submit.py"), "--site", site, "--endpoint", `${site}/indexnow`, "--tries", "1", "--wait", "0", ...args]
  return new Promise((resolve) => {
    execFile("python3", ["-B", ...argv], { cwd: tmp, env }, (err, stdout, stderr) => {
      const out = stdout + stderr
      assert.ok(!out.includes(KEY), "the key must never be printed:\n" + out)
      resolve({ code: err ? err.code : 0, stdout, stderr, out })
    })
  })
}

const posts = () => log.filter((r) => r.method === "POST")

test("submits exactly the deployed diff's listed pages, naming the root key file", async () => {
  reset()
  const r = await run("--base", "auto")
  assert.equal(r.code, 0, r.out)
  assert.equal(posts().length, 1, r.out)
  const sent = JSON.parse(posts()[0].body)
  assert.deepEqual(sent, {
    host: new URL(site).host,
    key: KEY,
    keyLocation: `${site}/${KEY}.txt`,
    urlList: [`${site}/Positions/Knee-Cut`, `${site}/Positions/Mount`],
  })
  assert.match(r.stdout, /JOIN 5 of 6 content pages are in the sitemap; the other 1 are noindex/)
  assert.match(r.stdout, /DIFF \w{12}\.\.\w{12}: 2 changed pages to submit; 1 deleted and 1 noindex not submitted/)
  assert.match(r.stdout, /BASE the last successful deploy\.yaml run on main: run 41/)
  assert.match(r.stdout, /PASS 2 changed pages submitted/)
})

test("a refused submission fails the job, and never prints the key", async () => {
  for (const status of [403, 422]) {
    reset({ submitStatus: status, submitBody: `key ${KEY} not valid` })
    const r = await run("--base", base)
    assert.equal(r.code, 1, r.out)
    assert.match(r.stderr, new RegExp(`FAIL SUBMIT .* answered HTTP ${status} to 2 URLs: 'key <key> not valid'`))
  }
  reset({ submitStatus: 202 })
  const r = await run("--base", base)
  assert.equal(r.code, 0, r.out)
  assert.match(r.stdout, /HTTP 202 to 2 URLs \(received, key validation pending\)/)
})

test("the key URL must answer the key, or nothing is posted", async () => {
  for (const [keyStatus, keyBody, said] of [
    [404, "<html>not found</html>", /HTTP 404 \(text\/html\), the body is not the key/],
    [200, "something else\n", /HTTP 200 \(text\/plain\), the body is not the key/],
  ]) {
    reset({ keyStatus, keyBody })
    const r = await run("--base", base)
    assert.equal(r.code, 1, r.out)
    assert.match(r.stderr, /FAIL KEY_URL http:\/\/127\.0\.0\.1:\d+\/<key>\.txt: /)
    assert.match(r.stderr, said)
    assert.equal(posts().length, 0)
  }
})

test("check-key-only reads only the key: no sitemap, no runs API, no POST", async () => {
  reset()
  const ok = await run("--check-key-only")
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.stdout, /PASS the IndexNow key answers at the root/)
  assert.deepEqual(log.map((r) => r.url), [`/${KEY}.txt`])
  reset({ keyStatus: 404, keyBody: "<html>not found</html>" })
  const red = await run("--check-key-only")
  assert.equal(red.code, 1, red.out)
  assert.match(red.stderr, /FAIL KEY_URL/)
})

test("JOIN fails on a content page that is neither listed nor noindex, and posts nothing", async () => {
  reset({ skipLoc: "Positions/Side-Control" })
  const r = await run("--base", base)
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL JOIN 1 of 6 content pages are neither in the sitemap nor noindex .*content\/Positions\/Side Control\.md/)
  assert.equal(posts().length, 0)
})

test("a sitemap <loc> off the site's origin fails", async () => {
  reset({ offOrigin: true })
  const r = await run("--base", base)
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL SITEMAP a <loc> is not on http:\/\/127\.0\.0\.1:\d+/)
  assert.equal(posts().length, 0)
})

test("base auto skips this run, needs an earlier success, and refuses a non-ancestor", async () => {
  reset({ runs: [{ id: 42, head_sha: head }] })
  let r = await run("--base", "auto")
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL BASE no earlier successful deploy\.yaml run on main/)
  reset({ runs: [{ id: 42, head_sha: head }, { id: 40, head_sha: side }] })
  r = await run("--base", "auto")
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL BASE \w{12} is not an ancestor of \w{12}/)
  assert.equal(posts().length, 0)
})

test("nothing changed, and the dry run, post nothing", async () => {
  reset()
  let r = await run("--base", head)
  assert.equal(r.code, 0, r.out)
  assert.match(r.stdout, /DIFF \w{12}\.\.\w{12}: 0 changed pages to submit/)
  assert.match(r.stdout, /PASS nothing changed since the last good deploy/)
  reset()
  r = await run("--base", base, "--dry-run")
  assert.equal(r.code, 0, r.out)
  assert.match(r.stdout, /PASS dry run: 2 URLs would be submitted/)
  assert.equal(posts().length, 0)
})

test("batches stay inside --batch, and --batch cannot exceed the protocol's 10,000", async () => {
  reset()
  const r = await run("--base", base, "--batch", "1")
  assert.equal(r.code, 0, r.out)
  assert.deepEqual(posts().map((p) => JSON.parse(p.body).urlList.length), [1, 1])
  const big = await run("--base", base, "--batch", "10001")
  assert.equal(big.code, 2, big.out)
  assert.match(big.stderr, /--batch must be between 1 and 10000/)
})

test("KEY: exactly one key file", async () => {
  reset()
  const extra = path.join(tmp, "source/quartz/static/otherkey0123456789.txt")
  fs.writeFileSync(extra, "otherkey0123456789\n")
  try {
    const r = await run("--check-key-only")
    assert.equal(r.code, 1, r.out)
    assert.match(r.stderr, /FAIL KEY IndexNow: expected exactly one key file .* found 2/)
  } finally {
    fs.rmSync(extra)
  }
  const keyPath = path.join(tmp, `source/quartz/static/${KEY}.txt`)
  fs.writeFileSync(keyPath, "not the key\n")
  try {
    const r = await run("--check-key-only")
    assert.equal(r.code, 1, r.out)
    assert.match(r.stderr, /found 0/)
  } finally {
    fs.writeFileSync(keyPath, KEY + "\n")
  }
})
