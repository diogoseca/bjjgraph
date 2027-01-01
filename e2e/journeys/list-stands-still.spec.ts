import { expect, test, type Page } from "@playwright/test"
import { journey, type Journey } from "../dsl"

/**
 * A LIST SOMEBODY IS LOOKING AT STANDS STILL (v1.440.2): what comes late neither moves its rows nor takes one from under a finger.
 *
 * The drawer's list is built from nothing each time it is drawn, so a row is a new element after it: a button that went down on the old one and comes up on the new one is no
 * click. Most late files wait for the end of a press (`_afterPress`); the curriculum did not, and neither did the word that the Systems had not come. And a search had a line
 * over its results for each file still on its way: as the file landed its line went, and every row moved up by 30 px, under a finger already on its way down.
 *
 * Each file is held back and let go at the moment that is asked about. What is measured is where the rows stand, to the pixel, and what a press on the measured spot opens.
 * NOT CAUGHT HERE: rows that the late names or Systems themselves add or put in another order. "half guard" has the same rows before and after both.
 * MUTANTS: neural_app_mutants.mjs, `list-*`.
 */
type W = any
const LIST = ".ng-learning-list", ROW = `${LIST} [data-search-row="Positions/Half-Guard"]`, READY = '[data-reader][data-reader-ready="true"]'
const NAMES = "aliases.json", SYSTEMS = "systems-index.json"
const fails = (page: Page, file: string) => page.evaluate((file) => (window as W).__neural[file === "aliases.json" ? "_aliasesFailed" : "_systemsError"] === true, file)
const opened = (page: Page) => page.evaluate((READY) => document.querySelector(READY)?.getAttribute("data-reader-path") || "", READY)
/** Where the first rows and the heading over them stand: id and the edges of each, in px. */
const places = (page: Page) => page.evaluate((LIST) => [...document.querySelectorAll(LIST + " [data-search-row]")].slice(0, 8).map((e) => { const r = e.getBoundingClientRect(); return `${e.getAttribute("data-search-row")} ${r.top.toFixed(1)}-${r.bottom.toFixed(1)}` }), LIST)
const middle = async (page: Page) => { const b = (await page.locator(ROW).first().boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const }

/** The search opened and "half guard" typed, the drawer come to rest. */
async function search(page: Page, j: Journey, touch: boolean) {
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 }); await j.dismissReward() // on a phone the notice of the harness visitor's patch lies over the first row
  if (touch) { const b = (await page.locator(".ng-search").boundingBox())!; await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2) } else await j.clickByMouse(".ng-search", "the search icon")
  await expect(page.locator(".ng-explorer-search input")).toBeFocused(); await page.keyboard.type("half guard")
  await expect(page.locator(ROW).first()).toBeVisible({ timeout: 30_000 })
  let was = ""; await expect.poll(async () => { const now = (await places(page)).join(); const same = now === was; was = now; return same }, { message: "premise: the drawer stands", intervals: [120] }).toBe(true)
}

