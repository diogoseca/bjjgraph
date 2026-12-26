// ── THE SITEMAP DATES GATE (SITEMAP1, v1.393.1) ────────────────────────────────────────────────
//
// scripts/check_sitemap_dates.py runs in BOTH deploys (and e2e-full's build) against the built
// sitemap.xml. This file drives the real CLI over synthetic sitemaps, one per failure shape, so
// each check is proven to fire on its own and to stay quiet on the honest shapes beside it.
//
// EVERY CASE HAS A REAL HISTORY (v1.425.1): git fast-import commits one source per page at the time
// the case calls the truth, and the gate asks it. One repository serves the whole file, and a case with
// other dates or names gets a branch in it. The cases run side by side, three at most. A repository and a
// content tree for every case, one case after the other, took 2.7 times as long.
// Until v1.425.1 the gate asked for 5 different days (DISTINCT_DAYS), which an honest release can miss and
// one wrong date cannot.
//   collapse        every date in one second after HEAD: the production sitemap of 7 Dec 2026
//                   (4,547 values in 04:03:42.830-43.601, HEAD 04:02:41) — red on AFTER_HEAD and
//                   NOT_ITS_SOURCE, on all 4,547
//   partial leak    honest dates plus 5% on the checkout clock: red on the same two, on those 5%
//   deploy-day bulk 4,525 of 4,547 pages changed on the build day by a commit before HEAD (a
//                   corpus-wide commit, then a deploy) — must PASS: round 1's build-day cap failed
//                   it, and nothing in a sitemap alone tells it from a collapse
//   one commit      every page changed in ONE commit — must PASS, on one day; and the same sitemap
//                   where only some did is red on NOT_ITS_SOURCE alone
//   one address     its neighbour's date, the build's time, its own time written another way
//   no answer       a shallow checkout, a walk cut short, no address with a source — HISTORY, COMPARED
//   no lastmod      a sitemap that prints no dates — red on DATED_SHARE
//   empty / future / invalid / git cannot date HEAD — red on URLS / FUTURE / INVALID / HEAD_TIME
//
// The real production sitemap is the red proof recorded in docs/Changelog-Archive.md (v1.393.1);
// it is not committed (638 KB), so the collapse shape below reproduces its numbers instead.
//
// MUTANTS THAT MUST TURN THIS FILE RED (each run on v1.393.1):
//   - `dt > head` → `dt > now` in AFTER_HEAD                          … kills "partial leak"
//   - a build-day share cap of 95% put back                           … kills "deploy-day bulk"
//   (v1.425.1, each run on 24 Dec 2026)
//   - the comparison finds nothing                                    … kills "one address ..." and seven more
//   - it compares days, or instants, instead of the text              … kills "... its own time written another way"
//   - the COMPARED floor dropped                                       … kills "nothing compared"
//   - NO_SOURCE dropped                                                … kills "a dated address with no source"
//   - AMBIGUOUS dropped                                                … kills "a listed page with no source file, or two"
//   - HISTORY swallowed (a green gate when Git cannot answer)          … kills "a shallow checkout ..."
//   - an address not unescaped, or "X/" not read as X/index            … kills "an address is traced ..."
//   - --commit not handed to Git                                       … kills "--commit reads the history"
//   - 5 different days asked for again                                 … kills "one commit"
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
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { execFileSync, spawn } from "node:child_process"

const GATE = resolve("scripts/check_sitemap_dates.py")
const HEAD = "2026-12-07T04:02:41Z"
const NOW = "2026-12-07T04:14:00Z"
const N = 4547

// One temporary folder for the file: the repository, the content trees, each run's site while it lasts.
const SHARED = mkdtempSync(join(tmpdir(), "sitemap-dates-"))
const REPO = join(SHARED, "repo")
process.on("exit", () => rmSync(SHARED, { recursive: true, force: true }))

