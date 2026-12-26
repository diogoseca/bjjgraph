import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE TWO PANELS THAT COME LATER (v1.429.0). The modifiers' panel (in Settings) and the belt lessons (in Master the game) are not on the
 * way to the first hand, so they are not in the first download: the modifiers ride in settings-ui.js, the lessons in corridor.js, each
 * asked for by the press that needs it. (The routes are set in `beforeNavigate`: the harness's own, set by its boot, would answer first.)
 * On a slow line a press comes before its file. Then the place says that it is coming, further
 * presses throw nothing, and it is drawn there the moment it lands, with the pointer still where it pressed. If the file does not come,
 * the place says so and offers Retry. Settings' own waiting card, its Close and its Retry are settings-lazy.spec.ts's.
 *
 * MUTANTS (each in the served bundle): the landing draws nothing → "drawn the moment they land"; it waits for the pointer to leave, as
 * other late files do → the same, with the mouse; no sign → "says that they are coming"; a failed load kept as the answer → "Retry
 * asks again".
 */
type W = any
const CORRIDOR = /\/static\/neural\/app\/corridor\.js(?:\?|$)/, SETTINGS = /\/static\/neural\/app\/settings-ui\.js(?:\?|$)/
const SIZES = [{ name: "390x631", width: 390, height: 631, touch: true }, { name: "1440x900", width: 1440, height: 900, touch: false }]
/** every throw of the page, by whatever way it leaves it */
const throws = (page: Page) => { const said: string[] = []; page.on("pageerror", (e) => said.push(String(e))); return said }
const sign = (page: Page, kind: "loading" | "error") => page.locator(`[data-corridor-load="${kind}"]`)
const lessons = (page: Page) => page.locator(".ng-corridor [data-lesson]")
/** Master the game with its belt lessons unfolded: what "View Collection" and an objective's button do */
const openLessons = (page: Page) => page.evaluate(() => (window as W).__neural.openCorridor())

for (const { name, width, height, touch } of SIZES) test.describe(name, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  const press = async (page: Page, sel: string) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await (touch ? l.tap() : l.click()) }

  test("the belt lessons on a slow line: the place says that they are coming, and they are drawn the moment they land", async ({ page }) => {
    const said = throws(page), asked: string[] = []; let land!: () => void; const held = new Promise<void>((r) => (land = r))
    const j = journey(page); await j.boot("/", { lateLessons: true, beforeNavigate: () => page.route(CORRIDOR, async (route) => { asked.push(route.request().url()); await held; await route.continue() }) }); await j.land("Mount Top")
    expect(asked, "nothing asks for the lessons before Master the game opens").toEqual([])
    await openLessons(page)
    const row = "[data-master-belts]"
    await expect.poll(() => asked.length, { message: "opening Master the game asks for them" }).toBe(1)
    await expect(sign(page, "loading"), "the place says that they are coming").toBeVisible()
    await press(page, row); await expect(sign(page, "loading")).toBeHidden(); await press(page, row)   // folded, and open again before the file is there
    await expect(sign(page, "loading"), "and still does after more presses").toBeVisible()
    await expect(lessons(page)).toHaveCount(0)
    land()   // the mouse is still on the row it pressed
    await expect(lessons(page).first(), "drawn the moment they land").toBeVisible()
    await expect(sign(page, "loading")).toHaveCount(0)
    expect(asked.length, "asked for once").toBe(1); expect(said, "and nothing was thrown").toEqual([])
    await press(page, ".ng-belt-toggle")   // the drawn lessons answer a press
    expect(said).toEqual([])
  })

  test("the belt lessons' file does not come: the place says so, and Retry asks again", async ({ page }) => {
    const said = throws(page), asked: string[] = []
    const j = journey(page); await j.boot("/", { lateLessons: true, beforeNavigate: () => page.route(CORRIDOR, (route) => { asked.push(route.request().url()); return asked.length === 1 ? route.fulfill({ status: 503, contentType: "text/javascript", body: "" }) : route.continue() }) }); await j.land("Mount Top"); await openLessons(page)
    await expect(sign(page, "error"), "the place says so").toBeVisible()
    await press(page, '[data-corridor-load="error"] button')
    await expect(lessons(page).first(), "Retry asks again, and they are drawn").toBeVisible()
    expect(asked.length).toBe(2); expect(asked[1], "by an address of its own, or the browser gives the failure back").not.toBe(asked[0]); expect(said).toEqual([])
  })

  test("Master the game left before the lessons land: nothing is drawn elsewhere, and they are there when it opens again", async ({ page }) => {
    const said = throws(page); let land!: () => void; const held = new Promise<void>((r) => (land = r))
    const j = journey(page); await j.boot("/", { lateLessons: true, beforeNavigate: () => page.route(CORRIDOR, async (route) => { await held; await route.continue() }) }); await j.land("Mount Top"); await openLessons(page)
    await expect(sign(page, "loading")).toBeVisible()
    await page.evaluate(() => (window as W).__neural._exitStudyTo("explore")); land()
    await page.evaluate(() => (window as W).__neural._ensureCorridor())
    await expect(page.locator(".ng-corridor")).toHaveCount(0)
    await openLessons(page); await expect(lessons(page).first(), "there at once").toBeVisible(); expect(said).toEqual([])
  })

  test("the modifiers on a slow line: Settings says that it is loading, and opens on them when it lands", async ({ page }) => {
    const said = throws(page); let land!: () => void; const held = new Promise<void>((r) => (land = r))
    const j = journey(page); await j.boot("/", { beforeNavigate: () => page.route(SETTINGS, async (route) => { await held; await route.continue() }) })
    await page.evaluate(() => { void (window as W).__neural.openSettings("modifiers") }); await expect(page.locator('[data-settings-load="loading"]')).toBeVisible()
    await page.evaluate(() => { void (window as W).__neural.openSettings("modifiers") }); await expect(page.locator('[data-settings-load="loading"]')).toBeVisible()
    land(); await expect(page.locator("[data-mod-add]"), "the modifiers' panel is drawn").toBeVisible()
    await press(page, "[data-mod-add]"); await page.locator("[data-mod-name]").fill("Armbar from Mount"); await press(page, "[data-mod-save]")
    await expect(page.locator('[data-mod="Armbar from Mount"]'), "and takes a modifier").toBeVisible(); expect(said).toEqual([])
  })
})
