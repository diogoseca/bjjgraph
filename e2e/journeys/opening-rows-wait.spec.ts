import { test, expect, Page } from "@playwright/test"
import { handTakes, journey } from "../dsl"

/**
 * THE BOARD WAITS FOR ITS ROWS (v1.422.0; it was "the landing waits for its rows", OPEN2, v1.306.2).
 *
 * At x0.4 (v1.306.0) a slow phone, or a quick one on a slow link, showed its Moves row before the reader had placed it: the row
 * jumped 28-46 px up to 0.6 s after the rest, and the reader's adoption hid it and showed it again 6-29 px off up to 1.5 s after.
 * OPEN2 slowed the CAMERA's landing for up to 1.5 s and then showed the rows where they stood, refusing taps until they were placed
 * (`_rowsLate`): they still moved under the eye. Since v1.422.0 nothing that shows may move: the camera lands on its own clock, and
 * the first opening's board stays out of sight, and out of reach, until the reader has placed it (`_boardWhole`).
 *
 * The reader module is held through `page.route`, so these are a slow device by construction, on the game clock:
 *   W1  the reader arrives late, or very late: the camera lands on time, not one part of the board shows and a tap where it will stand
 *       plays nothing until it is in; then it comes whole, nothing of it moves, and a tap picks the move under it;
 *   W2  the reader FAILS: the hand is not held for it, and a tap picks the move under it;
 *   W3  the reader NEVER ANSWERS: the hand shows 8 s after it was dealt (NG_CAM_OPEN_LOST), refuses a tap, and takes one once placed.
 * What went with the old law, each with what replaces it: the easing landing (its rate under 1, its bound at 1.5 s, no stop and start)
 * -> the camera's own clock here and in tests/camera_opening.test.mjs. "Late rows refuse a tap" is W3's: a hidden board refuses it (W1),
 * and so do rows that show unplaced (v1.422.0).
 * Mutants (v1.422.0): the board not waiting for placed rows -> W1; a failed reader waited for -> W2. v1.422.0: no limit, or late rows
 * that take taps -> W3.
 */

type W = any
const SIZES = [
  { name: "390x631 by touch", width: 390, height: 631, touch: true },
  { name: "1440x900 by mouse", width: 1440, height: 900, touch: false },
] as const