// The cases run side by side, at most 3: nearly all of a case is waiting for the gate. Registered at the end.
const cases = []
const test = (name, body) => cases.push([name, body])
const longest = (name, body) => cases.unshift([name, body]) // starts first, so it does not run alone at the end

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
// The Markdown tree the build read: a source file for every listed page. The gate only reads it, so the cases that
// name their pages alike share one.
const contents = new Map()
function contentOf(names = PLAIN) {
  const files = Array.from({ length: TAGS * PER }, (_, i) => [names.file(i) ?? []].flat().map((f) => [f, i])).flat()
  const key = files.join("\n")
  if (!contents.has(key)) {
    const dir = join(SHARED, `content-${contents.size}`)
    for (const [f, i] of files) {
      mkdirSync(join(dir, f, ".."), { recursive: true })
      writeFileSync(join(dir, f), `---\ntitle: ${title(i)}\n---\n`)
    }
    contents.set(key, dir)
  }
  return contents.get(key)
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

// The repository the site was built from, one for the whole file: `main` is the honest history, one commit per date,
// oldest first, page i's source last changed at honest[i], the author's date a year older. A case whose pages have
// other dates or other names gets a branch on top of it: a commit for the files that are gone, then one per date for
// the files that differ. Its dates may be older than main's last: the walk goes by the order of the commits.
const who = (d) => {
  assert.equal(Date.parse(d) % 1000, 0, `a commit has no milliseconds: ${d}`)
  const at = (ms) => `Date Fixture <fixture@example.invalid> ${ms / 1000} +0100`
  return `author ${at(Date.parse(d) - 365 * 86400e3)}\ncommitter ${at(Date.parse(d))}\ndata 1\nx\n`
}
const sourcesOf = (truth, names) => new Map(truth.flatMap((d, i) => [names.file(i) ?? []].flat().map((f) => [f, d])))
const branches = new Map()
function fastImport(ref, from, gone, dated) {
  const byDate = Map.groupBy(dated, ([, d]) => d)
  const stream = [`blob\nmark :1\ndata ${Buffer.byteLength(ref)}\n${ref}\n`] // another branch, another text: every commit is a change
  const commit = (d, changes) => {
    const parent = from && stream.length === 1 ? `from ${from}\n` : ""
    stream.push(`commit refs/heads/${ref}\n${who(d)}${parent}${changes.join("\n")}\n`)
  }
  if (gone.length) commit(honestDay(30), gone.map((f) => `D "content/${f}"`))
  for (const d of [...byDate.keys()].sort()) commit(d, byDate.get(d).map(([f]) => `M 100644 :1 "content/${f}"`))
  execFileSync("git", ["fast-import", "--quiet"], { cwd: REPO, input: stream.join("") })
}
function repository() {
  if (!branches.size) {
    execFileSync("git", ["init", "-q", "-b", "main", REPO])
    fastImport("main", null, [], [...sourcesOf(honest, PLAIN)])
    branches.set("", "main")
  }
  return REPO
}
// The gate's arguments for a history: none but the repository for the honest one, which is HEAD.
function historyArgs(truth, names) {
  const main = sourcesOf(honest, PLAIN)
  const want = sourcesOf(truth, names)
  const gone = [...main.keys()].filter((f) => !want.has(f))
  const dated = [...want].filter(([f, d]) => main.get(f) !== d)
  const args = ["--repo", repository()]
  if (!gone.length && !dated.length) return args
  const key = JSON.stringify([gone, dated])
  if (!branches.has(key)) {
    const ref = `case-${branches.size}`
    fastImport(ref, "refs/heads/main^0", gone, dated)
    branches.set(key, ref)
  }
  return [...args, "--commit", branches.get(key)]
}

// sitemap.xml, its split and tags/ in a fresh directory; returns the gate's tree arguments. `truth` is what
// Git says of each page: the sitemap's own dates, unless the case is about a sitemap that prints something else.
function writeTree(dir, dates, { tags, tz = "UTC", names = PLAIN, split, truth = dates } = {}) {
  const file = join(dir, "sitemap.xml")
  writeFileSync(file, sitemap(dates, names))
  writeSplit(dir, split ?? honestSplit(dates, names))
  writeTags(dir, tags ?? honestTags(dates, tz, names), names)
  return ["--sitemap", file, "--content", contentOf(names), ...historyArgs(truth, names)]
}

// python3 with these arguments; the cases run side by side, so nothing here may block them.
const python = (args, env) =>
  new Promise((done, failed) => {
    const child = spawn("python3", args, { env: { ...process.env, TZ: "UTC", ...env }, stdio: ["ignore", "pipe", "pipe"] })
    const got = { stdout: "", stderr: "" }
    for (const k of ["stdout", "stderr"]) child[k].setEncoding("utf8").on("data", (text) => (got[k] += text))
    child.on("error", failed)
    child.on("close", (status) => done({ status, ...got, out: got.stdout + got.stderr }))
  })

async function run(dates, extra = [], { tags, tz = "UTC", names = PLAIN, split, truth, env } = {}) {
  const dir = mkdtempSync(join(SHARED, "site-"))
  try {
    const tree = writeTree(dir, dates, { tags, tz, names, split, truth })
    return await python([GATE, ...tree, "--head-time", HEAD, "--now", NOW, ...extra], { TZ: tz, ...env })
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
// The honest site, which three cases read: one run.
let honestRun
const runHonest = () => (honestRun ??= run(honest))
const fails = (out) => out.split("\n").filter((l) => l.startsWith("FAIL ")).map((l) => l.split(" ")[1])

test("an honest sitemap passes and says what it counted", async () => {
  const r = await runHonest()
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`Sitemap dates: ${N} URLs, ${N} dated \\(0 undated\\)`))
  assert.match(r.out, /on 31 UTC days/)
  assert.match(r.out, new RegExp(`: ${N} addresses compared with their own source's date, 0 mismatches; 0 of ${N} sources not in the sitemap \\(none\\); addresses with no source and no date: none$`, "m"))
  assert.match(r.out, /^PASS sitemap dates/m)
})

test("collapse: the 7 Dec production shape is red after HEAD and against every source", async () => {
  const collapse = Array.from({ length: N }, (_, i) =>
    new Date(Date.parse("2026-12-07T04:03:42.830Z") + Math.round((i * 771) / N)).toISOString(),
  )
  const r = await run(collapse, [], { truth: honest })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), ["AFTER_HEAD", "NOT_ITS_SOURCE"], r.out)
  assert.match(r.out, /AFTER_HEAD 4547 dates later than HEAD's commit/)
  assert.match(r.out, /NOT_ITS_SOURCE 4547 of 4547 at /)
})

