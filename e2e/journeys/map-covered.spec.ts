import { expect, test, type Page } from "@playwright/test"
import { handTakes } from "../dsl"

/**
 * A MAP THAT IS COVERED IS NOT DRAWN. Two things cover it: a box over the whole page (its ground dims the map: the menu's boxes, a legal
 * page's, the sheet that asks before a place is played), and a phone's open panel (88 % of the width). The picture that was there stays,
 * and everything else of a frame goes on: the camera, the roll and its clock. Drawn under such a box, a map seen from far out cost the
 * browser seconds a picture on a machine without a graphics card, and the box itself came seconds late.
 * PRODUCTION MODE, like map-sleeps.spec.ts and for its reason: in test mode no loop runs.
 *
 *   STILL    frames run under the cover, the camera moves, and not one picture is drawn
 *   AT ONCE  the cover gone, the next frame draws, and what it leaves is the map as it stands (a frame forced later is the same, pixel for pixel)
 *   PAINTED  a canvas made blank under the cover (a new size, a context that came back) gets its picture, and one only
 *   ALL THE SAME  a move played, the opening's flight and a page that opens with its box: each ends where it would have
 *   BESIDE   a computer's open panel is no cover
 *   OUT      a light on a place goes out in one picture as a phone's panel opens, also where the map was drawn a moment before (a test-mode
 *            spec cannot see this: its one picture comes when the light has long faded, and a sleeping map's light is out at its next picture)
 *   LIT      the hand dealt anew under the cover (the ruleset switched, a move landed): the cover gone, the lines lit and the lights out are
 *            its cards, where the picture under the cover still showed the hand before (what is lit: lit-moves.spec.ts)
 * The lights on the ways have a loop of their own: STILL asks for them too. What a drawn frame does besides its picture (a phone's way back
 * from a look at a cloze's place) is map-cloze-look.spec.ts's. Mutants: the rows `covered-*` of tests/artifacts/neural_app_mutants.mjs.
 */
const RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5], resolve: [0], outcome: [0] }   // (the first move played lands: one that misses can leave the roll where it was)
type W = Window & { __neural: any; __n: number; [k: string]: any }

async function boot(page: Page, path = "/", ready: "asleep" | "dealt" | "box" = "asleep") {
  await page.addInitScript((rig) => { (window as any).__NEURAL_RIG = rig }, RIG)
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  await page.goto(path, { waitUntil: "commit" })
  await page.waitForFunction((box) => { const a = (window as unknown as W).__neural; return !!(a && a._fr && a.nodes?.length > 1000 && (box || a.introDone)) }, ready === "box", { timeout: 120_000 })
  await page.evaluate(() => { const w = window as unknown as W, a = w.__neural, draw = a.draw; w.__n = 0; a.draw = function (...p: any[]) { w.__n++; return draw.apply(this, p) }
    const g = a._wayG, clear = g.clearRect; w.__l = 0; g.clearRect = function (...p: any[]) { w.__l++; return clear.apply(this, p) } })
  if (ready === "asleep") await asleep(page)
}
const asleep = (page: Page) => page.waitForFunction(() => (window as unknown as W).__neural._zz != null, null, { timeout: 30_000 })
const pixels = (page: Page): Promise<number> => page.evaluate(() => {
  const c = (window as unknown as W).__neural.canvas, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0x811c9dc5
  for (let i = 0; i < d.length; i++) { h ^= d[i]; h = Math.imul(h, 16777619) }
  return h >>> 0
})
const drawn = (page: Page) => page.evaluate(() => (window as unknown as W).__n)
/** pictures of the lights on the ways in 600 ms: they have a loop of their own, on a sleeping map too, for 45 s after a touch (now, here) */
const lights = (page: Page) => page.evaluate(() => new Promise<number>((done) => {
  const w = window as unknown as W, a = w.__neural; a._touchT = a.now; a.requestFrame("probe"); setTimeout(() => { const n = w.__l; setTimeout(() => done(w.__l - n), 600) }, 200)
}))
/** the camera sent a quarter of a screen away and out, `frames` of the app's own frames run: how many ran, how many pictures they drew, how far the camera went */
const moveUnder = (page: Page, frames = 40) => page.evaluate((frames) => new Promise<{ ran: number; drew: number; went: number }>((done) => {
  const w = window as unknown as W, a = w.__neural, f0 = a._fr.drawn, n0 = w.__n, at = { ...a.cam }
  a.holdCamera(30); a.camTarget = { cx: at.cx + at.vw / 4, cy: at.cy, vw: at.vw * 1.3 }
  const look = () => { if (a._fr.drawn - f0 < frames) { a.requestFrame("probe"); return requestAnimationFrame(look) } done({ ran: a._fr.drawn - f0, drew: w.__n - n0, went: (a.cam.cx - at.cx) / at.vw }) }; look()
}), frames)
/** `close` run in the page, then the app's next two frames: the pictures they drew */
const uncover = (page: Page, close: string) => page.evaluate((close) => new Promise<number>((done) => {
  const w = window as unknown as W, a = w.__neural, n0 = w.__n; new Function("a", close)(a); const f0 = a._fr.drawn
  const look = () => (a._fr.drawn - f0 < 2 ? requestAnimationFrame(look) : done(w.__n - n0)); requestAnimationFrame(look); setTimeout(() => done(w.__n - n0), 5000)
}), close)
/** a frame forced on the sleeping map draws the canvas that was left */
async function fixedPoint(page: Page) {
  const at = () => page.evaluate(() => { const a = (window as unknown as W).__neural; return JSON.stringify({ woke: a._fr.woke, said: document.querySelector("[data-choice-value-status]")?.textContent, media: (a._choiceMediaQueue || []).length, names: a._lastNameBoxes?.length, vw: a.cam.vw }) })
  await asleep(page); const left = await pixels(page), n = await drawn(page), was = await at()
  await page.evaluate(() => (window as unknown as W).__neural.requestFrame("probe")); await page.waitForFunction((n) => (window as unknown as W).__n > n, n); await asleep(page)
  expect(await pixels(page), `the map that was left is the map as it stands (${was} then ${await at()})`).toBe(left)
}
const settled = (page: Page) => page.waitForTimeout(400)   // (the cover's own first frames)

