import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * A WHEEL OVER THE MOVES SCROLLS THE PAGE (UXLAB #90, owner 2026-12-04: "Scrolling over the moves scrolls the page down, not the
 * moves sideways").
 *
 * The hand's row took every wheel over it (v1.123.0: a vertical wheel cannot scroll a sideways row in any browser, so the row
 * mapped deltaY to its glide), and in the reader that row sits in the middle of a page that scrolls: reading down the article
 * with the wheel stopped dead on it and slid the cards sideways instead. Now the row reads the wheel's direction: where a box
 * above it scrolls vertically (the reader), a vertical wheel is the page's (no preventDefault, no glide) and only an across wheel
 * (a trackpad's swipe, Shift+wheel) glides the row; where nothing above scrolls, deltaY still glides it (v1.123.0). One writer of
 * the row's scrollLeft either way: `_trayGlideBy` (§6.5).
 *
 * THE CLAIMS, by a real mouse wheel at 1440x900 on a page whose hand overflows (Closed Guard bottom):
 *  - a vertical wheel over the row scrolls the reader down and leaves the row where it was, with no glide under way;
 *  - an across wheel over the row glides it, and leaves the reader where it was.
 * Mutants, red here by name: the ancestor test removed (the row glides on deltaY again): "a vertical wheel over the moves
 * scrolls the page"; the across branch dropped (only deltaY read, so an across wheel goes unhandled and the browser scrolls the
 * row itself): "an across wheel glides the row (the app's glide ...)".
 */
const at = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, row = a.optionsRef.current as HTMLElement, r = row.getBoundingClientRect()
  return { page: a._readerEl.scrollTop as number, row: row.scrollLeft, max: row.scrollWidth - row.clientWidth, gliding: !!a._trayRaf || a._trayTo != null,
    x: r.left + r.width / 2, y: r.top + Math.min(r.height, innerHeight - r.top) / 2, inReader: a._readerEl.contains(row) }
})

test.use({ viewport: { width: 1440, height: 900 } })

test("a vertical wheel over the moves scrolls the page; an across wheel glides the row", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Closed-Guard/Bottom")
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.advance(4000)
  await j.readerLayoutSettled()
  const start = await at(page)
  expect(start, "premise: the hand overflows its row, inside the reader, at the start of both").toMatchObject({ inReader: true, page: 0, row: 0 })
  expect(start.max, "premise: the row has cards folded to the right").toBeGreaterThan(400)
  const hit = await page.evaluate(([x, y]) => (window as any).__neural.optionsRef.current.contains(document.elementFromPoint(x, y)), [start.x, start.y])
  expect(hit, "premise: the pointer is over the row").toBe(true)

  // every glide the row is handed, counted (`_trayGlideBy`, the row's one scrollLeft writer): the browser's own across scroll of
  // an unhandled wheel would move the row too, so "the row moved" alone cannot tell the app's glide from it
  await page.evaluate(() => {
    const a = (window as any).__neural, proto = Object.getPrototypeOf(a); a.__glides = 0
    a._trayGlideBy = function (...args: any[]) { a.__glides++; return proto._trayGlideBy.apply(this, args) }
  })
  const glides = () => page.evaluate(() => (window as any).__neural.__glides as number)
  await page.mouse.move(start.x, start.y)
  await page.mouse.wheel(0, 300)
  await expect.poll(async () => (await at(page)).page, { message: "a vertical wheel over the moves scrolls the page" }).toBeGreaterThan(100)
  await j.readerLayoutSettled()
  const down = await at(page)
  expect({ row: down.row, gliding: down.gliding, glides: await glides() }, "and leaves the row where it was").toEqual({ row: 0, gliding: false, glides: 0 })

  const over = await at(page)
  await page.mouse.move(over.x, over.y)
  await page.mouse.wheel(600, 0)
  await expect.poll(async () => (await at(page)).row, { message: "an across wheel moves the row", timeout: 15_000 }).toBeGreaterThan(100)
  expect(await glides(), "an across wheel glides the row (the app's glide, not the browser's own scroll)").toBeGreaterThan(0)
  await expect.poll(async () => (await at(page)).gliding, { message: "premise: the glide finishes", timeout: 15_000 }).toBe(false)
  expect((await at(page)).page, "and leaves the page where it was").toBe(over.page)
})
