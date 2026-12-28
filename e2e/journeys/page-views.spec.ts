import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * A PAGE OPENED INSIDE THE APP IS A PAGE VIEW (v1.430.16; found by pressing today's app). The statistics library sends one page
 * view on a full load. The next article opened from the search, the map, a link in the text or the drawer sent none, so a visit
 * that read five pages counted as one. Each way in below is a real press, and each is exactly one page view with the address and
 * the title of the page opened. None for the addresses a roll writes itself, none of ours for the first page (the library's own).
 *
 * THE LIBRARY'S STAND-IN IS SET BEFORE THE APP STARTS AND SAYS IT HAS LOADED (`__loaded`): the site's loader leaves such a one
 * alone, so a keyed build (a deploy) and a keyless one (a pull request) run the same. It keeps what the library itself reads off
 * the document at that moment, its address and its title (posthog-js 1.447.12, `calculateEventProperties`).
 *
 * Mutants: the `page-view-` rows of tests/artifacts/neural_app_mutants.mjs. The rule itself, and the library that is absent, late,
 * refused or throwing: tests/page_views.test.mjs. NOT COVERED: Back and Forward, which are not counted.
 */
type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const views = (page: Page) => page.evaluate(() => (window as W).__views as [string, string][])
const here = (page: Page) => page.evaluate(() => [location.pathname, document.title] as [string, string])

async function start(page: Page, path: string) {
  const j = journey(page)
  await j.boot(path, {
    beforeNavigate: async (page) => {
      await page.addInitScript(() => {
        const w = window as W; w.__views = []
        w.posthog = { __loaded: true, init() {}, register() {}, push() {}, on() {}, capture(name: string) { if (name === "$pageview") w.__views.push([location.pathname, document.title]) } }
      })
    },
  })
  return j
}
/** Exactly one more page view than before, and it is the page that is open now. */
async function one(page: Page, before: number, from: string, what: string) {
  await expect.poll(async () => (await here(page))[0], { message: "premise: " + what + " opened another page" }).not.toBe(from)
  const now = await here(page)
  expect((await views(page)).slice(before), what + ": one page view, with the address and title of the page opened").toEqual([now])
}

test("the first page is the library's own: the app sends none for it", async ({ page }) => {
  await start(page, "/Positions/Mount/Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  expect(await views(page), "none of ours for the first page").toEqual([])
})

test("an article opened from the search is one page view", async ({ page }) => {
  const j = await start(page, "/Positions/Mount/Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  await j.clickByMouse(".ng-search", "the search icon")
  await page.keyboard.type("half guard")
  const row = '.ng-learning-list [data-search-row="Positions/Half-Guard"]'
  await expect(page.locator(row).first()).toBeVisible({ timeout: 30_000 })
  await j.clickByMouse(row, "the search result")
  await expect(page.locator(READY)).toHaveAttribute("data-reader-path", /\/Positions\/Half-Guard/)
  await one(page, 0, "/Positions/Mount/Top", "a search result")
})

test("a link in the text is one page view", async ({ page }) => {
  const j = await start(page, "/Positions/Mount/Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  const link = page.locator('[data-reader-body] a[href*="/Transitions/"]').first()
  const url = new URL((await link.getAttribute("href"))!, page.url())
  await link.scrollIntoViewIfNeeded()
  await link.evaluate((e) => e.setAttribute("data-the-link", ""))
  await j.clickByMouse("[data-the-link]", "a link in the text")
  await expect(page.locator(READY)).toHaveAttribute("data-reader-path", decodeURI(url.pathname))
  await one(page, 0, "/Positions/Mount/Top", "a link in the text")
})

test("a node pressed on the map is one page view", async ({ page }) => {
  const j = await start(page, "/Positions/Mount/Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  await j.readerLayoutSettled(); await j.advance(6000)
  // Any node drawn on the bare map but the one open, its other half and the moves dealt (a press on one of those plays it). NOT places
  // alone: beside Mount the camera frames techniques only, and a search for a second place found none.
  const at = await page.evaluate(() => {
    const a = (window as W).__neural, r = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, open = a._nodeAndRoleForPath(location.pathname).idx, was = a._hover
    try {
      const dealt = new Set<number>(a.optionIdxs || [])
      for (const n of a.nodes) {
        if (!["positions", "transitions", "submissions"].includes(n.ty) || n.idx === open || n.pi === open || dealt.has(n.idx) || dealt.has(n.pi)) continue
        const x = r.left + a.W / 2 + (n.x - a.cam.cx) * s, y = r.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s
        if (x < 20 || y < 46 || x > innerWidth - 20 || y > innerHeight - 20 || document.elementFromPoint(x, y) !== a.canvas) continue
        a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
        if (a._hover?.idx === n.idx) return { x, y }
      }
      return null
    } finally { a._hover = was }
  })
  expect(at, "premise: another node is drawn on the map and pressable").not.toBeNull()
  await page.mouse.click(at!.x, at!.y)
  await one(page, 0, "/Positions/Mount/Top", "a node on the map")
})

test("a system opened from the drawer is one page view", async ({ page }) => {
  const j = await start(page, "/Positions/Mount/Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  await j.clickByMouse(".ng-search", "the search icon")
  await page.keyboard.type("danaher")
  const row = page.locator(".ng-learning-list [data-search-row][data-system-row]").first()
  await expect(row).toBeVisible({ timeout: 30_000 })
  await row.evaluate((e) => e.setAttribute("data-the-system", ""))
  await j.clickByMouse("[data-the-system]", "a system's row")
  await expect(page.locator(READY)).toHaveAttribute("data-reader-path", /\/Systems\//)
  await one(page, 0, "/Positions/Mount/Top", "a system")
})

// The one address a roll PUSHES is where it begins (`rollFromPosition`); its moves replace. Only the press's mark (`_trackExplore`) tells
// this entry from a place opened on the map, so it has a journey of its own.
test("a roll begun at another place writes that place's address, and is no page view", async ({ page }) => {
  const j = await start(page, "/Positions/Mount/Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 45_000 })
  await j.clickByMouse(".ng-logo", "open the drawer")
  await page.evaluate(() => (window as W).__neural.openPane("explore")); await j.advance(300)
  const head = page.locator("[data-explore-section]", { hasText: /^Transitions/ }).first()
  await expect(async () => { await j.advance(100); expect(await head.boundingBox(), "premise: Explore's Transitions section").not.toBeNull() }).toPass({ timeout: 15_000 })
  const box = (await head.boundingBox())!
  await page.mouse.click(box.x + 20, box.y + box.height / 2); await j.advance(300)
  const row = page.locator("[data-play-from]").first()
  await row.scrollIntoViewIfNeeded()
  const id = await row.getAttribute("data-play-from")
  const entries = await page.evaluate(() => history.length)
  await j.clickByMouse(`[data-play-from="${id}"]`, "a technique's play button")
  await j.advance(100)
  await j.clickByMouse(".ng-cf-yes", "the sheet's Start roll")
  await j.advance(1500)
  expect([(await here(page))[0] !== "/Positions/Mount/Top", await page.evaluate(() => history.length)], "premise: the roll begun there wrote its address, on an entry of its own").toEqual([true, entries + 1])
  expect(await views(page), "a roll begun is no page view").toEqual([])
})

test("a roll of three moves writes its own addresses, and none is a page view", async ({ page }) => {
  const j = await start(page, "/")
  await j.land("Mount Top")
  const seen = new Set<string>([(await here(page))[0]])
  for (let n = 0; n < 3; n++) {
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    // a transition that lands on a position, by name: a finish ends the round, and the next roll would start elsewhere
    const titles: string[] = await page.evaluate(() => { const a = (window as W).__neural
      const lands = (o: W) => { try { return a.nodes[a._tableLanding(a._actOf(o), a.playerRole, o.idx, a.currentPos)] } catch { return null } }
      return (a._optList || []).filter((o: W) => a.nodes[o.idx].ty === "transitions" && lands(o)?.ty === "positions").map((o: W) => a.nodes[o.idx].t as string).sort() })
    expect(titles.length, "premise: a transition that lands on a position was dealt").toBeGreaterThan(0)
    await j.pick(titles[n % titles.length])
    await j.nextHand()
    seen.add((await here(page))[0])
  }
  const commits = (await j.beats()).filter((b) => b.beat === "commit").length
  expect([commits, seen.size > 1], "premise: three moves played, and the address moved with them").toEqual([3, true])
  expect(await views(page), "the addresses of the roll are no page views").toEqual([])
})
