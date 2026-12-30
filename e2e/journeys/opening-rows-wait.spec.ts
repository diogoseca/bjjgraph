import { test, expect, Page } from "@playwright/test"
import { journey } from "../dsl"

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
 *   W4  held 3 s, or refused, on the front page and on a place's own: an orb pressed on the map, the roll begun there, its landing and Escape
 *       ask nothing of the reader. Five of the app's helpers stand in its file since v1.434.0, because only the reader calls them.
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

    // `boot` waits for the board, which on a place's own page the reader seats: so nothing is waited for here
    for (const fail of [false, true]) for (const path of ["/", "/Positions/Mount/Top"]) test(`W4 the reader is ${fail ? "refused" : "3 s late"}: the map, a roll begun there, a landing and Escape raise no error (${size.width}, ${path})`, async ({ page }) => {
      const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && /TypeError|ReferenceError|not a function/.test(m.text())) errors.push(m.text()) })
      let release!: () => void, asked = 0; const held = new Promise<void>((r) => { release = r }), j = journey(page)
      // (what the clock throws reaches the test by the call that moves it)
      const run = async (times: number) => { for (let k = 0; k < times; k++) await j.advance(100).catch((e) => { errors.push(String(e).split("\n")[0]) }) }
      await j.boot(path, { unready: true, beforeNavigate: async () => { await page.route("**/static/neural/app/reader.js*", async (route) => { asked ||= Date.now(); await held; await (fail ? route.abort() : route.continue()) }) } })
      await expect.poll(() => errors.length ? errors : page.evaluate(() => (window as W).__neural?.nodes?.length > 1000), { message: "the app starts without its reader", timeout: 40_000 }).toBe(true)
      if (path === "/") await rigMount(page); else { await j.rig("ai-skill", [0.5]); await j.rig("max-moves", [0.5]) }
      if (fail) { release(); await expect.poll(async () => { await run(2); return !!errors.length || page.evaluate(() => !!(window as W).__neural._readerFailed) }, { message: "premise: the reader is refused", timeout: 20_000, intervals: [20] }).toBe(true) }
      await run(40); expect(errors, "the page stands without its reader").toEqual([])
      const reader = () => page.evaluate(() => !!(window as W).__neural._reader); expect(await reader(), "premise: no reader").toBe(false)
      await page.evaluate(() => (window as W).__neural.closeModal())   // (refused: its own dialog)
      // an orb pressed where the camera draws it: the first place the picker answers for, away from the middle's own
      const at = await page.evaluate(() => {
        const a = (window as W).__neural, q = a.canvas.getBoundingClientRect(), z = a.W / a.cam.vw, was = a._hover
        try {
          for (let i = 0; i < a.nodes.length; i++) {
            const n = a.nodes[i]; if (n.ty !== "positions" || i === a.currentPos) continue
            const x = q.left + a.W / 2 + (n.x - a.cam.cx) * z, y = q.top + a.H / 2 + (a._LY(n) - a.cam.cy) * z
            if (x < 20 || x > a.W - 20 || y < 80 || y > a.H - 20 || !(window as any).__neural._onMap(document.elementFromPoint(x, y))) continue
            a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y }); if (a._hover?.idx === i) return { x, y, i }
          }
          return null
        } finally { a._hover = was }
      })
      expect(at, "premise: a place is drawn on the map, and can be pressed").toBeTruthy()
      await press(page, size.touch, at!); await run(40)
      expect(await page.evaluate(() => (window as W).__neural.beats.some((b: W) => b.beat === "node_tapped") || (window as W).__neural.currentPos), "premise: the press reached the map").toBeTruthy()
      expect(errors, "the press on the map asked the reader for nothing").toEqual([])
      // the roll begun from the map, and its landing: a move of the hand it dealt
      await j.rig("resolve", [0]); await j.rig("outcome", [0]); await page.evaluate((i) => (window as W).__neural.rollFromPosition(i, false), at!.i); await run(30)
      // (a move, not a finish: a finish ends the roll and lands nowhere)
      expect(await page.evaluate(() => { const a = (window as W).__neural, o = a._optList?.find((o: W) => o.node.ty === "transitions"); if (o) a._optPick(o); return !!o }), "premise: a hand was dealt, and a move of it played").toBe(true)
      // (on a place's own page the clock stands while it is read, and it is the reader that ends that: without one the move waits, as it always has)
      const count = () => page.evaluate(() => (window as W).__neural.beats.filter((b: W) => b.beat === "land").length), lands = await count()
      if (path === "/") await expect.poll(async () => { await j.advance(200); return count() }, { message: "premise: it lands", timeout: 20_000, intervals: [20] }).toBeGreaterThan(lands); else await j.advance(4000)
      await page.keyboard.press("Escape"); await j.advance(500)
      if (!fail) {
        expect(await reader(), "premise: still no reader, with everything pressed").toBe(false); await page.waitForTimeout(Math.max(0, 3000 - (Date.now() - asked))); release()
        await expect.poll(async () => { await j.advance(50); return reader() }, { message: "the reader comes in the end", timeout: 20_000 }).toBe(true); await j.advance(500)
      }
      expect(errors, "no error of the app's own").toEqual([])
    })
  })
}
