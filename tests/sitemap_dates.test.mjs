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
//
// THE TAG LISTINGS (TAGDATE, v1.410.2). The same gate reads the tag pages beside the sitemap
// (tags/*.html) and the Markdown tree the build read (--content). Every case above gets an HONEST
// tree written beside its sitemap: each listed date is its page's own <lastmod> day, newest first,
// equal times in SOURCE PATH order (what source/quartz.config.ts's defaultDateType "modified" and
// Quartz's own PageList print: build.ts sorts the paths, a tie keeps that order). So the sitemap
// cases keep their own verdicts, and the TAG_* checks are proven by the cases at the end:
//   reads created again   every listed date the build's day       … TAG_SITEMAP_MATCH, TAG_DISTINCT_DAYS
//   …on one commit's day  the same, where the truth is one day     … TAG_SITEMAP_MATCH alone
//   ties in title order   one commit's pages by title, not by path … TAG_ORDER alone
//   path, not slug        "P/a b.md" (slug P/a-b) sorts before "P/a-a.md": the slugs' order is red
//   unmapped              a listed page with no source file, or two … TAG_UNMAPPED alone, its line exact
//   reversed walk         the same tree with Path.rglob handing back its results REVERSED: the
//                         gate's output must be the same bytes. PR #565's first CI run was red here:
//                         the unsorted walk printed a slug's two files in the runner's directory order
//                         (tmpfs lists newest first; ext4 hashes names with a per-filesystem seed)
//   a day after HEAD      one listed date the day after the commit … TAG_SITEMAP_MATCH, TAG_AFTER_HEAD
//   forced equal          every listed date one honest day        … TAG_SITEMAP_MATCH, TAG_DISTINCT_DAYS
//   one commit            every listed page from one commit: ONE day, which is v1.410.2's honest
//                         listing (all 26 tag-listed pages last changed on 21 Sep 2026) — must PASS
//   no tag pages / not in the sitemap / undated / the build's zone
// The real "reads created" build is the LINK1 capture of v1.408.1: red on TAG_SITEMAP_MATCH (266 of
// 266) and TAG_ORDER (26 of 122 pairs), recorded in docs/Changelog-Archive.md (v1.410.2).
// "Forced equal" is invisible on v1.410.2's real build, whose honest listing is already one day.
//
// MUTANTS OF THE TAG CHECKS (each run on v1.410.2):
//   - drop the TAG_SITEMAP_MATCH comparison      … kills "reads created", "…on one commit's day",
//                                                  "a day after HEAD", "forced equal", "the build's zone"
//   - compare equal times without the path        … kills "ties in title order", "path, not slug"
//   - order ties by the slug, not the source path … kills "path, not slug"
//   - quartz_slug without its whitespace rule     … kills "path, not slug"
//   - drop the TAG_UNMAPPED check                 … kills "unmapped"
//   - local_day() → the UTC day                   … kills "the build's zone"
//   - drop the TAG_PAGES / TAG_ITEMS floors       … kills "no tag pages"
// MUTANTS OF THE REPORT'S ORDER (each run on v1.410.4):
//   - source_paths in the walk's order (v1.410.2's code) … kills "reversed walk" on any disk, and
//                                                  "unmapped" wherever the disk lists newest first
//   - print the failures in the order they were met    … kills "unmapped" (its line is exact)
//   - `day > head_day` → `day > now_day`          … kills "a day after HEAD"
//   - TAG_DISTINCT_DAYS against a fixed floor of 2 … kills "one commit" and 5 more (the brief's first form)
//
// THE INDEX AND ITS FILES (v1.412.0). The gate also reads sitemap-index.xml and the sitemap-*.xml files beside the
// sitemap (scripts/split_sitemap.py writes them; tests/split_sitemap.test.mjs holds which address goes where). Every case
// above gets an HONEST split of two files, so its verdict stays its own; the SPLIT_* cases at the end break one thing each.
// MUTANTS of the gate, each red on the case it names (21 Dec 2026): a file not named, a name nobody wrote, a name twice,
// an address in two files, in none, or not in sitemap.xml let through; dates not compared, compared only where both print
// one, or compared as times; 50,001 allowed, or 50,000 refused; an empty file, no file or no index let through; the verdict left out of the
// exit code (all eight).
import test from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { spawnSync } from "node:child_process"

