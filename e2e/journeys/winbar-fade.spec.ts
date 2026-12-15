import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * WINFADE (owner, 2026-12-15, before the release: "remove the win lose bar, it should fade out after 3s when other elements are shown
 * like any article things"; then "any article sections"). The brief called it WINBAR1, a name the 11 Nov rule already carries
 * (winbar-fold.spec.ts), so the code calls this one WINFADE. With any section of a node's page on screen (`_mapAlone` false: Moves,
 * Questions, the film, the article's sections), the win bar shows for 3 s after its last new value or its coming into view, then
 * fades (`data-faded`: .3s of opacity, then `visibility:hidden`, out of the accessibility tree). The map alone keeps it, as before.
 * One timer, one owner: the legend's writer (`updateUiShift`), on the frame clock, so these journeys drive it with `j.advance`.
 *
 * THE CLAIMS, from what the page emitted (the bar's attributes, its computed visibility and opacity once its CSS fade is over):
 *   1. (1440x900, mouse) beside the article the bar shows its first value, still shows 2.5 s later, and is gone 3.3 s after it
 *      (opacity 0, visibility hidden, out of the accessibility tree), the article still on screen;
 *   2. (1440x900, mouse) a new value (a move landed, the next decision's number) brings it back at once, the page never having left
 *      the screen, and it goes again 3 s later;
 *   3. (1440x900 mouse, 390x631 touch) the article put away (free roam, `_putReaderAway`: the map alone) keeps it well past 3 s;
 *      at 390x631 the page up has it away from the start (WINBAR1 of 11 Nov: the bar falls under the phone's column), so the phone's
 *      half is "never shown with the page up, shown and kept on the map alone";
 *   4. (1440x900 mouse, 390x631 touch) opponent Off (a study, OFF1): the bar is never shown, before and after the 3 s.
 * The bar has never taken a press: its legend is `pointer-events:none` (xdc-template.html), so "takes no press" holds faded or not;
 * what the fade adds is `visibility:hidden`, which the claims read.
 * HARNESS: frames move only with `j.advance` (the frame clock is pumped), the solve that prints the bar's value runs in a worker on
 * the wall clock (polled while pumping), and the CSS fade runs on the browser's own clock (read after it, never during). The DSL
 * serves `{}` dossiers, so no film: the page on screen is the card, the hand and the article.
 * MUTANTS: at the foot.
 */

type W = any
type J = ReturnType<typeof journey>
const READY = '[data-reader][data-reader-ready="true"]'
const settle = async (j: J) => { await j.advance(50); await j.readerLayoutSettled(); await j.advance(50) }

/** The bar as the page has it: the writer's decisions, the computed result, its number, the frame clock, and whether the page is up. */
const barOf = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, b = document.querySelector(".ng-winbar") as HTMLElement, cs = getComputedStyle(b)
  return { away: b.hasAttribute("data-away"), faded: b.hasAttribute("data-faded"), visibility: cs.visibility, opacity: Number(cs.opacity),
    chance: b.querySelector("[data-legend-win]")!.getAttribute("data-win-chance"), now: a.now as number, page: !a._mapAlone(),
    article: getComputedStyle(a._reader.articleEl).visibility === "visible" && a._reader.articleEl.getBoundingClientRect().height > 0,
    hand: a._choiceHandId ?? null }
})
/** The CSS fade (.3s each way) runs on the browser's clock: past it, what the page shows is settled. */
const afterFade = (page: Page) => page.waitForTimeout(400)

/** Pump frames until the bar has a number other than `not`; the frame after it is the first the writer has seen it on. */
async function nextValue(page: Page, j: J, not: string | null, what: string) {
  await expect.poll(async () => { await j.advance(50); const c = (await barOf(page)).chance; return !!c && c !== not },
    { message: what, timeout: 60_000 }).toBe(true)
  await j.advance(20)
  return barOf(page)
}

/** A point of bare map: the canvas owns it AND the app's own picker finds no node there (free-roam-article.spec.ts). */
const bareMap = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  try {
    for (let y = 80; y < innerHeight - 80; y += 23) for (let x = innerWidth - 40; x > 40; x -= 29) {
      if (document.elementFromPoint(x, y)?.tagName !== "CANVAS") continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [Math.round(x), Math.round(y)] as [number, number]
    }
    return null
  } finally { a._hover = was }
})
/** Put the article away as a player does: one press on bare map (BGCLOSE: the page closes whole, `_enterRoam`). */
async function roam(page: Page, j: J, touch: boolean) {
  await j.advance(600)
  const at = await bareMap(page)
  expect(at, "premise: bare map to press").not.toBeNull()
  if (touch) await page.touchscreen.tap(...at!); else await page.mouse.click(...at!)
  await settle(j)
  const s = await barOf(page)
  expect({ roam: await page.evaluate(() => !!(window as W).__neural._roam), page: s.page }, "premise: free roam, the map alone").toEqual({ roam: true, page: false })
}

