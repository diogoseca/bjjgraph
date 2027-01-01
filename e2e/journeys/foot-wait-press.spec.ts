import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** A PRESS AT THE DRAWER'S OPEN IS THE DRAWER'S, AND THE DRAWER IS DRAWN (v1.401.0; D2 re-ruled by the orchestrator, 14 Dec 2026:
 * "a drawer that a player opened must be drawn and take presses at once").
 *
 * Until the re-ruling the drawer's first open waited for its foot's rules (D2: they rode in the deferred app/belt-art.js, and
 * the opened drawer was laid out at opacity 0 and took no press, `data-foot-wait`, for up to 4 s). This file pinned what a press
 * did during that wait. The wait, its shield and its 4 s timer are gone: the foot's rules are eager again (helmet.html) and only
 * the belt's DRAWING is deferred (D1). What a player gets now, on the served build with app/belt-art.js held (it never lands
 * until released), so the module cannot be what draws the drawer:
 *   1440x900 by mouse and 390x844 by touch: the drawer opened by the logo is drawn at once (no ancestor at opacity 0, no
 *   `data-foot-wait`); a press made at once inside its box lands in the drawer (on the drawer or a control in it), never on the
 *   map below it: the drawer stays open and the map stays where it was. Released, the drawing lands into the open drawer.
 *   AND INTO THE PRACTICE CARD (1440x900 by mouse, 390x631 by touch): the map's player, then the goal slab, open the drawer on Master the
 *   game's card, drawn at once and up; a press made at once inside the drawer lands in it and folds no card: the card is still
 *   up, the session kept; released, the card is the one the play opened.
 * REMOVED BY THE RE-RULING (each named in the PR body with what replaced it): "the drawer is open and waiting" (now: open and
 * drawn), "the press lands on the waiting drawer" (now: in the drawer, on it or on a control), "released, the wait ends" (now:
 * released, the drawing lands into the open drawer).
 * Red-proof (each built into the bundle, the served sha256 checked, this file run, the source restored with cmp; recorded in
 * the archive entry, v1.401.0):
 *   W1 the wait brought back alone (`applyDeckVisibility` holds the opened drawer at opacity 0 while belt-art.js is on its way,
 *      helmet.html's shield back; the foot's rules still eager) → every test RED at "drawn at once".
 *   W2 D2 whole (the build before the re-ruling, 3e8435319: the foot's rules in belt-art.js, the wait, the shield, the guard)
 *      → every test RED at "drawn at once".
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

/** the drawer's state and what a press at (x, y) would land on, read in one evaluate: `drawn` is on screen with no ancestor at
 *  opacity 0 and no wait marked */
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const a = (window as W).__neural, d = document.querySelector(".ng-drill") as HTMLElement, r = d.getBoundingClientRect()
  let op = 1; for (let e: HTMLElement | null = d; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity)
  const hit = document.elementFromPoint(x, y) as HTMLElement | null
  return {
    open: !!a.deckShown, drawn: d.getClientRects().length > 0 && op > 0.01 && !d.hasAttribute("data-foot-wait"), landed: !!a._beltArt, inside: x > r.left && x < r.right && y > r.top && y < r.bottom,
    hit: hit === d ? "the drawer" : hit && d.contains(hit) ? "a control in the drawer" : hit ? hit.tagName.toLowerCase() : null,
    place: a.currentPos, staged: a._roam ? "roam" : a.paused ? "held" : "live",
  }
}, [x, y])

async function pressAtOnce(page: Page, x: number, y: number, press: () => Promise<void>, how: string) {
  const before = await at(page, x, y)
  expect([before.open, before.drawn, before.landed, before.inside], `drawn at once (${how}): the drawer is open and drawn on the press that opened it, the module still held, the point inside its box`).toEqual([true, true, false, true])
  expect(["the drawer", "a control in the drawer"], `the press lands in the drawer, never on the map below (${how}): ${before.hit}`).toContain(before.hit)
  await press()
  await page.waitForTimeout(250)
  const after = await at(page, x, y)
  expect(after.open, `the drawer stays open (${how}): the map's press never closed it`).toBe(true)
  expect([after.place, after.staged], `the map stays where it was (${how}): nothing under the drawer was pressed`).toEqual([before.place, before.staged])
  return after
}
/** released, the drawing lands into the drawer, still open: the foot's avatar wears its belt */
async function release(page: Page, j: ReturnType<typeof journey>) {
  j.releasePayload("app/belt-art.js")
  await expect(page.locator(".ngAcctChip .ng-you-av .ng-belt-art"), "released, the drawing lands into the open drawer").toHaveCount(1, { timeout: 30_000 })
  expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "released, the drawer is still open").toBe(true)
}

test.describe("1440x900 by mouse", () => {
  test("the drawer opened is drawn at once, and a press made at once inside it is the drawer's: it stays open, the map is not pressed", async ({ page }) => {
    const j = await boot(page)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "the logo opened the drawer" }).toBe(true)
    const [x, y] = [180, 450]
    await pressAtOnce(page, x, y, () => page.mouse.click(x, y), "a click")
    await release(page, j)
  })
})

test.describe("390x844 by touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test("the drawer opened is drawn at once, and a tap made at once inside it is the drawer's: it stays open, the map is not pressed", async ({ page }) => {
    const j = await boot(page)
    const logo = await page.evaluate(() => { const r = document.querySelector(".ng-logo")!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })
    await page.touchscreen.tap(logo[0], logo[1])
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "a touch on the logo opened the drawer" }).toBe(true)
    const [x, y] = [195, 420]
    await pressAtOnce(page, x, y, () => page.touchscreen.tap(x, y), "a tap")
    await release(page, j)
  })
})

/** the map's player, then today's session at the drawer's foot: the drawer stands on Master the game's card (until v1.440.0 the map's small play opened it there straight) */
async function playIntoCard(page: Page, touch: boolean) {
  for (const sel of ["[data-map-player]", '[data-goal-slab] [data-b="due"]']) {
    await expect(page.locator(sel), `premise: ${sel} stands there`).toBeVisible()
    const p = await page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, sel)
    if (touch) await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1])
  }
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a.deckShown && !!a._practiceInDrawer() }), { message: "premise: the drawer stands on the practice card", timeout: 15_000 }).toBe(true)
}
const cardUp = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, d = document.querySelector(".ng-drill") as HTMLElement
  return { card: !!a._practiceInDrawer(), page: d.hasAttribute("data-practice-page"), session: !!(a._session && a._session.practice) }
})

for (const [label, viewport, touch, pt] of [["1440x900 by mouse", { width: 1440, height: 900 }, false, [180, 450]], ["390x631 by touch", { width: 390, height: 631 }, true, [195, 420]]] as const) {
  test.describe(`${label}, the practice card`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`the drawer opened on the practice card is drawn at once, and a press made at once inside it folds nothing (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await boot(page)
      await playIntoCard(page, touch)
      const [x, y] = pt
      await pressAtOnce(page, x, y, () => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)), touch ? "a tap on the card's drawer" : "a click on the card's drawer")
      expect(await cardUp(page), "the practice card is still up: a press made at the open folded nothing").toEqual({ card: true, page: true, session: true })
      await release(page, j)
      expect(await cardUp(page), "released, the drawer shows the card the play opened").toEqual({ card: true, page: true, session: true })
    })
  })
}
