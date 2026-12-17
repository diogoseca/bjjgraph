// ── THE TAG LISTINGS' DATES AND ORDER (TAGDATE, v1.410.2) ──────────────────────────────────────
//
// The tag pages list pages with a date: Quartz's own PageList prints `getDate(cfg, page)`, which is
// `dates[cfg.defaultDateType]`, and sorts newest first by the same date. Until v1.410.2 that was
// `created`, which lastmod.ts fills from the source file's BIRTH TIME in the build's checkout: every
// listed date was the build's day, and every list the checkout's write order. Since v1.410.2
// source/quartz.config.ts sets `defaultDateType: "modified"` (the page's last commit: its "Last
// updated" line, its JSON-LD dateModified, its sitemap <lastmod>). PageList.tsx and TagContent.tsx
// are Quartz's own bytes (the D-01 keep-list): their comparator returns 0 on equal dates, so a tie
// keeps the input order, and the build's input order is the SOURCE PATH order (build.ts sorts the
// Markdown paths before parsing; the parse and the filters keep it).
//
// This file reads the setting from the REAL quartz.config.ts and renders the REAL TagContent,
// bundled the way the build bundles it (esbuild plus the sass plugin, as
// tests/presentation_option_branches.test.mjs does), over a hand-built corpus handed over in the
// build's input order. The expected order and dates are written out below as literals, not
// recomputed. The built site's side (each listed date against the sitemap, the path order, after
// HEAD) is scripts/check_sitemap_dates.py's TAG_* checks, tested by tests/sitemap_dates.test.mjs.
//
// THE CORPUS. 12 pages tagged "t", so the all-tags page's limit of 10 binds. Two groups share one
// commit's time (4 and 6 pages). In the 4-page group the source path order ("L/Z.md" < "L/a b.md" <
// "L/a-a.md" < "L/m.md": capitals before lower case, a space before a hyphen) differs from both the
// slug order (L/a-a before L/a-b) and the title order, so only the path order passes. `created` is
// the build's day on every page, as a fresh checkout makes it.
//
// MUTANTS THAT TURN THIS FILE RED (each run on v1.410.2; the case each is red at):
//   - quartz.config.ts back to defaultDateType "created"   … all four cases
//   - the corpus handed over unsorted (build.ts:45's .sort() gone)  … NOT killable here: this file
//     hands over the build's input order itself. A real build's tie order is checked on the built
//     site by check_sitemap_dates.py's TAG_ORDER, which a deploy runs.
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

// The setting the build reads: the one `defaultDateType` line of the real config.
const CONFIG = fs.readFileSync(path.join(SRC, "quartz.config.ts"), "utf8")
const SETTING = [...CONFIG.matchAll(/^\s*defaultDateType:\s*"(\w+)",/gm)].map((m) => m[1])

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
const page = (slug, file, title, modified) => ({
  slug,
  filePath: `content/${file}`,
  frontmatter: { title, tags: ["t"] },
  // the build's day, a second apart: what a fresh checkout's birth times look like
  dates: { created: new Date(Date.parse("2026-12-17T12:00:00.000Z") + 1000 * born++), modified: new Date(modified) },
  description: "d",
})
// Written in the BUILD'S INPUT ORDER: sorted by source path with JavaScript's default .sort(),
// as build.ts:45 sorts the Markdown paths ("L/Z.md" < "L/a b.md" < "L/a-a.md" < "L/b.md" < … ).
const CORPUS = [
  page("L/Z", "L/Z.md", "beta frame", NEW),
  page("L/a-b", "L/a b.md", "Zebra guard", NEW),
  page("L/a-a", "L/a-a.md", "apple frame", NEW),
  page("L/b", "L/b.md", "Golf", OLD),
  page("L/c", "L/c.md", "echo", OLD),
  page("L/d", "L/d.md", "Charlie", OLD),
  page("L/e", "L/e.md", "Alpha", OLD),
  page("L/f", "L/f.md", "Foxtrot", OLD),
  page("L/g", "L/g.md", "delta", OLD),
  page("L/h", "L/h.md", "Hotel", OLDEST),
  page("L/k", "L/k.md", "Kite", MID),
  page("L/m", "L/m.md", "Mango", NEW),
]
// Written out, not recomputed: newest first; a tie in source path order.
const EXPECTED = [
  ["L/Z", "Nov 02, 2026"], ["L/a-b", "Nov 02, 2026"], ["L/a-a", "Nov 02, 2026"], ["L/m", "Nov 02, 2026"],
  ["L/k", "Oct 05, 2026"],
  ["L/b", "Sep 21, 2026"], ["L/c", "Sep 21, 2026"], ["L/d", "Sep 21, 2026"], ["L/e", "Sep 21, 2026"],
  ["L/f", "Sep 21, 2026"], ["L/g", "Sep 21, 2026"],
  ["L/h", "Aug 01, 2026"],
]

const props = (slug, allFiles) => ({
  cfg: { locale: "en-US", defaultDateType: SETTING[0], baseUrl: "example.invalid" },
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

test("the config the build reads sets defaultDateType to modified, on exactly one line", () => {
  assert.deepEqual(SETTING, ["modified"])
})

test("a tag page lists each page's modified day, newest first, a tie in the build's path order", () => {
  const paths = CORPUS.map((f) => f.filePath)
  assert.deepEqual(paths, [...paths].sort(), "the corpus must be in build.ts's input order")
  assert.deepEqual(listed(html("tags/t")), EXPECTED)
})

test("the all-tags page's block is the same first 10, with the same dates", () => {
  const out = html("tags/index")
  assert.match(out, /12 items with this tag\./)
  assert.deepEqual(listed(out), EXPECTED.slice(0, 10))
})

test("a tie keeps the order it was handed (so build.ts's path sort decides it)", () => {
  // Reversed input: the date groups still run newest first, and each tie group comes reversed.
  const reversed = [
    ...EXPECTED.slice(0, 4).reverse(), EXPECTED[4], ...EXPECTED.slice(5, 11).reverse(), EXPECTED[11],
  ]
  assert.deepEqual(listed(html("tags/t", [...CORPUS].reverse())), reversed)
})
