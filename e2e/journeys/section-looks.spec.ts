import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE THREE WAYS A SECTION CLOSES (v1.438.0; neural/src/sections-look.src.js says which, reader.src.js draws them). `original` is every other journey's: a browser under
 * remote control gets it unless it asks. Here a page asks by its address.
 *   accordion  1. the address: taken in, gone from the bar with no entry of its own, kept   2. a press on a head, wherever on it, closes the section to that head and opens it
 *              again; the head stands still, also at the page's very end; no message   3. what was put away before is closed with its head, and gone again in `original`
 *              4. by key   5. closed text is found by the browser's search, reached by a link, and printed   6. moves, question and video leave a head too
 */
type W = any
const PLACE = "/Positions/Mount/Top", SIZES = [{ width: 390, height: 664, touch: true }, { width: 1440, height: 900, touch: false }] as const
const card = (type: string) => `.ng-section-card[data-section-type="${type}"]`
const stored = (page: Page, type: string) => page.evaluate((k) => (window as W).__neural.get("readerSection." + k, null), type)
/** the open or closed state of a section as a reader has it: its head's place and size, what its button says, whether its text is on the page */
const look = (page: Page, type: string) => page.evaluate((s) => {
  const c = document.querySelector(s) as HTMLElement, head = c.querySelector("h2")!, b = head.querySelector("button")!, r = head.getBoundingClientRect(), body = c.querySelector(".ng-section-body") as HTMLElement
  const words = [...body.querySelectorAll("p,li,td")].find((e) => (e.textContent || "").trim().length > 20) as HTMLElement
  return { top: r.top, height: Math.round(r.height), seen: head.checkVisibility(), says: b.getAttribute("aria-expanded"), name: b.getAttribute("aria-label") || b.textContent, text: words.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true } as W) && body.getBoundingClientRect().height > 20, focus: document.activeElement === b }
}, card(type))

type J = ReturnType<typeof journey>
const ready = async (page: Page, j: J) => { await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible({ timeout: 30_000 }); await j.landSettled(); await j.readerLayoutSettled() }
/** another page in the same browser, as a full load (the harness clears the browser's storage on every load that does not ask to keep it) */
const next = async (page: Page, j: J, path: string) => { await j.boot(path, { preserveStorage: true }); await ready(page, j) }
async function open(page: Page, way: string, path = PLACE) {
  const j = journey(page); await j.boot(path + (path.includes("?") ? "&" : "?") + "sections=" + way); await ready(page, j)
  return j
}
/** a press on the middle of what `selector` finds, by finger or mouse, met there or not pressed at all */
async function tap(page: Page, selector: string, touch: boolean) {
  await expect.poll(() => page.evaluate((s) => { const e = document.querySelector(s)!, r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }, selector), { message: `premise: ${selector} is met` }).toBe(true)
  await page.waitForTimeout(600)   // (a landing's own guard against a second tap, half a second)
  const r = (await page.locator(selector).first().boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2; await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
}
/** a press on a head at `part` of its width, at half its height; what is met there must be that head */
async function press(page: Page, type: string, part: number, touch: boolean) {
  const at = await page.evaluate(([s, part]) => { const h = document.querySelector(s as string + ">h2")!, r = h.getBoundingClientRect(), x = r.left + Math.max(3, Math.min(r.width - 3, r.width * (part as number))), y = r.top + 22; return { x, y, on: h.contains(document.elementFromPoint(x, y)) } }, [card(type), part] as const)
  expect(at.on, `premise: ${type}'s head is met at ${part} of its width`).toBe(true)
  await (touch ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y))
}

