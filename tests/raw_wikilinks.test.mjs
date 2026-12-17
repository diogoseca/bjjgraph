// ── THE RAW WIKILINK GATE (LINK1, v1.404.4) ─────────────────────────────────────────────────────
//
// scripts/check_raw_wikilinks.py ends `npm run build` and runs in BOTH deploys, against the built site and the payload
// it serves. Until v1.404.4, 56 built pages printed `[[Submissions/Kimura|Kimura]]` as text in their "Often confused
// with" line (a wikilink inside raw HTML, which Quartz never resolves), and 9 dossier chunks carried 16 wikilinks. This
// file drives the real CLI over synthetic sites, one per shape: each place a reader can meet the brackets must fail on
// its own, the honest shapes beside it (a nested JSON array in a data script or in the payload) must pass, and a scan
// that saw nothing must fail rather than pass.
//
// MUTANTS THAT MUST TURN THIS FILE RED (each run on v1.404.4, see docs/Changelog-Archive.md):
//   - drop the floor loop in main()                                   … kills "a site with no pages"
//   - handle_data ignores SILENT (script text counts as shown text)  … kills "a nested array in a data script"
//   - _ldjson returns at once                                         … kills "JSON-LD"
//   - scan_payload never compares (no `if MARK in text`)              … kills "a payload string"
//   - a payload parse error is skipped silently                       … kills "a payload file that does not parse"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { spawnSync } from "node:child_process"

const GATE = resolve("scripts/check_raw_wikilinks.py")
const FLOORS = ["--min-pages", "1", "--min-articles", "1", "--min-payload-files", "1", "--min-payload-strings", "1"]

const page = (article, head = "", tail = "") =>
  `<!DOCTYPE html><html><head><title>Americana</title>${head}</head><body>` +
  `<article><p class="often-confused-with"><em>Often confused with</em> ${article}</p></article>${tail}</body></html>`
const CLEAN = page('<strong><a href="../Submissions/Kimura" class="internal">Kimura</a></strong> — rotates backward')
const DOSSIER = { "Open Guard to Demi Guard": { context: "Begin in Open Guard bottom.", outcomes: [[1, 2]] } }

function run(files, extra = FLOORS) {
  const dir = mkdtempSync(join(tmpdir(), "raw-wikilinks-"))
  try {
    for (const [rel, body] of Object.entries(files)) {
      const at = join(dir, rel)
      mkdirSync(dirname(at), { recursive: true })
      writeFileSync(at, typeof body === "string" ? body : JSON.stringify(body))
    }
    const r = spawnSync("python3", [GATE, "--site", dir, ...extra], { encoding: "utf8" })
    return { code: r.status, out: r.stdout + r.stderr }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const site = (html, dossier = DOSSIER) => ({ "Submissions/Americana.html": html, "static/neural/content/16ea8d17.json": dossier })

test("a clean page and payload pass, and say what they scanned", () => {
  const r = run(site(CLEAN))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /scanned 1 pages \(1 with an article, 0 JSON-LD blocks\)/)
  assert.match(r.out, /1 payload JSON files \(1 string fields\)/)
  assert.match(r.out, /PASS/)
})

test("the Americana shape: a wikilink printed in the article fails and names the page", () => {
  const r = run(site(page("<strong>[[Submissions/Kimura|Kimura]]</strong> — rotates backward")))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /FAIL: 1 `\[\[` reach a reader, in 1 text fields of 1 page files \(in: article\)/)
  assert.match(r.out, /Submissions\/Americana\.html \[article\] \[\[Submissions\/Kimura\|Kimura\]\]/)
})

test("a nested array in a data script is data, not text, and passes", () => {
  const data = '<script id="page-graph-data" type="application/json">{"e":[[1,2]],"n":[["a"]]}</script><script>var a=[[0]]</script>'
  const r = run(site(page("<strong>Kimura</strong>", "", data)))
  assert.equal(r.code, 0, r.out)
})

test("JSON-LD, a meta description and an alt text are read too", () => {
  const ld = '<script type="application/ld+json">{"@type":"DefinedTerm","description":"Not the [[Submissions/Kimura|Kimura]]"}</script>'
  const meta = '<meta name="description" content="Versus [[Kimura]]">'
  const r = run(site(page('<img alt="[[x]]" src="a.png"> Kimura', ld + meta)))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /3 `\[\[` reach a reader, in 3 text fields of 1 page files/)
  for (const where of ["json-ld description", "meta description", "article @alt"]) assert.ok(r.out.includes(where), where + "\n" + r.out)
})

test("a payload string with a wikilink fails and names its file and field; a nested array does not", () => {
  const dossier = { "Open Guard to Demi Guard": { context: "Begin in [[Positions/Open Guard]] bottom.", outcomes: [[1, 2]] } }
  const r = run(site(CLEAN, dossier))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /1 `\[\[` reach a reader, in 1 text fields of 1 payload files/)
  assert.match(r.out, /content\/16ea8d17\.json \[Open Guard to Demi Guard\.context\]/)
})

test("a payload file that does not parse fails: it was never read", () => {
  const r = run({ ...site(CLEAN), "static/neural/content/broken.json": '{"a": [[' })
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /payload file content\/broken\.json does not parse/)
})

test("a site with no pages fails on its floors instead of passing", () => {
  const r = run({ "static/neural/content/16ea8d17.json": DOSSIER })
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /FAIL: 0 pages scanned, under the floor of 1/)
  assert.match(r.out, /FAIL: 0 articles scanned, under the floor of 1/)
})

test("the default floors refuse a small tree, and a missing payload directory fails", () => {
  const small = run(site(CLEAN), [])
  assert.equal(small.code, 1, small.out)
  assert.match(small.out, /1 pages scanned, under the floor of 1000/)
  const nopayload = run({ "Submissions/Americana.html": CLEAN })
  assert.equal(nopayload.code, 1, nopayload.out)
  assert.match(nopayload.out, /the payload directory .* does not exist: nothing was scanned/)
})