const GATE = resolve("scripts/check_sitemap_dates.py")
const HEAD = "2026-12-07T04:02:41Z"
const NOW = "2026-12-07T04:14:00Z"
const N = 4547

// Page i's slug and its source file(s) under content/. A case may rename a few pages; `file` may
// give null (no source file) or several paths (an ambiguous slug).
const PLAIN = { slug: (i) => `P/${i}`, file: (i) => `P/${i}.md` }

function sitemap(dates, names = PLAIN) {
  const urls = dates
    .map(
      (d, i) =>
        `<url>\n    <loc>https://bjjgraph.org/${names.slug(i)}</loc>\n    ${d ? `<lastmod>${d}</lastmod>` : ""}\n  </url>`,
    )
    .join("")
  return `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`
}

// ── the tag tree beside each sitemap ──
// TAGS tag pages of PER items, page k listing P/(k*PER) .. P/(k*PER+PER-1), plus tags/index.html
// with each tag's block. A listed item prints its page's <lastmod> as the build prints a day
// (en-US, short month, two-digit day) in the zone the gate runs in (TZ, UTC unless a case sets it).
const TAGS = 72
const PER = 4
const day = (iso, timeZone = "UTC") => {
  const d = new Date(iso)
  return isNaN(d) ? "Invalid Date" : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit", timeZone })
}
const title = (i) => `Page ${String.fromCharCode(65 + ((i * 7) % 26))}${i}`
// One listed item: what PageList renders for a page (its date, its title, its link from tags/).
const li = (i, shown, names = PLAIN) =>
  `<li class="section-li"><div class="section"><div>${shown === undefined ? "" : `<p class="meta">${shown}</p>`}</div>` +
  `<div class="desc"><h3><a href="../../${names.slug(i)}" class="internal">${title(i)}</a></h3></div></div></li>`
// The build's order: newest first; a tie keeps the input order, which build.ts sorts by source
// path with JavaScript's default .sort() (UTF-16 code units, as `<` compares strings here).
const ordered = (dates, idx, names = PLAIN) =>
  [...idx].sort((a, b) => {
    const ta = Date.parse(dates[a] ?? "") || -Infinity
    const tb = Date.parse(dates[b] ?? "") || -Infinity
    if (ta !== tb) return tb - ta
    // as strings, so a page with no file (null) or several (an array) still sorts consistently
    return String(names.file(a)) < String(names.file(b)) ? -1 : 1
  })
// tags(dates) -> { "t0": [[i, shown], ...], ... }: the honest tree. A case edits it before writing.
function honestTags(dates, timeZone = "UTC", names = PLAIN) {
  const out = {}
  for (let k = 0; k < TAGS; k++) {
    const idx = Array.from({ length: PER }, (_, j) => k * PER + j).filter((i) => i < dates.length)
    out[`t${k}`] = ordered(dates, idx, names).map((i) => [i, dates[i] === undefined ? undefined : day(dates[i], timeZone)])
  }
  return out
}
// The Markdown tree the build read: a source file for every listed page.
function writeContent(dir, names = PLAIN) {
  for (let i = 0; i < TAGS * PER; i++) {
    const files = names.file(i)
    for (const f of files === null ? [] : [files].flat()) {
      mkdirSync(join(dir, "content", f, ".."), { recursive: true })
      writeFileSync(join(dir, "content", f), `---\ntitle: ${title(i)}\n---\n`)
    }
  }
}
function writeTags(dir, tags, names = PLAIN) {
  mkdirSync(join(dir, "tags"), { recursive: true })
  const ul = (rows) => `<ul class="section-ul">${rows.map(([i, shown]) => li(i, shown, names)).join("")}</ul>`
  let index = ""
  for (const [tag, rows] of Object.entries(tags)) {
    writeFileSync(join(dir, "tags", `${tag}.html`), `<div class="page-listing"><p>${rows.length} items with this tag.</p><div>${ul(rows)}</div></div>`)
    index += `<div><h2><a class="internal tag-link" href="../tags/${tag}">${tag}</a></h2><div class="page-listing">${ul(rows.slice(0, 10))}</div></div>`
  }
  if (Object.keys(tags).length) writeFileSync(join(dir, "tags", "index.html"), `<div>${index}</div>`)
}

