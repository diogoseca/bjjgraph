import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THREE MOTIONS OF A ROLL (v1.427.0), in a real browser: a press works during each of them as it does at rest, and nothing of them is
 * left on the map when the board is taken away. What each frame draws, and under reduced motion, is tests/roll_motions.test.mjs.
 *
 * MUTANTS (by hand, on the served bundle): a hand that refuses a press while the lights travel → "one press, one move"; the player's
 * own finished travel taken for the failed arrow's → "drawn out, not there at once"; a turn that is left counted as whole → "the arrow
 * he never came to is not drawn".
 * BEFORE AND AFTER, the same test on both bundles: "a landing's moves are lit as one" is red on v1.424.2, at "lit within 0.7 s" and at
 * "no arrowhead on a line whose light travels".
 */
const at = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural
  return { now: a.now, way: a._wayT, ripples: a.ripples.filter((r: any) => !r.done).length, swept: !!a._swept, sweep: !!a._sweep, chain: !!a._chain,
    commits: (a.beats || []).filter((b: any) => b.beat === "commit").length, paused: a.paused }
})

/** The hand a player can press: the opening's board is in, and the hand has sorted itself by its win chances, which come from a worker in real
 * time (a card scrolled to before that can move out of the row: landing-reveal.spec.ts). */
const handStands = async (j: ReturnType<typeof journey>, page: Page) => {
  await j.openingBoardIn()
  await expect(page.locator("[data-choice-value-status]").first(), "premise: the hand has sorted itself").toHaveText("Sorted by win chance", { timeout: 30_000 })
}

/** His arrows as the last frame drew them, each as a part of the way between its two orbs; `legs`: how many his turn has. */
const his = (page: Page) => page.evaluate(() => {
  const w = window as any, a = w.__neural
  w.__his ||= () => { const s = a.W / a.cam.vw; return a._lastChain.legs.filter((L: any) => L.who === "opp").map((L: any) => Math.hypot(L.x2 - L.x1, L.y2 - L.y1) / (Math.hypot(a.nodes[L.b].x - a.nodes[L.a].x, a.nodes[L.b].y - a.nodes[L.a].y) * s)) }
  const p = a.pulse && !a.pulse.done ? a.pulse : null
  return { seg: p ? p.seg : null, t: p ? p.t : null, grown: (a._chain?.legs || []).find((L: any) => L.who === "opp")?.g as number, legs: (a._chain?.legs || []).filter((L: any) => L.who === "opp").length, open: !!a._chain && !a._chain.ended, drawn: (a._chain && a._lastChain ? w.__his() : []) as number[] }
})
/** a press where the control lies, once it is there and shown (a mouse, or a finger where the page has touch) */
const press = async (page: Page, selector: string, what: string) => {
  const c = page.locator(selector).first()
  await expect(c, `premise: ${what} is there`).toBeVisible()
  // (the press scrolls to it by itself, and takes the new one when the panel is drawn again under it; a scroll of its own did not)
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await c.tap(); else await c.click()
}

