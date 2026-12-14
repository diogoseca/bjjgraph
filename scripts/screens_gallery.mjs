#!/usr/bin/env node
/**
 * EVERY SCREEN: assemble the dev hub's gallery (SCREENS1) from the inventory and the last capture.
 *
 *   node scripts/screens_gallery.mjs            # after `npm run screens:capture`; `npm run screens` runs both
 *
 * Reads e2e/screens/inventory.json (every surface a player can reach, derived from the build inputs) and the capture's
 * results in screens-out/results/. Writes forward/every-screen/manifest.json and copies the pictures into
 * forward/every-screen/shots/, removing any picture no row names. The forward build copies forward/ whole, so the
 * pictures reach /dev/every-screen/ on a deploy WITHOUT a capture running in the deploy.
 *
 * For each row it also records whether a journey reaches it. "Reaches" is TEXTUAL: a spec under e2e/journeys/ or
 * e2e/gen/ names the row's marker (its data-* attribute or class), one of its openers, or its address (for a page shown
 * without JavaScript, only a spec that turns JavaScript off counts: a journey that boots the same address sees the app,
 * not that page). A row no spec names is marked "no journey reaches this"; a row with NOTHING to search for (no marker,
 * no opener, no address: an email, a Function's page) is "not judged", never "no journey", so the count says only
 * what was looked for. That is a claim about the specs' text, not a run: a spec can name a marker without showing the
 * screen.
 *
 * NEVER SILENT: it prints surfaces / captured / not captured / no journey / no route, and FAILS:
 *   - on zero captured;
 *   - on an inventory row with no result for a size, unless SCREENS_ALLOW_MISSING=1, for a partial run assembled on
 *     purpose (those then read "not captured: never run");
 *   - on a pictures folder over its budget (BUDGET_BYTES below; scripts/check_dev_hub_private.py gates the same figure).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const OUT = resolve(ROOT, process.env.SCREENS_OUT || "screens-out")
const DEST = join(ROOT, "forward/every-screen"), DEST_SHOTS = join(DEST, "shots")
const SIZES = ["phone", "desktop"]
/** The committed pictures' budget. Sized from the SCREENS1 sizing probe (about 40-50 kB a row at both sizes) for up to
 *  ~250 rows; a larger inventory needs a smaller desktop width (720 measured 30-37 kB a row) before this moves. */
export const BUDGET_BYTES = 12_000_000

const fail = (msg) => { console.error(`screens_gallery: FAIL: ${msg}`); process.exit(1) }
const inv = JSON.parse(readFileSync(join(ROOT, "e2e/screens/inventory.json"), "utf8"))
if (!inv.rows?.length) fail("the inventory has no rows")

// ---- the journeys' text, once ----------------------------------------------------------------------------------------
const specFiles = []
for (const dir of ["e2e/journeys", "e2e/gen"]) {
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.spec\.ts$/.test(f) && specFiles.push(p) } }
  if (existsSync(join(ROOT, dir))) walk(join(ROOT, dir))
}
if (!specFiles.length) fail("no spec files found under e2e/journeys or e2e/gen: the coverage column would be empty, not true")
const specText = specFiles.map((f) => [f.slice(ROOT.length + 1), readFileSync(f, "utf8")])
const noJsSpecs = specText.filter(([, text]) => /javaScriptEnabled:\s*false/.test(text))
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** The specs that name this row's address, followed by a quote, a query, a hash, a space or the end (so /terms is not
 *  /termsX). Only where the address IS the screen: a page shot without JavaScript (`via: static`) counts only specs that
 *  turn JavaScript off, a file a machine reads (`via: url`, For machines) any spec; an app screen or a rendered email is
 *  not reached by naming the address its app boots at. */