const COVERS = [
  { name: "a box over the whole page", size: { width: 1280, height: 800 }, open: 'a.openLegal("contact")', close: "a.closeModal()" },
  { name: "the sheet before a place is played", size: { width: 1280, height: 800 }, open: "a.confirmPlayFrom(a.nodes[a.focusIdx], {})", close: "a.closePlayConfirm()" },
  { name: "a phone's open panel", size: { width: 390, height: 691 }, open: "a.setDeckOpen(true)", close: "a.setDeckOpen(false)" },
]
for (const c of COVERS) test.describe(`the map under ${c.name}`, () => {
  test.use({ viewport: c.size, hasTouch: c.size.width < 500, isMobile: c.size.width < 500 })
  test("is not drawn, and is again at once", async ({ page }) => {
    await boot(page)
    const free = await moveUnder(page, 10); expect(free.drew, "premise: uncovered, every frame draws").toBeGreaterThanOrEqual(9)
    expect(await lights(page), "premise: uncovered, the lights run").toBeGreaterThan(2)
    await page.evaluate((open) => new Function("a", open)((window as unknown as W).__neural), c.open); await settled(page)
    const was = await pixels(page), m = await moveUnder(page)
    expect([m.ran >= 40, m.went > 0.1], `premise: ${m.ran} frames ran and the camera went ${m.went.toFixed(2)} screens`).toEqual([true, true])
    expect(m.drew, "STILL: pictures drawn under the cover").toBe(0); expect(await pixels(page), "STILL: the picture that was there stays").toBe(was)
    expect(await lights(page), "STILL: pictures of the lights under the cover").toBe(0)
    expect(await uncover(page, c.close), "AT ONCE: pictures in the first two frames after it").toBeGreaterThan(0)
    expect(await pixels(page), "...of the map as it is now").not.toBe(was); expect(await lights(page), "...and the lights run again").toBeGreaterThan(2); await fixedPoint(page)
  })
  test("a canvas made blank under it is painted, once", async ({ page }) => {
    await boot(page); await page.evaluate((open) => new Function("a", open)((window as unknown as W).__neural), c.open); await settled(page)
    const edge = () => page.evaluate(() => { const c = (window as unknown as W).__neural.canvas; return c.getContext("2d").getImageData(c.width - 9, c.height >> 1, 1, 1).data[3] })
    for (const what of ["a new size", "a context that came back"]) {
      const n = await drawn(page)
      if (what === "a new size") await page.setViewportSize({ width: c.size.width - 30, height: c.size.height - 40 })
      else await page.evaluate(() => { const c = (window as unknown as W).__neural.canvas; c.getContext("2d").reset?.(); c.dispatchEvent(new Event("contextrestored")) })
      if (what === "a new size") await page.waitForFunction((w) => (window as unknown as W).__neural.W === w, c.size.width - 30)
      await expect.poll(edge, { message: `PAINTED: ${what}`, timeout: 5000 }).toBe(255); await settled(page)
      expect((await drawn(page)) - n, "PAINTED: by a picture of the app's").toBeGreaterThan(0)
      expect((await moveUnder(page, 10)).drew, `PAINTED: once after ${what}`).toBe(0)
    }
    await uncover(page, c.close); await fixedPoint(page)
  })
})

