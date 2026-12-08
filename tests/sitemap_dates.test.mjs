// ── THE SITEMAP DATES GATE (SITEMAP1, v1.393.1) ────────────────────────────────────────────────
//
// scripts/check_sitemap_dates.py runs in BOTH deploys (and e2e-full's build) against the built
// sitemap.xml. This file drives the real CLI over synthetic sitemaps, one per failure shape, so
// each check is proven to fire on its own and to stay quiet on the honest shapes beside it.
//
//   collapse        every date in one second after HEAD: the production sitemap of 7 Dec 2026
//                   (4,547 values in 04:03:42.830-43.601, HEAD 04:02:41) — red on DISTINCT_DAYS and
//                   AFTER_HEAD
//   partial leak    honest dates plus 5% on the checkout clock: ONLY AFTER_HEAD sees it, which is
//                   why that check exists and a spread check alone is not enough
//   deploy-day bulk 4,525 of 4,547 pages changed on the build day by a commit before HEAD (a
//                   corpus-wide commit, then a deploy) — must PASS: round 1's build-day cap failed
//                   it, and nothing in a sitemap alone tells it from a collapse
//   no lastmod      a sitemap that prints no dates — red on DATED_SHARE
//   empty / future / invalid / git cannot date HEAD — red on URLS / FUTURE / INVALID / HEAD_TIME
//
// The real production sitemap is the red proof recorded in docs/Changelog-Archive.md (v1.393.1);
// it is not committed (638 KB), so the collapse shape below reproduces its numbers instead.
//
// MUTANTS THAT MUST TURN THIS FILE RED (each run on v1.393.1):
//   - `dt > head` → `dt > now` in AFTER_HEAD                          … kills "partial leak"
//   - a build-day share cap of 95% put back                           … kills "deploy-day bulk"
//   - MIN_DISTINCT_DAYS = 1                                            … kills "collapse" (the FAIL list)
//   - `if not mod: continue` → count an undated URL as dated           … kills "no lastmod"
//   - drop the URLS floor                                              … kills "empty"
//   - head_time() answers the clock when git fails                     … kills "git cannot date HEAD"
//   - drop the FUTURE check, or the INVALID check                      … kills "future / invalid"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { spawnSync } from "node:child_process"

const GATE = resolve("scripts/check_sitemap_dates.py")
const HEAD = "2026-12-07T04:02:41Z"
const NOW = "2026-12-07T04:14:00Z"
const N = 4547

function sitemap(dates) {
  const urls = dates
    .map(
      (d, i) =>
        `<url>\n    <loc>https://bjjgraph.org/P/${i}</loc>\n    ${d ? `<lastmod>${d}</lastmod>` : ""}\n  </url>`,
    )
    .join("")
  return `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`
}

function run(dates, extra = []) {
  const dir = mkdtempSync(join(tmpdir(), "sitemap-dates-"))
  try {
    const file = join(dir, "sitemap.xml")
    writeFileSync(file, sitemap(dates))
    const r = spawnSync(
      "python3",
      [GATE, "--sitemap", file, "--head-time", HEAD, "--now", NOW, ...extra],
      { encoding: "utf8" },
    )
    return { status: r.status, out: r.stdout + r.stderr }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Honest history: 31 days between 26 May and the day before the build, all before HEAD.
const honestDay = (i) => {
  const d = new Date(Date.UTC(2026, 4, 26) + (i % 31) * 5 * 86400e3)
  return d.toISOString()
}
const honest = Array.from({ length: N }, (_, i) => honestDay(i))
const fails = (out) => out.split("\n").filter((l) => l.startsWith("FAIL ")).map((l) => l.split(" ")[1])

test("an honest sitemap passes and says what it counted", () => {
  const r = run(honest)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`Sitemap dates: ${N} URLs, ${N} dated \\(0 undated\\)`))
  assert.match(r.out, /on 31 UTC days/)
  assert.match(r.out, /^PASS sitemap dates/m)
})

test("collapse: the 7 Dec production shape is red on days and after-HEAD", () => {
  const collapse = Array.from({ length: N }, (_, i) =>
    new Date(Date.parse("2026-12-07T04:03:42.830Z") + Math.round((i * 771) / N)).toISOString(),
  )
  const r = run(collapse)
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), ["DISTINCT_DAYS", "AFTER_HEAD"], r.out)
  assert.match(r.out, /DISTINCT_DAYS 1 < 5/)
  assert.match(r.out, /AFTER_HEAD 4547 dates later than HEAD's commit/)
})

test("partial leak: 5% on the checkout clock is red on AFTER_HEAD alone", () => {
  const leak = honest.map((d, i) => (i % 20 === 0 ? "2026-12-07T04:03:43.000Z" : d))
  const r = run(leak)
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), ["AFTER_HEAD"], r.out)
})

test("deploy-day bulk: a commit before HEAD that dates 4,525 of 4,547 pages on the build day passes", () => {
  const bulk = honest.map((d, i) => (i < 4525 ? "2026-12-07T02:10:00Z" : d))
  const r = run(bulk)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, /largest days \[\('2026-12-07', 4525\)/)
  assert.match(r.out, /on (\d+) UTC days/)
  assert.ok(Number(r.out.match(/on (\d+) UTC days/)[1]) >= 5, r.out)
})

test("no lastmod: a sitemap that prints no dates is red on DATED_SHARE", () => {
  const r = run(Array.from({ length: N }, () => undefined))
  assert.equal(r.status, 1, r.out)
  assert.ok(fails(r.out).includes("DATED_SHARE"), r.out)
  assert.match(r.out, new RegExp(`${N} URLs, 0 dated \\(${N} undated\\)`))
})

test("an empty sitemap is not clean", () => {
  const r = run([])
  assert.equal(r.status, 1, r.out)
  assert.ok(fails(r.out).includes("URLS"), r.out)
})

test("a future date is red, and so is an unreadable one", () => {
  const future = honest.map((d, i) => (i === 7 ? "2026-12-07T05:00:00Z" : d))
  const r = run(future)
  assert.equal(r.status, 1, r.out)
  assert.ok(fails(r.out).includes("FUTURE"), r.out)
  const invalid = honest.map((d, i) => (i === 7 ? "undefined" : d))
  const s = run(invalid)
  assert.equal(s.status, 1, s.out)
  assert.ok(fails(s.out).includes("INVALID"), s.out)
})

test("without --head-time the gate reads HEAD from git and fails if it cannot", () => {
  const dir = mkdtempSync(join(tmpdir(), "sitemap-dates-git-"))
  try {
    const file = join(dir, "sitemap.xml")
    writeFileSync(file, sitemap(honest))
    const r = spawnSync("python3", [GATE, "--sitemap", file], { encoding: "utf8" })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /after HEAD \(20\d\d-/)
    // git cannot answer: a named FAIL and exit 1, never a skip, never a traceback.
    const broken = spawnSync("python3", [GATE, "--sitemap", file], {
      encoding: "utf8",
      env: { ...process.env, GIT_DIR: join(dir, "no-such-repo") },
    })
    assert.equal(broken.status, 1, broken.stdout + broken.stderr)
    assert.match(broken.stdout, /^FAIL HEAD_TIME git could not date HEAD/m)
    assert.doesNotMatch(broken.stderr, /Traceback/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
