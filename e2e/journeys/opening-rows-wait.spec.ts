import { test, expect, Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE LANDING WAITS FOR ITS ROWS (OPEN2, v1.306.2; NG_CAM_OPEN_WAIT_E in app.src.jsx).
 *
 * At x0.4 (v1.306.0) a slow phone, or a quick one on a slow link, reached the opening's landing before its rows were placed:
 * measured in real time at 390x631 (CPU 4x, a 400 ms link) the Moves row jumped 28-46 px while shown up to 0.6 s after the rest,
 * and the reader module's adoption hid it and showed it again 6-29 px off up to 1.5 s after. A tap on a move as the board
 * stopped could miss it. The fix: after the rise, while the rows are not placed (`_rowsPlaced`: the reader in and its rows
 * adopted, their boxes still), the landing moves later at a rate that eases toward 0.71 and falls back slowly once they are, so
 * the camera keeps easing in, slower, and never speeds up again; a rate under 1 lands 1.45 s late at most (the bound); a landing
 * the bound ends before its rows are placed leaves them refusing taps until they are (`_rowsLate`).
 *
 * The reader module is held through `page.route`, so these are a slow device by construction, on the game clock:
 *   W1  the reader arrives during the wait: the landing waits for the rows, the camera eases in all the way (no stop and
 *       start), nothing moves after the rest, and a tap at the rest picks the move under it;
 *   W2  the reader never arrives: the landing still comes (the bound), and the rows refuse a tap until they are placed;
 *       once the reader is in, a tap picks the move under it.
 * Red-proofs (the v1.306.2 archive entry, each rebuilt against a green baseline): the wait removed (W1 and W2 red), the bound
 * removed (NG_CAM_OPEN_WAIT_E = 1: W2 never lands), the guard removed (W2's refused tap picks a move), the rate falling back at
 * once (W1: a step zooms more than 25% faster).
 */

type W = any
const SIZES = [
  { name: "390x631 by touch", width: 390, height: 631, touch: true },
  { name: "1440x900 by mouse", width: 1440, height: 900, touch: false },
] as const

const sample = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, op = a._camOpen
  const box = (el: HTMLElement | null | undefined) => {
    if (!el || !el.isConnected || !el.offsetHeight) return null
    const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10)
  }
  return {
    now: a.now as number, t0: (op?.t0 ?? null) as number | null, land: (op?.land ?? null) as number | null, landed: !!op?.landed,
    rate: (op?.waitRate || 0) as number, vw: a.cam.vw as number, glide: a._arriveGlideUntil as number | null,
    placed: !!a._rowsPlaced(), late: !!a._rowsLate, reader: !!a._reader,
    hand: box(a._handShown() ? a.optionsRef.current : null), card: box(a._landEl),
  }
})

/** what `j.land` rigs, without its pumping: this spec pumps the opening's clock itself */
async function rigMount(page: Page) {
  const j = journey(page)
  await j.rig("ai-skill", [0.5]); await j.rig("role", [0]); await j.rig("max-moves", [0.5])
  await page.evaluate(() => {
    const a = (window as W).__neural, idx = a.nodes.findIndex((n: W) => n.ty === "positions" && n.t === "Mount Top")
    if (idx < 0) throw new Error("no Mount Top"); a.rigStart(idx)
  })
}

async function bootHeld(page: Page) {
  let release!: () => void
  const held = new Promise<void>((r) => { release = r })
  const j = journey(page)
  await j.boot("/", { beforeNavigate: async () => { await page.route("**/static/neural/app/reader.js*", async (route) => { await held; await route.continue() }) } })
  await rigMount(page)
  return { j, release }
}

/** the first dealt move's press point, once its deal-in has eased (a transform still running is a card still moving) */
async function firstMove(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const c = document.querySelector(".ng-optionrow [data-tech] [data-choice-execute]")?.closest("[data-tech]") as HTMLElement | null
    if (!c) return "no card"
    const m = getComputedStyle(c).transform
    return m === "none" || m === "matrix(1, 0, 0, 1, 0, 0)" ? "still" : "easing"
  }), { message: "premise: a dealt move stands still in the Moves row" }).toBe("still")
  return page.evaluate(() => {
    const c = document.querySelector(".ng-optionrow [data-tech] [data-choice-execute]")!.closest("[data-tech]") as HTMLElement
    const btn = c.querySelector("[data-choice-execute]")!, b = btn.getBoundingClientRect()
    const x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, 24)
    const at = document.elementFromPoint(x, y)
    // the move as the stand-in names it: `data-executing-tech` is choiceLabel of the card's option (its button's aria-label adds the odds)
    return { tech: (window as W).__neural.choiceLabel((c as W)._choiceOpt) as string, x, y, hit: !!at && c.contains(at) }
  })
}