const sample = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, op = a._camOpen
  const box = (el: HTMLElement | null | undefined) => {
    if (!el || !el.isConnected || !el.offsetHeight || getComputedStyle(el).visibility !== "visible") return null
    let o = 1; for (let q: HTMLElement | null = el; q; q = q.parentElement) o *= parseFloat(getComputedStyle(q).opacity)
    const r = el.getBoundingClientRect(); return o > 0.02 ? [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10) : null
  }
  return {
    now: a.now as number, t0: (op?.t0 ?? null) as number | null, landed: !!op?.landed, over: !op && a._arriveGlideUntil == null && a.introDone as boolean,
    vw: a.cam.vw as number, placed: !!a._rowsPlaced(), late: !!a._rowsLate, reader: !!a._reader, failed: !!a._readerFailed,
    dealt: (a.optionIdxs || []).length as number, hand: box(a._handShown() ? a.optionsRef.current : null), card: box(a._landEl), film: box(a._landFilmEl),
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

async function bootHeld(page: Page, fail = false) {
  let release!: () => void
  const held = new Promise<void>((r) => { release = r })
  const j = journey(page)
  await j.boot("/", { beforeNavigate: async () => { await page.route("**/static/neural/app/reader.js*", async (route) => { await held; await (fail ? route.abort() : route.continue()) }) } })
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
  await handTakes(page)   // not in the half second after the sort (press-after-sort.spec.ts)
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

    for (const at of [4.2, 7]) test(`W1 the reader arrives ${at} s in: the camera lands on time, no part of the board shows or plays before it is placed, then it comes whole and stands still (${size.width})`, async ({ page }) => {
      const { j, release } = await bootHeld(page)
      const S: Awaited<ReturnType<typeof sample>>[] = []
      for (let k = 0; k < 400; k++) {
        await j.advance(50); const s = await sample(page); S.push(s)
        const t0 = S.find((q) => q.t0 != null)?.t0
        if (t0 != null && s.now - t0 >= at) break
      }
      const t0 = S.find((q) => q.t0 != null)!.t0!, last = S[S.length - 1]
      expect([last.reader, last.placed, last.dealt > 0], "premise: the reader is held, so the dealt rows are not placed").toEqual([false, false, true])
      expect(S.find((s) => s.landed)!.now - t0, "the camera lands on its own clock, 3.7 s at the latest").toBeLessThan(3.8)
      expect(S.filter((s) => s.hand || s.card || s.film).map((s) => +(s.now - t0).toFixed(2)), "no part of the board shows before the reader has placed it").toEqual([])
      // where the hand stands unplaced, a tap plays nothing
      const mid = await page.evaluate(() => { const r = (window as W).__neural.optionsRef.current.querySelector("[data-tech]").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
      const hit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest(".ng-optionrow,.ng-landcard,.ng-landfilm"), mid)
      expect(hit, "...nor takes a tap").toBe(false)
      expect(await executing(page), "premise: nothing is being played").toEqual({ executing: false, tech: null })
      release()
      await expect.poll(async () => { await j.advance(33); const s = await sample(page); S.push(s); return s.over },
        { message: "the reader places the rows, and the opening ends", timeout: 40_000, intervals: [20] }).toBe(true)
      const rest = S[S.length - 1], seen = S.filter((s) => s.hand)
      expect([rest.placed, rest.late, !!rest.hand], "at rest the hand is up, placed, and takes taps").toEqual([true, false, true])
      expect(seen.length, "premise: frames of the fade").toBeGreaterThan(10)
      expect(seen.filter((s) => s.hand![1] !== rest.hand![1] || s.hand![0] !== rest.hand![0]).map((s) => [+(s.now - t0).toFixed(2), s.hand]), "the hand never moves, from its first visible frame").toEqual([])
      for (let k = 0; k < 30; k++) {
        await j.advance(50); const s = await sample(page)
        expect({ hand: s.hand, card: s.card }, `no row moves after the rest (${(s.now - rest.now).toFixed(2)} s after it)`).toEqual({ hand: rest.hand, card: rest.card })
      }
      const m = await firstMove(page)
      expect(m.hit, "premise: the move's press point is the move").toBe(true)
      await press(page, size.touch, m)
      await j.advance(100)
      expect(await executing(page), "the tap picks the move under it").toEqual({ executing: true, tech: m.tech })
    })

    test(`W2 the reader fails: the hand is not held for it, and a tap picks the move under it (${size.width})`, async ({ page }) => {
      const { j, release } = await bootHeld(page, true)
      release()
      await expect.poll(async () => { await j.advance(50); return (await sample(page)).over }, { message: "the opening ends without the reader", timeout: 40_000, intervals: [20] }).toBe(true)
      const s = await sample(page)
      expect([s.failed, s.late, !!s.hand], "premise: the reader failed; the hand is up and takes taps").toEqual([true, false, true])
      await page.evaluate(() => (window as W).__neural.closeModal())   // "Reading could not load": its own dialog, over the board
      const m = await firstMove(page)
      expect(m.hit, "premise: the move's press point is the move").toBe(true)
      await press(page, size.touch, m)
      await j.advance(100)
      expect(await executing(page), "the tap picks the move under it").toEqual({ executing: true, tech: m.tech })
    })

    test(`W3 the reader never answers: the hand shows after 8 s and refuses a tap, until the reader has placed it; then a tap picks the move under it (${size.width})`, async ({ page }) => {
      const { j, release } = await bootHeld(page), S: Awaited<ReturnType<typeof sample>>[] = []
      for (let k = 0; k < 400 && !S.at(-1)?.over; k++) { await j.advance(50); S.push(await sample(page)) }
      const dealt = S.find((s) => s.dealt)!, seen = S.find((s) => s.hand), rest = S.at(-1)!
      expect(seen, "LIMIT: the hand shows without the reader").toBeTruthy()
      expect(seen!.now - dealt.now, "...no sooner than a slow reader needs").toBeGreaterThan(7.9)
      expect(seen!.now - dealt.now).toBeLessThan(8.6)
      expect([rest.over, rest.reader, rest.placed, rest.late], "at rest, the rows not placed: late").toEqual([true, false, false, true])
      const m = await firstMove(page), card = await page.evaluateHandle(() => (window as W).__neural._landEl)
      expect(m.hit, "premise: the move's press point is the move").toBe(true)
      await press(page, size.touch, m)
      await j.advance(100)
      expect(await executing(page), "a late row refuses the tap: no move picked").toEqual({ executing: false, tech: null })
      // (the card itself is not painted before the reader has placed it: `data-reader-pending`, D-351)
      expect(await page.evaluate((c) => !!c?.isConnected && (window as W).__neural._landEl === c, card), "...and the press closed nothing: the question card stands").toBe(true)
      release()
      await expect.poll(async () => { await j.advance(16); return (await sample(page)).placed }, { message: "premise: the reader arrives and places the rows", timeout: 20_000 }).toBe(true)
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
