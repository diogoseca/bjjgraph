import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * U258 a (owner, 2026-12-07): "during Master the game, a click on the bare map leaves the sidebar alone. It does not close and
 * the session does not end." The exception to UXLAB #25 (a click outside the drawer closes it, pane-law.spec.ts), read by dev's
 * own predicate (`_practiceInDrawer`: a practice session shown in the drawer, no checkpoint, no deck). By mouse at 1440x900,
 * where the bare map stands beside the drawer (the tap router's close, `attachInput` `end`), and by touch at 390x844, where
 * the drawer covers all but a strip and a tap there is the drawer's own, consumed (`closeDeckIfStudying`).
 * THE CLAIMS, at each: the same press with the drawer on its list closes it (the premise: the press is one the map takes, not
 * one lost); with Master the game open the drawer stays, on Master the game, and the session is the one that was open.
 * MUTANTS (each red here by name after a clean control): the router's close without `_practiceInDrawer` ("by mouse: the
 * drawer stays"); `closeDeckIfStudying` without it ("by touch: the drawer stays"); the bare map's `_tapBackground` given a
 * session-ending decline (`_bareMap` ending the session: "the session is the one that was open").
 * A PRESS ON A PLACE (U258-R1, the reader's finding 1: the owner's "a click on the map" has no exception for a place): by mouse
 * at 1440x900 a press on a place beside Master the game's drawer is a press on the map, the drawer, its view and its session
 * left as they were, nothing staged and the place not selected (it used to go on to the place: `stageRollAt` ended the session
 * and the drawer shut with it). Mutant: the router's place branch without `_practiceInDrawer` ("a press on a place: the drawer
 * stays..."). A phone's press is the strip's, consumed before any place is read (the touch claim above covers it whole).
 */

type W = any
const state = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { shown: !!a.deckShown, practice: !!a._practiceInDrawer(), same: !!a._session && a._session === (window as W).__openSession }
})

/** A point of bare map outside the drawer: the canvas owns it and the app's own picker finds no node there. */
const barePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
  try {
    for (let y = 120; y < innerHeight - 120; y += 23) for (let x = innerWidth - 8; x > ex.right + 4; x -= 9) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
    }
    return null
  } finally { a._hover = was }
})

/** A place beside the drawer, not the board's own (either half): the canvas owns the point and the app's own picker finds it there. */
const placePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
  const own = new Set([a.currentPos, a.focusIdx].flatMap((i: number) => (i >= 0 ? [i, a.nodes[i].pi] : [])))
  try {
    for (let y = 120; y < innerHeight - 120; y += 13) for (let x = innerWidth - 8; x > ex.right + 4; x -= 7) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (a._hover && a._hover.idx >= 0 && !own.has(a._hover.idx)) return { at: [x, y] as [number, number], idx: a._hover.idx as number, path: a._nodeUrlPath(a._hover.idx) as string }
    }
    return null
  } finally { a._hover = was }
})

test.describe("by mouse, 1440x900: a place", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a press on a place beside Master the game's drawer is a press on the map: the drawer, its view and its session stay, nothing is staged (U258-R1)", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    await j.boot("/")
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await j.openCorridor({ allBelts: false })
    await expect.poll(() => state(page).then((s) => s.shown && s.practice), { message: "premise: Master the game is open in the drawer" }).toBe(true)
    expect(await page.evaluate(() => { (window as W).__openSession = (window as W).__neural._session; return !!(window as W).__openSession }), "premise: a session is open").toBe(true)
    await j.advance(1500)
    const place = await placePoint(page)
    expect(place, "premise: a place drawn beside the drawer, the map itself under it").not.toBeNull()
    await page.mouse.move(place!.at[0] - 20, place!.at[1] - 20); await page.mouse.move(...place!.at)
    expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return h ? h.idx : -1 }), "premise: the map names the place under the pointer").toBe(place!.idx)
    const staged = () => page.evaluate(() => (((window as W).__neural.beats || []) as any[]).filter((b) => b.beat === "roll_staged").length)
    const n0 = await staged()
    await page.mouse.click(...place!.at); await j.advance(600)
    const after = await page.evaluate((k) => { const a = (window as W).__neural; return { staged: a.focusIdx === k || a.currentPos === k, path: location.pathname } }, place!.idx)
    expect({ ...(await state(page)), staged: (await staged()) - n0, selected: after.staged, opened: after.path === place!.path },
      "a press on a place: the drawer stays, on Master the game, the session is the one that was open, nothing staged, the place not opened")
      .toEqual({ shown: true, practice: true, same: true, staged: 0, selected: false, opened: false })
    await expect(page.locator("[data-practice-page]"), "and Master the game's page is on screen").toBeVisible()
    expect(errors, "no page error").toEqual([])
  })
})

for (const touch of [false, true]) {
  test.describe(touch ? "by touch, 390x844" : "by mouse, 1440x900", () => {
    test.use(touch ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } })
    test(`a press on the bare map leaves Master the game's drawer open and its session going (U258 a): ${touch ? "touch" : "mouse"}`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const j = journey(page)
      await j.boot("/")
      const pressAt = async (p: [number, number]) => { if (touch) await page.touchscreen.tap(...p); else await page.mouse.click(...p) }
      // THE PREMISE: the drawer on its list, the press on the bare map closes it
      await j.clickByMouse(".ng-logo", "the drawer icon")
      await expect.poll(() => state(page).then((s) => [s.shown, s.practice]), { message: "premise: the drawer is open on its list" }).toEqual([true, false])
      const at0 = await barePoint(page)
      expect(at0, "premise: a point of bare map outside the drawer").not.toBeNull()
      await pressAt(at0!); await j.advance(300)
      expect((await state(page)).shown, "premise: with the drawer on its list, the press closes it: the press is the map's").toBe(false)
      // THE CLAIM: Master the game open, the same press leaves it be
      await j.openCorridor({ allBelts: false })
      await expect.poll(() => state(page).then((s) => s.shown && s.practice), { message: "premise: Master the game is open in the drawer" }).toBe(true)
      expect(await page.evaluate(() => { (window as W).__openSession = (window as W).__neural._session; return !!(window as W).__openSession }), "premise: a session is open").toBe(true)
      const at = await barePoint(page)
      expect(at, "premise: a point of bare map outside the drawer").not.toBeNull()
      await pressAt(at!); await j.advance(300)
      expect(await state(page), `${touch ? "by touch" : "by mouse"}: the drawer stays, on Master the game, and the session is the one that was open`)
        .toEqual({ shown: true, practice: true, same: true })
      await pressAt(at!); await j.advance(300)
      expect(await state(page), "and a second press too").toEqual({ shown: true, practice: true, same: true })
      expect(errors, "no page error").toEqual([])
    })
  })
}
