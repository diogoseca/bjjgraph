/**
 * EVERY SCREEN: the capture (SCREENS1). Config, port and commands: e2e/playwright.screens.config.ts.
 *
 * One test per inventory row and size. A row's recipe (e2e/screens/recipes.ts) drives the BUILT app to that state through
 * the journeys' own DSL: seeded players, test mode, off-origin requests aborted. The page is then settled, its marker
 * checked and the viewport shot. The picture is re-encoded to webp inside Chromium, so the tool needs no new dependency.
 *
 * NEVER SILENT. Every row and size ends as ONE result file in screens-out/results/:
 *   - captured, with the bytes and how it was reached:
 *       `presses`: a player's own presses;
 *       `url`: an address a player can open;
 *       `internal`: an internal call, for a screen no press reaches, so the owner can see what a player cannot);
 *       `fault`: a failure injected (a payload refused, a module blocked), for loading and error states;
 *       `static`, `render`: the no-JS document; an email or a Function's page through its own code;
 *   - or not captured, with the reason. The reason is one of: no recipe was written (the inventory says why), the recipe
 *     said the state cannot be reached here (`unreachable(...)`), the recipe failed (its first error line), or the
 *     row's marker never showed.
 * A marker and the row's words are checked twice: when the recipe is done, and again just before the shot (a passing state
 * must still be on screen when it is photographed). A failure's whole error goes to the log; the result keeps its first line.
 * The test itself stays green for any of these, because it is a tool, not a gate. Its last test fails if NO row was
 * captured at all: a run that captured nothing must not read as a run that worked.
 *
 * RESUMABLE. A CAPTURED result is kept when it was shot from the SAME bundle (the sha of the served neural.js), unless
 * SCREENS_FORCE=1; a row not captured is tried again on every run. A run cut off by the build lock's 20-minute turn picks up where it stopped.
 */
import { expect, test, type Browser, type Page } from "@playwright/test"
import { createHash } from "node:crypto"
import { execSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { journey } from "../dsl"
import { Unreachable, type Ctx } from "./recipes"
import { recipes } from "./all-recipes"

const HERE = __dirname   // Playwright loads specs as CommonJS here (no "type": "module"), so no import.meta
const ROOT = resolve(HERE, "../..")
const OUT = resolve(ROOT, process.env.SCREENS_OUT || "screens-out")
const RESULTS = join(OUT, "results"), SHOTS = join(OUT, "shots")
mkdirSync(RESULTS, { recursive: true }); mkdirSync(SHOTS, { recursive: true })

type Row = { id: string; area: string; name: string; marker?: string; expectText?: string; noRecipe?: string; viewport?: string }
const INVENTORY = JSON.parse(readFileSync(join(HERE, "inventory.json"), "utf8")) as { rows: Row[] }
const ONLY = process.env.SCREENS_ONLY ? new RegExp(process.env.SCREENS_ONLY) : null
const ROWS = INVENTORY.rows.filter((r) => !ONLY || ONLY.test(r.id))
const FORCE = process.env.SCREENS_FORCE === "1"

/** The two sizes the owner asked for. `out` is the committed picture's width; q is the webp quality (measured: ~15 kB a
 *  phone shot and ~21-32 kB a desktop shot at these settings, SCREENS1's sizing probe). */
export const SIZES = [
  { key: "phone", width: 390, height: 631, touch: true, out: 390, q: 0.65 },
  { key: "desktop", width: 1440, height: 900, touch: false, out: 960, q: 0.65 },
] as const

const BUNDLE = (() => {
  const f = join(ROOT, "source/public/static/neural/app/neural.js")
  return existsSync(f) ? createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 16) : "none"
})()
const VERSION = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version as string
const COMMIT = (() => { try { return execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim() } catch { return "unknown" } })()

/** Re-encode a PNG to webp at a capped width, inside Chromium (canvas.toDataURL), in a context of its own. */
async function toWebp(browser: Browser, png: Buffer, width: number, q: number) {
  const ctx = await browser.newContext()
  try {
    const p = await ctx.newPage()
    await p.setContent("<!doctype html><title>encode</title>")
    const r = await p.evaluate(async ({ b64, width, q }) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode()
      const s = Math.min(1, width / img.width), c = document.createElement("canvas")
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
      const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height)
      const url = c.toDataURL("image/webp", q)
      return { type: url.slice(5, url.indexOf(";")), w: c.width, h: c.height, b64: url.slice(url.indexOf(",") + 1) }
    }, { b64: png.toString("base64"), width, q })
    if (r.type !== "image/webp") throw new Error(`this Chromium encoded ${r.type}, not webp`)
    return { buf: Buffer.from(r.b64, "base64"), w: r.w, h: r.h }
  } finally { await ctx.close() }
}

function write(id: string, size: string, rec: Record<string, unknown>) {
  writeFileSync(join(RESULTS, `${id}.${size}.json`), JSON.stringify({ id, size, bundle: BUNDLE, version: VERSION, commit: COMMIT, at: new Date().toISOString(), ...rec }, null, 1) + "\n")
}
function kept(id: string, size: string): boolean {
  const f = join(RESULTS, `${id}.${size}.json`)
  if (FORCE || !existsSync(f)) return false
  // only a CAPTURED result is kept: a row that was not captured is tried again on every run (a recipe may have been written since)
  try { const r = JSON.parse(readFileSync(f, "utf8")); return r.bundle === BUNDLE && r.status === "captured" && existsSync(join(SHOTS, r.file)) } catch { return false }
}

