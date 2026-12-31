import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { pressStart } from "../front-page"
import { installNeuralAuthSDK } from "../fixtures/neural-auth-sdk"

/**
 * THE THREE WAYS A SECTION CLOSES (v1.438.0; neural/src/sections-look.src.js says which, reader.src.js draws them). `original` is every other journey's: a browser under
 * remote control gets it unless it asks. Here a page asks by its address.
 *   accordion  1. the address: taken in, gone from the bar with no entry of its own, kept   2. a press on a head, wherever on it, closes the section to that head and opens it
 *              again; the head stands still, also at the page's very end; no message   3. what was put away before is closed with its head, and gone again in `original`
 *              4. by key   5. closed text is found by the browser's search, reached by a link, and printed   6. moves, question and video leave a head too
 *   new        the accordion, and   7. on a phone, for a kind nobody has closed or opened: what one reads through starts open, what one looks things up in starts closed, and
 *              nothing is stored of it; what is stored counts, both ways; the injury risks always start open; a computer starts with all of it open   8. a closed head says in
 *              one line what is inside, from the section's own text   9. on a phone a row of the sections' names stays at the top: it says where one is, and jumps
 *   front page 11. it keeps the address it was opened with and has it again after Back: a reload there does not take the word in over a later choice
 *              12. with nothing chosen, nothing of the looks that fold is worn: no cross is turned   13. on a phone, in `new`, whatever goes to a place in the text (an
 *              address, a link, the browser itself) puts it under the row of names, never behind it   14. the front page while it waits: the choice is in the dashboard,
 *              and a word in its address is kept from the first moment   15. a closed Outcomes head says each result once, with all its places together
 *              16. two tabs: a word that waits in one does not beat a later choice in the other   17. two accounts: a word in the address of one's page
 *              does not reach the one that signs in after it, on the page or in the account   18. Settings opened there is drawn once: what one presses first stays
 *              under the finger, and the press lands
 *   dashboard  10. the same choice is a row beside the sections' boxes: the page behind follows at once, at the section one was reading, the choice is kept, and which
 *              kinds are closed is not touched; a box says what the page shows, also of a list that starts closed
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

for (const { width, height, touch } of SIZES) test.describe(`original and new, ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch }); const phone = width <= 640

  test("12. with nothing chosen no cross is turned; where a head folds, the arrow of an open one is", async ({ page }) => {
    const j = journey(page), marks = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ng-section-card .ng-section-x")].filter((e) => e.checkVisibility()).map((e) => ({ open: (e.closest(".ng-section-card") as HTMLElement).dataset.collapsed !== "true", turned: getComputedStyle(e).transform !== "none" })))
    await j.boot(PLACE, { initialState: { v: 2, settings: { "readerSection.principles": false } } }); await ready(page, j); const today = await marks()
    expect(today.length, "premise: the crosses are there").toBeGreaterThan(8); expect(today.filter((m) => m.turned).length, "none of today's crosses is turned").toBe(0)
    await next(page, j, PLACE + "?sections=accordion"); await expect.poll(async () => { const m = await marks(); return { many: m.length > 8, closed: m.filter((x) => !x.open).length, wrong: m.filter((x) => x.turned !== x.open).length } }, { message: "the arrow is turned where a section is open, and only there" }).toEqual({ many: true, closed: 1, wrong: 0 })
  })

  test("13. what goes to a place in the text puts it under the row of names", async ({ page }) => {
    if (!phone) return   // (the row is a phone's)
    const j = await open(page, "new"), air = (s: string) => page.evaluate((s) => { const row = document.querySelector(".ng-jump")!.getBoundingClientRect(), e = document.querySelector(s)!; return { row: Math.round(row.top - (window as W).__neural._reader.root.getBoundingClientRect().top), gap: Math.round(e.getBoundingClientRect().top - row.bottom) } }, s)
    const under = { row: 0, gap: 6 }   // (the row at the page's top, the place 6 px under it: a section's own head, a part inside a closed one, a heading deep in the text)
    for (const [hash, at] of [["common-offensive-mistakes", card("mistakes")], ["common-mistakes", '[data-source-id="common-mistakes"]'], ["mount-variation-flow-drill", '[data-source-id="mount-variation-flow-drill"]']]) {
      await next(page, j, PLACE + "#" + hash); await expect.poll(() => air(at), { message: `an address that names #${hash}` }).toEqual(under)
      await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); await page.evaluate((h) => { (window as W).__neural._reader.anchor(h) }, "#" + hash); await expect.poll(() => air(at), { message: `a link to #${hash}` }).toEqual(under)
    }
    // the browser's own ways (its search, a fragment of text, the Tab key) end in its own scrolling
    await page.evaluate(() => document.querySelector('[data-source-id="mount-variation-flow-drill"]')!.scrollIntoView({ block: "start" })); expect((await air('[data-source-id="mount-variation-flow-drill"]')).gap, "scrolled to by the browser itself").toBeGreaterThanOrEqual(0)
  })

  test("15. the closed head of a move's outcomes says each result once, all its places together", async ({ page }) => {
    // two places it may end well in, 45% and 20%; and a move with one of each
    for (const [path, says] of [["/Transitions/Knee-Extraction", "Success 65% \u00b7 Failure 25% \u00b7 Counter 10%"], ["/Transitions/Arm-Drag-to-Back", "Success 58% \u00b7 Failure 30% \u00b7 Counter 12%"]]) {
      const j = journey(page); await j.boot(path + "?sections=new", { initialState: { v: 2, settings: { "readerSection.outcomes": false } } }); await ready(page, j); expect((await line(page, "outcomes"))?.words, path).toBe(says)
    }
  })
})

const states = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>(".ng-section-card:not([hidden])")].filter((c) => c.querySelector("h2")?.checkVisibility()).map((c) => [c.dataset.sectionType!, c.querySelector("h2 button")!.getAttribute("aria-expanded") === "true"])))
/** the line of a closed head: its words, whether it is one line inside its card, and whether the button is described by it */
const line = (page: Page, type: string) => page.evaluate((s) => {
  const c = document.querySelector(s) as HTMLElement, l = c.querySelector(".ng-section-sum") as HTMLElement | null, b = c.querySelector("h2 button")!; if (!l || !l.checkVisibility()) return null
  const r = l.getBoundingClientRect(), k = c.getBoundingClientRect(); return { words: l.textContent, oneLine: r.height > 10 && r.height < 24, inside: r.left >= k.left && r.right <= k.right && r.bottom <= k.bottom, last: k.bottom - r.bottom < 16, described: b.getAttribute("aria-describedby") === l.id && !!l.id }
}, card(type))
const LONG_TAIL = ["options", "mistakes", "statistics", "prerequisites", "training", "related"], READ = ["aka", "confused", "definition", "overview", "principles"]

