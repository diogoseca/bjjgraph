import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** A PRESS INSIDE THE WAITING DRAWER STAYS THE DRAWER'S (v1.401.0, D2's fall-through; LAB BELT SEARCH, the orchestrator's item 3).
 *
 * The drawer's first open waits for its foot's rules (D2, `data-foot-wait`, helmet.html; belt-sheet.spec.ts): laid out at opacity
 * 0 and taking no press until app/belt-art.js lands, 4 s at most. It took no press by giving the drawer AND its contents
 * `pointer-events:none`, so a press inside its box went through it to the map below: the canvas, whose press closes an open drawer
 * (`if (pane()) this.setDeckOpen(false, 1)`, the map's pointerup in `attachInput`) and may stage a place under it. A player who
 * opened the drawer and pressed into it at once shut it again, before ever seeing it.
 * What a player gets now, on the served build with the module held (the wait made long):
 *   1440x900 by mouse and 390x844 by touch: the drawer opened by the logo and still waiting, a press inside its box lands on the
 *   drawer itself (no control in it: its contents still take no press), so the map never hears it: the drawer stays open and the
 *   map stays where it was; released, the drawer shows, open.
 * THE SHIELD (helmet.html): the waiting drawer keeps its own pointer events (`pointer-events:none` now holds for its contents
 * only), and the drawer's own pointerdown never reaches the map (`attachInput`'s overlay stop, as for every press on the open
 * drawer).
 * Red-proof (applied to helmet.html, rebuilt, this file run, restored; recorded in the archive entry, v1.401.0):
 *   F1 the shield removed (`.ng-drill[data-foot-wait]` back in the pointer-events:none rule) → both tests RED at "the press
 *      lands on the waiting drawer, not on the map below" (elementFromPoint: the <canvas>), and with that claim set aside, at
 *      "the drawer stays open" (the map's press closed it). The build before the shield is F1's.
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")
const HELD = { "app/belt-art.js": { never: true } }

async function boot(page: Page) {
  const { ratingFixture } = await import("../../tests/_rating_fixture.mjs")
  const fx = ratingFixture(SERVED)
  const blob = JSON.parse(JSON.stringify(fx.blob))
  blob.belts = { won: {}, lvl: { n: 7, t: 1 } }
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page)
  await j.boot("/", { initialState: blob, payloads: HELD })
  await expect.poll(() => page.evaluate(() => {
    const x = (window as W).__neural
    return !!(x && x.nodes && x.nodes.length && x.flashcards && x.flashcards.decks && x.curriculum && x._progressLoaded)
  }), { timeout: 60_000, message: "graph, decks and progress in" }).toBe(true)
  return j
}

/** the drawer's state and what a press at (x, y) would land on, read in one evaluate */
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const a = (window as W).__neural, d = document.querySelector(".ng-drill") as HTMLElement, r = d.getBoundingClientRect()
  const hit = document.elementFromPoint(x, y) as HTMLElement | null
  return {
    open: !!a.deckShown, waiting: d.hasAttribute("data-foot-wait"), landed: !!a._beltArt, inside: x > r.left && x < r.right && y > r.top && y < r.bottom,
    hit: hit === d ? "the drawer" : hit && d.contains(hit) ? "a control in the drawer" : hit ? hit.tagName.toLowerCase() : null,
    place: a.currentPos, staged: a._roam ? "roam" : a.paused ? "held" : "live",
  }
}, [x, y])

async function pressInside(page: Page, x: number, y: number, press: () => Promise<void>, how: string) {
  const before = await at(page, x, y)
  expect([before.open, before.waiting, before.landed, before.inside], `premise (${how}): the drawer is open and waiting, the module held, the point inside its box`).toEqual([true, true, false, true])
  // soft, so a build without the shield still shows what its press does (F1: the canvas, then the drawer shut)
  expect.soft(before.hit, `the press lands on the waiting drawer, not on the map below (${how})`).toBe("the drawer")
  await press()
  await page.waitForTimeout(250)
  const after = await at(page, x, y)
  expect(after.open, `the drawer stays open (${how}): the map's press never closed it`).toBe(true)
  expect([after.place, after.staged], `the map stays where it was (${how}): nothing under the drawer was pressed`).toEqual([before.place, before.staged])
  return after
}

test.describe("1440x900 by mouse", () => {
  test("a press inside the waiting drawer is the drawer's: it stays open, the map is not pressed", async ({ page }) => {
    const j = await boot(page)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "the logo opened the drawer" }).toBe(true)
    const [x, y] = [180, 450]
    await pressInside(page, x, y, () => page.mouse.click(x, y), "a click")
    j.releasePayload("app/belt-art.js")
    await expect.poll(() => page.evaluate(() => (document.querySelector(".ng-drill") as HTMLElement).hasAttribute("data-foot-wait")), { message: "released, the wait ends", timeout: 30_000 }).toBe(false)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "released, the drawer shows, still open").toBe(true)
  })
})

test.describe("390x844 by touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test("a tap inside the waiting drawer is the drawer's: it stays open, the map is not pressed", async ({ page }) => {
    const j = await boot(page)
    const logo = await page.evaluate(() => { const r = document.querySelector(".ng-logo")!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })
    await page.touchscreen.tap(logo[0], logo[1])
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "a touch on the logo opened the drawer" }).toBe(true)
    const [x, y] = [195, 420]
    await pressInside(page, x, y, () => page.touchscreen.tap(x, y), "a tap")
    j.releasePayload("app/belt-art.js")
    await expect.poll(() => page.evaluate(() => (document.querySelector(".ng-drill") as HTMLElement).hasAttribute("data-foot-wait")), { message: "released, the wait ends", timeout: 30_000 }).toBe(false)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "released, the drawer shows, still open").toBe(true)
  })
})
