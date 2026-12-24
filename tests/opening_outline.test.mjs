// THE OUTLINE A PAGE SHOWS BEFORE ITS MAP (v1.425.0): the file its script names, against the map it stands for. The app draws the same
// dots under its map while that fades in (`_mapOutline`), so the picture changes hands without a step; on the screen itself:
// e2e/journeys/opening-once.spec.ts, "the outline".
// RED AFTER A CHANGE OF THE MAP'S LAYOUT? Give the outline a NEW file name in source/quartz/opening.inline.ts (browsers keep the old
// file for hours), then `node tests/opening_outline.test.mjs --write`. KEEP THE OLD FILE FOR ONE RELEASE and remove it in the next: a
// browser may run its stored copy of the page's script for up to 28 hours (4 fresh, a day stale: static/_headers), and that one asks for
// the old name. It is a change of every page's script, so of the build's census too.
import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { gzipSync } from "node:zlib"
import { ratingApp } from "./_rating_fixture.mjs"

const ROOT = new URL("..", import.meta.url).pathname, SCRIPT = readFileSync(ROOT + "source/quartz/opening.inline.ts", "utf8")
const NAME = SCRIPT.match(/url\((\/static\/opening\/[\w.-]+\.svg)\)/)[1], SVG = ROOT + "source/quartz" + NAME
const app = ratingApp(ROOT + "source/quartz/static/neural", "gi", { live: false })
const dots = () => app._mapOutline().map(([x, y]) => [Math.round(x), Math.round(y)]).sort((p, q) => p[1] - q[1] || p[0] - q[0])

if (process.argv.includes("--write")) {
  let X = 0, Y = 0, d = ""
  dots().forEach(([x, y], i) => { d += (i ? "m" : "M") + (x - X) + (y - Y < 0 ? "" : " ") + (y - Y) + "h0"; X = x; Y = y })
  const { cx, cy, vw } = app.cam, box = [cx - vw / 2, cy - vw / 2, vw, vw].map(Math.round).join(" ")
  mkdirSync(dirname(SVG), { recursive: true })
  writeFileSync(SVG, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><path d="${d}" fill="none" stroke="#b2c0e8" stroke-opacity=".5" stroke-width="18" stroke-linecap="round"/></svg>\n`)
}
const svg = readFileSync(SVG, "utf8")
const drawn = () => { let x = 0, y = 0; return [...svg.matchAll(/[Mm](-?\d+) ?(-?\d+)h0/g)].map((m) => [(x += +m[1]), (y += +m[2])]) }

test("the outline's dots are the map's best-connected places, each where the map draws it", () => {
  const D = drawn(), want = dots(), near = (A, B) => A.filter(([x, y]) => B.some(([a, b]) => Math.hypot(a - x, b - y) < 2)).length   // (of the map's units; the file holds whole ones, and a pair's orbs hang 4 and more from their ground)
  assert.equal(new Set(want.map(String)).size, want.length, "a pair is one dot")
  assert.ok(D.length >= 150 && D.length <= 260, `${D.length} dots: enough to be the map, few enough for one small file`)
  assert.ok(near(D, want) >= 0.95 * D.length, `${near(D, want)} of the outline's ${D.length} dots stand on one the app draws`)
  assert.ok(near(want, D) >= 0.95 * want.length, `${near(want, D)} of the ${want.length} the app draws stand on one of the outline's`)
})

test("every dot is a place the map will show: in the gi each one, without it all but the few places that need a gi", () => {
  const shown = (rs) => { const a = ratingApp(ROOT + "source/quartz/static/neural", rs, { live: false }); return a.nodes.filter((n) => n.rep && a.rsAllows(n)).map((n) => [n.x, n.z ? n.y + n.z * n.h : n.y]) }
  const D = drawn(), without = (rs) => { const S = shown(rs); return D.filter(([x, y]) => !S.some(([a, b]) => Math.hypot(a - x, b - y) < 2)).length }
  assert.equal(without("gi"), 0, "a dot where no orb comes, in the ruleset a new player has")
  const n = without("nogi")   // (the page's file is one for every reader: it cannot know the ruleset. They leave with the outline's fade.)
  assert.ok(n > 0 && n <= 0.08 * D.length, `${n} of ${D.length} dots are places without the gi's own`)
})

test("the outline is framed as the map's first camera frames it", () => {
  const box = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number), { cx, cy, vw } = app.cam
  for (const [i, v] of [cx - vw / 2, cy - vw / 2, vw, vw].entries()) assert.ok(Math.abs(box[i] - v) < 5, `viewBox ${i}: ${box[i]} against the camera's ${v.toFixed(1)}`)
})

test("a page pays less than 1 kB for it, compressed, and the script stays inside prescript.js's line", () => {
  const { transformSync } = createRequire(ROOT + "source/package.json")("esbuild")
  const js = transformSync(`(function () {${transformSync(SCRIPT, { loader: "ts" }).code}})();`, { minify: true }).code   // (as componentResources.ts joins them)
  assert.ok(Buffer.byteLength(js) <= 290, `${Buffer.byteLength(js)} bytes of script: prescript.js held 2,765 before it and may hold 3,055 (budget_site.json)`)
  const gz = gzipSync(svg, { level: 9 }).length + gzipSync(js, { level: 9 }).length
  assert.ok(gz < 1000, `${gz} bytes`)
})

test("the build takes the script right after the loader's, whose rule for the page's colour it goes before", () => {
  const layout = readFileSync(ROOT + "source/quartz.layout.ts", "utf8")
  assert.match(layout, /import \w+ from "\.\/quartz\/opening\.inline"/)
  assert.match(layout, /Component\.NeuralMount\(\),[^\n]*\n\s*[^\n]*beforeDOMLoaded: opening/)
})