for (const { width, height, touch } of SIZES) test.describe(`new, ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch }); const phone = width <= 640

  test("7. what starts open, and what somebody has chosen counts over it", async ({ page }) => {
    const j = await open(page, "new"), at = await states(page); expect(Object.keys(at).sort(), "premise: the page's sections").toEqual(expect.arrayContaining([...LONG_TAIL, ...READ]))
    for (const t of READ) expect(at[t], `${t} is read through`).toBe(true)
    for (const t of LONG_TAIL) { expect(at[t], `${t} is looked up`).toBe(!phone); expect(await stored(page, t), `${t}: nothing is stored of a start`).toBe(null) }
    await j.boot(PLACE + "?sections=new", { initialState: { v: 2, settings: { "readerSection.principles": false, "readerSection.mistakes": true } } }); await ready(page, j)
    expect(await states(page), "closed by choice, open by choice").toMatchObject({ principles: false, mistakes: true, training: !phone })
    await next(page, j, "/Submissions/Rear-Naked-Choke/from-Back-Control"); expect(await states(page), "the injury risks").toMatchObject({ safety: true })
  })

  test("8. a closed head says in one line what is inside, an open one does not", async ({ page }) => {
    const settings = Object.fromEntries([...LONG_TAIL, ...READ].map((t) => ["readerSection." + t, false])), j = journey(page); await j.boot(PLACE + "?sections=new", { initialState: { v: 2, settings } }); await ready(page, j)
    const says: Record<string, RegExp> = { statistics: /^Retention 78% · Advancement 70% · Submission 65%$/, training: /^4 drills · Mount Maintenance Against Progressive Resistance, /, mistakes: /^7 mistakes · (?!1\.)\S/, prerequisites: /^5 points · Understanding of base maintenance/, principles: /^7 principles · Heavy hips with light hands/,
      related: /^8 links · High Mount, /, aka: /^2 names · Full Mount, Tate Shiho Gatame$/, overview: /^The top Mount position represents the pinnacle [^.]*\.$/, options: /^\d+ moves · Follow hips and re-center, / }
    for (const [type, words] of Object.entries(says)) { const l = await line(page, type); expect(l, `${type}: its head says what is inside`).not.toBeNull(); expect(l, type).toMatchObject({ oneLine: true, inside: true, last: true, described: true }); expect(l!.words, type).toMatch(words) }
    await j.scrollTo(card("mistakes") + ">h2", { touch, air: 200 }); await press(page, "mistakes", 0.5, touch); await j.readerLayoutSettled(); expect(await line(page, "mistakes"), "open: its text is there to read").toBe(null)
  })

  test("9. on a phone a row of the sections' names stays at the top, says where one is, and jumps", async ({ page }) => {
    const j = await open(page, "new"), row = page.locator(".ng-jump"); if (!phone) return expect(row, "a computer has its index").toBeHidden()
    const names = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ng-section-card:not([hidden])")].map((c) => c.querySelector("h2 .ng-section-title")).filter((t) => t?.checkVisibility()).map((t) => t!.textContent)); expect(names.length).toBeGreaterThan(8)
    expect(await page.locator(".ng-jump [data-jump]").allTextContents(), "every section, in the page's order").toEqual(names)
    const at = () => page.evaluate(() => { const n = document.querySelector(".ng-jump")!, r = n.getBoundingClientRect(), lit = n.querySelector<HTMLElement>("[aria-current]"), l = lit?.getBoundingClientRect(), top = (window as W).__neural._reader.root.getBoundingClientRect().top; return { top: Math.round(r.top - top), height: Math.round(r.height), lit: lit?.dataset.jump ?? null, seen: !!l && l.left >= r.left && l.right <= r.right, over: n.contains(document.elementFromPoint(r.left + r.width * 0.6, r.top + r.height / 2)) } })
    await j.scrollTo(card("principles") + ">h2", { touch, air: 90 }); await j.readerLayoutSettled(); await expect.poll(at, "it stands at the top, over the text, and lights the one being read").toMatchObject({ top: 0, height: 44, seen: true, over: true })
    await j.scrollTo(card("principles") + " li:last-child", { touch, air: 90 }); await expect.poll(async () => (await at()).lit, { message: "the one being read is lit" }).toBe("principles")
    // a press on the name of a closed section, far to the right of the row: opened, and its head right under the row
    const chip = page.locator('.ng-jump [data-jump="training"]'); await chip.evaluate((e) => { e.parentElement!.scrollLeft = (e as HTMLElement).offsetLeft - 80 }); expect(await chip.getAttribute("data-closed"), "premise: closed, and the row says so").toBe("")
    await tap(page, '.ng-jump [data-jump="training"]', touch); await j.readerLayoutSettled(); expect(await look(page, "training"), "a press on its name opens it").toMatchObject({ says: "true", text: true })
    const gap = await page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top - document.querySelector(".ng-jump")!.getBoundingClientRect().bottom, card("training")); expect(gap, "right under the row").toBeGreaterThanOrEqual(0); expect(gap).toBeLessThan(14)
    await expect.poll(async () => (await at()).lit).toBe("training"); expect(await chip.getAttribute("data-closed")).toBe(null)
    await tap(page, ".ng-jump [data-jump-top]", touch); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader.root.scrollTop), { message: "the arrow goes to the top" }).toBe(0)
  })
})

for (const { width, height, touch } of SIZES) test.describe(`dashboard, ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch }); const phone = width <= 640

  test("10. the look is chosen beside the sections' boxes, and the page behind follows at once", async ({ page }) => {
    const j = journey(page); await j.boot(PLACE, { initialState: { v: 2, settings: { "readerSection.definition": false } } }); await ready(page, j)
    const way = () => page.evaluate(() => (document.querySelector(".ng-reader") as HTMLElement).dataset.sections), top = (type: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top, card(type))
    /** the section that fills most of the screen */
    const most = () => page.evaluate(() => { const box = (window as W).__neural._reader.root.getBoundingClientRect(); return [...document.querySelectorAll<HTMLElement>(".ng-section-card:not([hidden])")].map((c) => { const r = c.getBoundingClientRect(); return { type: c.dataset.sectionType!, px: Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) } }).sort((a, b) => b.px - a.px)[0].type })
    const pick = async (name: string) => { const b = page.locator("[data-sections-look] button", { hasText: name }); await b.scrollIntoViewIfNeeded(); const r = (await b.boundingBox())!; await (touch ? page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2) : page.mouse.click(r.x + r.width / 2, r.y + r.height / 2)); await expect(b).toHaveAttribute("aria-pressed", "true") }
    const settings = () => page.evaluate(() => (window as W).__neural.openSettings("reading"))
    expect(await look(page, "definition"), "premise: today's look, one section away").toMatchObject({ seen: false }); await j.scrollTo(card("principles") + ">h2", { touch, air: 120 }); await j.readerLayoutSettled(); const read = await most(), at = await top(read); if (phone) expect(read, "premise").toBe("principles")
    await settings(); await expect(page.locator("[data-sections-look] button"), "one row, three looks").toHaveText(["Original", "Accordion", "New"]); await expect(page.locator("[data-sections-look] [aria-pressed=true]")).toHaveText("Original")
    await pick("Accordion"); expect(await way(), "at once, behind the dashboard").toBe("accordion"); expect(await look(page, "definition"), "the section that was away is a closed head").toMatchObject({ seen: true, says: "false", text: false })
    expect(Math.abs(await top(read) - at), "the section one was reading stays where it stood").toBeLessThan(2); expect(await stored(page, "definition"), "which kinds are closed is not touched").toBe(false); expect(await stored(page, "training")).toBe(null)
    await pick("New"); expect(await way()).toBe("new"); const box = page.locator('[data-section-setting="training"]'); expect(await box.isChecked(), "a box says what the page shows").toBe(!phone); await expect(page.locator('[data-section-setting="definition"]')).not.toBeChecked()
    if (phone) { await box.scrollIntoViewIfNeeded(); await box.tap(); await expect(box).toBeChecked(); expect(await stored(page, "training")).toBe(true); expect((await states(page)).training, "and opens it").toBe(true) }
    await next(page, j, "/Positions/Mount/Bottom"); expect(await way(), "kept").toBe("new")
    await settings(); await pick("Original"); expect(await way()).toBe("original"); expect(await look(page, "definition")).toMatchObject({ seen: false })
  })
})