for (const [width, height, touch] of [[1280, 800, false], [390, 631, true]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

  test("a move is played while the lights still travel, and a restart takes the verdict off the map", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    // (the tray runs on past the screen's edge: the card is brought in before the lights start)
    await handStands(j, page)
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

  test("a landing's moves are lit as one, and a line's arrowheads come after its own light", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await handStands(j, page)
    // Gift Wrap by name (v1.431.0): it was the first move of this hand. NOT COVERED, and broken in the app, before v1.431.0 as after it: the
    // arrowheads that stand while the hand is on its way are still painted in the first frame of the lights on High Mount (Consolidate
    // Mount), and in the first three on Knee on Belly (Mount to Knee on Belly).
    const name = "Gift Wrap"
    expect(await page.evaluate((t) => (window as any).__neural._optList.some((o: any) => o.node.t === t), name), "premise: the hand deals Gift Wrap").toBe(true)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    await j.pick(name)
    // a move that works, to its landing and 1.6 s on, in 1/30 s: which moves are lit, and how strongly each line's arrowheads are PAINTED
    // (the opacity of the fill itself: one fill a line, in the lines' order, after the layer is wiped)
    const { hand, seen } = await page.evaluate(async () => {
      const a = (window as any).__neural, g = a._wayG, C = Object.getPrototypeOf(g), from = a.now
      let k = 0, now: { b: number; o: number }[] = []
      g.clearRect = function (...x: any[]) { k = 0; now = []; return C.clearRect.apply(this, x) }
      g.fill = function (...x: any[]) { const w = a._ways[k++]; if (w) now.push({ b: w.n.idx, o: Number(/rgba\(.*, *([\d.]+)\)/.exec(this.fillStyle)?.[1] ?? 1) }); return C.fill.apply(this, x) }
      for (let n = 0; n < 900 && !(a.ripples?.length && a.ripples[0].t0 > from); n++) { a.advance(1000 / 30); if (n % 5 === 0) await new Promise(requestAnimationFrame) }
      const lights = a.ripples.slice(), t0 = lights[0]?.t0, seen: { t: number; lit: number; ways: { b: number; o: number; run: boolean }[] }[] = []
      for (let n = 0; n < 50; n++) {
        seen.push({ t: a.now - t0, lit: lights.filter((r: any) => r.done).length, ways: now.map((w) => ({ ...w, run: lights.some((q: any) => (a._pins?.get(q.b)?.k ?? q.b) === w.b && a.now >= q.t0 && a.now < q.t0 + q.dur) })) })   // (a number on the edge of the map has one line for the lights of all its moves, `_pins`)
        a.advance(1000 / 30)
      }
      return { hand: lights.length, seen }
    })
    const running = seen.flatMap((f) => f.ways.filter((w) => w.run)), end = seen[seen.length - 1].ways, at1 = seen.find((f) => f.t >= 1)!.ways
    expect(hand, "premise: a hand of moves").toBeGreaterThan(3)
    expect(end.filter((w) => w.o > 0.2).length, "premise: arrowheads stand on the lines in the end").toBeGreaterThan(3)
    expect(running.length, "premise: lines were painted while their light travelled").toBeGreaterThan(3)
    const lit = seen.find((f) => f.lit === hand)?.t ?? 99
    console.log(`${width}: ${hand} moves, all lit at ${lit.toFixed(2)} s; arrowheads painted under a travelling light: ${running.filter((w) => w.o > 0.02).length} of ${running.length}`)
    // (0.7 s, and the 1/30 s of one frame: the first one after it)
    expect.soft(lit, "every move is lit within 0.7 s of the landing").toBeLessThan(0.75)
    expect.soft(running.filter((w) => w.o > 0.02).length, "no arrowhead on a line whose light travels").toBe(0)
    expect.soft(Math.min(...at1.map((w) => w.o / (end.find((e) => e.b === w.b)?.o || w.o))), "which way each line leads can be read 1 s after the landing").toBeGreaterThan(0.9)
  })

  test("after a real miss the failed arrow is drawn out, then the opponent's arrows one after the other", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    for (const [tag, v] of Object.entries({ "opp-finish": .99, "opp-pick": 0, "ai-skill": .5, "max-moves": .9 })) await j.rig(tag, Array(16).fill(v))
    await j.land("Mount Top")
    await handStands(j, page)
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

  // THE WAYS OUT OF HIS TURN. What was drawn fades as it stood; the arrow he never came to is not shown at the moment you leave.
  for (const [way, leave] of [
    ["a restart", async (page: Page) => { await page.evaluate(() => (window as any).__neural.resetRoll()) }],
    ["a place of Last rolls", async (page: Page) => {
      await press(page, ".ng-logo", "the drawer"); await press(page, '[data-view="history"]', "Last rolls")
      await press(page, '[data-hist="Mount|Top"] .hplay', "Roll from Mount, top")
    }],
    ["a link in the article", async (page: Page) => { await press(page, '[data-reader-body] a[href*="/Positions/"]', "the link") }],
  ] as const) test(`left in the middle of his turn by ${way}, the opponent's second arrow does not appear`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    for (const [tag, v] of Object.entries({ "opp-finish": .99, "opp-pick": 0, "ai-skill": .5, "max-moves": .9 })) await j.rig(tag, Array(16).fill(v))
    await j.land("Mount Top")
    await handStands(j, page)
    // Last rolls offers no way back to the place you stand on, so this roll has moved on once before the miss
    if (way === "a place of Last rolls") {
      await j.rig("resolve", [0.001]); await j.rig("outcome", [0])
      await j.pick(await page.evaluate(() => { const a = (window as any).__neural; return a._optList.find((o: any) => o.node.ty === "transitions" && a.resolveOutcomeTo(o.node.cal.outcomes.find((r: any) => r.result === "success").to).idx >= 0).node.t }))
      for (let k = 0; k < 80 && await page.evaluate(() => (window as any).__neural.rollLog.length) < 2; k++) await j.advance(250)
      await handStands(j, page)
      expect(await page.evaluate(() => { const a = (window as any).__neural; return [a.rollLog.length, a.nodes[a._landIdx]?.t === "Mount Top"] }), "premise: one move on from Mount, top").toEqual([2, false])
    }
    const name = await page.evaluate(() => (window as any).__neural._optList.find((o: any) => o.node.ty === "transitions" && o.node.cal.outcomes.find((r: any) => r.result !== "success")?.result === "failure").node.t)
    await j.rig("resolve", [0.999]); await j.rig("outcome", Array(16).fill(0))
    await j.pick(name)
    await j.advanceUntil("sweep_start", 20000, 40)
    let s = await his(page)
    // (told by the light that runs on it, not by a length: between two orbs close together even the whole arrow is short)
    for (let k = 0; k < 400 && !(s.legs === 2 && s.seg === 0 && s.t! > 0.45); k++) { await j.advance(20); s = await his(page) }
    expect([s.legs, s.seg, s.drawn.length, s.open], "premise: his first arrow is under way, the second has not begun").toEqual([2, 0, 1, true])
    expect(s.grown, "premise: and it is not whole").toBeLessThan(0.9)
    await leave(page)
    // each frame of the 0.6 s the path takes to fade
    const after = await page.evaluate(() => {
      const w = window as any, a = w.__neural, out: { open: boolean; drawn: number[]; grown: number }[] = []
      for (let k = 0; k < 24; k++) { a.advance(1000 / 30); if (a._chain && a._lastChain) out.push({ open: !a._chain.ended, drawn: w.__his(), grown: a._chain.legs.find((L: any) => L.who === "opp").g }) }
      return out
    })
    console.log(`${width}, ${way}: first arrow grown to ${s.grown.toFixed(2)} as you leave; ${after.length} frames of the fade, at most ${Math.max(...after.map((f) => f.drawn.length))} of his arrows, the first at ${Math.max(...after.map((f) => f.grown)).toFixed(2)}`)
    expect(after.length, "premise: the fade was read").toBeGreaterThan(5)
    expect(after.some((f) => f.open), "premise: his turn is over").toBe(false)
    expect.soft(Math.max(...after.map((f) => f.drawn.length)), "the arrow he never came to is not drawn").toBe(1)
    // (the app's own number, 0 to 1: how long the arrow is on the screen says little where two orbs are close)
    expect.soft([...new Set(after.map((f) => f.grown))], "and the one under way grows no further").toEqual([s.grown])
  })
})
