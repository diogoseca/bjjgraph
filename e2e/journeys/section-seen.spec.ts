import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * WHO GETS AS FAR AS AN ARTICLE'S SECTIONS (v1.436.12): `neural_section_seen`, once a visit, when the sections of an article have stood in the reader's
 * window for a second (`seeSection`, reader.src.js). It carries the kind of page and nothing else.
 *   1. a place: nothing as the page opens, its sections under the first screen; one as they are scrolled to, `positions`; none for the scroll back
 *      up and down again, nor for the next article
 *   2. a page of ideas, whose sections are in view as it opens: one without a scroll, `principles`
 * The library's stand-in is page-views.spec.ts's, which says there why it says it has loaded.
 * Mutants: the rows `section-seen-*` of tests/artifacts/neural_app_mutants.mjs. NOT COVERED: a story over the page (the sections lie under the first
 * screen then, wherever a story shows), and the second itself: that a page drawn before its moves and its video counts nobody is claim 1's premise.
 */
type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const seen = (page: Page) => page.evaluate(() => (window as W).__seen as Record<string, unknown>[])
const top = (page: Page) => page.evaluate(() => Math.round((window as W).__neural._reader.body.getBoundingClientRect().top))

async function start(page: Page, path: string) {
  const j = journey(page)
  await j.boot(path, { beforeNavigate: async (page) => {
    await page.route("**/static/neural/content/*.json", r => r.continue())
    await page.addInitScript(() => {
      const w = window as W; w.__seen = []
      w.posthog = { __loaded: true, init() {}, register() {}, push() {}, on() {}, capture(name: string, props: object) { if (name === "neural_section_seen") w.__seen.push(props) } }
    })
  } })
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  return j
}
/** what the one event holds: the kind of page, and the two words every event of the app has */
const only = (type: string) => [{ variant: "neural", app_version: expect.anything(), node_type: type }]

for (const { size, touch } of [{ size: { width: 390, height: 691 }, touch: true }, { size: { width: 1440, height: 900 }, touch: false }]) test.describe(`${size.width}x${size.height}`, () => {
  test.use({ viewport: size, hasTouch: touch, isMobile: touch })
  test("a place's sections count once a visit, when they are scrolled to", async ({ page }) => {
    const j = await start(page, "/Positions/Mount/Top")
    await expect(page.locator("[data-land-film]"), "premise: the video is in, the article under it").toBeVisible()
    await j.advance(3000); await j.readerLayoutSettled(); await page.waitForTimeout(1500)
    expect(await top(page), "premise: the sections are under the first screen").toBeGreaterThan(size.height)
    expect(await seen(page), "nothing while they are").toEqual([])
    await j.toArticle({ touch })
    await expect.poll(() => seen(page), { message: "one, with the kind of page and nothing else" }).toEqual(only("positions"))
    // back up, and down again
    await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); await j.readerLayoutSettled(); await page.waitForTimeout(300)
    await j.toArticle({ touch }); await page.waitForTimeout(1500)
    // ...and the next article of the visit, by a link in the text
    const link = page.locator('[data-reader-body] a[href*="/Transitions/"]').first(), next = decodeURI(new URL((await link.getAttribute("href"))!, page.url()).pathname)
    await link.evaluate((e) => e.setAttribute("data-the-link", "")); await j.scrollTo("[data-the-link]", { touch }); await j.clickByMouse("[data-the-link]", "a link in the text")
    await expect(page.locator(READY)).toHaveAttribute("data-reader-path", next); await j.advance(3000); await j.readerLayoutSettled()
    await j.toArticle({ touch }); await page.waitForTimeout(1500)
    expect(await seen(page), "once a visit").toEqual(only("positions"))
  })
})

test("a page of ideas, whose sections are in view at once, counts without a scroll", async ({ page }) => {
  await start(page, "/Principles/Alignment")
  expect(await top(page), "premise: the sections are in view").toBeLessThan(700)
  await expect.poll(() => seen(page), { message: "one, by its own kind" }).toEqual(only("principles"))
})
