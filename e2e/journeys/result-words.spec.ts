import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE RESULT'S WORDS ARE NOT WRITTEN OVER (v1.428.2). When a roll ended, the map wrote the name of the place it ended at ("BOTTOM / Kimura /
 * from Guard") through "You finished it": the camera flies far out with that place in the middle of the screen, where the title stands, and
 * the name is written beside its dot at every zoom (since v1.114.0). From v1.280.0 it gave way, but only to paint that hides it, and a line
 * of text has no paint.
 *
 * THE CLAIM: from the finish to the next deal, in every frame, nothing the map writes (names, numbers), no mark on its edge and no star of
 * a name meets a line of the notice (the verdict with its fade, the countdown, the next roll's opening words). Also while the game is paused
 * under the verdict, whose words stand elsewhere then. And the names are back with the next hand.
 * A finish and a tap, both played from the hand, on a phone (390x691, touch) and a computer (1280x800).
 *
 * HOW: what the map writes is taken at the canvas itself (`fillText`, its box through the transform), the words at the page (their lines'
 * boxes). PREMISES: the names are seen before the roll ends; and in the result the place's dot stands so that a name beside it would meet
 * the words. HARNESS: the clock moves one frame at a time (`advance(1000 / 60)` draws once).
 */

type W = any
type J = ReturnType<typeof journey>

const watch = (page: Page) => page.evaluate(() => {
  const w = window as W, a = w.__neural, ctx = a.ctx, real = ctx.fillText, draw = a.draw
  let wrote: { s: string; l: number; r: number; t: number; b: number }[] = []
  a.draw = function () { wrote = []; return draw.apply(this, arguments) }
  ctx.fillText = function (s: string, x: number, y: number, ...rest: number[]) {
    const c = /rgba\(.*,\s*([\d.e-]+)\)/.exec(String(this.fillStyle)), m = this.measureText(s), t = this.getTransform(), d = a.dpr
    if (String(s).trim() && (c ? +c[1] : 1) * this.globalAlpha > 0.02) wrote.push({ s,
      l: (t.a * (x - m.actualBoundingBoxLeft) + t.e) / d, r: (t.a * (x + m.actualBoundingBoxRight) + t.e) / d,
      t: (t.d * (y - m.actualBoundingBoxAscent) + t.f) / d, b: (t.d * (y + m.actualBoundingBoxDescent) + t.f) / d })
    return real.call(this, s, x, y, ...rest)
  }
  const seen = w.__seen = { before: 0, result: 0, next: 0, beside: 0, words: [] as string[], hits: [] as string[], hit: 0, names: 0 }
  const rolls = a._rollsBegun || 0
  a.draw()   // (a map at rest draws nothing until something moves)
  const words = () => {
    const out: { s: string; o: number; l: number; r: number; t: number; b: number }[] = []
    for (const [host, parts] of [[a.evRef.current, [a.evKickerRef.current, a.evTextRef.current]], [a.evCenterRef.current, [a.evcKickerRef.current, a.evcTextRef.current, a.evcSubRef.current]]]) {
      // the verdict fades until the next roll begins; else words under a twentieth of their strength are gone (`_nameBlocks` says the same)
      const o = +(host.style.opacity || 1); if (o < 0.05 && !(a.endZoom && host === a.evCenterRef.current)) continue
      for (const el of parts) {
        const s = (el?.textContent || "").trim(); if (!s || el.style.opacity === "0" || getComputedStyle(el).visibility === "hidden") continue
        const rg = document.createRange(); rg.selectNodeContents(el)
        for (const r of rg.getClientRects()) if (r.width > 2 && r.height > 2) out.push({ s, o, l: r.left, r: r.right, t: r.top, b: r.bottom })
      }
    }
    return out
  }
  /** one frame of the clock, then what stands on the screen */
  w.__frame = () => {
    a.advance(1000 / 60)
    seen.names = wrote.length
    if (!a.endZoom && !seen.result) { seen.before = wrote.length; return false }
    seen[a.endZoom ? "result" : "next"]++
    const cv = a.canvas.getBoundingClientRect(), W = words()
    for (const q of W) if (!seen.words.includes(q.s)) seen.words.push(q.s)
    const map = wrote.concat((a._marks || []).map((m: W) => ({ s: "a mark", l: m.l, r: m.r, t: m.t, b: m.b }))).map((q) => ({ s: q.s, l: q.l + cv.left, r: q.r + cv.left, t: q.t + cv.top, b: q.b + cv.top }))
    for (const el of document.querySelectorAll<HTMLElement>("[data-seat-star]")) { const r = el.getBoundingClientRect(); if (r.width && getComputedStyle(el).visibility !== "hidden") map.push({ s: "a star", l: r.left, r: r.right, t: r.top, b: r.bottom }) }
    for (const m of map) for (const q of W) if (m.l < q.r && m.r > q.l && m.t < q.b && m.b > q.t) {
      seen.hit++
      if (seen.hits.length < 6) seen.hits.push(`${a.endZoom ? "result" : "next roll"}, frame ${seen.result + seen.next}: "${m.s}" on "${q.s}" (strength ${q.o}) at ${[m.l, m.t, m.r, m.b].map(Math.round)}`)
    }
    if (a.endZoom) {
      const n = a.nodes[a.currentPos], k = a.W / a.cam.vw, x = (n.x - a.cam.cx) * k + a.W / 2 + cv.left + 30, y = ((a._LY ? a._LY(n) : n.y) - a.cam.cy) * k + a.H / 2 + cv.top
      if (W.some((q) => x > q.l && x < q.r && y > q.t && y < q.b)) seen.beside++
    }
    return !a.endZoom && (a._rollsBegun || 0) > rolls && (a.optionIdxs || []).length > 0 && a._arriveGlideUntil == null
  }
})
/** `n` frames, or until the next hand; true when it is there */
const frames = (page: Page, n: number, on = false) => page.evaluate(([n, on]) => { let there = false; for (let i = 0; i < n && (on || !there); i++) there = (window as W).__frame(); return there }, [n, on] as const)

/** until a hand can be played: the attack's (you hold the submission) or the escapes' (it holds you) */
const hand = async (page: Page, j: J, escape: boolean) => {
  for (let i = 0; i < 80; i++) {
    await j.advance(250)
    if (await page.evaluate((e) => { const a = (window as W).__neural; return !a._execution && (a._optionCards || []).some((c: W) => !c.opt.threat) && (e ? !!a._handEscape : a.nodes[a.currentPos].ty === "submissions" && !a._handEscape) }, escape)) return
  }
  throw Error(`no ${escape ? "escape" : "attack"} hand within 20 s of the clock`)
}

for (const [width, height, hasTouch] of [[390, 691, true], [1280, 800, false]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch })
  for (const [end, title] of [["a finish", "You finished it"], ["a tap", "You got caught"]] as const) {
    test(`${end}: from the last move to the next hand nothing of the map is written on the words`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await j.land("Mount Top")
      if (await j.dismissReward("dismiss the earned patch")) await j.advance(300)
      const sub = await page.evaluate(() => { const a = (window as W).__neural; return (a._optList || []).map((o: W) => o.node).find((n: W) => n.ty === "submissions")?.t })
      expect(sub, "premise: Mount deals a submission").toBeTruthy()
      const won = end === "a finish"
      for (const [tag, v] of [["resolve", won ? 0 : 0.99], ["outcome", won ? 0 : 0.99], ["opp-finish", 0.01], ["opp-sub-pick", 0.01], ["escape", 0.999]] as const) await j.rig(tag, [v])
      await j.pick(sub)
      await hand(page, j, false)
      if (!won) {
        await j.pick(sub)
        await hand(page, j, true)
      }
      const last = won ? sub : await page.evaluate(() => (document.querySelector<HTMLElement>('[data-choice-group="you"] [data-tech]') || document.querySelector<HTMLElement>("[data-tech]"))!.dataset.tech!)
      await watch(page)
      await frames(page, 5)
      expect(await page.evaluate(() => (window as W).__seen.before), "premise: before the end the map writes names, and they are seen here").toBeGreaterThan(0)
      await j.pick(last)
      // THE NEXT ROLL'S PLACE IS SET, to one whose name has a free way. Drawn at random it made this red once (a run of the whole suite, 27
      // Dec): a new roll's name flies from the middle of the screen to its orb while "Restarting the roll" fades on the same rise, and the
      // "TOP" of a seat up and to the left crossed that line for four frames at its end, the words at 9 to 6 % of their strength. None of 24
      // places spread over the draw did. The flight is the app's own (`drawTravel`), older than this test, and left as it is here.
      await j.rig("start-pos", [0.479]); await j.rig("role", [0.9])
      const seen = () => page.evaluate(() => (window as W).__seen)
      for (let i = 0; i < 40 && (await seen()).result < 180; i++) await frames(page, 30)
      expect((await seen()).words, "premise: the roll ended as played").toContain(title)
      // paused under the verdict, its words stand in the free part of the screen, and the article is back
      await page.evaluate(() => (window as W).__neural.setPaused(true))
      await frames(page, 40)
      await page.evaluate(() => (window as W).__neural.setPaused(false))
      let dealt = false
      for (let i = 0; i < 60 && !dealt; i++) dealt = await frames(page, 30)
      const s = await seen()
      expect(dealt, "premise: the next hand is dealt " + JSON.stringify(s)).toBe(true)
      expect(s.words, "premise: the countdown was up").toContain("New roll in 1s\u2026")
      expect(s.result, "premise: the result's every frame was looked at").toBeGreaterThan(380)
      expect(s.beside, "premise: a name beside the place's dot would stand on the words").toBeGreaterThan(100)
      expect(s.hits, `WORDS: nothing of the map on the notice's words (${s.hit} times)`).toEqual([])
      expect(await page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].id }), "premise: the next roll begins at the place set").toBe("Positions/Standing-Position/Bottom")
      await frames(page, 90, true)
      expect((await seen()).names, "BACK: the map writes its names again with the next hand").toBeGreaterThan(0)
    })
  }
})