for (const [w, h, touch] of [[390, 691, true], [320, 568, true], [1440, 900, false]] as const) test.describe(`${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })
  const press = (page: Page, [x, y]: readonly [number, number]) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))

  for (const [file, what] of [[NAMES, "the other names"], [SYSTEMS, "the Systems"]] as const) test(`${w}: ${what} land, no row moves, and a press on its way finds its row`, async ({ page }) => {
    const j = journey(page); await j.boot("/Positions/Mount/Top", { payloads: { [file]: { never: true } } }); await search(page, j, touch)
    const mark = file === NAMES ? "[data-alias-status]" : "[data-systems-status]", was = await places(page), at = await middle(page)
    expect(was.length, "premise: rows to look at").toBe(8); expect(await page.evaluate((file) => { const a = (window as W).__neural; return file === "aliases.json" ? !!a._aliasesReady : !!a.systems?.length }, file), "premise: the file is still on its way").toBe(false)
    await page.evaluate(() => { const a = (window as W).__neural, was = a.renderExplorer; (window as W).__drawn = 0; a.renderExplorer = function (...x: any[]) { (window as W).__drawn++; return was.apply(this, x) } })
    j.releasePayload(file)
    await expect.poll(() => page.evaluate(() => (window as W).__drawn), { message: "premise: the file came, and the list was drawn again for it" }).toBeGreaterThan(0)
    await expect(page.locator(`${LIST} ${mark}`), "premise: nothing says any more that it is on its way").toHaveCount(0)
    expect(await places(page), `${what} came: every row stands where it stood`).toEqual(was)
    await press(page, at); await expect.poll(() => opened(page), { message: "the press on the spot measured before opens the row that was there" }).toMatch(/\/Positions\/Half-Guard/)
  })

  test(`${w}: neither comes: the heading says so, no row moves, and one Retry brings both`, async ({ page }) => {
    let well = false, asked = 0
    const j = journey(page); let go!: () => void; const held = new Promise<void>((ok) => { go = ok })
    await j.boot("/Positions/Mount/Top", { beforeNavigate: async () => { for (const file of [NAMES, SYSTEMS]) await page.route(new RegExp("/" + file.replace(".", "\\.")), async (route) => { asked++; if (well) return route.fallback(); await held; return route.fulfill({ status: 503, body: "" }) }) } })
    await search(page, j, touch); const was = await places(page), more = page.locator(`${LIST} [data-search-late]`)
    await expect(more, "while both are on their way the heading says that more comes").toHaveText("Loading more…")
    if (!touch) await page.mouse.move(...(await middle(page))) // a mouse that rests on the list does not keep the word from it
    go()
    await expect.poll(async () => [await fails(page, NAMES), await fails(page, SYSTEMS)], { message: "premise: neither came" }).toEqual([true, true])
    await expect(more, "...and then that some are missing").toContainText("missing"); await expect(more).toBeVisible(); expect(await places(page), "the failure moves no row").toEqual(was)
    const box = await page.evaluate((LIST) => { const e = document.querySelector(LIST + " [data-search-late]")!, r = e.querySelector("button")!.getBoundingClientRect(), l = document.querySelector(LIST)!.getBoundingClientRect(); return { in: r.left >= l.left && r.right <= l.right, x: r.left + r.width / 2, y: r.top + r.height / 2, tall: r.height } }, LIST)
    expect(box.in, "its Retry is whole in the list").toBe(true); well = true; const before = asked
    await press(page, [box.x, box.y]); await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return [!!a._aliasesReady, !!a.systems?.length] }), { message: "one press brings both" }).toEqual([true, true])
    expect(asked, "premise: asked again").toBeGreaterThan(before); if (!touch) await page.mouse.move(w - 20, h - 20)
    await expect(more, "and nothing is said any more").toHaveCount(0); expect(await places(page), "...with every row where it stood").toEqual(was)
  })
})

// THE KEYS WALK THE RESULTS, not what the heading says over them: a word there with a result's mark took the first ↓ and the Enter, and nothing opened.
for (const [when, says] of [["files are on their way", "Loading more…"], ["some did not come", "missing"], ["all came", ""]] as const) test(`1440: ${when}: the keys find the first row`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = journey(page), never = { payloads: { [NAMES]: { never: true }, [SYSTEMS]: { never: true } } }
  const none = { beforeNavigate: async () => { for (const file of [NAMES, SYSTEMS]) await page.route(new RegExp("/" + file.replace(".", "\\.")), (route) => route.fulfill({ status: 503, body: "" })) } }
  await j.boot("/Positions/Mount/Top", says === "" ? {} : says === "missing" ? none : never); await search(page, j, false)
  const on = () => page.evaluate(() => { const e = document.activeElement!; return e.getAttribute("data-search-row") || e.tagName })
  if (says) await expect(page.locator(LIST).getByText(says), `premise: ${when}`).toBeVisible({ timeout: 20_000 })
  else await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a._aliasesReady && !!a.systems?.length }), { message: "premise: all came" }).toBe(true)
  if (says === "missing") await expect.poll(async () => [await fails(page, NAMES), await fails(page, SYSTEMS)], { message: "premise: neither came" }).toEqual([true, true])
  await page.keyboard.press("ArrowDown"); expect(await on(), `${when}: ↓ from the box goes to the first row`).toBe("Positions/Half-Guard")
  await page.keyboard.press("ArrowUp"); expect(await on(), "...and ↑ back to the box").toBe("INPUT")
  await page.keyboard.press("Enter"); await expect.poll(() => opened(page), { message: `${when}: Enter in the box opens the first result` }).toMatch(/\/Positions\/Half-Guard/)
})

// A BUTTON THAT IS DOWN KEEPS ITS ROW. By mouse: the press can be held for as long as the file needs.
test.describe("a press held while a file lands", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  for (const how of ["the curriculum comes", "the Systems do not come"] as const) test(`${how}: the row opens all the same`, async ({ page }) => {
    const j = journey(page), late = how === "the curriculum comes"; let go!: () => void; const held = new Promise<void>((ok) => { go = ok })
    await j.boot("/Positions/Mount/Top", late ? { payloads: { "curriculum.json": { never: true } } } : { beforeNavigate: async () => { await page.route(/\/systems-index\.json/, async (route) => { await held; await route.fulfill({ status: 503, body: "" }) }) } })
    await search(page, j, false); if (late) await expect(page.locator(`${LIST} [data-alias-status], ${LIST} [data-systems-status]`), "premise: nothing else is on its way").toHaveCount(0)
    const [x, y] = await middle(page), there = () => page.evaluate((late) => { const a = (window as W).__neural; return late ? !!a.curriculum : !!a._systemsError }, late)
    await page.mouse.move(x, y); expect(await there(), "premise: not yet").toBe(false); await page.mouse.down()
    if (late) j.releasePayload("curriculum.json"); else go()
    await expect.poll(there, { message: "premise: it landed under the press" }).toBe(true); await page.waitForTimeout(200); await page.mouse.up()
    await expect.poll(() => opened(page), { message: `${how} while the button is down: the press still opens its row` }).toMatch(/\/Positions\/Half-Guard/)
  })
})