/** A frame or two for the canvas, then wall time for CSS transitions (the slowest fade in the app is 0.6 s). */
async function settle(page: Page, ctx: Ctx) {
  if (ctx.j && await page.evaluate(() => !!(window as any).__neural).catch(() => false)) await ctx.j.advance(600)
  await page.waitForTimeout(700)
}

for (const size of SIZES) {
  test.describe(size.key, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: false })
    for (const row of ROWS) {
      test(row.id, async ({ page, browser }) => {
        if (kept(row.id, size.key)) { console.log(`[screens] ${row.id} ${size.key}: kept (same bundle)`); return }
        if (row.viewport === "touch-only" && size.key === "desktop" || row.viewport === "wide-only" && size.key === "phone") {
          write(row.id, size.key, { status: "not-captured", reason: `this surface exists only ${row.viewport === "touch-only" ? "on touch, narrow screens" : "on wide screens"}` })
          return
        }
        const recipe = recipes[row.id]
        if (!recipe) {
          write(row.id, size.key, { status: "not-captured", reason: row.noRecipe ? `no recipe: ${row.noRecipe}` : "no recipe written yet" })
          console.log(`[screens] ${row.id} ${size.key}: NOT CAPTURED (no recipe)`)
          return
        }
        const ctx: Ctx = { page, browser, size: size.key, touch: size.touch, width: size.width, height: size.height, j: null as any, row }
        try {
          const shotPage = (await recipe.run(ctx)) || page
          const marker = recipe.marker ?? row.marker, words = recipe.expectText ?? row.expectText
          if (marker && !marker.startsWith("canvas:"))
            await expect(shotPage.locator(marker).first(), `the marker ${marker} shows`).toBeVisible({ timeout: 15_000 })
          if (words)   // the state's own words, for a row whose state no selector tells apart (an email, a Function's page)
            await expect(shotPage.locator("body"), `the page says "${words}"`).toContainText(words, { timeout: 15_000 })
          await settle(shotPage, ctx)
          // AGAIN, after the settle: a passing state (a loading line, a busy button) can show for the first check and be
          // gone by the shot, and the picture would then be of the state after it under this row's name (SCREENS1 found
          // one: the busy "More new cards" button, already answered). It must still be there when the picture is taken.
          if (marker && !marker.startsWith("canvas:"))
            await expect(shotPage.locator(marker).first(), `the marker ${marker} still shows at the shot`).toBeVisible({ timeout: 1_000 })
          if (words)
            await expect(shotPage.locator("body"), `the page still says "${words}" at the shot`).toContainText(words, { timeout: 1_000 })
          const png = await shotPage.screenshot()
          const webp = await toWebp(browser, png, size.out, size.q)
          const file = `${row.id}.${size.key}.webp`
          writeFileSync(join(SHOTS, file), webp.buf)
          write(row.id, size.key, { status: "captured", via: recipe.via, file, w: webp.w, h: webp.h, bytes: webp.buf.length })
          console.log(`[screens] ${row.id} ${size.key}: captured via ${recipe.via} (${webp.buf.length} B)`)
        } catch (e: any) {
          const reason = e instanceof Unreachable ? `unreachable: ${e.message}` : `failed: ${String(e?.message || e).split("\n")[0].slice(0, 240)}`
          write(row.id, size.key, { status: "not-captured", reason, detail: String(e?.message || e).slice(0, 4000) })
          console.log(`[screens] ${row.id} ${size.key}: NOT CAPTURED (${reason})`)
          if (!(e instanceof Unreachable)) console.log(`[screens] ${row.id} ${size.key}: the whole error:\n${String(e?.stack || e?.message || e)}`)
        } finally {
          // a recipe's own contexts (a JavaScript-off page, a second visitor) go with its row: 300+ rows in one worker
          for (const cx of browser.contexts()) if (cx !== page.context()) await cx.close().catch(() => {})
        }
      })
    }
  })
}

test.describe("tally", () => {
  test("every recipe names an inventory row", () => {
    // a recipe whose id is not a row is a screen nobody will ever see in the gallery: a typo, or a row the merge dropped
    const ids = new Set(INVENTORY.rows.map((r) => r.id))
    const orphans = Object.keys(recipes).filter((id) => !ids.has(id))
    console.log(`[screens] recipes: ${Object.keys(recipes).length} written for ${ids.size} rows; ${orphans.length} name no row${orphans.length ? `: ${orphans.join(", ")}` : ""}`)
    expect(orphans, "recipes that name no inventory row").toEqual([])
  })
  test("at least one screen was captured", async () => {
    const all = readdirSync(RESULTS).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(RESULTS, f), "utf8")))
    const mine = all.filter((r) => ROWS.some((row) => row.id === r.id))
    const captured = mine.filter((r) => r.status === "captured").length
    console.log(`[screens] tally: ${ROWS.length} rows x ${SIZES.length} sizes = ${ROWS.length * SIZES.length} shots; captured ${captured}, not captured ${mine.length - captured}, no result ${ROWS.length * SIZES.length - mine.length}`)
    expect(captured, "a run that captured nothing is not a run that worked").toBeGreaterThan(0)
  })
})
