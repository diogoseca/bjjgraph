import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THREE MOTIONS OF A ROLL (v1.428.0), in a real browser: a press works during each of them as it does at rest, and nothing of them is
 * left on the map when the board is taken away. What each frame draws, and under reduced motion, is tests/roll_motions.test.mjs.
 *
 * MUTANT (by hand, on the served bundle): a hand that refuses a press while the lights travel → "one press, one move".
 */
const at = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural
  return { now: a.now, way: a._wayT, ripples: a.ripples.filter((r: any) => !r.done).length, swept: !!a._swept, sweep: !!a._sweep, chain: !!a._chain,
    commits: (a.beats || []).filter((b: any) => b.beat === "commit").length, paused: a.paused }
})

for (const [width, height, touch] of [[1280, 800, false], [390, 631, true]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

  test("a move is played while the lights still travel, and a restart takes the verdict off the map", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    const name = await page.evaluate(() => (window as any).__neural._optList.find((o: any) => o.node.ty === "transitions").node.t)
    // the landing's own lights again, on the hand that is up: a press in their first frames plays the move
    await page.evaluate(() => { const a = (window as any).__neural; a.startLandRipple(a.currentPos, a.optionIdxs) })
    await j.advance(50)
    const during = await at(page)
    expect(during.ripples, "premise: the lights are under way").toBeGreaterThan(0)
    expect(during.now, "premise: before the last one arrives").toBeLessThan(during.way)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    if (touch) await page.locator(`[data-tech="${name}"]`).first().tap()
    else await j.clickByMouse(`[data-tech="${name}"]`, "the move, while the lights travel")
    expect((await at(page)).commits - during.commits, "one press, one move").toBe(1)
    // the verdict stays on the gauge over a game that goes on; a restart takes it away at once
    await j.advanceUntil("sweep_land", 20000, 40)
    expect((await at(page)).swept, "premise: the verdict stands on the gauge").toBe(true)
    await page.evaluate(() => (window as any).__neural.resetRoll())
    const after = await at(page)
    expect([after.swept, after.sweep, after.chain], "nothing of the roll is left on the map").toEqual([false, false, false])
  })
})