test("partial leak: 5% on the checkout clock is red after HEAD and against those sources", async () => {
  const leak = honest.map((d, i) => (i % 20 === 0 ? "2026-12-07T04:03:43.000Z" : d))
  const r = await run(leak, [], { truth: honest })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), ["AFTER_HEAD", "NOT_ITS_SOURCE"], r.out)
  assert.match(r.out, new RegExp(`NOT_ITS_SOURCE ${Math.ceil(N / 20)} of ${N} at `))
})

test("deploy-day bulk: a commit before HEAD that dates 4,525 of 4,547 pages on the build day passes", async () => {
  const bulk = honest.map((d, i) => (i < 4525 ? "2026-12-07T02:10:00.000Z" : d))
  const r = await run(bulk)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, /largest days \[\('2026-12-07', 4525\)/)
})

test("one commit: every page changed on one day passes, and is red where Git says only some did", async () => {
  // v1.425.0's shape, taken to its end: the 5-day floor was red here, for an honest release.
  const all = honest.map(() => "2026-12-06T10:00:00.000Z")
  const r = await run(all)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, /1 values on 1 UTC days/)
  const false_ = await run(all, [], { truth: honest.map((d, i) => (i < 1000 ? all[i] : d)) })
  assert.equal(false_.status, 1, false_.out)
  assert.deepEqual(fails(false_.out), ["NOT_ITS_SOURCE"], false_.out)
  assert.match(false_.out, new RegExp(`NOT_ITS_SOURCE ${N - 1000} of ${N} at `))
})

// What no floor saw: one address of 4,547.
for (const [name, date, tokens] of [
  ["its neighbour's date", honestDay(701), ["NOT_ITS_SOURCE"]],
  ["the build's time", "2026-12-07T04:03:43.115Z", ["AFTER_HEAD", "NOT_ITS_SOURCE"]],
  ["its own time written another way", honestDay(700).replace(".000Z", "Z"), ["NOT_ITS_SOURCE"]],
])
  test(`one address printing ${name} is red, and named`, async () => {
    const r = await run(honest.map((d, i) => (i === 700 ? date : d)), [], { truth: honest })
    assert.equal(r.status, 1, r.out)
    assert.deepEqual(fails(r.out), tokens, r.out)
    const line = r.out.split("\n").find((l) => l.startsWith("FAIL NOT_ITS_SOURCE"))
    assert.match(line, new RegExp(`^FAIL NOT_ITS_SOURCE 1 of ${N} at [0-9a-f]{9} .*: https://bjjgraph\\.org/P/700 prints ${date}, but content/P/700\\.md is of ${honestDay(700)} \\(commit [0-9a-f]{9}\\)$`))
  })

