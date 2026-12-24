// ── THE INTERNAL LINK GATE (LINKS1, v1.411.0) ───────────────────────────────────────────────────
//
// scripts/check_internal_links.py runs in BOTH deploys and on every PR's own build (e2e-full.yml), against the built
// site. Until v1.411.0, 615 links on 172 pages led to addresses where the build emitted no page, and nothing failed:
// Quartz prints a wikilink it cannot resolve as an ordinary link. This file drives the real CLI over synthetic sites,
// one per shape: each way a link can be dead must fail on its own and be named, the honest shapes beside it must pass,
// and a scan that saw too little must fail rather than pass.
//
// MUTANTS THAT MUST TURN THIS FILE RED (each run on v1.411.0, see docs/Changelog-Archive.md):
//   - the floor loop in main() dropped                                 … "an empty folder", "too few links"
//   - `alive` compares lower-cased paths                               … "letter case"
//   - served_at() gives an index.html its flat address                 … "a folder page's relative links"
//   - on_site() always false for an absolute address                   … "an absolute link on the site's own host"
//   - on_site() compares `url.netloc` with the host as it is written   … "the site's own host is read as a browser"
//   - on_site() does not drop a closing dot                            … "the site's own host is read as a browser"
//   - the floors put back to 4,000 pages and 90,000 links              … "an empty folder"
//   - SILENT not applied                                               … "a link in a script"
//   - unquote() dropped                                                … "an escaped address"
// and for the structured data (v1.425.0; each run on it):
//   - dead_data never filled                                           … "a dead address in structured data"
//   - addresses() reads only the first level of a block                … "a dead address in structured data"
//   - the ValueError of a block that is not JSON swallowed             … "a structured data block that is not JSON"
//   - the third floor dropped                                          … "a site without one address in structured data"
//   - `on_site(url, host)` taken as true for structured data           … "other hosts in structured data"
//   - a text that begins with an address taken for one                 … "other hosts in structured data"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { spawnSync } from "node:child_process"

const GATE = resolve("scripts/check_internal_links.py")
const LOW = ["--min-pages", "1", "--min-links", "1", "--min-data", "1"]
const page = (body) => `<!DOCTYPE html><html><head><title>x</title></head><body><article>${body}</article></body></html>`
const ld = (data) => `<script type="application/ld+json">${typeof data === "string" ? data : JSON.stringify(data)}</script>`
const crumbs = (...at) => ld({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: at.map((item, i) => ({ "@type": "ListItem", position: i + 1, item })) })
const a = (href) => `<a href="${href}" class="internal alias">x</a>`

function run(files, extra = LOW) {
  const dir = mkdtempSync(join(tmpdir(), "internal-links-"))
  try {
    for (const [rel, body] of Object.entries(files)) {
      const at = join(dir, rel)
      mkdirSync(dirname(at), { recursive: true })
      writeFileSync(at, body)
    }
    const r = spawnSync("python3", [GATE, "--site", dir, ...extra], { encoding: "utf8" })
    return { code: r.status, out: r.stdout + r.stderr }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
// home, a position with its role page and folder copy, a family with no role page; home's structured data names two pages
const SITE = {
  "index.html": page(crumbs("https://bjjgraph.org/", "https://bjjgraph.org/Positions/Mount") + a("./Positions/Mount") + a("/")),
  "Positions/Mount.html": page(a("../Positions/Mount/Top")),
  "Positions/Mount/index.html": page(a("../../Positions/Mount/Top")),
  "Positions/Mount/Top.html": page(a("../../Positions/Mount") + a("../../Submissions/Kimura")),
  "Submissions/Kimura.html": page(a("../Positions/Mount/")),
}
const withTop = (body) => ({ ...SITE, "Positions/Mount/Top.html": page(body) })

test("a site whose links all lead to a page passes, and says what it checked", () => {
  const r = run(SITE)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /checked 7 on 5 pages/)
  assert.match(r.out, /structured data: checked 2 addresses of the site on the same pages/)
  assert.match(r.out, /PASS: every internal link leads to a page of this build, and so does every address in structured data/)
})

test("the v1.411.0 shapes fail: a free-text move at the site root, and a role page a family does not have", () => {
  const r = run(withTop(a("../../Follow-hips-and-re-center/Attacker") + a("../../Submissions/Kimura/Attacker") + a("../../Submissions/Kimura/Attacker")))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /FAIL: 3 links on 1 pages lead to 2 addresses where the build emitted no page/)
  assert.match(r.out, /^ {2}\/Submissions\/Kimura\/Attacker x2, on Positions\/Mount\/Top\.html$/m)
  assert.match(r.out, /^ {2}\/Follow-hips-and-re-center\/Attacker x1, on Positions\/Mount\/Top\.html$/m)
})

test("letter case counts: the host reads it", () => {
  const r = run(withTop(a("../../positions/mount")))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /\/positions\/mount x1/)
})

test("a folder page's relative links are read from its folder address", () => {
  // from /Positions/Mount/ this is /Positions/Mount/Top (alive); from /Positions/Mount it would be /Positions/Top (dead)
  const r = run({ ...SITE, "Positions/Mount/index.html": page(a("./Top")) })
  assert.equal(r.code, 0, r.out)
  const flat = run({ ...SITE, "Positions/Mount.html": page(a("./Top")) })
  assert.equal(flat.code, 1, flat.out)
  assert.match(flat.out, /\/Positions\/Top x1, on Positions\/Mount\.html/)
})