test.describe("a place lit on a phone's map", () => {
  test.use({ viewport: { width: 390, height: 691 }, hasTouch: true, isMobile: true })
  test("its light goes out in one picture as the panel opens", async ({ page }) => {
    await boot(page); await page.evaluate(() => (window as unknown as W).__neural.setDeckOpen(true))
    await page.waitForFunction(() => !!(window as unknown as W).__neural._gameplanRuntime?.ngLightDraw, null, { timeout: 30_000 }); await settled(page)
    await page.evaluate(() => { const a = (window as unknown as W).__neural; a._showPlace(a.focusIdx) })   // ("Show on the map": the panel shuts, the place is lit)
    await page.waitForFunction(() => (window as unknown as W).__neural._lastLight?.k === 1, null, { timeout: 15_000 })
    const m = await page.evaluate(() => new Promise<{ before: number; drew: number; after: number | null }>((done) => {
      const w = window as unknown as W, a = w.__neural, run = (n: number, then: () => void) => { const f0 = a._fr.drawn, look = () => { if (a._fr.drawn - f0 < n) { a.requestFrame("probe"); return requestAnimationFrame(look) } then() }; look() }
      run(10, () => { const before = a._lastLight?.k ?? 0, n0 = w.__n; a.setDeckOpen(true); run(10, () => done({ before, drew: w.__n - n0, after: a._lastLight ? a._lastLight.k : null })) })
    }))
    expect(m.before, "premise: the place is lit, and the map drawn, as the panel opens").toBe(1)
    expect(m.after, "OUT: no light is left on the map beside the open panel").toBeNull(); expect(m.drew, "OUT: in one picture").toBe(1)
  })
})

/** what the app's own last picture lit, kept as it is drawn (asking for one here would hide a map that was not drawn again): the place, the lines
 *  above the faintest, the ways its lights run out on; and the cards on the page now */
