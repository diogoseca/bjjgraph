// scripts/indexnow_submit.py, the production deploy's change ping (v1.393.2, INDEXNOW1).
//
// Each test copies the script, scripts/_indexnow.py and scripts/_slug.py into a temp ROOT with its own git history
// (base: 9 pages; head: one modified, one added, one deleted, a noindex page modified; a `bare` branch with no content)
// and runs the real CLI against a fake site, a fake IndexNow endpoint and a fake runs API on one local server. Nothing
// reaches the network. The fake runs API honours `branch`, `status` and `per_page` the way GitHub's does, and lists a
// newer FAILED run and a newer run on another branch above the real base, so the filters are load-bearing here.
//
// Claims and what pins them:
//   - it submits EXACTLY the deployed diff's listed pages, sorted, naming the ROOT key file as keyLocation, with the
//     site's host (the diff, not a lastmod window: the reason this replaced the action);
//   - a refused submission (403, 422) FAILS, and 200 and 202 pass;
//   - the key URL must answer 200 WITH the key, or nothing is posted (the 7 Dec failure was a 404 page there);
//   - the key is never printed, even when an endpoint echoes it back;
//   - --check-key-only (the preview) reads only the key URL: no sitemap, no runs API, no POST;
//   - JOIN: noindex is the site's own rule (frontmatter only, a trailing comment allowed; a body line is text);
//     one unjoinable page is a warning annotation and is not submitted; more than three fail; zero pages fail;
//   - --base auto skips this run's own id, a newer failed run and another branch's run, needs an earlier success,
//     and refuses a non-ancestor;
//   - no request follows a redirect: a 302 on the key URL and a 303 on the POST are failures;
//   - a network error, a 429 and a 5xx are retried with backoff; a 429 is red once the retries are spent, and a dead
//     network ends in one FAIL line, never a traceback;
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
//   N7 join() never fails (stray = []): retired with the test it hit; N23 is its successor under the warn rule
//   N8 auto_base keeps the current run (no GITHUB_RUN_ID filter):                  "base auto skips this run"
//   N9 check_base without the ancestor test:                                       "base auto refuses a non-ancestor"
//   N10 submit() posts the whole list in one request (batch ignored):              "batches stay inside --batch"
//   N11 --check-key-only's `return 0` dropped (falls through to BASE):           "check-key-only reads only the key"
//   N12 the dry run posts:                                                        "nothing changed, and the dry run, post nothing"
//   N13 scripts/_indexnow.py without the body == name test:                       "KEY: exactly one key file"
// Added in the review round (v1.393.2), each applied alone, all red, 8 Dec 2026 (the review's X2, X4, X7 and X12):
//   N15 `&status=success` dropped from the runs query (the review's M2):          "submits exactly the deployed diff"
//   N16 `branch=main&` dropped from the runs query:                               "submits exactly the deployed diff"
//   N17 the default opener (redirects followed):                                  "no request follows a redirect"
//   N18 a 429 counted as accepted:                                                "a 429 is red after the retries"
//   N19 retries disabled (one try each):                                          "transient failures are retried"
//   N20 fetch() catches no network error:                                         "a 429 is red after the retries"
//   N21 the zero-pages guard dropped:                                             "JOIN: … zero pages fail"
//   N22 MAX_UNJOINED = 0 (one odd page blocks the week again):                    "JOIN: one unjoinable page warns"
//   N23 JOIN never fails, whatever the count:                                     "JOIN: … more than three fail"
//   N24 noindex matched anywhere in the file (the first rule):                    "JOIN: one unjoinable page warns"
//   N25 `git ls-tree` without -z (a quoted name drops out of the count):          "submits exactly the deployed diff"
// The workflow wiring (no continue-on-error, --base auto, the preview only checks its key) is pinned by
// tests/indexnow_workflows.test.mjs, with its own mutants.
// And in the emitter, killed elsewhere: N14 regenerate_agent_discovery.py's root copy deleted turns
// tests/agent_discovery_test.py (test_published_article_export_and_root_discovery) and the postprocessor contract red.
// Not covered here: that GitHub's real API applies `status=success` and `branch=main` as this fake does (checked by
// hand on 8 Dec; all 26 deploy.yaml runs on main were green then, so the live answer could not show the filter).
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
  Object.assign(state, { keyStatus: 200, keyBody: KEY + "\n", keyRedirect: false, submitStatus: 200, submitBody: "", skip: [], offOrigin: false, runs: null, script: {} }, over)
  log.length = 0
}

// One GitHub-shaped run row.
const runRow = (id, sha, conclusion = "success", branch = "main") => ({ id, head_sha: sha, head_branch: branch, conclusion, updated_at: `run ${id}` })
const RUNS = "/api/repos/o/r/actions/workflows/deploy.yaml/runs"

function git(...args) {
  const r = spawnSync("git", args, { cwd: tmp, encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim()
}

function write(rel, text) {
  fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true })
  fs.writeFileSync(path.join(tmp, rel), text)
}