const press = (page: Page, touch: boolean, p: { x: number; y: number }) => touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y)
const executing = (page: Page) => page.evaluate(() => ({
  executing: !!(window as W).__neural._execution,
  tech: document.querySelector("[data-executing-tech]")?.getAttribute("data-executing-tech") ?? null,
}))

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })

    test(`W1 the reader arrives during the wait: the landing waits for the rows, the camera eases in all the way, nothing moves after the rest, and a tap at the rest picks the move under it (${size.width})`, async ({ page }) => {
      const { j, release } = await bootHeld(page)
      const S: Awaited<ReturnType<typeof sample>>[] = []
      // the opening's own clock to 4.2 s, the reader held: past the old landing (3.7 s)
      for (let k = 0; k < 300; k++) {
        await j.advance(50); const s = await sample(page); S.push(s)
        const t0 = S.find((q) => q.t0 != null)?.t0
        if (t0 != null && s.now - t0 >= 4.2) break
      }
      const t0 = S.find((q) => q.t0 != null)!.t0!
      const last = S[S.length - 1]
      expect(last.now - t0, "premise: the opening's clock reached 4.2 s").toBeGreaterThanOrEqual(4.2)
      expect([last.reader, last.placed], "premise: the reader is held, so the rows are not placed").toEqual([false, false])
      expect([last.landed, last.glide != null], "the landing has not come at the old 3.7 s: it waits for its rows").toEqual([false, true])
      expect(last.rate, "...at a rate under 1, so it will land").toBeLessThan(1)
      // the reader arrives; the clock moves one frame at a time while it is put in, as on a device it would
      release()
      await expect.poll(async () => { await j.advance(16); const s = await sample(page); S.push(s); return s.placed },
        { message: "premise: the reader arrives and places the rows", timeout: 20_000 }).toBe(true)
      expect(S[S.length - 1].landed, "...before the bound ends the wait").toBe(false)
      // to the rest
      for (let k = 0; k < 200 && S[S.length - 1].glide != null; k++) { await j.advance(50); S.push(await sample(page)) }
      const rest = S[S.length - 1]
      expect(rest.glide, "the opening comes to rest").toBeNull()
      expect(rest.late, "...on placed rows, so none refuses a tap").toBe(false)
      // the camera eased in all the way: from the rise's end to the landing it moved on every step, and never sped up again
      const fly = S.filter((s) => s.t0 != null && s.now - t0 > 2.95 && !s.landed && s.land != null)
      const rates = fly.slice(1).map((s, i) => Math.abs(Math.log(fly[i].vw / s.vw)) / Math.max(1e-6, s.now - fly[i].now))
      expect(rates.length, "premise: frames between the rise's end and the landing").toBeGreaterThan(10)
      expect(rates.filter((r) => !(r > 0)).length, "the camera never stops before it lands (zoom rate > 0 on every step)").toBe(0)
      const ups = rates.slice(1).filter((r, i) => r > rates[i] * 1.25 + 1e-4)
      expect(ups, "...and never starts again: no step zooms more than 25% faster than the one before").toEqual([])
      // nothing moves after the rest
      const at = { hand: rest.hand, card: rest.card }
      expect(at.hand, "premise: the Moves row is shown at the rest").not.toBeNull()
      for (let k = 0; k < 30; k++) {
        await j.advance(50); const s = await sample(page)
        expect({ hand: s.hand, card: s.card }, `no row moves after the rest (${(s.now - rest.now).toFixed(2)} s after it)`).toEqual(at)
      }
      // a tap at the rest picks the move under it
      const m = await firstMove(page)
      expect(m.hit, "premise: the move's press point is the move").toBe(true)
      await press(page, size.touch, m)
      await j.advance(100)
      expect(await executing(page), "the tap picks the move under it").toEqual({ executing: true, tech: m.tech })
    })

    test(`W2 the reader never arrives: the landing still comes, and the rows refuse a tap until they are placed; then a tap picks the move under it (${size.width})`, async ({ page }) => {
      const { j, release } = await bootHeld(page)
      const S: Awaited<ReturnType<typeof sample>>[] = []
      for (let k = 0; k < 400; k++) {
        await j.advance(50); const s = await sample(page); S.push(s)
        if (s.glide == null && S.some((q) => q.t0 != null) && s.now - S.find((q) => q.t0 != null)!.t0! > 1.5) break
      }
      const t0 = S.find((q) => q.t0 != null)!.t0!
      const landedAt = S.find((s) => s.landed)?.now ?? null
      expect(landedAt, "the landing comes without the reader (the bound)").not.toBeNull()
      expect(landedAt! - t0, "...after waiting for it, past the old 3.7 s").toBeGreaterThan(3.7 + 1.0)
      expect(landedAt! - t0, "...and no later than the bound, 1.5 s after it").toBeLessThanOrEqual(3.7 + 1.5 + 0.1)
      const rest = S[S.length - 1]
      expect([rest.glide, rest.reader, rest.placed, rest.late], "at rest, the rows not placed: late").toEqual([null, false, false, true])
      // a tap on a late row is refused: no move picked, and the press closes nothing either
      const m = await firstMove(page)
      expect(m.hit, "premise: the move's press point is the move").toBe(true)
      await press(page, size.touch, m)
      await j.advance(100)
      expect(await executing(page), "a late row refuses the tap: no move picked").toEqual({ executing: false, tech: null })
      expect((await sample(page)).card, "...and the press closed nothing: the question card stands").not.toBeNull()
      // the reader arrives: the rows are placed, and a tap picks the move under it
      release()
      await expect.poll(async () => { await j.advance(16); return (await sample(page)).placed },
        { message: "premise: the reader arrives and places the rows", timeout: 20_000 }).toBe(true)
      await j.advance(50)
      expect((await sample(page)).late, "placed rows take taps again").toBe(false)
      await j.readerLayoutSettled()
      const m2 = await firstMove(page)
      expect(m2.hit, "premise: the move's press point is the move").toBe(true)
      await press(page, size.touch, m2)
      await j.advance(100)
      expect(await executing(page), "the tap picks the move under it").toEqual({ executing: true, tech: m2.tech })
    })
  })
}