const watchLines = (page: Page) => page.evaluate(() => {
  const w = window as unknown as W, a = w.__neural, c = a.ctx, make = c.createLinearGradient, draw = a.draw; let ends: { x: number; y: number; s: number }[] = []
  c.createLinearGradient = function (...q: number[]) { const g = make.apply(this, q), add = g.addColorStop, e = { x: q[2], y: q[3], s: 0 }; ends.push(e)
    g.addColorStop = function (at: number, col: string) { e.s = Math.max(e.s, +(/,\s*([\d.e-]+)\)$/.exec(col)?.[1] ?? 1)); return add.call(this, at, col) }; return g }
  a.draw = function (...p: any[]) { ends = []; const r = draw.apply(this, p), f = this.focusIdx
    const ls = (this.adj[f] || []).map((i: number) => this.nodes[i]).map((n: any) => ({ t: n.t, s: ends.find((e) => Math.abs(e.x - n.x) < 1e-6 && Math.abs(e.y - this._LY(n)) < 1e-6)?.s ?? 0 })).filter((l: any) => l.s > 0), low = Math.min(...ls.map((l: any) => l.s))
    w.__lit = { at: f, lit: ls.filter((l: any) => l.s > low * 1.02).map((l: any) => l.t).sort(), out: this._ways.filter((q: any) => q.k > 0).map((q: any) => q.n.t).sort() }; return r }
  a.requestFrame("probe")
}).then(() => page.waitForFunction(() => !!(window as unknown as W).__lit))
const lines = (page: Page): Promise<{ at: number; here: number; lit: string[]; out: string[]; cards: string[] }> => page.evaluate(() => { const w = window as unknown as W
  return { ...w.__lit, here: w.__neural.currentPos, cards: [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')].map((e) => e.getAttribute("data-tech")).sort() } })

test.describe("a hand dealt anew under the cover", () => {
  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 691 }, hasTouch: true, isMobile: true })
    test("the ruleset switched behind the open panel: the panel gone, its cards are what is lit", async ({ page }) => {
      // (from no-gi to gi, which gives this hand a card more: a move that goes loses its line with its orb, whatever the map takes for lit)
      await page.addInitScript(() => localStorage.setItem("bjj_gi_mode", "nogi"))
      await boot(page, "/Positions/Half-Guard/Top"); await watchLines(page); await asleep(page); const before = await lines(page)
      expect(before.lit.length, "premise: a full hand, and it is what is lit").toBeGreaterThan(5); expect(before.lit).toEqual(before.cards)
      await page.locator(".ng-logo").first().tap(); await page.locator(".ng-you-cog").tap(); await page.locator('[data-settings-tab="app"]').tap()
      const other = page.locator("[data-settings-gi] button").filter({ hasText: /^Gi$/ }); await other.scrollIntoViewIfNeeded(); await other.tap()
      await page.keyboard.press("Escape"); await expect(page.locator("[data-settings-gi]"), "Settings is closed").toBeHidden(); await settled(page)
      const under = await lines(page); expect(under.cards.filter((c) => !before.cards.includes(c)).length, "premise: a hand with a new card is dealt, the panel still open").toBeGreaterThan(0); expect(under.lit, "premise: the picture under it is of the hand before").toEqual(before.lit)
      expect(await uncover(page, "a.setDeckOpen(false)"), "AT ONCE").toBeGreaterThan(0); const now = await lines(page)
      expect(now.lit, "LIT: the lines lit are the cards of the new hand").toEqual(now.cards); expect(now.out, "LIT: ...and so are the ways its lights run out on").toEqual(now.cards)
      expect(now.cards, "...the hand that was dealt under the panel").toEqual(under.cards)
    })
  })
  test.describe("on a computer", () => {
    test.use({ viewport: { width: 1280, height: 800 } })
    test("a move landed under a box: the box gone, the cards of its place are what is lit", async ({ page }) => {
      // (the press is on the card's name: a sorted hand's first card has a film, and its Play stands in the card's middle)
      await boot(page, "/Positions/Half-Guard/Top"); await watchLines(page); await handTakes(page); const from = (await lines(page)).here
      await page.locator("[data-tech] .ng-choice-title-button").first().click(); await page.waitForFunction(() => !!(window as unknown as W).__neural.activeMove, null, { timeout: 15_000 })
      await page.evaluate(() => (window as unknown as W).__neural.openLegal("contact"))
      await page.waitForFunction((from) => { const a = (window as unknown as W).__neural; return !a.activeMove && a.currentPos !== from && document.querySelector('[data-choice-group="you"] [data-tech]') }, from, { timeout: 30_000 }); await settled(page)
      const under = await lines(page); expect(under.at, "premise: the picture under the box is of the place before").toBe(from); expect(under.here, "premise: the move has landed").not.toBe(from)
      expect(await uncover(page, "a.closeModal()"), "AT ONCE").toBeGreaterThan(0)
      await page.waitForFunction(() => { const w = window as unknown as W; return w.__lit.at === w.__neural.currentPos }, null, { timeout: 15_000 }); const now = await lines(page)
      expect(now.cards.length, "premise: a hand on the page").toBeGreaterThan(0); expect(now.lit, "LIT: the lines lit are the cards of the new hand").toEqual(now.cards); expect(now.out, "LIT: ...and so are the ways its lights run out on").toEqual(now.cards)
    })
  })
})