test("an address is traced to its source as Quartz prints it: the home page, a folder's index, an escaped name", async () => {
  const odd = { 900: ["", "index.md"], 901: ["Learning/", "Learning/index.md"], 902: ["P/Mata-Le%C3%A3o", "P/Mata Leão.md"] }
  const names = { slug: (i) => odd[i]?.[0] ?? `P/${i}`, file: (i) => odd[i]?.[1] ?? `P/${i}.md` }
  const r = await run(honest, [], { names })
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`: ${N} addresses compared`))
  // and each of the three is compared, not passed over
  const moved = await run(honest.map((d, i) => (odd[i] ? honestDay(i + 1) : d)), [], { names, truth: honest })
  assert.deepEqual(fails(moved.out), ["NOT_ITS_SOURCE"], moved.out)
  assert.match(moved.out, new RegExp(`NOT_ITS_SOURCE 3 of ${N} at `))
})

test("a dated address with no source is red; an undated one is counted by its kind", async () => {
  const bare = { ...PLAIN, file: (i) => (i === 800 ? null : `P/${i}.md`) }
  const r = await run(honest, [], { names: bare })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), ["NO_SOURCE"], r.out)
  assert.match(r.out, /NO_SOURCE 1 dated addresses have no source in content\/ at [0-9a-f]{9}: https:\/\/bjjgraph\.org\/P\/800$/m)
  const quiet = await run(honest.map((d, i) => (i === 800 ? undefined : d)), [], { names: bare, truth: honest })
  assert.equal(quiet.status, 0, quiet.out)
  assert.match(quiet.out, /addresses with no source and no date: 1 x redirect or shell page$/m)
})

test("nothing compared is red, not clean", async () => {
  const r = await run(honest.map(() => undefined), [], { truth: honest })
  assert.ok(fails(r.out).includes("COMPARED"), r.out)
  assert.match(r.out, /COMPARED 0 addresses with Git < 4000/)
})

