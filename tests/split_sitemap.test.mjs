// THE SITEMAP, ALSO PUBLISHED AS AN INDEX WITH ONE FILE PER FAMILY (v1.412.0). scripts/split_sitemap.py, driven as the
// build drives it (the real CLI) over a small sitemap of the shape the agent-discovery export leaves.
//
// The BUILT site's half is scripts/check_sitemap_dates.py's SPLIT_* checks (tests/sitemap_dates.test.mjs): the files add
// up to sitemap.xml. They cannot see an address in the WRONG file, because the total is still right; this file can.
//
// MUTANTS, each applied alone to a copy, this file run (21 Dec 2026). Every one is red here; the first three are red in
// the gate too, each on one token over a real built sitemap (4,539 addresses):
//   - one family left out of the index                      … "the index names every file once"; gate SPLIT_INDEX
//   - one address in two files                              … "each address goes to…", "copied", the counts; gate SPLIT_TWICE
//   - one <lastmod> dropped                                 … "each entry is copied"; gate SPLIT_DATE
//   - role pages in their parents' file; a role word right under the folder, or in any folder, taken for a role
//                                                           … "each address goes to…"
//   - role words matched without regard to letter case      … "each address goes to…"
//   - an unknown folder put with the pages; an empty family, another site's address or leftover text let through
//                                                           … the case of that name
//   - entries sorted; the index printing a date; sitemap.xml rewritten; an old file written through its link
//                                                           … "copied", "the index names", "not touched", "an earlier run"
//   - _headers: the rule gone (scripts/check_headers_cache.py stays green on that one), or a star that also takes
//     sitemap.xml                                           … "every file is served with sitemap.xml's cache rule"
//   - package.json: the split before the export, or after the payload gate … "the build splits the sitemap after…"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, linkSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"

const SCRIPT = resolve("scripts/split_sitemap.py")
const SITE = "https://bjjgraph.org/"
// What goes where. The traps: a variation has as many segments as a role page (Positions/Mount/S-Mount), a submission's
// role page sits one level deeper (from-Turtle), and a role word is a role only in its own family, below a page,
// and only as the site spells it: a lowercase "top" is a fault in the content and stays visible among the positions.
const FAMILIES = {
  pages: ["", "contact", "privacy", "terms"],
  learning: ["Learning", "Learning/Guard-Types"],
  principles: ["Principles", "Principles/Frames"],
  systems: ["Systems", "Systems/Leg-Locks"],
  positions: ["Positions", "Positions/Top", "Positions/Mount", "Positions/Mount/S-Mount", "Positions/Back/Attacker", "Positions/Mount/top"],
  "positions-roles": ["Positions/Mount/Top", "Positions/Mount/Bottom", "Positions/Mount/S-Mount/Top"],
  transitions: ["Transitions", "Transitions/Sit-Up", "Transitions/Climb/Top"],
  "transitions-roles": ["Transitions/Sit-Up/Attacker", "Transitions/Sit-Up/Defender"],
  submissions: ["Submissions", "Submissions/Loop-Choke", "Submissions/Loop-Choke/from-Turtle", "Submissions/D%E2%80%99Arce-&amp;-Co"],
  "submissions-roles": ["Submissions/Loop-Choke/Attacker", "Submissions/Loop-Choke/from-Turtle/Defender"],
}
const NAMES = Object.keys(FAMILIES).map((f) => `sitemap-${f}.xml`)
// Content order mixes the families, as the built file's does; every date is its own, and one page prints none.
const PATHS = Object.values(FAMILIES).flat().sort()
const UNDATED = "Systems/Leg-Locks"
const block = (path, i) =>
  `<url>\n    <loc>${SITE}${path}</loc>\n    ${path === UNDATED ? "" : `<lastmod>2026-09-${String((i % 28) + 1).padStart(2, "0")}T13:20:40.000Z</lastmod>`}\n  </url>`
const HEAD = `<?xml version='1.0' encoding='utf-8'?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`
const BLOCKS = new Map(PATHS.map((p, i) => [p, block(p, i)]))
const SITEMAP = `${HEAD}${[...BLOCKS.values()].join("")}</urlset>`