// The same addresses as scripts/split_sitemap.py publishes them beside sitemap.xml: { index, files }, here two files.
// A case edits it before it is written. `index` holds what the index names, `files` each file's rows of [slug, date].
function honestSplit(dates, names = PLAIN) {
  const rows = dates.map((d, i) => [names.slug(i), d])
  const files = { "sitemap-even.xml": rows.filter((_, i) => i % 2 === 0), "sitemap-odd.xml": rows.filter((_, i) => i % 2) }
  return { index: Object.keys(files).map((f) => `https://bjjgraph.org/${f}`), files }
}
function writeSplit(dir, { index, files }) {
  for (const [name, rows] of Object.entries(files))
    writeFileSync(join(dir, name), sitemap(rows.map(([, d]) => d), { slug: (i) => rows[i][0] }))
  if (index)
    writeFileSync(
      join(dir, "sitemap-index.xml"),
      `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${index.map((l) => `<sitemap><loc>${l}</loc></sitemap>`).join("")}</sitemapindex>`,
    )
}

// sitemap.xml, its split, tags/ and content/ in a fresh directory; returns the gate's tree arguments.
function writeTree(dir, dates, { tags, tz = "UTC", names = PLAIN, split } = {}) {
  const file = join(dir, "sitemap.xml")
  writeFileSync(file, sitemap(dates, names))
  writeSplit(dir, split ?? honestSplit(dates, names))
  writeTags(dir, tags ?? honestTags(dates, tz, names), names)
  writeContent(dir, names)
  return ["--sitemap", file, "--content", join(dir, "content")]
}

