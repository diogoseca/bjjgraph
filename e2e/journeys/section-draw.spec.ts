import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE SECTIONS' TEST IN THE BROWSER (v1.438.0): neural/src/sections-look.src.js, `seeSection` and `dress` in reader.src.js. Who is drawn, once, and what is
 * sent is proved without a browser (tests/sections_draw.test.mjs); here is what only a page can say:
 *   1. the sections stand in their group's look from their first frame, also when the reader's file is three seconds late, and are never drawn in
 *      another; a page with its sections under the first screen draws nobody; the draw goes out as they are scrolled to, not a second later (what the
 *      other event waits for), once, with the size and the kind of page; the next page has the same look and draws nothing
 *   2. what the draw waits for begins at one height in both groups, row of names or not: else one group would be counted sooner than the other
 *   3. a page whose sections are in view as it opens draws after their second, without a scroll
 * The group is rigged (`sections`, one throw), never by chance; `__NG_SECTIONS__` runs the test while its switch is off. The library's stand-in is
 * section-seen.spec.ts's.
 */
type W = any
const READY = '[data-reader][data-reader-ready="true"]', PLACE = "/Positions/Mount/Top"
const GROUPS = [["today", 0.1, "original"], ["new", 0.9, "new"]] as const
type Sent = { name: string; at: number; props: Record<string, unknown> }
const sent = (page: Page, name = "neural_sections_drawn") => page.evaluate((n) => ((window as W).__sent as Sent[]).filter((e) => e.name === n), name)
const looks = (page: Page) => page.evaluate(() => (window as W).__looks as string[])

async function start(page: Page, path: string, throws: number, { late = 0, keep = false } = {}) {
  const j = journey(page)
  await j.boot(path, { preserveStorage: keep, beforeNavigate: async (page) => {
    if (late) await page.route("**/neural/app/reader.js*", async (r) => { await new Promise((f) => setTimeout(f, late)); await r.continue() })
    await page.addInitScript((throws) => {
      const w = window as W; w.__NG_SECTIONS__ = true; w.__NEURAL_RIG = { sections: [throws] }; w.__sent = []; w.__marks = {}; w.__looks = []
      // what the reader watches in its pane, the draw's own watch among it (claim 2)
      const watch = IntersectionObserver.prototype.observe; IntersectionObserver.prototype.observe = function (e) { if ((this.root as Element | null)?.matches?.(".ng-reader") && e.matches(".ng-jump,[data-reader-body]")) w.__watched = e; return watch.call(this, e) }
      w.posthog = { __loaded: true, init() {}, register(m: object) { Object.assign(w.__marks, m) }, push() {}, on() {}, capture(name: string, props: object) { w.__sent.push({ name, at: performance.now(), props }) } }
      // every look a section has ever stood on the page in, read at each change of the page
      new MutationObserver(() => { const r = document.querySelector<HTMLElement>(".ng-reader"), way = r?.querySelector(".ng-section-card") && (r.dataset.sections || "none"); if (way && w.__looks.at(-1) !== way) w.__looks.push(way) }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-sections"] })
    }, throws)
  } })
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 }); await j.landSettled(); await j.readerLayoutSettled()
  return j
}

for (const { size, touch, view } of [{ size: { width: 390, height: 691 }, touch: true, view: "phone" }, { size: { width: 1440, height: 900 }, touch: false, view: "wide" }]) test.describe(`${size.width}x${size.height}`, () => {
  test.use({ viewport: size, hasTouch: touch, isMobile: touch })

  for (const [group, throws, look] of GROUPS) test(`1. ${group}: its look from the first frame, drawn as its sections are scrolled to, once`, async ({ page }) => {
    const j = await start(page, PLACE, throws, { late: 3000 }); expect(await looks(page), "the one look its sections ever stood in, with a late file").toEqual([look])
    await page.waitForTimeout(1500); expect(await sent(page), "nothing while they are under the first screen").toEqual([]); expect(await page.evaluate(() => (window as W).__marks), "nor a mark").not.toHaveProperty("sections")
    await j.toArticle({ touch }); await expect.poll(() => sent(page, "neural_section_seen"), { message: "premise: they have stood there for a second" }).toHaveLength(1)
    const drawn = await sent(page); expect(drawn.map((e) => e.props), "one draw").toEqual([{ variant: "neural", app_version: expect.anything(), group, loaded: true, view, node_type: "positions", "$feature/sections": group }])
    expect((await sent(page, "neural_section_seen"))[0].at - drawn[0].at, "as they came, before that second").toBeGreaterThan(500); expect(await page.evaluate(() => (window as W).__marks)).toMatchObject({ sections: group })
    expect(await looks(page), "nothing has changed under the reader").toEqual([look])
    const k = await start(page, "/Positions/Mount/Bottom", 1 - throws, { keep: true }); expect(await looks(page), "the next page").toEqual([look]); await k.toArticle({ touch }); await expect.poll(() => sent(page, "neural_section_seen")).toHaveLength(1); expect(await sent(page), "once a browser").toEqual([])
  })

  test("2. what the draw waits for begins at one height in both groups", async ({ page }) => {
    const at: number[] = []; for (const [, throws, look] of GROUPS) { await start(page, PLACE, throws); expect(await looks(page), "premise").toEqual([look]); at.push(await page.evaluate(() => Math.round((window as W).__watched.getBoundingClientRect().top + (window as W).__neural._reader.root.scrollTop))) }
    expect(await page.locator(".ng-jump").isVisible(), "premise: the second has a row of names, on a phone").toBe(view === "phone"); expect(Math.abs(at[0] - at[1]), `one height: ${at.join(" and ")}`).toBeLessThanOrEqual(1)
  })
})

test("3. a page whose sections are in view at once draws without a scroll", async ({ page }) => {
  await start(page, "/Principles/Alignment", 0.9); await expect.poll(async () => (await sent(page)).map((e) => [e.props.group, e.props.node_type])).toEqual([["new", "principles"]])
})
