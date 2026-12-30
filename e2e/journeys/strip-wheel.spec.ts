import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE STRIP BETWEEN THE MOVES AND THE FILM (v1.438.0): 16 px of the page in which the map shows. A wheel there is the page's, as on the cards over and under it: until now the page
 * stood still under the pointer and the map was pulled smaller. A PRESS there is the map's, as it was: it closes the page. A mouse only: on a tablet the wheel between the cards is
 * the map's (touch-scroll.spec.ts), and so it is everywhere beside the cards here too. THERE THE PAGE'S GROUND LIES UNDER THE WHOLE WINDOW: "the page close above and close below" is
 * true of every point of the map, so a wheel is the page's only where the browser itself meets the canvas at the pointer (last test; map-names.spec.ts hands the canvas its wheel).
 */
type W = any
const cam = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { vw: a.camTarget?.vw ?? a.cam.vw, top: a._reader.root.scrollTop } })
/** the middle of the strip, where the map itself is met, and a point of the map beside the cards at the same height. `[data-under]`: what stands under the moves (a film, or the question) */
const strip = (page: Page) => page.evaluate(() => {
  const root = (window as W).__neural._reader.root as HTMLElement, hand = root.querySelector("[data-reader-game-part=hand]")?.getBoundingClientRect(); if (!hand) return null
  const under = [...root.querySelectorAll(".ng-reader-game > *, .ng-reader-article")].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((q) => q.r.height > 20 && q.r.top >= hand.bottom - 1).sort((p, q) => p.r.top - q.r.top)[0]; if (!under) return null
  under.e.setAttribute("data-under", ""); const y = (hand.bottom + under.r.top) / 2, x = hand.left + hand.width / 2, on = (x: number, y: number) => document.elementFromPoint(x, y)?.tagName
  return { height: Math.round(under.r.top - hand.bottom), x, y, meets: on(x, y), beside: { x: hand.left - 60, y, meets: on(hand.left - 60, y) }, screen: innerHeight }
})

/** a spot of the strip with no place of the map under it, by the app's own answer to a press (`_pickAt`): a press on a place opens that place */
const bare = (page: Page, y: number) => page.evaluate((y) => {
  const a = (window as W).__neural, hand = a._reader.root.querySelector("[data-reader-game-part=hand]").getBoundingClientRect()
  for (let x = Math.ceil(hand.left) + 20; x < hand.right - 20; x += 5) if (document.elementFromPoint(x, y)?.tagName === "CANVAS" && a._pickAt(x, y)[0] < 0) return x
  return -1
}, y)

for (const [width, height] of [[1440, 900], [1024, 768]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } })
  async function ready(page: Page) {
    const j = journey(page); await j.boot("/Positions/Mount/Top"); await j.land("Mount Top"); await j.landSettled(); await j.readerLayoutSettled()
    expect(await strip(page), "premise: a row of moves with something under it").not.toBeNull(); const row = (await strip(page))!; await page.mouse.move(row.x, row.y - 40); await page.mouse.wheel(0, 60)   // (at rest the page stands at its very top, with the strip on the screen; a wheel over the moves is the page's)
    await expect.poll(async () => (await cam(page)).top, { message: "premise: the page can go both ways" }).toBeGreaterThan(40); await j.readerLayoutSettled()
    let last = NaN   // the camera's own way to the place is over before its size is read
    await expect.poll(async () => { await j.advance(300); const { vw } = await cam(page), same = vw === last; last = vw; return same }, { message: "premise: the map has come to rest", timeout: 20_000 }).toBe(true)
    const at = (await strip(page))!; expect(at.height, "premise: a strip between the two").toBeGreaterThan(6); expect(at.y, "premise: it is on the screen").toBeLessThan(at.screen); expect(at.meets, "premise: the map shows in it").toBe("CANVAS")
    return { j, at }
  }
  for (const by of [160, -160]) test(`a wheel in the strip scrolls the page ${by > 0 ? "down" : "up"}, and the map keeps its size`, async ({ page }) => {
    const { j, at } = await ready(page), was = await cam(page)
    await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, by); await page.waitForTimeout(400); await j.advance(300); const now = await cam(page)
    expect(Math.sign(now.top - was.top), "the page has gone the wheel's way").toBe(Math.sign(by)); expect(now.vw, "the map is as it was").toBeCloseTo(was.vw, 3)
  })
  test("beside the cards the wheel is the map's, and a press in the strip closes the page", async ({ page }) => {
    const { j, at } = await ready(page), was = await cam(page)
    expect(at.beside.meets, "premise: the map beside them").toBe("CANVAS"); await page.mouse.move(at.beside.x, at.beside.y); await page.mouse.wheel(0, 160); await j.advance(300)
    await expect.poll(async () => (await cam(page)).vw / was.vw, "the map is pulled smaller").toBeGreaterThan(1.1); expect((await cam(page)).top, "the page stands").toBe(was.top)
    const x = await bare(page, at.y); expect(x, "premise: a spot of the strip with no place under it").toBeGreaterThan(0); await page.mouse.click(x, at.y); await j.advance(300)
    await expect.poll(() => page.evaluate(() => { const r = (window as W).__neural._readerEl as HTMLElement | null; return !!(window as W).__neural._readerAway || !r || !r.checkVisibility() }), { message: "the press was the map's" }).toBe(true)
  })
})

test.describe("390x631, a touch screen", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  for (const way of ["turned by a trackpad", "handed to the canvas"] as const) test(`the wheel over the map is the map's: ${way}`, async ({ page }) => {
    const j = journey(page); await j.boot("/Positions/Mount/Top"); await j.land("Mount Top"); await j.landSettled(); await j.readerLayoutSettled(); await j.advance(3000)
    const p = await page.evaluate(() => { for (let y = 60; y < innerHeight - 60; y += 6) if ([-17, 0, 17].every((d) => document.elementFromPoint(innerWidth / 2, y + d)?.classList.contains("ng-reader-ground"))) return { x: innerWidth / 2, y }; return null })
    expect(p, "premise: a point of the map with the page's ground over, under and at it").not.toBeNull(); const was = await cam(page)
    if (way === "turned by a trackpad") { await page.mouse.move(p!.x, p!.y); await page.mouse.wheel(0, 240) }
    else await page.evaluate(({ x, y }) => { (window as W).__neural.canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 240, clientX: x, clientY: y, bubbles: true, cancelable: true })) }, p!)
    await j.advance(300); await expect.poll(async () => (await cam(page)).vw / was.vw, "a touch screen's map is pulled smaller").toBeGreaterThan(1.1); expect((await cam(page)).top, "the page stands").toBe(was.top)
  })
})