function run(dates, extra = [], { tags, tz = "UTC", names = PLAIN, split } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sitemap-dates-"))
  try {
    const tree = writeTree(dir, dates, { tags, tz, names, split })
    const r = spawnSync(
      "python3",
      [GATE, ...tree, "--head-time", HEAD, "--now", NOW, ...extra],
      { encoding: "utf8", env: { ...process.env, TZ: tz } },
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
    const tree = writeTree(dir, honest)
    const r = spawnSync("python3", [GATE, ...tree], { encoding: "utf8", env: { ...process.env, TZ: "UTC" } })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /after HEAD \(20\d\d-/)
    // git cannot answer: a named FAIL and exit 1, never a skip, never a traceback.
    const broken = spawnSync("python3", [GATE, ...tree], {
      encoding: "utf8",
      env: { ...process.env, TZ: "UTC", GIT_DIR: join(dir, "no-such-repo") },
    })
    assert.equal(broken.status, 1, broken.stdout + broken.stderr)
    assert.match(broken.stdout, /^FAIL HEAD_TIME git could not date HEAD/m)
    assert.doesNotMatch(broken.stderr, /Traceback/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// ── THE TAG LISTINGS (TAGDATE, v1.410.2) ──
const tagFails = (out) => fails(out).filter((t) => t.startsWith("TAG_"))
const edit = (tags, fn) => Object.fromEntries(Object.entries(tags).map(([t, rows]) => [t, rows.map((r, n) => fn(r, t, n))]))

test("honest tag listings pass and say what they counted", () => {
  const r = run(honest)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`Tag listings: ${TAGS + 1} tag pages, ${TAGS * 2} lists, ${TAGS * PER * 2} items; ` +
    `${TAGS * PER * 2} compared with <lastmod> \\(0 not in the sitemap\\); ${TAGS * PER * 2} mapped to a source file; ` +
    `(\\d+) listed day\\(s\\) against \\1; ` +
    `${TAGS * (PER - 1) * 2} order pairs; days in zone UTC`), r.out)
  assert.match(r.out, /^PASS tag listings/m)
})

test("one commit: every listed page from one commit is ONE honest day, and passes", () => {
  // v1.410.2's real listing: all 26 tag-listed pages last changed in one commit (21 Sep 2026).
  const listed = new Set(Array.from({ length: TAGS * PER }, (_, i) => i))
  const one = honest.map((d, i) => (listed.has(i) ? "2026-09-21T13:20:40.000Z" : d))
  const r = run(one)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, /1 listed day\(s\) against 1;/)
})

test("reads created again: every listed date the build's day is red on SITEMAP_MATCH and DISTINCT_DAYS", () => {
  const r = run(honest, [], { tags: edit(honestTags(honest), ([i]) => [i, day(NOW)]) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH", "TAG_DISTINCT_DAYS"], r.out)
  assert.match(r.out, /TAG_DISTINCT_DAYS the listings span 1 day\(s\), their pages' <lastmod>s \d+/)
})

test("forced to the build's day when the truth is one commit: red on SITEMAP_MATCH alone", () => {
  // v1.410.2's real shape (all 26 tag-listed pages from one commit, 21 Sep): both sides span ONE
  // day, so the distinct-days count cannot see the collapse and the equality check must. The real
  // build that did this is the LINK1 capture (266 of 266 listed dates on the build's day).
  const one = honest.map((d, i) => (i < TAGS * PER ? "2026-09-21T13:20:40.000Z" : d))
  const r = run(one, [], { tags: edit(honestTags(one), ([i]) => [i, day(NOW)]) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH"], r.out)
  assert.match(r.out, new RegExp(`TAG_SITEMAP_MATCH ${TAGS * PER * 2}: `))
})

test("ties in title order (the comparator not taken): red on TAG_ORDER alone", () => {
  // Two pages per tag share one commit's time. The build keeps them in source path order; a
  // listing that broke the tie by title (option B's frozen-file comparator) is out of that order.
  const tie = honest.map((d, i) => (i % PER < 2 ? "2026-07-01T10:00:00.000Z" : "2026-06-01T10:00:00.000Z"))
  const tags = honestTags(tie)
  const byTitle = Object.fromEntries(Object.entries(tags).map(([t, rows]) => [t, [...rows].sort((a, b) => {
    const ta = Date.parse(tie[a[0]]), tb = Date.parse(tie[b[0]])
    return ta !== tb ? tb - ta : title(a[0]).toLowerCase() < title(b[0]).toLowerCase() ? -1 : 1
  })]))
  assert.notDeepEqual(byTitle, tags, "the fixture must put some tie's title order against its path order")
  const control = run(tie) // two dates for all 4,547 URLs: the sitemap half's DISTINCT_DAYS fires, no TAG_ check
  assert.deepEqual(tagFails(control.out), [], control.out)
  const r = run(tie, [], { tags: byTitle })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_ORDER"], r.out)
  assert.ok(fails(r.out).every((t) => t.startsWith("TAG_") || t === "DISTINCT_DAYS"), r.out)
})

test("the source PATH orders a tie, not the slug: 'P/a b.md' (slug P/a-b) comes before 'P/a-a.md'", () => {
  // A space sorts before a hyphen, so the two orders disagree. Pages 0 and 1 (tag t0) share a time.
  const names = {
    slug: (i) => (i === 0 ? "P/a-b" : i === 1 ? "P/a-a" : `P/${i}`),
    file: (i) => (i === 0 ? "P/a b.md" : i === 1 ? "P/a-a.md" : `P/${i}.md`),
  }
  const tie = honest.map((d, i) => (i < 2 ? "2026-07-01T10:00:00.000Z" : d))
  const tags = honestTags(tie, "UTC", names)
  assert.deepEqual(tags.t0.slice(0, 2).map(([i]) => i), [0, 1], "path order puts P/a b.md first")
  const ok = run(tie, [], { tags, names })
  assert.equal(ok.status, 0, ok.out)
  const bySlug = { ...tags, t0: [tags.t0[1], tags.t0[0], ...tags.t0.slice(2)] }
  const r = run(tie, [], { tags: bySlug, names })
  assert.deepEqual(tagFails(r.out), ["TAG_ORDER"], r.out)
  assert.match(r.out, /TAG_ORDER 2: tags\/index\.html: P\/a-a\.md \(2026-07-01T10:00:00\+00:00\) before P\/a b\.md/)
})

test("a listed page with no source file, or two, is red on TAG_UNMAPPED alone", () => {
  const names = {
    slug: (i) => (i === 6 ? "P/x-y" : `P/${i}`),
    file: (i) => (i === 5 ? null : i === 6 ? ["P/x y.md", "P/x-y.md"] : `P/${i}.md`),
  }
  const r = run(honest, [], { names })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_UNMAPPED"], r.out)
  assert.match(r.out, new RegExp(`${TAGS * PER * 2 - 4} mapped to a source file;`))
  // exact: the gate sorts each slug's files and the examples it prints, so this line is the same
  // bytes on every disk
  assert.equal(
    r.out.split("\n").find((line) => line.startsWith("FAIL TAG_UNMAPPED")),
    "FAIL TAG_UNMAPPED 4: tags/index.html -> P/5 (0 source files: []); " +
      "tags/index.html -> P/x-y (2 source files: ['P/x y.md', 'P/x-y.md']); " +
      "tags/t1.html -> P/5 (0 source files: [])",
    r.out,
  )
})

// The gate under an adversarial walk: Path.rglob hands back its results in reverse, and the wrapper
// prints how many each call returned (to stderr, beside the gate's own output).
const REVERSED_WALK = [
  "import pathlib, runpy, sys",
  "orig = pathlib.Path.rglob",
  "calls = []",
  "def rglob(self, pattern):",
  "    found = list(orig(self, pattern))",
  "    calls.append(f'{pattern}={len(found)}')",
  "    return iter(found[::-1])",
  "pathlib.Path.rglob = rglob",
  "sys.argv = sys.argv[1:]",
  "try:",
  "    runpy.run_path(sys.argv[0], run_name='__main__')",
  "finally:",
  "    print('REVERSED_WALK ' + ' '.join(calls), file=sys.stderr)",
].join("\n")

test("the report does not depend on the order the walk returns the Markdown tree: a reversed walk prints the same bytes", () => {
  const names = {
    slug: (i) => (i === 6 ? "P/x-y" : i === 9 ? "P/a-b" : `P/${i}`),
    file: (i) => (i === 5 ? null : i === 6 ? ["P/x y.md", "P/x-y.md"] : i === 9 ? "P/a b.md" : `P/${i}.md`),
  }
  const dir = mkdtempSync(join(tmpdir(), "sitemap-dates-"))
  try {
    const args = [...writeTree(dir, honest, { names }), "--head-time", HEAD, "--now", NOW]
    const env = { ...process.env, TZ: "UTC" }
    const plain = spawnSync("python3", [GATE, ...args], { encoding: "utf8", env })
    const reversed = spawnSync("python3", ["-c", REVERSED_WALK, GATE, ...args], { encoding: "utf8", env })
    // the reversal ran, over every file of both walks: 288 Markdown files (287 pages, one of them
    // twice) and 73 tag pages
    assert.match(reversed.stderr, /^REVERSED_WALK \*\.md=288 \*\.html=73$/m, reversed.stderr)
    assert.equal(plain.status, 1, plain.stdout)
    assert.match(plain.stdout, /FAIL TAG_UNMAPPED 4: /)
    assert.equal(reversed.status, plain.status, reversed.stdout)
    assert.equal(reversed.stdout, plain.stdout)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a listed date one day after the commit is red on SITEMAP_MATCH and AFTER_HEAD", () => {
  const tags = edit(honestTags(honest), ([i, shown], t, n) => [i, t === "t3" && n === 0 ? "Dec 08, 2026" : shown])
  const r = run(honest, ["--now", "2026-12-09T12:00:00Z"], { tags })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH", "TAG_AFTER_HEAD"], r.out)
  // the page and its tags/index.html block both print it
  assert.match(r.out, /TAG_AFTER_HEAD 2: 2026-12-08 at tags\/index\.html -> P\/15; 2026-12-08 at tags\/t3\.html -> P\/15/)
})

test("all dates forced equal (one honest day) is red on SITEMAP_MATCH and DISTINCT_DAYS", () => {
  const r = run(honest, [], { tags: edit(honestTags(honest), ([i]) => [i, day(honest[0])]) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH", "TAG_DISTINCT_DAYS"], r.out)
})

test("no tag pages is not clean", () => {
  const r = run(honest, [], { tags: {} })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_PAGES", "TAG_ITEMS", "TAG_COMPARED"], r.out)
  assert.match(r.out, /Tag listings: 0 tag pages, 0 lists, 0 items/)
})

test("listed pages missing from the sitemap are counted, and above 1% they fail", () => {
  const short = honest.slice(0, TAGS * PER - 20) // the last 20 listed pages have no <url>
  const r = run(short, [], { tags: honestTags(honest) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_COMPARED"], r.out)
  assert.match(r.out, /\(40 not in the sitemap\)/)
})

test("an undated or unreadable listed date is red", () => {
  const undated = run(honest, [], { tags: edit(honestTags(honest), ([i, shown], t, n) => [i, t === "t1" && n === 1 ? undefined : shown]) })
  assert.deepEqual(tagFails(undated.out), ["TAG_UNDATED"], undated.out)
  const bad = run(honest, [], { tags: edit(honestTags(honest), ([i, shown], t, n) => [i, t === "t1" && n === 1 ? "Invalid Date" : shown]) })
  assert.deepEqual(tagFails(bad.out), ["TAG_INVALID"], bad.out)
})

test("the build's zone: a day printed in Lisbon summer time matches there, and not in UTC", () => {
  // 23:30 UTC on 1 Jul is 2 Jul in Lisbon (UTC+1): the listing prints the build zone's day, as the
  // page's own "Last updated" line does, and the gate compares in the zone it runs in.
  const late = honest.map((d, i) => (i < TAGS * PER ? "2026-07-01T23:30:00.000Z" : d))
  const lisbon = honestTags(late, "Europe/Lisbon")
  assert.equal(lisbon.t0[0][1], "Jul 02, 2026")
  const there = run(late, [], { tags: lisbon, tz: "Europe/Lisbon" })
  assert.equal(there.status, 0, there.out)
  const utc = run(late, [], { tags: lisbon, tz: "UTC" })
  assert.deepEqual(tagFails(utc.out), ["TAG_SITEMAP_MATCH"], utc.out)
})

// ── THE INDEX AND ITS FILES (v1.412.0) ──
const splitCase = (edit, dates = honest) => {
  const split = honestSplit(dates)
  edit(split)
  return run(dates, [], { split })
}
const redOn = (r, token, line) => {
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), [token], r.out)
  assert.match(r.out, line, r.out)
}

test("files that add up to sitemap.xml pass, and the gate says how many addresses it compared", () => {
  const r = run(honest)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`Sitemap index: 2 files named, 2 written; ${N} addresses in them, ${N} compared with sitemap\\.xml; largest file ${Math.ceil(N / 2)}`), r.out)
  assert.match(r.out, /^PASS sitemap index/m)
})

test("a file the index does not name is red on SPLIT_INDEX alone", () =>
  redOn(splitCase((s) => s.index.pop()), "SPLIT_INDEX", /SPLIT_INDEX .*written and not named: sitemap-odd\.xml/))

test("a file the index names and nobody wrote is red on SPLIT_INDEX alone; so is one named twice, or on another site", () => {
  redOn(splitCase((s) => s.index.push("https://bjjgraph.org/sitemap-more.xml")), "SPLIT_INDEX", /named and not written: https:\/\/bjjgraph\.org\/sitemap-more\.xml/)
  redOn(splitCase((s) => s.index.push(s.index[0])), "SPLIT_INDEX", /named twice: https:\/\/bjjgraph\.org\/sitemap-even\.xml/)
  redOn(splitCase((s) => (s.index[0] = "https://example.test/sitemap-even.xml")), "SPLIT_INDEX", /named and not written: https:\/\/example\.test/)
})

test("one address in two files is red on SPLIT_TWICE alone, and names both", () =>
  redOn(splitCase((s) => s.files["sitemap-odd.xml"].push(s.files["sitemap-even.xml"][3])), "SPLIT_TWICE",
    /SPLIT_TWICE 1: https:\/\/bjjgraph\.org\/P\/6 \(sitemap-even\.xml, sitemap-odd\.xml\)/))

test("an address in no file is red on SPLIT_MISSING alone", () =>
  redOn(splitCase((s) => s.files["sitemap-odd.xml"].splice(2, 1)), "SPLIT_MISSING", /SPLIT_MISSING 1: https:\/\/bjjgraph\.org\/P\/5$/m))

test("an address sitemap.xml does not list is red on SPLIT_EXTRA alone", () =>
  redOn(splitCase((s) => s.files["sitemap-odd.xml"].push(["dev/", honest[0]])), "SPLIT_EXTRA", /SPLIT_EXTRA 1: https:\/\/bjjgraph\.org\/dev\/ \(sitemap-odd\.xml\)/))

test("one <lastmod> dropped, or written in another form, is red on SPLIT_DATE alone", () => {
  redOn(splitCase((s) => (s.files["sitemap-odd.xml"][2] = ["P/5", undefined])), "SPLIT_DATE", /SPLIT_DATE 1: https:\/\/bjjgraph\.org\/P\/5: none, sitemap\.xml /)
  redOn(splitCase((s) => (s.files["sitemap-odd.xml"][2] = ["P/5", honest[5].replace(".000Z", "Z")])), "SPLIT_DATE", /SPLIT_DATE 1: /)
})

test("a file of 50,001 addresses is red on SPLIT_SIZE alone; 50,000, what the protocol allows, passes", () => {
  const big = Array.from({ length: 50_002 }, (_, i) => honestDay(i))
  const [first, ...rest] = big.map((d, i) => [`P/${i}`, d])
  const names = ["sitemap-even.xml", "sitemap-odd.xml"]
  redOn(splitCase((s) => (s.files = { [names[0]]: [first], [names[1]]: rest }), big), "SPLIT_SIZE", /SPLIT_SIZE sitemap-odd\.xml holds 50001 addresses/)
  const full = splitCase((s) => (s.files = { [names[0]]: [first, rest[0]], [names[1]]: rest.slice(1) }), big)
  assert.equal(full.status, 0, full.out)
  assert.match(full.out, /largest file 50000$/m)
})

test("an empty file is not clean, and neither is a site with no index or no files", () => {
  redOn(splitCase((s) => {
    s.files["sitemap-none.xml"] = []
    s.index.push("https://bjjgraph.org/sitemap-none.xml")
  }), "SPLIT_EMPTY", /SPLIT_EMPTY sitemap-none\.xml/)
  redOn(splitCase((s) => (s.index = null)), "SPLIT_INDEX", /no sitemap-index\.xml/)
  const none = splitCase((s) => Object.assign(s, { index: null, files: {} }))
  assert.equal(none.status, 1, none.out)
  assert.deepEqual(fails(none.out), ["SPLIT_FILES", "SPLIT_INDEX", "SPLIT_MISSING"], none.out)
  assert.match(none.out, /Sitemap index: 0 files named, 0 written; 0 addresses in them, 0 compared/)
})