/** Split `text` in a fresh folder; `see` reads the folder and the run before it goes. */
function split(text, see, prepare = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "split-sitemap-"))
  try {
    if (text !== null) writeFileSync(join(dir, "sitemap.xml"), text)
    prepare(dir)
    const r = spawnSync("python3", ["-B", SCRIPT, "--public", dir], { encoding: "utf8" })
    see({
      dir, status: r.status, out: r.stdout + r.stderr,
      written: readdirSync(dir).filter((f) => f.startsWith("sitemap-")).sort(),
      read: (f) => readFileSync(join(dir, f), "utf8"),
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test("each address goes to its family's file, and a role page to its family's own file of role pages", () =>
  split(SITEMAP, ({ status, out, written, read }) => {
    assert.equal(status, 0, out)
    assert.deepEqual(written, ["sitemap-index.xml", ...NAMES].sort())
    for (const [family, paths] of Object.entries(FAMILIES)) {
      const locs = [...read(`sitemap-${family}.xml`).matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].slice(SITE.length))
      assert.deepEqual(locs, PATHS.filter((p) => paths.includes(p)), family)
    }
  }))

test("each entry is copied as it stands, its date with it, in the full list's order", () =>
  split(SITEMAP, ({ read }) => {
    for (const [family, paths] of Object.entries(FAMILIES))
      assert.equal(
        read(`sitemap-${family}.xml`),
        `${HEAD}${PATHS.filter((p) => paths.includes(p)).map((p) => BLOCKS.get(p)).join("")}</urlset>`,
        family,
      )
  }))

test("sitemap.xml is not touched, to the byte", () =>
  split(SITEMAP, ({ status, out, read }) => {
    assert.equal(status, 0, out)
    assert.equal(read("sitemap.xml"), SITEMAP)
  }))

test("the index names every file once, at the site's root, and prints no date of its own", () =>
  split(SITEMAP, ({ read }) => {
    const index = read("sitemap-index.xml")
    assert.match(index, /^<\?xml [^>]*\?>\n<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/)
    assert.deepEqual([...index.matchAll(/<sitemap>\s*<loc>([^<]*)<\/loc>\s*<\/sitemap>/g)].map((m) => m[1]), NAMES.map((f) => SITE + f))
    assert.doesNotMatch(index, /lastmod/)
  }))

test("the run says how many addresses went where", () =>
  split(SITEMAP, ({ out }) => {
    assert.match(out, new RegExp(`${PATHS.length} addresses in ${NAMES.length} files`))
    for (const [family, paths] of Object.entries(FAMILIES)) assert.match(out, new RegExp(`\\b${family} ${paths.length}\\b`))
  }))

test("a file an earlier run left is removed, and a linked one is replaced, never written through", () => {
  const outside = mkdtempSync(join(tmpdir(), "split-sitemap-other-"))
  try {
    writeFileSync(join(outside, "theirs.xml"), "theirs")
    split(SITEMAP, ({ status, out, written, read }) => {
      assert.equal(status, 0, out)
      assert.ok(!written.includes("sitemap-techniques.xml"), "the family that is gone")
      assert.notEqual(read("sitemap-pages.xml"), "theirs")
      assert.equal(readFileSync(join(outside, "theirs.xml"), "utf8"), "theirs")
    }, (dir) => {
      writeFileSync(join(dir, "sitemap-techniques.xml"), "old")
      linkSync(join(outside, "theirs.xml"), join(dir, "sitemap-pages.xml"))
    })
  } finally {
    rmSync(outside, { recursive: true, force: true })
  }
})

for (const [what, text, says] of [
  ["a folder no family claims", SITEMAP.replace("Learning/Guard-Types", "Drills/Guard-Types"), /Drills\/Guard-Types/],
  ["an address of another site", SITEMAP.replace(`${SITE}Learning<`, "https://example.test/Learning<"), /https:\/\/example\.test\/Learning/],
  ["an entry that is not a <url>", SITEMAP.replace("</urlset>", "<note>x</note></urlset>"), /<note>/],
  ["an entry with no address", SITEMAP.replace(`<loc>${SITE}Learning</loc>`, ""), /<loc>/],
  ["a family with no address", SITEMAP.replaceAll(/<url>\s*<loc>[^<]*\/(Principles)(\/[^<]*)?<\/loc>[\s\S]*?<\/url>/g, ""), /principles/],
  ["an empty list", `${HEAD}</urlset>`, /no address/],
  ["no sitemap.xml", null, /sitemap\.xml/],
])
  test(`${what} stops the build by name, and nothing is written`, () => {
    assert.notEqual(text, SITEMAP, "the fixture must differ")
    split(text, ({ status, out, written }) => {
      assert.equal(status, 1, out)
      assert.match(out, says)
      assert.doesNotMatch(out, /Traceback/)
      assert.deepEqual(written, [])
    })
  })

test("the families are the site's own folders: the ones the article export and the edge read", () => {
  const r = spawnSync("python3", ["-B", "-c", [
    "import json, sys; sys.path.insert(0, 'scripts')",
    "import split_sitemap as s, regenerate_agent_discovery as a",
    "print(json.dumps([sorted({f.folder for f in s.FAMILIES if f.folder}), sorted(a.CATEGORIES)]))",
  ].join("\n")], { encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  const [ours, theirs] = JSON.parse(r.stdout)
  assert.ok(theirs.length > 0)
  assert.deepEqual(ours, theirs)
})

test("every file is served with sitemap.xml's cache rule, and with no second one", () =>
  split(SITEMAP, ({ written }) => {
    const r = spawnSync("python3", ["-B", "-c", [
      "import json, sys; sys.path.insert(0, 'scripts')",
      "import check_headers_cache as h",
      "rules = [(p, x) for p, xs in h.parse(h.CANONICAL) for x in xs if x.lower().startswith('cache-control:')]",
      "print(json.dumps({u: [x for p, x in rules if h.matches(p, u)] for u in json.loads(sys.argv[1])}))",
    ].join("\n"), JSON.stringify(["/sitemap.xml", ...written.map((f) => `/${f}`)])], { encoding: "utf8" })
    assert.equal(r.status, 0, r.stderr)
    const { "/sitemap.xml": theirs, ...ours } = JSON.parse(r.stdout)
    assert.equal(theirs.length, 1)
    assert.equal(Object.keys(ours).length, NAMES.length + 1)
    for (const [url, rules] of Object.entries(ours)) assert.deepEqual(rules, theirs, url)
  }))

// The two deploys list the build's steps by hand; scripts/check_build_chains.py holds them to this one, step for step.
test("the build splits the sitemap after its last rewrite, and before the gates that read the finished tree", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"))
  assert.equal(scripts["regenerate:sitemaps"], "python3 scripts/split_sitemap.py")
  const steps = scripts.build.split(" && ")
  const at = steps.indexOf("npm run regenerate:sitemaps")
  assert.ok(at > steps.lastIndexOf("python3 scripts/apply_affiliate_ref.py"), `step ${at}: after the second affiliate pass`)
  assert.ok(at > steps.indexOf("npm run regenerate:agents"), "after the export that drops noindex pages from sitemap.xml")
  for (const gate of ["npm run validate:payload", "npm run validate:dev-hub"]) assert.ok(at < steps.indexOf(gate), gate)
  assert.ok(existsSync(SCRIPT))
})