test.describe("1440x900, by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("WINFADE 1, 2: beside the article the bar fades 3 s after its value, and a new value brings it back", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await expect(page.locator(READY)).toBeVisible()
    await settle(j)
    // a frame sampler, for the premise of claim 2: the page stays on screen through the move (the writer's other lifter is the page
    // coming into view, so a move that left the map alone for a frame would bring the bar back without a new value)
    await page.evaluate(() => { const w = window as W, a = w.__neural, f = a.updateUiShift; w.__aloneFrames = 0; a.updateUiShift = function (...x: unknown[]) { if (a._mapAlone()) w.__aloneFrames++; return f.apply(this, x) } })

    const v1 = await nextValue(page, j, null, "premise: the bar gets the first decision's number")
    expect({ page: v1.page, article: v1.article, away: v1.away }, "premise: the article is on screen and the bar beside it is not away").toEqual({ page: true, article: true, away: false })
    expect(v1.faded, "1: at its value the bar shows").toBe(false)
    await afterFade(page)
    expect(await barOf(page), "1: and is drawn").toMatchObject({ visibility: "visible", opacity: 1 })
    await j.advance(2500)
    const early = await barOf(page)
    expect(early.now - v1.now, "premise: 2.5 s of frames after its value").toBeLessThan(3)
    expect({ faded: early.faded, chance: early.chance }, "1: 2.5 s after its value it still shows (the 3 s are the count, not a sooner one)").toEqual({ faded: false, chance: v1.chance })
    await j.advance(800)
    const late = await barOf(page)
    expect(late.now - v1.now, "premise: 3.3 s of frames after its value").toBeGreaterThan(3)
    expect({ page: late.page, article: late.article, chance: late.chance }, "premise: the article still on screen, the same number").toEqual({ page: true, article: true, chance: v1.chance })
    expect(late.faded, "1: 3 s after its value, beside the article, the bar fades").toBe(true)
    await afterFade(page)
    expect(await barOf(page), "1: faded: opacity 0 and hidden (out of hit-testing and the accessibility tree)").toMatchObject({ visibility: "hidden", opacity: 0 })
    await expect(page.locator(".ng-winbar"), "1: and a screen reader does not have it").toBeHidden()
    expect(await page.evaluate(() => { const b = document.querySelector(".ng-winbar")!.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t?.closest(".ng-winbar") }),
      "1: no press reaches it").toBe(false)

    // 2: a move to another position; every draw that could end the exchange early is rigged (CLAUDE.md 6.3)
    await j.rig("resolve", [0]); await j.rig("outcome", Array(32).fill(0)); await j.rig("opp-finish", [0.99])
    const move = await page.evaluate(() => {
      const a = (window as W).__neural, dealt = (a.optionIdxs || []).map((i: number) => a.nodes[i].t)
      return ["Mount to Knee on Belly", "Mount to 3-4 Mount", "Mount to S-Mount"].find(t => dealt.includes(t)) ?? null
    })
    expect(move, "premise: the hand deals a move to another position").toBeTruthy()
    await page.evaluate(() => { (window as W).__aloneFrames = 0 })
    await j.pick(move!)
    await j.nextHand(30000)
    const v2 = await nextValue(page, j, v1.chance, "premise: the next decision's number arrives (a different one)")
    expect({ hand: v2.hand !== v1.hand, page: v2.page, article: v2.article, away: v2.away }, "premise: a new decision, the page on screen, the bar not away").toEqual({ hand: true, page: true, article: true, away: false })
    expect(await page.evaluate(() => (window as W).__aloneFrames), "premise: no frame of the map alone through the move (only the value can bring it back)").toBe(0)
    expect(v2.faded, "2: a new value brings the bar back at once").toBe(false)
    await afterFade(page)
    expect(await barOf(page), "2: drawn again").toMatchObject({ visibility: "visible", opacity: 1 })
    await j.advance(3300)
    const again = await barOf(page)
    expect(again.chance, "premise: the same number 3.3 s on").toBe(v2.chance)
    expect(again.faded, "2: and 3 s after the new value it goes again").toBe(true)
  })

  test("WINFADE 3: the article put away keeps the bar well past 3 s (1440x900)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await expect(page.locator(READY)).toBeVisible()
    await settle(j)
    await nextValue(page, j, null, "premise: the bar gets the decision's number")
    await roam(page, j, false)
    const t0 = (await barOf(page)).now
    for (const step of [1500, 2000, 3000, 4000]) {
      await j.advance(step)
      const s = await barOf(page)
      expect({ page: s.page, away: s.away, faded: s.faded }, `3: the map alone, ${(s.now - t0).toFixed(1)} s on: the bar is neither away nor faded`).toEqual({ page: false, away: false, faded: false })
    }
    expect((await barOf(page)).now - t0, "premise: well past 3 s").toBeGreaterThan(10)
    await afterFade(page)
    expect(await barOf(page), "3: the map alone: the bar is drawn").toMatchObject({ visibility: "visible", opacity: 1 })
  })
})