test.describe("the front page, 390x664", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })
  test("11. its address keeps the word: a reload does not take it in over a later choice", async ({ page }) => {
    // as a visitor's page, without the harness's test mode: there the front page does not wait (front-page-waits.spec.ts)
    await page.addInitScript(() => { (window as W).__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] } })
    await page.route("**/*", (r) => /^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(r.request().url()) ? r.continue().catch(() => {}) : r.abort())
    const way = page.locator('.ng-reader[data-reader-ready="true"]'), stands = () => expect(page.locator("#ng-open[data-on]"), "premise: the front page waits").toBeVisible({ timeout: 45_000 })
    await page.goto("/?sections=accordion", { waitUntil: "commit" }); await stands(); await pressStart(page); await expect(way, "the first article").toHaveAttribute("data-sections", "accordion", { timeout: 45_000 })
    await page.evaluate(() => (window as W).__neural._sectionsLook.choose("new", "settings")); await page.goBack({ waitUntil: "commit" }); await stands(); expect(new URL(page.url()).search, "premise: the word is back in the bar").toContain("sections=accordion")
    await page.reload({ waitUntil: "commit" }); await stands(); await pressStart(page); await expect(way).toBeVisible({ timeout: 45_000 }); await expect(way, "the later choice stands").toHaveAttribute("data-sections", "new")
  })
  test("14. while it waits the dashboard has the choice, and a word in its address is kept from the first moment", async ({ page }) => {
    await page.addInitScript(() => { (window as W).__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] } }); let held = false
    await page.route("**/*", (r) => { const u = r.request().url(); return held && /\/app\/reader\.js/.test(u) || !/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u) ? r.abort() : r.continue().catch(() => {}) })
    const way = page.locator('.ng-reader[data-reader-ready="true"]'), stands = () => expect(page.locator("#ng-open[data-on]"), "premise: the front page waits").toBeVisible({ timeout: 45_000 }), row = page.locator("[data-sections-look]")
    const settings = () => page.evaluate(() => { const a = (window as W).__neural; if (a._sectionsLook) throw new Error("premise: the reader's file is not there yet"); return a.openSettings("reading") }), top = () => page.evaluate(() => { let y = 0; for (let e = document.querySelector("[data-section-settings]") as HTMLElement | null; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop; return y })
    // (`top`: its place in the layout, which the dashboard's own sliding in does not touch)
    await page.goto("/", { waitUntil: "commit" }); await stands(); await settings(); await expect(page.locator("[data-section-settings]")).toBeVisible(); await expect(row.locator("button"), "the row stands with the boxes, from the first").toHaveText(["Original", "Accordion", "New"], { timeout: 100 }); const y = await top()
    await expect(row.locator("[aria-pressed=true]"), "and says what one has").toHaveText("Original"); expect(await top(), "nothing under it has moved").toBe(y)
    await row.locator("button", { hasText: "Accordion" }).tap(); await expect(row.locator("[aria-pressed=true]")).toHaveText("Accordion"); await page.goto(PLACE, { waitUntil: "commit" }); await expect(way, "chosen there, kept").toHaveAttribute("data-sections", "accordion", { timeout: 45_000 })
    held = true; await page.goto("/?sections=new", { waitUntil: "commit" }); await stands(); held = false; await page.goto(PLACE, { waitUntil: "commit" }); await expect(way, "left before the reader's file was there").toHaveAttribute("data-sections", "new", { timeout: 45_000 })
  })
  // The reader's file held back in a page (`waits`) until `comes()`: the front page then still has its word when something else is chosen
  const held = async (page: Page) => {
    let comes = () => {}; const there = new Promise<void>((r) => { comes = r }), waits = new Set<Page>(), context = page.context()
    await context.addInitScript(() => { (window as W).__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] } })
    await context.route("**/*", async (r) => {
      const u = r.request().url(); if (!/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.abort()
      if (/\/app\/reader\.js/.test(u) && waits.has(r.request().frame().page())) await there; await r.continue().catch(() => {})
    })
    return { waits, comes: () => comes() }
  }
  const front = async (page: Page) => { await page.goto("/?sections=new", { waitUntil: "commit" }); await expect(page.locator("#ng-open[data-on]"), "premise: the front page waits").toBeVisible({ timeout: 45_000 }) }
  const none = (page: Page) => page.evaluate(() => { if ((window as W).__neural._sectionsLook) throw new Error("premise: the reader's file is not there yet") })
  const way = (page: Page) => page.locator('.ng-reader[data-reader-ready="true"]')

  test("16. two tabs: a word that waits in one does not beat a later choice in the other", async ({ page }) => {
    const file = await held(page); await page.goto(PLACE, { waitUntil: "commit" }); await expect(way(page), "premise: nothing chosen").toHaveAttribute("data-sections", "original", { timeout: 45_000 })
    const other = await page.context().newPage(); file.waits.add(other); await front(other); await none(other)
    await page.bringToFront(); await page.evaluate(() => (window as W).__neural._sectionsLook.choose("accordion", "settings")); await page.goto("/Transitions/Knee-Extraction", { waitUntil: "commit" })
    await expect(way(page), "the later choice stands on that tab's next page").toHaveAttribute("data-sections", "accordion", { timeout: 45_000 })
    // the front page goes on by itself after its eight seconds
    await other.bringToFront(); await none(other); file.comes(); await expect(way(other), "and in the tab that waited").toHaveAttribute("data-sections", "accordion", { timeout: 45_000 })
  })
  test("17. two accounts: a word in the address of one's page does not reach the one that signs in after it", async ({ page }) => {
    const file = await held(page); await installNeuralAuthSDK(page)
    const signs = async (id: string | null) => {
      await page.evaluate(async (id) => { const w = window as W; await w.__bjjAuth.ensureClientInitialized(); w.__authOwnerFixture.emit(id ? "SIGNED_IN" : "SIGNED_OUT", id) }, id)
      await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return [a?._progressOwner?.id || null, !!a?._progressLoaded, !!a?._pulled] }), { message: "premise: signed in or out", timeout: 30_000 }).toEqual([id, true, !!id])
    }
    const kept = (id: string) => page.evaluate((id) => (window as W).__authOwnerFixture.cloudOf(id)?.settings?.articleSections ?? null, id)
    await page.goto("/", { waitUntil: "commit" }); await expect(page.locator("#ng-open[data-on]")).toBeVisible({ timeout: 45_000 }); await signs("one")
    await page.evaluate(() => (window as W).__authOwnerFixture.seedCloud("two", { v: 2, settings: { articleSections: "accordion" }, settingsAt: { articleSections: Date.now() - 6e5 } }))
    file.waits.add(page); await front(page); expect(await page.evaluate(() => (window as W).__neural._progressOwner.id), "premise: it is the first one's page").toBe("one"); await none(page)
    await signs(null); await signs("two"); await none(page); expect(await kept("two"), "premise").toBe("accordion"); file.comes()
    await expect(way(page), "the second one's own look").toHaveAttribute("data-sections", "accordion", { timeout: 45_000 }); expect(await kept("two"), "and its account keeps what was chosen in it").toBe("accordion")
    file.waits.clear(); await page.goto(PLACE, { waitUntil: "commit" }); await expect(way(page), "on the next page too").toHaveAttribute("data-sections", "accordion", { timeout: 45_000 }); expect(await kept("two")).toBe("accordion")
  })
  test("18. Settings opened while it waits is drawn once: the first button one meets stays, and a press on it lands", async ({ page }) => {
    await page.addInitScript(() => { (window as W).__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] } })
    await page.route("**/*", (r) => /^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(r.request().url()) ? r.continue().catch(() => {}) : r.abort())
    await page.goto("/", { waitUntil: "commit" }); await expect(page.locator("#ng-open[data-on]"), "premise: the front page waits").toBeVisible({ timeout: 45_000 }); await none(page)
    // every group list that comes onto the page, and the first one's button
    await page.evaluate(() => { const w = window as W; w.__lists = []; new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n instanceof Element) for (const e of [n, ...n.querySelectorAll("*")]) if (e.matches("[data-settings-tabs]")) w.__lists.push(e) }).observe(document.body, { childList: true, subtree: true }); w.__neural.openSettings() })
    const tab = page.locator('[data-settings-tab="flashcards"]'); await expect(tab).toBeVisible(); await page.waitForTimeout(1000)
    expect(await page.evaluate(() => ({ drawn: (window as W).__lists.length, stands: (window as W).__lists[0].isConnected })), "drawn once, and it stands").toEqual({ drawn: 1, stands: true })
    await expect(tab, "premise: not chosen yet").toHaveAttribute("aria-selected", "false"); await tab.tap(); await expect(tab, "the press lands").toHaveAttribute("aria-selected", "true")
  })
})