const byAddress = (row, via) => {
  if (!row.url || !row.url.startsWith("/")) return null
  const pool = via === "static" ? noJsSpecs : via === "url" && row.area === "For machines" ? specText : null
  if (!pool) return null
  const re = new RegExp(esc(row.url) + "(?=[\"'`?#\\s)]|$)")
  return pool.filter(([, text]) => re.test(text)).map(([f]) => f)
}
/** The marker's own tokens: `[data-x]` -> data-x, `.ng-y` -> ng-y; ids and canvas markers by their name. */
const tokensOf = (row) => {
  const t = new Set()
  for (const m of String(row.marker || "").matchAll(/\[([a-zA-Z][\w-]*)|\.([a-zA-Z][\w-]+)|#([a-zA-Z][\w-]+)|canvas:([\w.]+)/g)) t.add(m[1] || m[2] || m[3] || m[4])
  for (const o of row.openers || []) if (o && o.length > 4) t.add(o)
  return [...t].filter((x) => x.length > 3)
}

// ---- results ---------------------------------------------------------------------------------------------------------
const results = new Map()
if (existsSync(join(OUT, "results"))) for (const f of readdirSync(join(OUT, "results")).filter((f) => f.endsWith(".json"))) {
  const r = JSON.parse(readFileSync(join(OUT, "results", f), "utf8")); results.set(`${r.id}.${r.size}`, r)
}

mkdirSync(DEST_SHOTS, { recursive: true })
const keep = new Set(), rows = [], missing = []
let shotVersion = null, shotCommit = null, shotBundle = null, shotAt = null
for (const row of inv.rows) {
  const shots = {}
  for (const size of SIZES) {
    const r = results.get(`${row.id}.${size}`)
    if (!r) { missing.push(`${row.id}.${size}`); shots[size] = { notCaptured: "never run" }; continue }
    if (r.status === "captured") {
      copyFileSync(join(OUT, "shots", r.file), join(DEST_SHOTS, r.file)); keep.add(r.file)
      shots[size] = { file: `shots/${r.file}`, w: r.w, h: r.h, bytes: r.bytes, via: r.via }
      if (!shotAt || r.at > shotAt) { shotAt = r.at; shotVersion = r.version; shotCommit = r.commit; shotBundle = r.bundle }
    } else shots[size] = { notCaptured: r.reason }
  }
  const tokens = tokensOf(row), viaAddress = byAddress(row, SIZES.map((z) => shots[z].via).find(Boolean))
  const by = [...new Set([...specText.filter(([, text]) => tokens.some((t) => text.includes(t))).map(([f]) => f), ...(viaAddress || [])])]
  const judged = tokens.length > 0 || viaAddress !== null
  rows.push({ id: row.id, area: row.area, name: row.name, reach: row.reach, needs: row.needs || "", drawnBy: row.drawnBy || "",
    route: row.route, routeNote: row.routeNote || "", viewport: row.viewport || "both", notes: row.notes || "",
    journey: judged ? { reached: by.length > 0, by: by.slice(0, 5), count: by.length } : { reached: null, by: [], count: 0, why: "nothing to search for: no marker, opener or address" }, shots })
}
for (const f of readdirSync(DEST_SHOTS)) if (!keep.has(f)) rmSync(join(DEST_SHOTS, f))

const captured = rows.filter((r) => SIZES.some((s) => r.shots[s].file)).length
const shotsCaptured = rows.reduce((n, r) => n + SIZES.filter((s) => r.shots[s].file).length, 0)
const counts = {
  surfaces: rows.length,
  captured, notCaptured: rows.length - captured,
  shots: rows.length * SIZES.length, shotsCaptured, shotsNotCaptured: rows.length * SIZES.length - shotsCaptured,
  noJourney: rows.filter((r) => r.journey.reached === false).length,
  notJudged: rows.filter((r) => r.journey.reached === null).length,
  noRoute: rows.filter((r) => r.route !== "visible").length,
  specsRead: specFiles.length,
}
const bytes = readdirSync(DEST_SHOTS).reduce((n, f) => n + statSync(join(DEST_SHOTS, f)).size, 0)
writeFileSync(join(DEST, "manifest.json"), JSON.stringify({ shotVersion, shotCommit, shotBundle, shotAt, counts, budgetBytes: BUDGET_BYTES, bytes, rows }, null, 1) + "\n")

console.log(`screens_gallery: ${counts.surfaces} surfaces; captured ${counts.captured} (${counts.shotsCaptured} of ${counts.shots} pictures), not captured ${counts.notCaptured}; no journey ${counts.noJourney}, not judged ${counts.notJudged} (${counts.specsRead} specs read); no route ${counts.noRoute}`)
console.log(`screens_gallery: pictures ${readdirSync(DEST_SHOTS).length} files, ${bytes.toLocaleString("en")} B of ${BUDGET_BYTES.toLocaleString("en")} B; shot from v${shotVersion} ${String(shotCommit).slice(0, 9)} (bundle ${shotBundle})`)
if (!captured) fail("zero rows captured")
if (missing.length && process.env.SCREENS_ALLOW_MISSING !== "1") fail(`${missing.length} row-size(s) have no result (run the capture first, or SCREENS_ALLOW_MISSING=1 for a partial gallery): ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? ", ..." : ""}`)
if (bytes > BUDGET_BYTES) fail(`the pictures take ${bytes} B, over the ${BUDGET_BYTES} B budget`)