test("an absolute link on the site's own host is internal; another host and another scheme are not", () => {
  const ok = run(withTop(a("https://bjjgraph.org/Positions/Mount") + a("https://example.com/none") + a("mailto:x@example.com") + a("#top")))
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /not checked: 1 same-page anchors, 2 external links/)
  const dead = run(withTop(a("https://bjjgraph.org/Nowhere")))
  assert.equal(dead.code, 1, dead.out)
  assert.match(dead.out, /\/Nowhere x1/)
})

test("the site's own host is read as a browser reads it: www, letter case, a closing dot and the scheme's own port", () => {
  for (const at of ["https://www.bjjgraph.org", "https://BJJGraph.org", "https://bjjgraph.org:443", "HTTP://WWW.bjjgraph.org:80", "//bjjgraph.org", "https://bjjgraph.org."]) {
    const dead = run(withTop(a(at + "/Nowhere") + a(at + "/Positions/Mount")))
    assert.equal(dead.code, 1, at + "\n" + dead.out)
    assert.match(dead.out, /FAIL: 1 links on 1 pages/, at)
    assert.match(dead.out, /\/Nowhere x1/, at)
  }
  const others = ["https://bjjgraph.org.example.com", "https://dev.bjjgraph.org", "https://bjjgraph.org:8443"]
  const ok = run(withTop(others.map((at) => a(at + "/Nowhere")).join("")))
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /, 3 external links/)
})

test("an escaped address, a query and a fragment lead to the page they name", () => {
  const r = run({ ...withTop(a("../../Transitions/Caf%C3%A9?a=1&amp;b=2#overview")), "Transitions/Café.html": page(a("/")) })
  assert.equal(r.code, 0, r.out)
})

test("a static file is a page of the build; a redirect rule is not", () => {
  const files = { ...withTop(a("/sitemap.xml")), "sitemap.xml": "<urlset/>", _redirects: "/Old /Positions/Mount 301\n" }
  assert.equal(run(files).code, 0)
  const r = run({ ...files, "Submissions/Kimura.html": page(a("/Old")) })
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /\/Old x1, on Submissions\/Kimura\.html/)
})

test("a link in a script, a comment or a template is not a link a reader can follow", () => {
  const r = run(withTop(`<script>var h = '${a("/Nowhere")}'</script><!-- ${a("/Nowhere")} --><template>${a("/Nowhere")}</template>${a("/")}`))
  assert.equal(r.code, 0, r.out)
})

test("an address no browser can read is dead, and is named", () => {
  const r = run(withTop(a("http://[bad")))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /http:\/\/\[bad x1/)
})

test("a dead address in structured data is red, named with its page, and counted apart from the links", () => {
  // the two shapes of v1.424: a list in lower case, a nested page's breadcrumb built from its name
  const r = run(withTop(a("/") + ld({ "@type": "ItemList", itemListElement: [{ "@type": "ListItem", url: "https://bjjgraph.org/positions/mount" }] })
    + crumbs("https://bjjgraph.org/Positions", "https://bjjgraph.org/Positions/Mount-Top", "https://bjjgraph.org/Positions/Mount/Top")))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /structured data: checked 6 addresses/)
  assert.match(r.out, /FAIL: 3 addresses in structured data on 1 pages lead to 3 addresses where the build emitted no page/)
  assert.match(r.out, /^ {2}\/positions\/mount x1, on Positions\/Mount\/Top\.html$/m)
  assert.match(r.out, /^ {2}\/Positions\/Mount-Top x1, on Positions\/Mount\/Top\.html$/m)
  assert.doesNotMatch(r.out, /links on \d+ pages lead/)
})

test("other hosts in structured data, a text that mentions the site and an @id with a fragment are not dead addresses", () => {
  const r = run(withTop(a("/") + ld({ "@context": "https://schema.org", "@id": "https://bjjgraph.org/#website", sameAs: ["https://example.com/none", "https://dev.bjjgraph.org/none"], description: "https://bjjgraph.org/none is not a page" })))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /structured data: checked 3 addresses/)
})

test("a structured data block that is not JSON is red and names its page", () => {
  const r = run(withTop(a("/") + ld('{"@type": "WebPage",}')))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /FAIL: 1 pages carry a structured data block that is not JSON: Positions\/Mount\/Top\.html/)
})

test("a site without one address in structured data is red: a check that never ran is not a pass", () => {
  const r = run({ ...SITE, "index.html": page(a("/")) })
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /FAIL: 0 addresses in structured data checked, under the floor of 1/)
})

test("an empty folder, a missing one, and too few links are red: a check that never ran is not a pass", () => {
  const empty = run({ "robots.txt": "" }, [])
  assert.equal(empty.code, 1, empty.out)
  assert.match(empty.out, /FAIL: 0 pages read, under the floor of 5500/)
  assert.match(empty.out, /FAIL: 0 internal links checked, under the floor of 124500/)
  assert.match(empty.out, /FAIL: 0 addresses in structured data checked, under the floor of 37500/)
  const few = run(SITE, ["--min-pages", "1", "--min-links", "8", "--min-data", "1"])
  assert.equal(few.code, 1, few.out)
  assert.match(few.out, /FAIL: 7 internal links checked, under the floor of 8/)
  const missing = spawnSync("python3", [GATE, "--site", join(tmpdir(), "no-such-site")], { encoding: "utf8" })
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /does not exist: nothing was checked/)
})