test.describe("390x631, by touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })

  test("WINFADE 3: on a phone the page up never shows the bar, and the article put away shows it and keeps it past 3 s (390x631)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await expect(page.locator(READY)).toBeVisible()
    await settle(j)
    await nextValue(page, j, null, "premise: the bar gets the decision's number")
    for (const step of [0, 3500]) {
      await j.advance(step || 20)
      await afterFade(page)
      const s = await barOf(page)
      expect(s.page, "premise: the page is up").toBe(true)
      expect(s.visibility, "3: with the page up on a phone the bar is not shown (under the column: away)").toBe("hidden")
    }
    await roam(page, j, true)
    const t0 = (await barOf(page)).now
    for (const step of [1500, 2000, 3000, 4000]) {
      await j.advance(step)
      const s = await barOf(page)
      expect({ page: s.page, away: s.away, faded: s.faded }, `3: the map alone, ${(s.now - t0).toFixed(1)} s on: the bar is neither away nor faded`).toEqual({ page: false, away: false, faded: false })
    }
    await afterFade(page)
    expect(await barOf(page), "3: the map alone: the bar is drawn").toMatchObject({ visibility: "visible", opacity: 1 })
  })
})

const OFF = { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } }
for (const [width, height, touch] of [[1440, 900, false], [390, 631, true]] as [number, number, boolean][]) {
  test.describe(`${width}x${height}, by ${touch ? "touch" : "mouse"}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test(`WINFADE 4: opponent Off never shows the bar, before or after the 3 s (${width}x${height})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/", { initialState: OFF, keepTutorial: true })
      await j.land("Mount Top")
      expect(await page.evaluate(() => (window as W).__neural._studyRoll), "premise: Off is a study").toBe(true)
      await settle(j)
      for (const step of [200, 1500, 2500, 4000]) {
        await j.advance(step)
        await afterFade(page)
        const s = await barOf(page)
        expect({ away: s.away, visibility: s.visibility }, `4: Off: the bar is away and not shown (${step} ms more)`).toEqual({ away: true, visibility: "hidden" })
      }
    })
  })
}

// MUTANTS (WINFADE, 2026-12-15; each built into the served bundle, the MDP pin re-hashed, this file run against each under the lock,
// on the tree merged with dev v1.401.3; the clean build 5 of 5 green, and so the neutral control C0, the value's version bumped by 2):
//   M1  the timer never armed (`data-faded` never written true) ................. red: "1: 3 s after its value, beside the article, the bar fades"
//   M2  not re-armed on a value (only the bar coming into view starts the count) . red: "1: 2.5 s after its value it still shows ..."
//   M2b a new value does not bring back a bar already faded ...................... red: "2: a new value brings the bar back at once"
//   M3  the fade applied with the article away (`live = !away`) .................. red at 1440 and 390: "3: the map alone, 3.5 s on: ..."
//   M5  the stylesheet's `.ng-winbar[data-faded]` rule removed .................... red: "1: faded: opacity 0 and hidden ..."
// NOT KILLED, recorded so nobody reads this file as covering it: M4, the hand term of `_mapAlone` removed (the reader's Moves not
// counted as a section of the page). Every page these journeys open has its card or its article on screen too, so the hand alone
// never decides here; the state where it would (the practice pill's "Hide article" with the card closed and the hand up) is NOT
// COVERED. The bar put away with the key at 3 s (PR #513's M3, the first cut) is map-sleeps.spec.ts's: red there at "the Win/Lose
// bar is not put away with the key (M3)".