test("a shallow checkout and a walk cut short are red by name, and the other checks still run", async () => {
  const dir = mkdtempSync(join(SHARED, "short-case-"))
  try {
    execFileSync("git", ["clone", "-q", "--depth", "3", `file://${repository()}`, join(dir, "shallow")])
    const shallow = await run(honest, ["--repo", join(dir, "shallow")])
    assert.equal(shallow.status, 1, shallow.out)
    assert.deepEqual(fails(shallow.out), ["HISTORY", "COMPARED"], shallow.out)
    assert.match(shallow.out, /FAIL HISTORY this checkout is shallow/)
    assert.match(shallow.out, /^PASS tag listings/m)
    // A `git` that exits 0 and hands over only the head of its own log.
    const real = execFileSync("which", ["git"], { encoding: "utf8" }).trim()
    const shim = `#!/bin/sh\ncase " $* " in *" --topo-order "*) "${real}" "$@" | head -c 20000; exit 0;; esac\nexec "${real}" "$@"\n`
    writeFileSync(join(dir, "git"), shim, { mode: 0o755 })
    const cut = await run(honest, [], { env: { PATH: `${dir}:${process.env.PATH}` } })
    assert.equal(cut.status, 1, cut.out)
    assert.deepEqual(fails(cut.out), ["HISTORY", "COMPARED"], cut.out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("--commit reads the history the site was built from, not the one after it", async () => {
  const next = honest.map((d, i) => (i === 5 ? "2026-12-06T10:00:00.000Z" : d))
  // the branch's last commit is page 5's second change: the site of the commit before it still prints its first
  repository()
  fastImport("next", "refs/heads/main^0", [], [["P/5.md", next[5]]])
  assert.equal((await run(next, ["--commit", "next"], { truth: honest })).status, 0)
  const old = await run(honest, ["--commit", "next"])
  assert.deepEqual(fails(old.out), ["NOT_ITS_SOURCE"], old.out)
  assert.equal((await run(honest, ["--commit", "next^"])).status, 0)
})

test("no lastmod: a sitemap that prints no dates is red on DATED_SHARE", async () => {
  const r = await run(Array.from({ length: N }, () => undefined), [], { truth: honest })
  assert.equal(r.status, 1, r.out)
  assert.ok(fails(r.out).includes("DATED_SHARE"), r.out)
  assert.match(r.out, new RegExp(`${N} URLs, 0 dated \\(${N} undated\\)`))
})

test("an empty sitemap is not clean", async () => {
  const r = await run([], [], { truth: honest })
  assert.equal(r.status, 1, r.out)
  assert.ok(fails(r.out).includes("URLS"), r.out)
})

test("a future date is red, and so is an unreadable one", async () => {
  const future = honest.map((d, i) => (i === 7 ? "2026-12-07T05:00:00Z" : d))
  const r = await run(future, [], { truth: honest })
  assert.equal(r.status, 1, r.out)
  assert.ok(fails(r.out).includes("FUTURE"), r.out)
  const invalid = honest.map((d, i) => (i === 7 ? "undefined" : d))
  const s = await run(invalid, [], { truth: honest })
  assert.equal(s.status, 1, s.out)
  assert.ok(fails(s.out).includes("INVALID"), s.out)
})

test("without --head-time the gate reads HEAD from git and fails if it cannot", async () => {
  const dir = mkdtempSync(join(SHARED, "git-case-"))
  try {
    const tree = writeTree(dir, honest)
    const r = await python([GATE, ...tree])
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /after HEAD \(20\d\d-/)
    // git cannot answer: a named FAIL and exit 1, never a skip, never a traceback.
    const broken = await python([GATE, ...tree], { GIT_DIR: join(dir, "no-such-repo") })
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

test("honest tag listings pass and say what they counted", async () => {
  const r = await runHonest()
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`Tag listings: ${TAGS + 1} tag pages, ${TAGS * 2} lists, ${TAGS * PER * 2} items; ` +
    `${TAGS * PER * 2} compared with <lastmod> \\(0 not in the sitemap\\); ${TAGS * PER * 2} mapped to a source file; ` +
    `(\\d+) listed day\\(s\\) against \\1; ` +
    `${TAGS * (PER - 1) * 2} order pairs; days in zone UTC`), r.out)
  assert.match(r.out, /^PASS tag listings/m)
})

test("one commit: every listed page from one commit is ONE honest day, and passes", async () => {
  // v1.410.2's real listing: all 26 tag-listed pages last changed in one commit (21 Sep 2026).
  const listed = new Set(Array.from({ length: TAGS * PER }, (_, i) => i))
  const one = honest.map((d, i) => (listed.has(i) ? "2026-09-21T13:20:40.000Z" : d))
  const r = await run(one)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, /1 listed day\(s\) against 1;/)
})

test("reads created again: every listed date the build's day is red on SITEMAP_MATCH and DISTINCT_DAYS", async () => {
  const r = await run(honest, [], { tags: edit(honestTags(honest), ([i]) => [i, day(NOW)]) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH", "TAG_DISTINCT_DAYS"], r.out)
  assert.match(r.out, /TAG_DISTINCT_DAYS the listings span 1 day\(s\), their pages' <lastmod>s \d+/)
})

test("forced to the build's day when the truth is one commit: red on SITEMAP_MATCH alone", async () => {
  // v1.410.2's real shape (all 26 tag-listed pages from one commit, 21 Sep): both sides span ONE
  // day, so the distinct-days count cannot see the collapse and the equality check must. The real
  // build that did this is the LINK1 capture (266 of 266 listed dates on the build's day).
  const one = honest.map((d, i) => (i < TAGS * PER ? "2026-09-21T13:20:40.000Z" : d))
  const r = await run(one, [], { tags: edit(honestTags(one), ([i]) => [i, day(NOW)]) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH"], r.out)
  assert.match(r.out, new RegExp(`TAG_SITEMAP_MATCH ${TAGS * PER * 2}: `))
})

test("ties in title order (the comparator not taken): red on TAG_ORDER alone", async () => {
  // Two pages per tag share one commit's time. The build keeps them in source path order; a
  // listing that broke the tie by title (option B's frozen-file comparator) is out of that order.
  const tie = honest.map((d, i) => (i % PER < 2 ? "2026-07-01T10:00:00.000Z" : "2026-06-01T10:00:00.000Z"))
  const tags = honestTags(tie)
  const byTitle = Object.fromEntries(Object.entries(tags).map(([t, rows]) => [t, [...rows].sort((a, b) => {
    const ta = Date.parse(tie[a[0]]), tb = Date.parse(tie[b[0]])
    return ta !== tb ? tb - ta : title(a[0]).toLowerCase() < title(b[0]).toLowerCase() ? -1 : 1
  })]))
  assert.notDeepEqual(byTitle, tags, "the fixture must put some tie's title order against its path order")
  const control = await run(tie)
  assert.equal(control.status, 0, control.out)
  const r = await run(tie, [], { tags: byTitle })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), ["TAG_ORDER"], r.out)
})

test("the source PATH orders a tie, not the slug: 'P/a b.md' (slug P/a-b) comes before 'P/a-a.md'", async () => {
  // A space sorts before a hyphen, so the two orders disagree. Pages 0 and 1 (tag t0) share a time.
  const names = {
    slug: (i) => (i === 0 ? "P/a-b" : i === 1 ? "P/a-a" : `P/${i}`),
    file: (i) => (i === 0 ? "P/a b.md" : i === 1 ? "P/a-a.md" : `P/${i}.md`),
  }
  const tie = honest.map((d, i) => (i < 2 ? "2026-07-01T10:00:00.000Z" : d))
  const tags = honestTags(tie, "UTC", names)
  assert.deepEqual(tags.t0.slice(0, 2).map(([i]) => i), [0, 1], "path order puts P/a b.md first")
  const ok = await run(tie, [], { tags, names })
  assert.equal(ok.status, 0, ok.out)
  const bySlug = { ...tags, t0: [tags.t0[1], tags.t0[0], ...tags.t0.slice(2)] }
  const r = await run(tie, [], { tags: bySlug, names })
  assert.deepEqual(tagFails(r.out), ["TAG_ORDER"], r.out)
  assert.match(r.out, /TAG_ORDER 2: tags\/index\.html: P\/a-a\.md \(2026-07-01T10:00:00\+00:00\) before P\/a b\.md/)
})

test("a listed page with no source file, or two, is red on TAG_UNMAPPED, and by the sitemap's own names for both", async () => {
  const names = {
    slug: (i) => (i === 6 ? "P/x-y" : `P/${i}`),
    file: (i) => (i === 5 ? null : i === 6 ? ["P/x y.md", "P/x-y.md"] : `P/${i}.md`),
  }
  const r = await run(honest, [], { names })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_UNMAPPED"], r.out)
  // the sitemap's half names the same two faults for its own addresses
  assert.deepEqual(fails(r.out).slice(0, 2), ["NO_SOURCE", "AMBIGUOUS"], r.out)
  assert.match(r.out, /AMBIGUOUS 1: https:\/\/bjjgraph\.org\/P\/x-y \(content\/P\/x y\.md and content\/P\/x-y\.md\)/)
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
  "sys.path.insert(0, str(pathlib.Path(sys.argv[0]).parent))", // the gate's own folder, where `python3 <gate>` finds its imports
  "try:",
  "    runpy.run_path(sys.argv[0], run_name='__main__')",
  "finally:",
  "    print('REVERSED_WALK ' + ' '.join(calls), file=sys.stderr)",
].join("\n")

test("the report does not depend on the order the walk returns the Markdown tree: a reversed walk prints the same bytes", async () => {
  const names = {
    slug: (i) => (i === 6 ? "P/x-y" : i === 9 ? "P/a-b" : `P/${i}`),
    file: (i) => (i === 5 ? null : i === 6 ? ["P/x y.md", "P/x-y.md"] : i === 9 ? "P/a b.md" : `P/${i}.md`),
  }
  const dir = mkdtempSync(join(SHARED, "case-"))
  try {
    const args = [...writeTree(dir, honest, { names }), "--head-time", HEAD, "--now", NOW]
    const plain = await python([GATE, ...args])
    const reversed = await python(["-c", REVERSED_WALK, GATE, ...args])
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

test("a listed date one day after the commit is red on SITEMAP_MATCH and AFTER_HEAD", async () => {
  const tags = edit(honestTags(honest), ([i, shown], t, n) => [i, t === "t3" && n === 0 ? "Dec 08, 2026" : shown])
  const r = await run(honest, ["--now", "2026-12-09T12:00:00Z"], { tags })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH", "TAG_AFTER_HEAD"], r.out)
  // the page and its tags/index.html block both print it
  assert.match(r.out, /TAG_AFTER_HEAD 2: 2026-12-08 at tags\/index\.html -> P\/15; 2026-12-08 at tags\/t3\.html -> P\/15/)
})

test("all dates forced equal (one honest day) is red on SITEMAP_MATCH and DISTINCT_DAYS", async () => {
  const r = await run(honest, [], { tags: edit(honestTags(honest), ([i]) => [i, day(honest[0])]) })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_SITEMAP_MATCH", "TAG_DISTINCT_DAYS"], r.out)
})

test("no tag pages is not clean", async () => {
  const r = await run(honest, [], { tags: {} })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_PAGES", "TAG_ITEMS", "TAG_COMPARED"], r.out)
  assert.match(r.out, /Tag listings: 0 tag pages, 0 lists, 0 items/)
})

test("listed pages missing from the sitemap are counted, and above 1% they fail", async () => {
  const short = honest.slice(0, TAGS * PER - 20) // the last 20 listed pages have no <url>
  const r = await run(short, [], { tags: honestTags(honest), truth: honest })
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(tagFails(r.out), ["TAG_COMPARED"], r.out)
  assert.match(r.out, /\(40 not in the sitemap\)/)
})

test("an undated or unreadable listed date is red", async () => {
  const undated = await run(honest, [], { tags: edit(honestTags(honest), ([i, shown], t, n) => [i, t === "t1" && n === 1 ? undefined : shown]) })
  assert.deepEqual(tagFails(undated.out), ["TAG_UNDATED"], undated.out)
  const bad = await run(honest, [], { tags: edit(honestTags(honest), ([i, shown], t, n) => [i, t === "t1" && n === 1 ? "Invalid Date" : shown]) })
  assert.deepEqual(tagFails(bad.out), ["TAG_INVALID"], bad.out)
})

test("the build's zone: a day printed in Lisbon summer time matches there, and not in UTC", async () => {
  // 23:30 UTC on 1 Jul is 2 Jul in Lisbon (UTC+1): the listing prints the build zone's day, as the
  // page's own "Last updated" line does, and the gate compares in the zone it runs in.
  const late = honest.map((d, i) => (i < TAGS * PER ? "2026-07-01T23:30:00.000Z" : d))
  const lisbon = honestTags(late, "Europe/Lisbon")
  assert.equal(lisbon.t0[0][1], "Jul 02, 2026")
  const there = await run(late, [], { tags: lisbon, tz: "Europe/Lisbon" })
  assert.equal(there.status, 0, there.out)
  const utc = await run(late, [], { tags: lisbon, tz: "UTC" })
  assert.deepEqual(tagFails(utc.out), ["TAG_SITEMAP_MATCH"], utc.out)
})

// ── THE INDEX AND ITS FILES (v1.412.0) ──
const splitCase = (edit, dates = honest, names = PLAIN) => {
  const split = honestSplit(dates, names)
  edit(split)
  return run(dates, [], { split, names })
}
const redOn = (r, token, line) => {
  assert.equal(r.status, 1, r.out)
  assert.deepEqual(fails(r.out), [token], r.out)
  assert.match(r.out, line, r.out)
}

test("files that add up to sitemap.xml pass, and the gate says how many addresses it compared", async () => {
  const r = await runHonest()
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, new RegExp(`Sitemap index: 2 files named, 2 written; ${N} addresses in them, ${N} compared with sitemap\\.xml; largest file ${Math.ceil(N / 2)}`), r.out)
  assert.match(r.out, /^PASS sitemap index/m)
})

test("a file the index does not name is red on SPLIT_INDEX alone", async () =>
  redOn(await splitCase((s) => s.index.pop()), "SPLIT_INDEX", /SPLIT_INDEX .*written and not named: sitemap-odd\.xml/))

test("a file the index names and nobody wrote is red on SPLIT_INDEX alone; so is one named twice, or on another site", async () => {
  redOn(await splitCase((s) => s.index.push("https://bjjgraph.org/sitemap-more.xml")), "SPLIT_INDEX", /named and not written: https:\/\/bjjgraph\.org\/sitemap-more\.xml/)
  redOn(await splitCase((s) => s.index.push(s.index[0])), "SPLIT_INDEX", /named twice: https:\/\/bjjgraph\.org\/sitemap-even\.xml/)
  redOn(await splitCase((s) => (s.index[0] = "https://example.test/sitemap-even.xml")), "SPLIT_INDEX", /named and not written: https:\/\/example\.test/)
})

test("one address in two files is red on SPLIT_TWICE alone, and names both", async () =>
  redOn(await splitCase((s) => s.files["sitemap-odd.xml"].push(s.files["sitemap-even.xml"][3])), "SPLIT_TWICE",
    /SPLIT_TWICE 1: https:\/\/bjjgraph\.org\/P\/6 \(sitemap-even\.xml, sitemap-odd\.xml\)/))

test("an address in no file is red on SPLIT_MISSING alone", async () =>
  redOn(await splitCase((s) => s.files["sitemap-odd.xml"].splice(2, 1)), "SPLIT_MISSING", /SPLIT_MISSING 1: https:\/\/bjjgraph\.org\/P\/5$/m))

test("an address sitemap.xml does not list is red on SPLIT_EXTRA alone", async () =>
  redOn(await splitCase((s) => s.files["sitemap-odd.xml"].push(["dev/", honest[0]])), "SPLIT_EXTRA", /SPLIT_EXTRA 1: https:\/\/bjjgraph\.org\/dev\/ \(sitemap-odd\.xml\)/))

test("one <lastmod> dropped, written in another form, or its neighbour's, is red on SPLIT_DATE alone", async () => {
  // The files hold to Git through this check: their text is sitemap.xml's, and that is held to each source.
  redOn(await splitCase((s) => (s.files["sitemap-odd.xml"][2] = ["P/5", honest[6]])), "SPLIT_DATE", /SPLIT_DATE 1: https:\/\/bjjgraph\.org\/P\/5: /)
  redOn(await splitCase((s) => (s.files["sitemap-odd.xml"][2] = ["P/5", undefined])), "SPLIT_DATE", /SPLIT_DATE 1: https:\/\/bjjgraph\.org\/P\/5: none, sitemap\.xml /)
  redOn(await splitCase((s) => (s.files["sitemap-odd.xml"][2] = ["P/5", honest[5].replace(".000Z", "Z")])), "SPLIT_DATE", /SPLIT_DATE 1: /)
})

longest("a file of 50,001 addresses is red on SPLIT_SIZE alone; 50,000, what the protocol allows, passes", async () => {
  // all from one commit, and 500 to a folder, because fast-import looks a file up in its folder one by one
  const big = Array.from({ length: 50_002 }, () => "2026-12-06T10:00:00.000Z")
  const at = (i) => (i < 500 ? `P/${i}` : `P${Math.floor(i / 500)}/${i}`)
  const folders = { slug: at, file: (i) => `${at(i)}.md` }
  const [first, ...rest] = big.map((d, i) => [at(i), d])
  const names = ["sitemap-even.xml", "sitemap-odd.xml"]
  redOn(await splitCase((s) => (s.files = { [names[0]]: [first], [names[1]]: rest }), big, folders), "SPLIT_SIZE", /SPLIT_SIZE sitemap-odd\.xml holds 50001 addresses/)
  const full = await splitCase((s) => (s.files = { [names[0]]: [first, rest[0]], [names[1]]: rest.slice(1) }), big, folders)
  assert.equal(full.status, 0, full.out)
  assert.match(full.out, /largest file 50000$/m)
})

test("an empty file is not clean, and neither is a site with no index or no files", async () => {
  redOn(await splitCase((s) => {
    s.files["sitemap-none.xml"] = []
    s.index.push("https://bjjgraph.org/sitemap-none.xml")
  }), "SPLIT_EMPTY", /SPLIT_EMPTY sitemap-none\.xml/)
  redOn(await splitCase((s) => (s.index = null)), "SPLIT_INDEX", /no sitemap-index\.xml/)
  const none = await splitCase((s) => Object.assign(s, { index: null, files: {} }))
  assert.equal(none.status, 1, none.out)
  assert.deepEqual(fails(none.out), ["SPLIT_FILES", "SPLIT_INDEX", "SPLIT_MISSING"], none.out)
  assert.match(none.out, /Sitemap index: 0 files named, 0 written; 0 addresses in them, 0 compared/)
})

describe("the sitemap gate", { concurrency: 3 }, () => {
  for (const [name, body] of cases) it(name, body)
})
