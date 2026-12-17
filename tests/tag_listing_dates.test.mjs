// ── THE TAG LISTINGS' DATES AND ORDER (TAGDATE, v1.410.2) ──────────────────────────────────────
//
// The tag pages list pages with a date. Until v1.410.2 that date was `created` (defaultDateType),
// which lastmod.ts fills from the source file's BIRTH TIME in the build's checkout: every listed
// date was the build's day, and every list was in the checkout's write order. Now TagContent asks
// PageList for `modified` (the page's own last commit: its "Last updated" line, its JSON-LD
// dateModified, its sitemap <lastmod>), newest first, equal times by lower-case title, then slug.
//
// This file renders the REAL TagContent, bundled the way the build bundles it (esbuild plus the
// sass plugin, as tests/presentation_option_branches.test.mjs does), over a hand-built corpus whose
// expected order and dates are written out below as literals, not recomputed. The built site's
// side (each listed date against the sitemap, the order, after-HEAD) is
// scripts/check_sitemap_dates.py's TAG_* checks, tested by tests/sitemap_dates.test.mjs.
//
// THE CORPUS. 12 pages tagged "t", so the all-tags page's limit of 10 binds. Two groups share one
// commit's time (4 and 6 pages), which is the case the tiebreak exists for: at v1.410.2 every
// tag-listed page comes from one commit. Two pages share a title up to case, so only the slug
// separates them. `created` is the build's day on every page, as a fresh checkout makes it.
//
// MUTANTS THAT TURN THIS FILE RED (each run on v1.410.2; the case each is red at):
//   - TagContent's tag page drops dateType="modified" (reads created)  … "a tag page lists"
//   - TagContent's all-tags page drops dateType="modified"             … "the all-tags page"
//   - the comparator returns the time difference on a tie (no tiebreak) … all three cases
//   - the slug tiebreak removed                                         … all three cases
//   - the title compared without lower-casing                           … "a tag page lists",
//                                                                         "the all-tags page"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const SRC = path.join(ROOT, "source")
const deps = depsPromised(import.meta.url, {
  ...SOURCE_DEPS,
  modules: [
    "esbuild", "esbuild-sass-plugin", "preact-render-to-string", // this file
    // the bundled component, TRACED (tests/artifacts/_promised_deps_trace.mjs, v1.410.2), not grepped
    "chalk", "github-slugger", "hast-util-to-jsx-runtime", "preact", "rfdc", "workerpool",
  ],
})
const { test, assert, require } = deps

/** Bundle one component the way the build does (cli/handlers.js), import it, return its constructor. */
async function loadComponent(rel) {
  const esbuild = require("esbuild")
  const { sassPlugin } = require("esbuild-sass-plugin")
  const outfile = path.join(SRC, ".quartz-cache", `tagdate-${rel.replace(/[/.]/g, "_")}-${process.pid}.mjs`)
  await esbuild.build({
    absWorkingDir: SRC,
    entryPoints: [path.join(SRC, "quartz/components", rel)],
    outfile,
    bundle: true,
    keepNames: true,
    platform: "node",
    format: "esm",
    packages: "external",
    sourcemap: false,
    jsx: "automatic",
    jsxImportSource: "preact",
    plugins: [sassPlugin({ type: "css-text", cssImports: true })],
  })
  try {
    return (await import(outfile)).default
  } finally {
    fs.rmSync(outfile, { force: true })
  }
}

const { makeTag, render } = await deps.setup(async () => ({
  makeTag: await loadComponent("pages/TagContent.tsx"),
  render: require("preact-render-to-string").render,
}))

// Noon UTC, so the day is the same in every zone within ±11 h of UTC.
const NEW = "2026-11-02T12:00:00.000Z" // one commit, 4 pages
const MID = "2026-10-05T12:00:00.000Z"
const OLD = "2026-09-21T12:00:00.000Z" // one commit, 6 pages
const OLDEST = "2026-08-01T12:00:00.000Z"
let born = 0
const page = (slug, title, modified) => ({
  slug,
  filePath: `../content/${slug}.md`,
  frontmatter: { title, tags: ["t"] },
  // the build's day, a second apart in input order: what a fresh checkout's birth times look like
  dates: { created: new Date(Date.parse("2026-12-17T12:00:00.000Z") + 1000 * born++), modified: new Date(modified) },
  description: "d",
})
// The input order is scrambled on purpose: a comparator that returns 0 on a tie keeps it.
const CORPUS = [
  page("L/z", "Zebra guard", NEW),
  page("L/g", "Golf", OLD),
  page("L/a2", "apple frame", NEW),
  page("L/h", "Hotel", OLDEST),
  page("L/d", "Delta", OLD),
  page("L/m", "Mango", NEW),
  page("L/k", "Kite", MID),
  page("L/a1", "Apple Frame", NEW),
  page("L/f", "Foxtrot", OLD),
  page("L/b", "beta", OLD),
  page("L/e", "echo", OLD),
  page("L/c", "Charlie", OLD),
]
// Written out, not recomputed: newest first; on a tie, lower-case title ("apple frame" twice, then
// the slug decides L/a1 before L/a2), then slug.
const EXPECTED = [
  ["L/a1", "Nov 02, 2026"], ["L/a2", "Nov 02, 2026"], ["L/m", "Nov 02, 2026"], ["L/z", "Nov 02, 2026"],
  ["L/k", "Oct 05, 2026"],
  ["L/b", "Sep 21, 2026"], ["L/c", "Sep 21, 2026"], ["L/d", "Sep 21, 2026"], ["L/e", "Sep 21, 2026"],
  ["L/f", "Sep 21, 2026"], ["L/g", "Sep 21, 2026"],
  ["L/h", "Aug 01, 2026"],
]

const props = (slug, allFiles) => ({
  // defaultDateType is production's ("created"): the tag listings must not follow it.
  cfg: { locale: "en-US", defaultDateType: "created", baseUrl: "example.invalid" },
  externalResources: { css: [], js: [] },
  children: [],
  tree: { type: "root", children: [] },
  fileData: { slug, frontmatter: { title: slug }, description: "" },
  allFiles,
})
const html = (slug, files = CORPUS) => render(makeTag()(props(slug, [...files])))
/** [[slug, shown date], …] of every listed item, in page order. */
const listed = (out) =>
  [...out.matchAll(/<li class="section-li">.*?<\/li>/gs)].map((m) => [
    m[0].match(/<a href="(?:\.\.\/)+([^"]*)" class="internal">/)[1],
    m[0].match(/<p class="meta">([^<]*)<\/p>/)?.[1],
  ])

test("a tag page lists each page's modified day, newest first, ties by title then slug", () => {
  assert.deepEqual(listed(html("tags/t")), EXPECTED)
})

test("the all-tags page's block is the same first 10, with the same dates", () => {
  const out = html("tags/index")
  assert.match(out, /12 items with this tag\./)
  assert.deepEqual(listed(out), EXPECTED.slice(0, 10))
})

test("the order is the same whatever the input order", () => {
  const once = html("tags/t")
  for (const files of [[...CORPUS].reverse(), [...CORPUS.slice(6), ...CORPUS.slice(0, 6)]]) {
    assert.equal(html("tags/t", files), once)
    assert.equal(html("tags/index", files), html("tags/index"))
  }
})