for (const { width, height, touch } of SIZES) test.describe(`accordion, ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

  test("1. the address: taken in, gone from the bar with no entry of its own, and kept on the next page", async ({ page }) => {
    const entries = () => page.evaluate(() => history.length), j = journey(page), way = page.locator(".ng-reader"); await j.boot(PLACE); await ready(page, j); await expect(way, "unasked").toHaveAttribute("data-sections", "original"); const n0 = await entries()
    await next(page, j, PLACE + "?a=1&sections=accordion"); await expect(way).toHaveAttribute("data-sections", "accordion"); const n1 = await entries()
    expect(await page.evaluate(() => location.pathname + location.search), "the rest of the address stays (`ngb` is the harness's own)").toBe(PLACE + "?a=1&ngb=2")
    await next(page, j, "/Submissions/Kimura/from-Mount"); await expect(way, "on the next page").toHaveAttribute("data-sections", "accordion")
    expect(n1 - n0, "as many entries as a page whose address says nothing").toBe((await entries()) - n1)
  })

  test("2. a press anywhere on a head closes the section to it and opens it again, and the head stands still", async ({ page }) => {
    const j = await open(page, "accordion")
    for (const [type, part] of [["principles", 0], ["overview", 0.5], ["mistakes", 1]] as const) {
      await j.scrollTo(card(type) + ">h2", { touch, air: 200 }); await j.readerLayoutSettled(); const was = await look(page, type); expect(was, type).toMatchObject({ seen: true, says: "true", text: true })
      expect(was.height, "a finger's height").toBeGreaterThanOrEqual(44)
      await press(page, type, part, touch); await j.readerLayoutSettled(); const shut = await look(page, type)
      expect(shut, `${type}, closed`).toMatchObject({ seen: true, says: "false", text: false }); expect(Math.abs(shut.top - was.top), `${type}: its head stands still as it closes`).toBeLessThan(0.6)
      expect(await stored(page, type)).toBe(false); expect(await page.locator("[data-hidesec-notice]").count(), "no message: nothing has gone").toBe(0)
      await press(page, type, part, touch); await j.readerLayoutSettled(); const again = await look(page, type)
      expect(again, `${type}, open again`).toMatchObject({ says: "true", text: true }); expect(Math.abs(again.top - was.top), `${type}: and as it opens`).toBeLessThan(0.6); expect(await stored(page, type)).toBe(true)
    }
  })

  test("2b. at the page's very end, where closing would pull everything down, the head stands still too", async ({ page }) => {
    // the lowest heads of the page, each 200 px down the pane: one of them, closed, leaves the page shorter than where it stands (`room`, what the page keeps under itself then)
    const j = await open(page, "accordion"), types = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ng-section-card:not([hidden])")].filter((c) => c.querySelector("h2")).sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom).slice(0, 4).map((c) => c.dataset.sectionType!))
    const room = () => page.evaluate(() => (document.querySelector(".ng-reader-room") as HTMLElement | null)?.offsetHeight ?? 0); let most = 0
    for (const type of types) {
      await j.scrollTo(card(type) + ">h2", { touch, air: 200 }); await j.readerLayoutSettled(); const was = await look(page, type)
      await press(page, type, 0.5, touch); await j.readerLayoutSettled(); const shut = await look(page, type)
      expect(shut, type).toMatchObject({ says: "false", text: false }); expect(Math.abs(shut.top - was.top), `${type}: its head stands still`).toBeLessThan(0.6); most = Math.max(most, await room())
    }
    expect(most, "premise: one of them needed room under the page").toBeGreaterThan(20)
    await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); await expect.poll(room, { message: "given back once one has scrolled up" }).toBe(0)
  })

  test("3. what was put away before is closed with its head, stays stored as it was, and is gone again in `original`", async ({ page }) => {
    const j = journey(page), initialState = { v: 2, settings: { "readerSection.principles": false } }
    await j.boot(PLACE + "?sections=accordion", { initialState }); await ready(page, j)
    expect(await look(page, "principles")).toMatchObject({ seen: true, says: "false", text: false }); expect(await look(page, "mistakes")).toMatchObject({ says: "true", text: true }); expect(await stored(page, "principles")).toBe(false)
    await next(page, j, PLACE + "?sections=original"); await expect(page.locator(".ng-reader")).toHaveAttribute("data-sections", "original")
    expect((await look(page, "principles")).seen, "taken away, as ever").toBe(false); expect(await stored(page, "principles")).toBe(false)
  })

  test("4. by key: Enter closes, Space opens, and the focus stays on the head", async ({ page }) => {
    const j = await open(page, "accordion"); await j.scrollTo(card("principles") + ">h2", { touch, air: 200 }); await page.locator(card("principles") + ">h2 button").focus()
    await page.keyboard.press("Enter"); await j.readerLayoutSettled(); expect(await look(page, "principles")).toMatchObject({ says: "false", text: false, focus: true })
    await page.keyboard.press(" "); await j.readerLayoutSettled(); expect(await look(page, "principles")).toMatchObject({ says: "true", text: true, focus: true })
  })

  test("5. closed text is found by the browser's search, reached by a link, and printed", async ({ page }) => {
    const j = await open(page, "accordion"), shut = async () => { await j.scrollTo(card("principles") + ">h2", { touch, air: 200 }); await press(page, "principles", 0.5, touch); await j.readerLayoutSettled(); expect(await look(page, "principles"), "premise: closed").toMatchObject({ says: "false", text: false }) }
    await shut(); await page.evaluate((s) => document.querySelector(s + " .ng-section-body")!.dispatchEvent(new Event("beforematch", { bubbles: true })), card("principles")); await j.readerLayoutSettled()
    expect(await look(page, "principles"), "found: open").toMatchObject({ says: "true", text: true }); expect(await stored(page, "principles"), "a search is no choice: the next page has it closed").toBe(false)
    await next(page, j, PLACE); expect(await look(page, "principles")).toMatchObject({ says: "false" })
    await page.emulateMedia({ media: "print" }); expect((await look(page, "principles")).text, "printed").toBe(true); await page.emulateMedia({ media: null })
    await page.evaluate(() => (window as W).__neural._reader.anchor("#key-principles")); await j.readerLayoutSettled(); expect(await look(page, "principles"), "a link opens it").toMatchObject({ says: "true", text: true })
  })

  test("6b. a video put away before is a head among the sections, and a press on it brings the video back", async ({ page }) => {
    const j = journey(page), head = page.locator(card("videos") + ">h2"); await j.boot(PLACE + "?sections=accordion", { initialState: { v: 2, settings: { "readerSection.videos": false } } }); await ready(page, j)
    await expect(head).toBeVisible(); await expect(head).toContainText("Video"); expect((await head.boundingBox())!.height).toBeGreaterThanOrEqual(44); await expect(head.locator("button")).toHaveAttribute("aria-expanded", "false")
    await j.scrollTo(card("videos") + ">h2", { touch, air: 200 }); await press(page, "videos", 0.5, touch); await j.readerLayoutSettled(); expect(await stored(page, "videos")).toBe(true); await expect(head, "the video stands in its own place again").toBeHidden()
  })

  test("6. the moves and the question leave a head of their own, and it brings them back", async ({ page }) => {
    const j = await open(page, "accordion")
    for (const [part, name, close] of [["card", "Questions", "[data-land-close]"], ["hand", "Moves", "[data-hand-close]"]] as const) {
      await j.scrollTo(close, { touch, air: 120 }); await tap(page, close, touch); await j.readerLayoutSettled()
      const head = page.locator(`#reader-${part} [data-game-open]`); await expect(head, `${name} leaves its head`).toBeVisible(); await expect(head).toHaveAttribute("aria-expanded", "false"); expect((await head.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      if (part === "card") expect(await page.evaluate(() => Math.round(Math.min(...[...document.querySelectorAll(".ng-section-card")].map((c) => c.getBoundingClientRect()).filter((r) => r.height).map((r) => r.top)) - document.querySelector("#reader-card")!.getBoundingClientRect().bottom)), "as far from the first section as the sections are from each other").toBe(width < 600 ? 18 : 24)
      expect(await page.locator("[data-hidesec-notice]").count(), "no message").toBe(0); await tap(page, `#reader-${part} [data-game-open]`, touch); await j.readerLayoutSettled(); await expect(head, `${name} is back`).toBeHidden()
    }
  })
})