test.describe("what goes on under a box", () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  test("a computer's open panel covers nothing: the map beside it is drawn", async ({ page }) => {
    await boot(page); await page.evaluate(() => (window as unknown as W).__neural.setDeckOpen(true)); await settled(page)
    const m = await moveUnder(page, 20); expect(m.drew, `BESIDE: pictures in ${m.ran} frames`).toBeGreaterThanOrEqual(19)
  })
  test("a move played runs to its end, its clock with it", async ({ page }) => {
    await boot(page); await handTakes(page)
    const from = await page.evaluate(() => { const a = (window as unknown as W).__neural; return { pos: a.currentPos, step: a.rollStep ?? null } })
    await page.locator("[data-tech] .ng-choice-title-button").first().click()
    await page.waitForFunction(() => !!(window as unknown as W).__neural.activeMove, null, { timeout: 15_000 })
    await page.evaluate(() => (window as unknown as W).__neural.openLegal("contact"))
    await page.waitForFunction((pos) => { const a = (window as unknown as W).__neural; return !a.activeMove && a.currentPos !== pos }, from.pos, { timeout: 30_000 })
    const n = await drawn(page); await page.waitForTimeout(300); expect((await drawn(page)) - n, "STILL: while the roll went on").toBe(0)
    expect(await uncover(page, "a.closeModal()"), "AT ONCE").toBeGreaterThan(0)
    await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return a.focusIdx === a.currentPos }, null, { timeout: 15_000 }); await fixedPoint(page)
  })
  test("the opening's flight ends where it would have, and nothing moves once the box is gone", async ({ page, context }) => {
    const view = (p: Page) => p.evaluate(() => { const a = (window as unknown as W).__neural; return { x: a.cam.cx, y: a.cam.cy, w: a.cam.vw, lift: Math.max(...a.nodes.map((n: any) => Math.abs(a._LY(n) - n.y))) } })   // (`lift`: how far a pair is drawn from its ground at this zoom, which the camera, the reader and a press ask)
    const other = await context.newPage(); await other.setViewportSize({ width: 1280, height: 800 }); await boot(other, "/Positions/Mount/Top", "dealt")
    await other.waitForFunction(() => !(window as unknown as W).__neural._camOpen, null, { timeout: 30_000 }); await asleep(other); const free = await view(other); await other.close()
    await boot(page, "/Positions/Mount/Top", "dealt")
    expect(await page.evaluate(() => !!(window as unknown as W).__neural._camOpen), "premise: the flight is on").toBe(true)
    await page.evaluate(() => (window as unknown as W).__neural.openLegal("contact"))
    await page.waitForFunction(() => !(window as unknown as W).__neural._camOpen, null, { timeout: 30_000 }); await asleep(page); const under = await view(page)
    expect(await uncover(page, "a.closeModal()"), "AT ONCE").toBeGreaterThan(0); await asleep(page); const end = await view(page)
    console.log(`[map-covered] flight: free ${JSON.stringify(free)} under ${JSON.stringify(under)} end ${JSON.stringify(end)}`)
    const px = (p: typeof free, q: typeof free) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.w - q.w) / 2) * 1280 / q.w
    expect(px(under, free), "ALL THE SAME: px between where it ends under the box and in the open").toBeLessThan(1)
    expect(px(end, under), "...and where it stands once the box is gone").toBeLessThan(1)
    expect(under.lift, "ALL THE SAME: the lift of a pair, what the camera and the presses are told under the box").toBeCloseTo(free.lift, 2); await fixedPoint(page)
  })
  test("a page that opens with its box gets its map behind it, in one picture, and closing the box moves nothing at once", async ({ page }) => {
    await boot(page, "/privacy", "box")
    await expect(page.locator(".ng-modal"), "premise: the box is up").toBeVisible(); await page.waitForFunction(() => (window as unknown as W).__neural.alpha >= 1, null, { timeout: 15_000 }); await asleep(page)
    const n = await page.evaluate(() => (window as unknown as W).__neural._frameN)   // (every picture since the page came, counted by the drawing itself)
    console.log(`[map-covered] a page with its box: ${n} pictures`); expect(n, "STILL: pictures behind the box, from the first").toBeLessThanOrEqual(3)
    // (its dots breathe on a clock that runs on while frames run, so the picture is an earlier breath of the same map: 0.7 % of the pixels here; a
    // map a step further in, or darker, differs in most of them)
    const off = await page.evaluate(() => { const a = (window as unknown as W).__neural, c = a.canvas, g = c.getContext("2d"), px = () => new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer), p = px(); a.draw(); const q = px(); let n = 0; for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) n++; return n / p.length })
    console.log(`[map-covered] behind the box: ${(off * 100).toFixed(2)} % of the pixels are not the map as it stands`); expect(off, "PAINTED: the map behind the box is the map as it stands, as bright as it gets").toBeLessThan(0.02)
    const wide = () => page.evaluate(() => { const a = (window as unknown as W).__neural; return a.cam.vw / a.graphW })
    expect(await wide(), "...where the outline of it stood that the page came with (2.3 map widths), its way in still to come").toBeCloseTo(2.3, 2)
    expect(await uncover(page, "a.closeModal()"), "AT ONCE").toBeGreaterThan(0)
    await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return a.introDone && !a._camOpen }, null, { timeout: 30_000 }); await asleep(page)
    expect(await wide(), "ALL THE SAME: the box gone, the map flies in to the first place").toBeLessThan(0.4)
  })
})