const LISTED = ["", "Positions/Mount", "Positions/Side-Control", "Transitions/100-percent-Sweep", "Positions/Knee-Cut", "Notes"]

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
  // The site's noindex rule: a trailing comment still counts; a body line is text, so Notes is an ordinary page.
  write("content/Tree.md", "---\ntitle: Tree\nnoindex: true # the end of the graph\n---\ntree\n")
  write("content/Notes.md", "---\ntitle: Notes\n---\nnoindex: true\n")
  // A name git C-quotes unless names are NUL-separated (`"` is quoted whatever core.quotePath says).
  write('content/Say "Osu".md', "---\nnoindex: true\n---\nosu\n")
  git("add", "-A")
  git("commit", "-q", "-m", "base")
  base = git("rev-parse", "HEAD")
  git("checkout", "-q", "-b", "bare")
  git("rm", "-r", "-q", "content")
  write("content/readme.txt", "no pages here\n")
  git("add", "-A")
  git("commit", "-q", "-m", "bare")
  git("checkout", "-q", "main")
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
      const send = (status, text, type = "text/plain", extra = {}) => {
        res.writeHead(status, { "Content-Type": type, ...extra })
        res.end(text)
      }
      const url = new URL(req.url, "http://fake")
      // A scripted answer for this path, consumed in order: a status, "drop" (the socket dies), or a redirect.
      const next = state.script[url.pathname]?.shift()
      if (next === "drop") return req.socket.destroy()
      if (typeof next === "number") return send(next, "busy")
      if (next?.redirect) return send(next.redirect, "", "text/plain", { Location: next.to })
      if (url.pathname === `/${KEY}.txt`) {
        if (state.keyRedirect) return send(302, "", "text/plain", { Location: `/static/${KEY}.txt` })
        return send(state.keyStatus, state.keyBody, state.keyStatus === 200 ? "text/plain" : "text/html")
      }
      if (url.pathname === `/static/${KEY}.txt` || url.pathname === "/indexnow-ok") return send(200, KEY)
      if (url.pathname === "/sitemap.xml") {
        const origin = state.offOrigin ? "https://elsewhere.invalid" : site
        const locs = LISTED.filter((p) => !state.skip.includes(p)).map((p) => `<url><loc>${origin}/${p}</loc></url>`).join("")
        return send(200, `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs}</urlset>`, "application/xml")
      }
      if (url.pathname === "/indexnow" && req.method === "POST") return send(state.submitStatus, state.submitBody)
      if (url.pathname === RUNS) {
        // Newest first, like GitHub. This run (42), a newer RED week (41) and a newer run on another branch (40) sit
        // above the real base (39); the filters below are what GitHub applies, so only `branch=main&status=success`
        // reaches run 39.
        let runs = state.runs ?? [runRow(42, head), runRow(41, head, "failure"), runRow(40, head, "success", "dev"), runRow(39, base)]
        const q = url.searchParams
        if (q.has("branch")) runs = runs.filter((r) => r.head_branch === q.get("branch"))
        if (q.has("status")) runs = runs.filter((r) => r.conclusion === q.get("status"))
        if (q.has("per_page")) runs = runs.slice(0, Number(q.get("per_page")))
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
  const argv = [path.join(tmp, "scripts/indexnow_submit.py"), "--site", site, "--endpoint", `${site}/indexnow`, "--tries", "1", "--wait", "0", "--retries", "3", "--retry-wait", "0", ...args]
  return new Promise((resolve) => {
    execFile("python3", ["-B", ...argv], { cwd: tmp, env }, (err, stdout, stderr) => {
      const out = stdout + stderr
      assert.ok(!out.includes(KEY), "the key must never be printed:\n" + out)
      assert.ok(!out.includes("Traceback"), "a failure is one FAIL line, never a traceback:\n" + out)
      resolve({ code: err ? err.code : 0, stdout, stderr, out })
    })
  })
}

const posts = () => log.filter((r) => r.method === "POST")
const hits = (pathname) => log.filter((r) => new URL(r.url, "http://fake").pathname === pathname).length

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
  assert.match(r.stdout, /JOIN 6 of 9 content pages are in the sitemap; 3 noindex, 0 unjoinable \(not submitted\)/)
  assert.match(r.stdout, /DIFF \w{12}\.\.\w{12}: 2 changed pages to submit; 1 deleted, 1 noindex and 0 unjoinable not submitted/)
  // Run 39, not the newer red run 41 nor the dev run 40: a red week is resubmitted (the review's M2).
  assert.match(r.stdout, /BASE the last successful deploy\.yaml run on main: run 39 at /)
  assert.doesNotMatch(r.stdout, /::warning/)
  assert.match(r.stdout, /PASS 2 changed pages submitted/)
})

