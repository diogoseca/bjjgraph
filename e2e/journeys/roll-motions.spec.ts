import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THREE MOTIONS OF A ROLL (v1.428.0), in a real browser: a press works during each of them as it does at rest, and nothing of them is
 * left on the map when the board is taken away. What each frame draws, and under reduced motion, is tests/roll_motions.test.mjs.
 *
 * MUTANTS (by hand, on the served bundle): a hand that refuses a press while the lights travel → "one press, one move"; the player's
 * own finished travel taken for the failed arrow's → "drawn out, not there at once".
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
    // the hand is laid out only when the opening's board is in, and the tray runs on past the screen's edge: both before the lights start
    await j.openingBoardIn()
    const name = await page.evaluate(() => (window as any).__neural._optList.find((o: any) => o.node.ty === "transitions").node.t)
    const card = `[data-tech="${name}"] .ng-choice-title-button`
    await page.locator(card).first().scrollIntoViewIfNeeded()
    await j.scrollSettled(card)
    // the landing's own lights again, on the hand that is up: a press in their first frames plays the move
    await page.evaluate(() => { const a = (window as any).__neural; a.startLandRipple(a.currentPos, a.optionIdxs) })
    await j.advance(50)
    const during = await at(page)
    expect(during.ripples, "premise: the lights are under way").toBeGreaterThan(0)
    expect(during.now, "premise: before the last one arrives").toBeLessThan(during.way)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    if (touch) await page.locator(card).first().tap()
    else await j.clickByMouse(card, "the move, while the lights travel")
    expect((await at(page)).commits - during.commits, "one press, one move").toBe(1)
    // the verdict stays on the gauge over a game that goes on; a restart takes it away at once
    await j.advanceUntil("sweep_land", 20000, 40)
    expect((await at(page)).swept, "premise: the verdict stands on the gauge").toBe(true)
    await page.evaluate(() => (window as any).__neural.resetRoll())
    const after = await at(page)
    expect([after.swept, after.sweep, after.chain], "nothing of the roll is left on the map").toEqual([false, false, false])
  })

  test("after a real miss the failed arrow is drawn out, then the opponent's arrows one after the other", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    for (const [tag, v] of Object.entries({ "opp-finish": .99, "opp-pick": 0, "ai-skill": .5, "max-moves": .9 })) await j.rig(tag, Array(16).fill(v))
    await j.land("Mount Top")
    const name = await page.evaluate(() => (window as any).__neural._optList.find((o: any) => o.node.ty === "transitions" && o.node.cal.outcomes.find((r: any) => r.result !== "success")?.result === "failure").node.t)
    await j.rig("resolve", [0.999]); await j.rig("outcome", Array(16).fill(0))
    await j.pick(name)
    await j.advanceUntil("sweep_start", 20000, 40)
    // every 60 ms of the game to the next hand: how much of each arrow is drawn (its length on the screen over the two orbs' distance)
    const seen: { t: number; legs: { who: string; part: number }[]; seg: number | null }[] = []
    for (let k = 0; k < 160; k++) {
      await j.advance(60)
      const f = await page.evaluate(() => {
        const a = (window as any).__neural, s = a.W / a.cam.vw, p = a.pulse && !a.pulse.done ? a.pulse : null
        return { t: a.now, on: !!a._chain && a._chain.out == null, seg: p ? p.seg : null, legs: a._chain && a._lastChain ? a._lastChain.legs.map((L: any) => ({ who: L.who, part: Math.hypot(L.x2 - L.x1, L.y2 - L.y1) / (Math.hypot(a.nodes[L.b].x - a.nodes[L.a].x, a._LY(a.nodes[L.b]) - a._LY(a.nodes[L.a])) * s) })) : [] }
      })
      if (f.on) seen.push(f); else if (seen.length) break
    }
    const own = seen.filter((f) => f.legs[0]?.who === "you").map((f) => ({ t: f.t, part: f.legs[0].part })), whole = Math.max(...own.slice(0, 20).map((f) => f.part))
    expect(own.length, "premise: the failed arrow was read").toBeGreaterThan(8)
    expect(own[0].part, "drawn out, not there at once").toBeLessThan(0.6 * whole)
    const his = seen.filter((f) => f.legs.some((L) => L.who === "opp"))
    expect(his.length, "premise: the opponent's turn was read").toBeGreaterThan(5)
    for (const f of his) if (f.seg != null) expect(f.legs.filter((L) => L.who === "opp").length, "no arrow before its turn").toBeLessThanOrEqual(f.seg + 1)
    expect(his[0].legs.find((L) => L.who === "opp")!.part, "his first arrow grows from where you stood").toBeLessThan(0.6)
  })
})