test("a refused submission fails the job, and never prints the key", async () => {
  for (const status of [403, 422]) {
    reset({ submitStatus: status, submitBody: `key ${KEY} not valid` })
    const r = await run("--base", base)
    assert.equal(r.code, 1, r.out)
    // A refusal is an answer, not a transient: no retry (a 403 or 422 will not change in a minute).
    assert.match(r.stderr, new RegExp(`FAIL SUBMIT .* answered HTTP ${status} to 2 URLs \\(after 1 of 3 tries\\): 'key <key> not valid'`))
    assert.equal(posts().length, 1)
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

test("JOIN: one unjoinable page warns and is not submitted; more than three fail; zero pages fail", async () => {
  // Notes is unlisted and its `noindex: true` is a BODY line, so by the site's rule it is not noindex: one warning.
  reset({ skip: ["Notes"] })
  let r = await run("--base", base)
  assert.equal(r.code, 0, r.out)
  assert.match(r.stdout, /^::warning title=IndexNow JOIN::content\/Notes\.md is neither in the sitemap nor noindex; it is not submitted$/m)
  assert.match(r.stdout, /JOIN 5 of 9 content pages are in the sitemap; 3 noindex, 1 unjoinable \(not submitted\)/)
  assert.equal(posts().length, 1)
  // An unjoinable page that CHANGED is skipped, and the rest of the week still goes.
  reset({ skip: ["Positions/Knee-Cut"] })
  r = await run("--base", base)
  assert.equal(r.code, 0, r.out)
  assert.match(r.stdout, /::warning title=IndexNow JOIN::content\/Positions\/Knee Cut\.md is neither/)
  assert.match(r.stdout, /DIFF \w{12}\.\.\w{12}: 1 changed pages to submit; 1 deleted, 1 noindex and 1 unjoinable not submitted/)
  assert.deepEqual(JSON.parse(posts()[0].body).urlList, [`${site}/Positions/Mount`])
  reset({ skip: ["Notes", "Positions/Mount", "Positions/Side-Control", "Transitions/100-percent-Sweep"] })
  r = await run("--base", base)
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL JOIN 4 of 9 content pages are neither in the sitemap nor noindex, more than the 3 a run may skip .*content\/Notes\.md/)
  assert.equal(posts().length, 0)
  reset()
  r = await run("--base", "bare", "--head", "bare")
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL JOIN no content page at \w{12}: a join over nothing proves nothing/)
  assert.equal(posts().length, 0)
})

test("no request follows a redirect: a 302 on the key URL and a 303 on the POST fail", async () => {
  reset({ keyRedirect: true })
  let r = await run("--base", base)
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL KEY_URL http:\/\/127\.0\.0\.1:\d+\/<key>\.txt: HTTP 302 .*a redirect, not followed/)
  assert.equal(hits(`/static/${KEY}.txt`), 0, "the redirect to /static/ was followed")
  assert.equal(posts().length, 0)
  reset({ script: { "/indexnow": [{ redirect: 303, to: "/indexnow-ok" }] } })
  r = await run("--base", base)
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL SUBMIT .* answered HTTP 303 to 2 URLs \(after 1 of 3 tries\)/)
  assert.equal(hits("/indexnow-ok"), 0, "the POST's redirect was followed as a GET")
})

test("transient failures are retried with backoff, then pass", async () => {
  reset({ script: { [RUNS]: ["drop", 429], "/sitemap.xml": [503], "/indexnow": [503, "drop"] } })
  const r = await run("--base", "auto")
  assert.equal(r.code, 0, r.out)
  assert.equal(hits(RUNS), 3)
  assert.equal(hits("/sitemap.xml"), 2)
  assert.equal(posts().length, 3)
  assert.match(r.stdout, /BASE the runs API for deploy\.yaml: \w+.* \(try 1 of 3\); retrying in 0s/)
  assert.match(r.stdout, /BASE the runs API for deploy\.yaml: HTTP 429 \(try 2 of 3\); retrying in 0s/)
  assert.match(r.stdout, /SUBMIT http:\S+\/indexnow: HTTP 503 \(try 1 of 3\); retrying in 0s/)
  assert.match(r.stdout, /PASS 2 changed pages submitted/)
})

test("a 429 is red after the retries, and a dead network is one FAIL line", async () => {
  reset({ script: { "/indexnow": [429, 429, 429] } })
  let r = await run("--base", base)
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL SUBMIT .* answered HTTP 429 to 2 URLs \(after 3 of 3 tries\)/)
  assert.equal(posts().length, 3)
  reset({ script: { [RUNS]: ["drop", "drop", "drop"] } })
  r = await run("--base", "auto")
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /^FAIL BASE the runs API for deploy\.yaml: .+, on all 3 tries$/m)
  assert.equal(hits(RUNS), 3)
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
  reset({ runs: [runRow(42, head), runRow(41, base, "failure")] })
  let r = await run("--base", "auto")
  assert.equal(r.code, 1, r.out)
  assert.match(r.stderr, /FAIL BASE no earlier successful deploy\.yaml run on main/)
  reset({ runs: [runRow(42, head), runRow(40, side)] })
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
