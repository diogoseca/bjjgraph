import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE ROUND'S END (v1.280.3, STAR1). The owner, 15 Nov, on the preview:
 *   "the restarting is often hidden behind the article sections (which should be hidden when restarting happens!)"
 *   "when i click a node in the graph, it seems like it always zooms me out instead of zooming me in and panning - this is a
 *    regression - it used to be working well. ah nvm it is working well, maybe it stops working well after restarting.."
 *
 * WHAT WAS WRONG, measured on v1.280.0 by real mouse and touch (the archive's v1.280.3 entry):
 *  - `endRound` takes the hand (`clearOptions`) and the reader re-lays out with the article jumped up by its height (1440x900:
 *    its top 654 -> 432; 390x631: 768 -> 296), straight over the centre: 1 of 5 points of "You finished it" showing at 1440,
 *    0 of 5 at 390, and the same for the next roll's "Restarting the roll". A wheel or a swipe over that article paused the
 *    clock as reading, so the two stayed on top of each other.
 *  - a node pressed while the verdict or "New roll in Ns…" is up ran `clearTimers()` (`rollFromPosition`), which killed the
 *    restart timer, the only lifter of `endZoom`: every later frame aimed at the round's wide end framing (x1.4 to x1.5 wider,
 *    the pressed orb 3 px across), and the countdown line stayed up with no roll coming. A background tap (free roam) left the
 *    verdict up as well. The same on v1.279.0 and v1.273.1.
 *
 * THE RULE (the owner's sentence, ruled STAR1-GO): while the round's end is on screen the article's sections are not shown, and
 * the notice is never under anything; the end of the round lives exactly as long as its timer, so whatever clears the timer ends
 * the wide framing, the verdict and the countdown line together.
 *
 * THE CLAIMS, at 1440x900 by mouse and 390x631 by touch:
 *  1. Through the whole hold (the verdict, the countdown, the gap between them) and into the next roll's opening words
 *     ("Restarting the roll", then the new position's name), every sampled point of the notice's real text is the notice's own
 *     (`elementFromPoint`, its pointer-events lifted for the read: it is `pointer-events:none`); until the new roll's reveal the
 *     article's computed visibility is hidden and no sampled point of its box is the article's. A wheel (1440) or a swipe (390)
 *     where the article was does not pause the clock: the new roll starts on time. The reader comes back with the new roll, at the
 *     scroll position it had when the round ended.
 *  2. A node pressed while the verdict is up, and while the countdown is up, LEAVES the round for the bare map (ESC2, v1.359.0:
 *     the owner's "if I click the graph, it exits it with no trace", the orchestrator's ruling a): nothing is selected, the
 *     verdict and the countdown line are gone, the article is put away, and no roll starts (free roam holds, 4 s later). The
 *     way back is a SECOND press, on a place on the bare map: it stages it framed CLOSE (its drawn radius at least doubles, its
 *     centre on the screen, still so 4 s later) with its article, and no roll restarts behind it. Until v1.359.0 the first press
 *     staged the node (the end screen's one-press path, retired by the ruling and named in its PR); its "the reader is back
 *     where it was" went with it, since the page it measured is now closed by that press.
 *  3. A background tap while the verdict is up (free roam): the verdict and the countdown line are gone with the round.
 *  4. Reduced motion (no breath out to hand the board to): the board comes back when the new roll starts, and its "Restarting the
 *     roll" is over it, never under (the notice's z 7 in the wrap).
 * Every press is a player's: a mouse click or a touch tap at the point the app's own picker gives (`_updateHover`) and
 * `elementFromPoint` gives to the canvas; the swipe is CDP touch events. The round is ended through its seam (`endRound`, as
 * pane-law.spec.ts does): the claims are about what the screen does during its hold. HARNESS: frames and timers move only with
 * `j.advance`; CSS transitions run on the wall clock, so a part counts as shown by its own inline opacity target.
 * Red-proof at the foot.
 */

type W = any
type J = ReturnType<typeof journey>
const READY = '[data-reader][data-reader-ready="true"]'

/** Is every sampled point of the round's notice text its own? Read with the notice's pointer-events lifted (it is
 *  `pointer-events:none`, so elementFromPoint never returns it), one host at a time, restored before returning. */
const noticeOnTop = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, out = { checked: 0, under: [] as string[], texts: [] as string[] }
  for (const [host, parts] of [[a.evRef.current, [a.evKickerRef.current, a.evTextRef.current]], [a.evCenterRef.current, [a.evcKickerRef.current, a.evcTextRef.current, a.evcSubRef.current]]] as [HTMLElement, HTMLElement[]][]) {
    if (!host || host.style.opacity === "0" || getComputedStyle(host).display === "none") continue
    const all = [host, ...host.querySelectorAll<HTMLElement>("*")], was = all.map((e) => e.style.pointerEvents)
    all.forEach((e) => { e.style.pointerEvents = "auto" })
    try {
      for (const el of parts) {
        // a line that paints nothing is not on screen: an arrival keeps its name and role lines as layout only (OPEN1, `data-ng-name`)
        const text = (el?.textContent || "").trim(); if (!text || el.style.opacity === "0" || getComputedStyle(el).visibility === "hidden") continue
        out.texts.push(text)
        const rg = document.createRange(); rg.selectNodeContents(el)
        for (const r of [...rg.getClientRects()].filter((r) => r.width > 2 && r.height > 2)) for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const x = r.left + r.width * f, y = r.top + r.height / 2
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
          out.checked++
          const top = document.elementFromPoint(x, y) as HTMLElement | null
          if (!top || !host.contains(top)) out.under.push(`"${text}" at ${Math.round(x)},${Math.round(y)} under ${top ? top.tagName.toLowerCase() + "." + String(top.className).split(" ")[0] : "nothing"}`)
        }
      }
    } finally { all.forEach((e, i) => { e.style.pointerEvents = was[i] }) }
  }
  return out
})

/** The article as the screen has it: computed visibility, how many sampled points of its on-screen box are its own, and where
 *  the reader stands (its scroll position); and its index (the wrap's own child, outside the reader: on screen from about
 *  1,350 px of free width), the same way. */
const articleOf = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, art = a._reader?.articleEl as HTMLElement | undefined, sec = a._readerEl as HTMLElement | undefined
  const toc = a._readerTocEl as HTMLElement | null, tr = toc?.isConnected && !toc.hidden && getComputedStyle(toc).display !== "none" ? toc.getBoundingClientRect() : null
  let tocOwned = 0
  if (tr && tr.width > 0 && tr.height > 0) for (const fy of [0.1, 0.3, 0.5, 0.7]) { const e = document.elementFromPoint(tr.left + tr.width * 0.3, tr.top + Math.min(tr.height, innerHeight - tr.top) * fy); if (e && toc!.contains(e)) tocOwned++ }
  const index = { vis: toc ? getComputedStyle(toc).visibility : "none", owned: tocOwned, box: tr && tr.width > 0 ? [tr.left, tr.top, tr.right, Math.min(tr.bottom, innerHeight)].map(Math.round) : null }
  if (!art?.isConnected) return { vis: "none", owned: 0, box: null as null | number[], scroll: null as null | number, index }
  const r = art.getBoundingClientRect(), l = Math.max(0, r.left), t = Math.max(0, r.top), rr = Math.min(innerWidth, r.right), b = Math.min(innerHeight, r.bottom)
  let owned = 0
  if (rr > l && b > t) for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
    const e = document.elementFromPoint(l + (rr - l) * fx, t + (b - t) * fy); if (e && art.contains(e)) owned++
  }
  return { vis: getComputedStyle(art).visibility, owned, box: rr > l && b > t ? [l, t, rr, b].map(Math.round) : null, scroll: sec ? Math.round(sec.scrollTop) : null, index }
})
/** STAR1-R1 (I5, ruled): an opening's heading is never drawn OVER the article's text. Every intersection of a heading line with
 *  a line of the article's text is sampled at its centre with the heading's host made hit-testable for the read: the topmost
 *  element there must be the article's (the heading under the board, as before v1.280.3), never the heading's. */
const headingOverArticle = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, box = a.evCenterRef.current as HTMLElement, art = a._reader?.articleEl as HTMLElement | undefined
  const out = { inter: 0, bad: [] as string[] }
  if (!art?.isConnected || box.style.opacity === "0" || getComputedStyle(art).visibility !== "visible") return out
  const heads: DOMRect[] = []
  for (const el of [a.evcKickerRef.current, a.evcTextRef.current, a.evcSubRef.current] as HTMLElement[]) {
    if (!(el.textContent || "").trim() || el.style.opacity === "0" || getComputedStyle(el).visibility === "hidden") continue   // OPEN1: layout only
    const rg = document.createRange(); rg.selectNodeContents(el); heads.push(...[...rg.getClientRects()].filter((r) => r.width > 2 && r.height > 2))
  }
  if (!heads.length) return out
  const all = [box, ...box.querySelectorAll<HTMLElement>("*")], was = all.map((e) => e.style.pointerEvents)
  all.forEach((e) => { e.style.pointerEvents = "auto" })
  try {
    const tw = document.createTreeWalker(art, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!(n.textContent || "").trim()) continue
      const rg = document.createRange(); rg.selectNodeContents(n)
      for (const r of rg.getClientRects()) {
        if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue
        for (const h of heads) {
          const l = Math.max(r.left, h.left), rr = Math.min(r.right, h.right), t = Math.max(r.top, h.top), b = Math.min(r.bottom, h.bottom)
          if (rr - l < 1 || b - t < 1) continue
          out.inter++
          const top = document.elementFromPoint((l + rr) / 2, (t + b) / 2)
          if (top && box.contains(top)) out.bad.push(`"${(top.textContent || "").trim().slice(0, 24)}" over "${(n.textContent || "").trim().slice(0, 24)}" at ${Math.round((l + rr) / 2)},${Math.round((t + b) / 2)}`)
        }
      }
    }
  } finally { all.forEach((e, i) => { e.style.pointerEvents = was[i] }) }
  return out
})
/** How many of the round-end centre's text lines meet the article's on-screen box while the article shows (0: clear of it). */
const verdictOverArticle = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, art = a._reader?.articleEl as HTMLElement | undefined, box = a.evCenterRef.current as HTMLElement
  if (!art?.isConnected || getComputedStyle(art).visibility !== "visible" || box.style.opacity === "0") return { lines: 0, meets: 0 }
  const ar = art.getBoundingClientRect(); let lines = 0, meets = 0
  for (const el of [a.evcKickerRef.current, a.evcTextRef.current, a.evcSubRef.current] as HTMLElement[]) {
    const rg = document.createRange(); rg.selectNodeContents(el)
    for (const r of rg.getClientRects()) { if (r.width < 2 || r.height < 2) continue; lines++; if (r.left < ar.right && r.right > ar.left && r.top < ar.bottom && r.bottom > ar.top) meets++ }
  }
  return { lines, meets }
})
const state = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { paused: !!a.paused, rolls: a._rollsBegun || 0, landed: (a.optionIdxs || []).length > 0 && a._arriveGlideUntil == null,
    countdown: a.evRef.current.style.opacity !== "0" && /New roll in/.test(a.evTextRef.current.textContent || ""),
    verdict: a.evCenterRef.current.style.opacity !== "0" && /You finished it/.test(a.evcTextRef.current.textContent || ""),
    board: a.wrapRef.current.dataset.ngOpen || null, graphW: a.graphW, vw: a.cam.vw }
})

async function landed(page: Page, j: J) {
  await j.boot("/")
  await j.land("Mount Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 15000 })
  await j.advance(600); await j.readerLayoutSettled(); await j.advance(100)
  if (await j.dismissReward("dismiss the earned patch")) await j.advance(300)
  await page.evaluate(() => document.body.getBoundingClientRect().top)
}
const sim = (page: Page) => page.evaluate(() => (window as W).__neural.now * 1000)
/** Pump the game clock to `ms` after the round ended (`t0`, game-clock ms), then force layout before any read. */
const at = async (j: J, page: Page, t0: number, ms: number) => {
  const now = await sim(page)
  if (t0 + ms > now) await j.advance(Math.round(t0 + ms - now))
  await page.evaluate(() => document.body.getBoundingClientRect().top)
}
const endRound = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; a.endRound("win", "Armbar"); return a.now * 1000 })
/** A finger dragged up the screen from (x, y): CDP touch events, as a phone sends them. */
async function swipe(page: Page, x: number, y: number) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
  for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - k * 25 }] })
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await cdp.detach()
}
/** The nearest position orb to the seat that the app's own picker gives at its drawn point, and the canvas owns. */
const nearOrb = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, LY = a._LY || ((n: W) => n.y), was = a._hover
  const P = (n: W) => ({ x: rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y: rect.top + a.H / 2 + (LY(n) - a.cam.cy) * s })
  const seat = a.nodes[a.currentPos], c = P(seat)
  const pool = a.nodes.filter((n: W) => n.ty === "positions" && n.rep !== false && n.pairId !== seat.pairId && a.rsAllows(n))
    .map((n: W) => ({ n, p: P(n) })).filter((q: W) => q.p.x > 20 && q.p.y > 20 && q.p.x < innerWidth - 20 && q.p.y < innerHeight - 20)
    .sort((u: W, w: W) => Math.hypot(u.p.x - c.x, u.p.y - c.y) - Math.hypot(w.p.x - c.x, w.p.y - c.y))
  try {
    for (const q of pool) {
      a._hover = null; a._updateHover({ type: "pointerup", clientX: q.p.x, clientY: q.p.y })
      if (a._hover?.idx === q.n.idx && document.elementFromPoint(q.p.x, q.p.y) === a.canvas) return { idx: q.n.idx, t: q.n.t, x: q.p.x, y: q.p.y, r: q.n.r * s, offered: pool.length }
    }
  } finally { a._hover = was }
  return { idx: -1, t: "", x: 0, y: 0, r: 0, offered: pool.length }
})
/** A bare point of the map: the canvas owns it, and the app's picker finds no orb there. */
const barePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  try {
    for (let fy = 0.3; fy <= 0.75; fy += 0.05) for (let fx = 0.15; fx <= 0.85; fx += 0.05) {
      const x = innerWidth * fx, y = innerHeight * fy
      if (document.elementFromPoint(x, y) !== a.canvas) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return { x, y }
    }
  } finally { a._hover = was }
  return null
})
// A POLL THAT MOVES THE GAME'S CLOCK ITSELF WAITS FOR NOTHING BETWEEN TWO LOOKS (v1.424.7). Playwright's own pauses grow to a second, so a
// new roll 7 s of game clock away took 14 s of the wall clock to come, in every test below that waits for one. The limit is unchanged.
// A NEW LIST FOR EVERY POLL (v1.425.1): Playwright empties the one it is given, so one shared list paused 50 ms in the first poll of a process
// and a full second in every later one. Held by tests/playwright_intervals.test.mjs.
const pumped = () => [50]
const framed = (page: Page, idx: number) => page.evaluate((idx) => {
  const a = (window as W).__neural, n = a.nodes[idx], s = a.W / a.cam.vw, LY = a._LY || ((n: W) => n.y)
  return { focus: a.focusIdx, r: n.r * s, x: a.W / 2 + (n.x - a.cam.cx) * s, y: a.H / 2 + (LY(n) - a.cam.cy) * s, W: a.W, H: a.H }
}, idx)

const VIEWS = [
  { name: "1440x900 mouse", viewport: { width: 1440, height: 900 }, touch: false },
  { name: "390x631 touch", viewport: { width: 390, height: 631 }, touch: true },
]
// the samples through the hold (endRound's win: verdict to 6.6 s, "New roll in 3s/2s/1s" at 3.6/4.6/5.6 s, the new roll at
// 7.4 s with "Restarting the roll" over the new position's name for NG_ARRIVE_KICKER (0.8 s since OPEN1), then the reveal)
const HOLD = [[300, "the verdict"], [2500, "the verdict"], [3900, "the countdown, 3s"], [5000, "the countdown, 2s"], [6000, "the countdown, 1s"],
  [7000, "the countdown alone"], [7700, "Restarting the roll"], [8100, "Restarting the roll"]] as const

for (const v of VIEWS) test.describe(v.name, () => {
  test.use({ viewport: v.viewport, hasTouch: v.touch })

  test("the round's notice is its own through the hold, the article put away, a wheel or swipe never pauses, the reader comes back where it was", async ({ page }) => {
    const j = journey(page)
    await landed(page, j)
    const before = await articleOf(page)
    if (!v.touch) expect(before.index.owned, "the index is on screen before the round ends (1440)").toBeGreaterThan(0)
    const t0 = await endRound(page)
    let reached = 0
    for (const [ms, what] of HOLD) {
      await at(j, page, t0, ms)
      const n = await noticeOnTop(page)
      expect(n.checked, `${what} (+${ms} ms): the notice has text on screen (${n.texts.join(" / ")})`).toBeGreaterThan(0)
      expect(n.under, `${what} (+${ms} ms): every sampled point of the notice is its own`).toEqual([])
      const art = await articleOf(page)
      expect(art.vis, `${what} (+${ms} ms): the article is put away, not faded`).toBe("hidden")
      expect(art.owned, `${what} (+${ms} ms): no sampled point of the article's box is the article's`).toBe(0)
      expect(art.index.owned, `${what} (+${ms} ms): no sampled point of the index's box is the index's`).toBe(0)
      if (ms === 3900 && art.box) {
        // where the article was: a wheel (mouse) or a swipe (touch) reaches the map, never the reader, so the clock runs on
        const x = (art.box[0] + art.box[2]) / 2, y = (art.box[1] + art.box[3]) / 2
        if (v.touch) await swipe(page, x, Math.min(y + 75, v.viewport.height - 10))
        else { await page.mouse.move(x, y); await page.mouse.wheel(0, 240) }
        expect((await state(page)).paused, `a ${v.touch ? "swipe" : "wheel"} during the countdown does not pause the game`).toBe(false)
        if (!v.touch && before.index.box) {
          // ...and where the index was (it listens for the wheel itself, and reading pauses the game)
          await page.mouse.move((before.index.box[0] + before.index.box[2]) / 2, before.index.box[1] + 40)
          await page.mouse.wheel(0, 120)
          expect((await state(page)).paused, "a wheel where the index was does not pause the game").toBe(false)
        }
      }
      reached++
    }
    expect(reached).toBe(HOLD.length)
    expect((await state(page)).rolls, "the new roll started on time").toBeGreaterThanOrEqual(2)
    // into the new roll's opening (STAR1-R1): its heading keeps its place under the board, so it is never over the article's
    // text (I5); and the article is fully back, at its scroll position, by the end of the rise and within 3 s of the start (I2)
    const op = await page.evaluate(() => { const o = (window as W).__neural._camOpen; return o ? { pick: o.pick * 1000, land: o.land * 1000 } : null })
    expect(op, "the new roll opens on the restart's opening").not.toBeNull()
    let named = 0, shownAt: number | null = null, backAt: number | null = null
    for (let k = 0; k < 40; k++) {
      await j.advance(100); await page.evaluate(() => document.body.getBoundingClientRect().top)
      const h = await headingOverArticle(page)
      expect(h.bad, `the new roll's opening (+${k * 100 + 100} ms after the samples): no heading line over the article's text`).toEqual([])
      if ((await noticeOnTop(page)).checked) named++
      const vis = (await articleOf(page)).vis
      if (shownAt == null && vis === "visible") shownAt = await sim(page)
      if (backAt == null && (await state(page)).board == null && vis === "visible") backAt = await sim(page)
    }
    expect(named, "the new roll's opening words were on screen at some sample").toBeGreaterThan(0)
    // THE BOUND (I2), on OPEN1's clock (x0.4): the article shows again within 1.2 s of the new roll starting (the rising board
    // leaves faint about 0.1 s after the reveal at NG_ARRIVE_KICKER, 0.8 s), and is fully back (the board's styling over) by the
    // end of the rise: the reveal plus NG_CAM_OPEN_RISE (0.8 s), so 1.6 s, never later (+0.1 s for the samples' 100 ms steps)
    expect(shownAt, "the article showed again within the samples").not.toBeNull()
    expect(shownAt! - op!.pick, `shows again ${Math.round(shownAt! - op!.pick)} ms after the new roll started: within 1.2 s`).toBeLessThanOrEqual(1200)
    expect(backAt, "the article was fully back within the samples").not.toBeNull()
    expect(backAt! - op!.pick, `fully back ${Math.round(backAt! - op!.pick)} ms after the new roll started: by the end of the rise (1.6 s)`).toBeLessThanOrEqual(1700)
    expect((await articleOf(page)).scroll, "back at the scroll position it had when the round ended").toBe(before.scroll)
    // the new roll lands: the reader is shown again, where it was
    await expect.poll(async () => { await j.advance(500); return (await state(page)).landed }, { timeout: 30000, intervals: pumped(), message: "the new roll lands" }).toBe(true)
    await expect.poll(async () => { await j.advance(200); return (await articleOf(page)).vis }, { timeout: 15000, intervals: pumped(), message: "the article is shown again" }).toBe("visible")
    expect((await state(page)).board, "the board's styling is over").toBe(null)
    expect((await articleOf(page)).scroll, "the reader's scroll position is the one it had when the round ended").toBe(before.scroll)
  })

  for (const [ms, phase] of [[700, "the verdict"], [4300, "the countdown"]] as const) {
    test(`a node pressed while ${phase} is up leaves the round for the bare map, and a second press on a place stages it framed close`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      const t0 = await endRound(page)
      await at(j, page, t0, ms)
      const s0 = await state(page)
      expect(phase === "the verdict" ? s0.verdict : s0.countdown, `${phase} is up when the node is pressed`).toBe(true)
      const hit = await nearOrb(page)
      expect(hit.idx, `a pressable position orb near the seat (${hit.offered} on screen)`).toBeGreaterThanOrEqual(0)
      if (v.touch) await page.touchscreen.tap(hit.x, hit.y); else await page.mouse.click(hit.x, hit.y)
      await j.advance(3000); await page.evaluate(() => document.body.getBoundingClientRect().top)
      const f1 = await framed(page, hit.idx), s1 = await state(page)
      expect(await page.evaluate(() => !!(window as W).__neural._roam), `the press on ${hit.t} left the round (free roam)`).toBe(true)
      expect(f1.focus, "nothing is selected").toBe(-1)
      expect(s1.verdict, "the verdict is gone").toBe(false)
      expect(s1.countdown, "no countdown line: no roll is coming").toBe(false)
      expect((await articleOf(page)).owned, "the article is put away: no point of its box is its own").toBe(0)
      await j.advance(4000)
      expect((await state(page)).rolls, "free roam holds: no roll restarts").toBe(s0.rolls)
      // the way back: a second press, on a place on the bare map
      const hit2 = await nearOrb(page)
      expect(hit2.idx, `a pressable position orb on the bare map (${hit2.offered} on screen)`).toBeGreaterThanOrEqual(0)
      if (v.touch) await page.touchscreen.tap(hit2.x, hit2.y); else await page.mouse.click(hit2.x, hit2.y)
      await j.advance(3000); await page.evaluate(() => document.body.getBoundingClientRect().top)
      const f2 = await framed(page, hit2.idx)
      expect(f2.focus, `the second press staged ${hit2.t}`).toBe(hit2.idx)
      expect(f2.r, `${hit2.t} is framed close: its drawn radius ${f2.r.toFixed(1)} px against ${hit2.r.toFixed(1)} px at the press`).toBeGreaterThan(hit2.r * 2)
      expect(f2.x > 0 && f2.x < f2.W && f2.y > 0 && f2.y < f2.H, `${hit2.t}'s centre is on the screen (${f2.x.toFixed(0)}, ${f2.y.toFixed(0)})`).toBe(true)
      await expect.poll(async () => { await j.advance(50); return (await articleOf(page)).vis }, { message: "its article is shown" }).toBe("visible")
      await j.advance(4000)
      const f3 = await framed(page, hit2.idx)
      expect(f3.r, `${hit2.t} stays framed close (${f3.r.toFixed(1)} px)`).toBeGreaterThan(f2.r * 0.8)
      expect((await state(page)).rolls, "no roll restarted behind the staged board").toBe(s0.rolls)
    })
  }

  test("a background tap while the verdict is up ends the round's end: no verdict, no countdown line", async ({ page }) => {
    const j = journey(page)
    await landed(page, j)
    const t0 = await endRound(page)
    await at(j, page, t0, 700)
    expect((await state(page)).verdict, "the verdict is up").toBe(true)
    const p = await barePoint(page)
    expect(p, "a bare point of the map to tap").not.toBeNull()
    if (v.touch) await page.touchscreen.tap(p!.x, p!.y); else await page.mouse.click(p!.x, p!.y)
    await j.advance(300)
    expect(await page.evaluate(() => !!(window as W).__neural._roam), "the tap roamed").toBe(true)
    for (const ms of [1000, 5000]) {
      await j.advance(ms === 1000 ? 700 : 4000)
      const s = await state(page)
      expect(s.verdict, `the verdict is gone (+${ms} ms)`).toBe(false)
      expect(s.countdown, `no countdown line (+${ms} ms)`).toBe(false)
    }
    expect((await state(page)).rolls, "free roam holds: no roll restarts").toBe(1)
  })

  test("reduced motion: the board comes back when the new roll starts, under its Restarting the roll", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const j = journey(page)
    await landed(page, j)
    const t0 = await endRound(page)
    for (const [ms, what] of HOLD.slice(0, 6)) {
      await at(j, page, t0, ms)
      expect((await noticeOnTop(page)).under, `${what}: the notice's own`).toEqual([])
      expect((await articleOf(page)).vis, `${what}: the article put away`).toBe("hidden")
    }
    await at(j, page, t0, 7450)   // the new roll starts at 7.4 s (the hold's 6.6 and 0.8)
    expect((await state(page)).rolls, "the new roll has started").toBeGreaterThanOrEqual(2)
    expect((await articleOf(page)).vis, "back at the start (I2, reduced motion)").toBe("visible")
    const n = await noticeOnTop(page)
    expect(n.texts.join(" "), "the next roll's heading is up").toMatch(/Restarting the roll/)
    for (let k = 0; k < 20; k++) {   // its heading keeps its place under the board: never over the article's text (I5)
      expect((await headingOverArticle(page)).bad, `+${7450 + k * 100} ms: no heading line over the article's text`).toEqual([])
      await j.advance(100); await page.evaluate(() => document.body.getBoundingClientRect().top)
    }
  })
})

// STAR1-Q1 (ruled 16 Nov): "the article is never hidden unless something is on its way that will bring it back". The board
// is away only while the round's end has a live timer (its timers stop only with the clock, `pauseTimers`); a pause during the
// hold gives it back at once, with the verdict docked in the map's band above the reader, clear of the article.
for (const v of VIEWS) test.describe(v.name + ", the clock held during the round's end", () => {
  test.use({ viewport: v.viewport, hasTouch: v.touch })
  const press = async (page: Page, j: J, sel: string, what: string) => {
    if (!v.touch) { await j.clickByMouse(sel, what); return }
    const b = await j.boxOf(sel, what); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  }

  test("the drawer opened while the verdict is up gives the article back at once, the verdict clear of it; closed, the board goes until the new roll", async ({ page }) => {
    const j = journey(page)
    await landed(page, j)
    const t0 = await endRound(page)
    await at(j, page, t0, 700)
    expect((await articleOf(page)).vis, "the round's end: the article put away").toBe("hidden")
    await press(page, j, ".ng-logo", "open the drawer")
    await j.advance(300); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const s1 = await state(page)
    expect(s1.paused, "the drawer holds the clock (the pane law)").toBe(true)
    expect(s1.verdict, "the verdict is still up").toBe(true)
    expect((await articleOf(page)).vis, "nothing is on its way: the article is back").toBe("visible")
    expect(s1.board, "the board is not away (null, or its 0.2 s release fading it in)").not.toBe("faint")
    await j.advance(3000); await page.evaluate(() => document.body.getBoundingClientRect().top)
    expect((await state(page)).rolls, "no roll restarts while the clock is held").toBe(1)
    if (!v.touch) {   // at 1440 the map stays beside the drawer: the verdict is over it and clear of the article
      expect((await noticeOnTop(page)).under, "the verdict's points are its own").toEqual([])
      const o = await verdictOverArticle(page)
      expect(o.lines, "the verdict has lines on screen").toBeGreaterThan(0)
      expect(o.meets, "no line of the verdict meets the article").toBe(0)
    }
    await press(page, j, ".ng-explorer-close", "close the drawer")
    await j.advance(300); await page.evaluate(() => document.body.getBoundingClientRect().top)
    expect((await state(page)).paused, "closing the drawer gives the clock back").toBe(false)
    expect((await articleOf(page)).vis, "the timer runs again: the board is away").toBe("hidden")
    expect((await noticeOnTop(page)).under, "the verdict's points are its own").toEqual([])
    await expect.poll(async () => { await j.advance(500); const s = await state(page); return s.landed && s.rolls >= 2 }, { timeout: 30000, intervals: pumped(), message: "the new roll lands" }).toBe(true)
    await expect.poll(async () => { await j.advance(200); return (await articleOf(page)).vis }, { intervals: pumped(), message: "the article is back with the new roll" }).toBe("visible")
  })

  // PR #513's M2 (the orchestrator's ruling, 7 Dec 2026: during a live roll "the first press on the map, bare OR on a place, only
  // closes the drawer: it starts no new roll and throws nothing away"). A round's end is still the roll's: the verdict and its
  // countdown are what it shows, the restart its own. These two pressed a place beside the drawer and claimed it staged there
  // (ESC2, the pane law); they now claim the close alone, and the writers they killed (`clearTimers`' end-screen lines, M2 and
  // M2a-c at the foot) are pinned by the two roads after them, each of which still stages.
  test("with the drawer open while the verdict is up, the first press on a place beside it only closes the drawer: the verdict stays, the restart its own", async ({ page }) => {
    test.skip(v.touch, "at 390 the drawer owns the screen: a press on the strip beside it closes the drawer and does nothing else (SIDE-R2 P1)")
    const j = journey(page)
    await landed(page, j)
    const seat = await page.evaluate(() => (window as W).__neural.currentPos as number)
    const t0 = await endRound(page)
    await at(j, page, t0, 700)
    await press(page, j, ".ng-logo", "open the drawer")
    await j.advance(300); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const s0 = await state(page)
    expect({ verdict: s0.verdict, paused: s0.paused }, "the verdict is up, the clock held by the drawer").toEqual({ verdict: true, paused: true })
    const hit = await nearOrb(page)
    expect(hit.idx, `a pressable position orb beside the drawer (${hit.offered} on screen)`).toBeGreaterThanOrEqual(0)
    await page.mouse.click(hit.x, hit.y)
    await j.advance(300); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const s = await state(page), here = await page.evaluate(() => { const a = (window as W).__neural; return { drawer: !!a.deckShown, stands: a.currentPos as number, focus: a.focusIdx as number } })
    expect({ drawer: here.drawer, stands: here.stands, focus: here.focus === hit.idx, rolls: s.rolls }, `the press closes the drawer and stages nothing (${hit.t} not staged)`)
      .toEqual({ drawer: false, stands: seat, focus: false, rolls: s0.rolls })
    expect({ verdict: s.verdict, paused: s.paused }, "the verdict stays, the clock given back").toEqual({ verdict: true, paused: false })
    await expect.poll(async () => { await j.advance(500); const q = await state(page); return q.landed && q.rolls === s0.rolls + 1 }, { timeout: 30000, intervals: pumped(), message: "the round's own restart lands" }).toBe(true)
  })

  test("with the drawer open while the countdown is up, the first press on a place beside it only closes the drawer: the countdown goes on to its new roll", async ({ page }) => {
    test.skip(v.touch, "at 390 the drawer owns the screen: a press on the strip beside it closes the drawer and does nothing else (SIDE-R2 P1)")
    const j = journey(page)
    await landed(page, j)
    const seat = await page.evaluate(() => (window as W).__neural.currentPos as number)
    const t0 = await endRound(page)
    await at(j, page, t0, 5000)
    expect((await state(page)).countdown, "premise: the countdown line is up").toBe(true)
    await press(page, j, ".ng-logo", "open the drawer")
    await j.advance(300); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const s0 = await state(page)
    expect({ countdown: s0.countdown, verdict: s0.verdict, paused: s0.paused }, "premise: the line and the verdict up, the clock held by the drawer")
      .toEqual({ countdown: true, verdict: true, paused: true })
    const hit = await nearOrb(page)
    expect(hit.idx, `a pressable position orb beside the drawer (${hit.offered} on screen)`).toBeGreaterThanOrEqual(0)
    await page.mouse.click(hit.x, hit.y)
    await j.advance(100); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const s = await state(page), here = await page.evaluate(() => { const a = (window as W).__neural; return { drawer: !!a.deckShown, stands: a.currentPos as number, focus: a.focusIdx as number } })
    expect({ drawer: here.drawer, stands: here.stands, focus: here.focus === hit.idx, rolls: s.rolls }, `the press closes the drawer and stages nothing (${hit.t} not staged)`)
      .toEqual({ drawer: false, stands: seat, focus: false, rolls: s0.rolls })
    expect({ countdown: s.countdown, paused: s.paused }, "the countdown line stays, the clock given back").toEqual({ countdown: true, paused: false })
    await expect.poll(async () => { await j.advance(500); const q = await state(page); return q.landed && q.rolls === s0.rolls + 1 }, { timeout: 30000, intervals: pumped(), message: "the countdown goes on to its new roll" }).toBe(true)
  })

  // THE ROADS THAT STILL STAGE, for `clearTimers`' end-screen lines (M2 at the foot). A board staged by its URL holds its clock
  // before its first move, so it is not a live roll: beside the drawer a press on a place stages there as before (the round
  // ended on it through its seam, as in "a round ended with the clock held…" below), and only `clearTimers` ends its framing.
  test("a board held before its first move, its round ended and the drawer open: a press on a place beside it stages it framed close, the verdict gone", async ({ page }) => {
    test.skip(v.touch, "at 390 the drawer owns the screen: a press on the strip beside it closes the drawer and does nothing else (SIDE-R2 P1)")
    const j = journey(page)
    await j.boot("/Positions/Mount/Top")
    await expect(page.locator(READY)).toBeVisible({ timeout: 15000 })
    await j.advance(6500); await j.readerLayoutSettled(); await j.advance(100)
    if (await j.dismissReward("dismiss the earned patch")) await j.advance(300)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { paused: !!a.paused, played: !!a._played } }), "premise: the staged board holds its clock, no move yet").toEqual({ paused: true, played: false })
    const t0 = await endRound(page)
    await at(j, page, t0, 700)
    await press(page, j, ".ng-logo", "open the drawer")
    await j.advance(300); await page.evaluate(() => document.body.getBoundingClientRect().top)
    expect((await state(page)).verdict, "premise: the verdict is up").toBe(true)
    const hit = await nearOrb(page)
    expect(hit.idx, `a pressable position orb beside the drawer (${hit.offered} on screen)`).toBeGreaterThanOrEqual(0)
    await page.mouse.click(hit.x, hit.y)
    await j.advance(3000); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const f = await framed(page, hit.idx), s = await state(page)
    expect(f.focus, `the press staged ${hit.t}`).toBe(hit.idx)
    expect(s.verdict, "the verdict is gone").toBe(false)
    expect(f.r, `${hit.t} is framed close: its drawn radius ${f.r.toFixed(1)} px against ${hit.r.toFixed(1)} px at the press`).toBeGreaterThan(hit.r * 2)
  })

  // ...and with "New roll in N…" up, a technique's ▶ in the drawer's Explore (its sheet's Start roll: `playFrom`, straight to
  // `rollFromPosition`, no reference teardown): `clearTimers`' countdown line is the only writer that takes it (M2c).
  test("with the countdown up, a technique's ▶ in the drawer's Explore starts its roll: the countdown line and the verdict gone", async ({ page }) => {
    test.skip(v.touch, "the Explore rows' ▶ at 1440 (one road is enough for the writer it pins)")
    const j = journey(page)
    await landed(page, j)
    const t0 = await endRound(page)
    await at(j, page, t0, 5000)
    expect((await state(page)).countdown, "premise: the countdown line is up").toBe(true)
    await press(page, j, ".ng-logo", "open the drawer")
    await page.evaluate(() => (window as W).__neural.openPane("explore")); await j.advance(300)
    const head = page.locator("[data-explore-section]", { hasText: /^Transitions/ }).first()
    let hb = await head.boundingBox()
    for (let k = 0; k < 30 && !hb; k++) { await j.advance(100); hb = await head.boundingBox() }   // the section drawn
    expect(hb, "premise: Explore's Transitions section").not.toBeNull()
    await page.mouse.click(hb!.x + 20, hb!.y + hb!.height / 2); await j.advance(300)
    const row = page.locator("[data-play-from]").first()
    await row.scrollIntoViewIfNeeded()
    const id = await row.getAttribute("data-play-from")
    await j.clickByMouse(`[data-play-from="${id}"]`, "a technique's ▶ in Explore")
    await j.advance(100)
    const s0 = await state(page), seat = await page.evaluate(() => (window as W).__neural.currentPos as number)
    expect(s0.countdown, "premise: the line still up as the sheet asks").toBe(true)
    await j.clickByMouse(".ng-cf-yes", "the sheet's Start roll")
    for (const ms of [100, 1500]) {
      await j.advance(ms); await page.evaluate(() => document.body.getBoundingClientRect().top)
      const s = await state(page), moved = await page.evaluate((k) => (window as W).__neural.currentPos !== k, seat)
      expect({ moved, countdown: s.countdown, verdict: s.verdict }, `+${ms} ms: its roll begun elsewhere, no countdown line, the verdict gone`).toEqual({ moved: true, countdown: false, verdict: false })
    }
  })

  // ESC2-R2 (the reader of PR #508, F5): staging from the DRAWER's search while "New roll in N…" is up, a road that never
  // meets the close (`_closePage`). It has its own writers (a probe traced the calls): the reference teardown runs first
  // (`_leaveRollForReference`: `hideCenter`, `endZoom = false`, `setEvent("", "", "muted")`), then `clearTimers`' end-screen
  // lines, then the staging. So M2 and M2a-c are green here (named at the foot), and M2cx (the countdown line dropped from
  // both) is red: what this pins is the road's outcome, whichever of its writers does it.
  test("with the drawer's search open while the countdown is up, a place picked there stages it: the countdown line and the verdict gone, no new roll", async ({ page }) => {
    const j = journey(page)
    await landed(page, j)
    const t0 = await endRound(page)
    await at(j, page, t0, 5000)
    expect((await state(page)).countdown, "premise: the countdown line is up").toBe(true)
    await press(page, j, ".ng-search", "the search icon")
    await expect(page.locator(".ng-explorer-search input"), "premise: the drawer's search, focused").toBeFocused()
    await page.keyboard.type("side control")
    await expect(page.locator(".ng-learning-list"), "premise: its results").toContainText(/\d+ results?/)
    const s0 = await state(page)
    expect({ countdown: s0.countdown, paused: s0.paused }, "premise: the line still up, the clock held by the drawer").toEqual({ countdown: true, paused: true })
    const rolls0 = s0.rolls
    await press(page, j, 'div:has(> [data-search-row="Positions/Side-Control"]) [data-seat-press="top"]', "Side Control's Top in the search")
    await j.advance(3000); await page.evaluate(() => document.body.getBoundingClientRect().top)
    const s = await state(page), here = await page.evaluate(() => { const a = (window as W).__neural; return { t: a.nodes[a.currentPos]?.t || "", endZoom: !!a.endZoom } })
    expect(here.t, "the pick staged Side Control").toMatch(/Side Control/)
    expect(s.countdown, "no countdown line").toBe(false)
    expect(s.verdict, "the verdict is gone").toBe(false)
    expect(here.endZoom, "the round's end framing is over").toBe(false)
    await j.advance(8000)
    expect((await state(page)).rolls, "no new roll comes: the restart went with the round's end").toBe(rolls0)
  })

  test("a round ended with the clock held (the seam, on a board staged by a URL): the article stays, the verdict above it in the map's band", async ({ page }) => {
    const j = journey(page)
    // A URL arrival: the board staged with the clock held, the article under the hand. The round is ended there through its seam:
    // not reachable by a player's press (a fresh visitor's first press releases the clock, measured on all five page types),
    // but the ruling is about the state. The hand goes with the round's end and the article jumps up into the middle of the
    // screen (1440: 654 -> 432; 390x631: 768 -> 296), where a centred verdict would cross it: the dock (`_endBoard`, every
    // frame while held) is what keeps it clear
    await j.boot("/Positions/Mount/Top")
    await expect(page.locator(READY)).toBeVisible({ timeout: 15000 })
    await j.advance(6500); await j.readerLayoutSettled(); await j.advance(100)
    if (await j.dismissReward("dismiss the earned patch")) await j.advance(300)
    expect(await page.evaluate(() => (window as W).__neural.paused), "the staged board holds the clock").toBe(true)
    await page.evaluate(() => (window as W).__neural.endRound("win", "Armbar"))
    const artTop0 = await page.evaluate(() => Math.round((window as W).__neural._reader.articleEl.getBoundingClientRect().top))
    let ms = 0
    for (const [k, step] of [[0, 100], [1, 1400], [2, 3500], [3, 100]] as const) {
      // the reader re-lays out on its own frame: settled, as a player's screen is; then (k 3) a window resized while held, a
      // real input that moves the band again, so the verdict must follow it (`_frameArrivalHeading` every frame while held)
      if (k === 3) await page.setViewportSize({ width: page.viewportSize()!.width, height: page.viewportSize()!.height - 140 })
      await j.advance(step); await j.readerLayoutSettled(); await j.advance(50); ms += step + 50
      await page.evaluate(() => document.body.getBoundingClientRect().top)
      const s = await state(page), art = await articleOf(page), o = await verdictOverArticle(page)
      expect(s.verdict, `+${ms} ms: the verdict is up`).toBe(true)
      expect(art.vis, `+${ms} ms: nothing is on its way, so the article stays`).toBe("visible")
      expect(s.board, `+${ms} ms: the board is not put away`).toBe(null)
      expect((await noticeOnTop(page)).under, `+${ms} ms: the verdict's points are its own`).toEqual([])
      expect(o.lines, `+${ms} ms: the verdict has lines on screen`).toBeGreaterThan(0)
      expect(o.meets, `+${ms} ms${k === 3 ? " (resized)" : ""}: no line of the verdict meets the article`).toBe(0)
      // ...and it sits where the ruling put it: every line inside the map's free band above the reader, as the frame publishes
      // that band (`_viewRect()`, the camera's own), this frame and after the resize (M3i: docked once; M3j: not docked)
      const inBand = await page.evaluate(() => {
        const a = (window as W).__neural, band = a._viewRect(), out = { lines: 0, outside: [] as string[] }
        for (const el of [a.evcKickerRef.current, a.evcTextRef.current, a.evcSubRef.current] as HTMLElement[]) {
          const rg = document.createRange(); rg.selectNodeContents(el)
          for (const r of rg.getClientRects()) { if (r.width < 2 || r.height < 2) continue; out.lines++; if (r.top < band.top - 1 || r.bottom > band.bottom + 1) out.outside.push(`${Math.round(r.top)}-${Math.round(r.bottom)} outside ${Math.round(band.top)}-${Math.round(band.bottom)}`) }
        }
        return out
      })
      expect(inBand.lines, `+${ms} ms: the verdict's lines`).toBeGreaterThan(0)
      expect(inBand.outside, `+${ms} ms${k === 3 ? " (resized)" : ""}: every line of the verdict in the map's band above the reader`).toEqual([])
    }
    const artTop1 = await page.evaluate(() => Math.round((window as W).__neural._reader.articleEl.getBoundingClientRect().top))
    expect(artTop1, `the case occurred: the article moved up when the hand went (${artTop0} -> ${artTop1} px)`).toBeLessThan(artTop0)
  })

  test("an earned patch on screen through the hold covers no part of the notice, and the article comes back with the new roll", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await expect(page.locator(READY)).toBeVisible({ timeout: 15000 })
    await j.advance(600); await j.readerLayoutSettled(); await j.advance(100)
    // the harness pre-completes the White track, so this landing mints a patch (seat-star.spec.ts says so too): kept up here
    await expect(page.locator("[data-reward]"), "an earned patch is on screen").toBeVisible()
    const t0 = await endRound(page)
    for (const ms of [300, 1500, 3000]) {
      await at(j, page, t0, ms)
      expect((await noticeOnTop(page)).under, `+${ms} ms: the notice's points are its own`).toEqual([])
    }
    await expect.poll(async () => { await j.advance(500); const s = await state(page); return s.landed && s.rolls >= 2 }, { timeout: 30000, intervals: pumped(), message: "the new roll lands" }).toBe(true)
    await expect.poll(async () => { await j.advance(200); return (await articleOf(page)).vis }, { intervals: pumped(), message: "the article is back with the new roll" }).toBe("visible")
  })
})

// STAR1-R1 (I5, ruled): "is there any frame where the heading's text and readable article text are both visible and
// intersect? There must be none." An ordinary opening's heading keeps its old place UNDER the board (z 7 is the round's end's
// alone), so where it crosses the article the article covers it. Stepped frame by frame (the harness clock, 50 ms) through a
// seated opening (`rigStart` + `startRoll`, as the reader seated it) and through the restart's opening after a round's end.
// THE RESIDUE, AS ON DEV (v1.280.4, no change): the reader's measure on v1.280.3 (every 100 ms, 390x631, 390x844, 1440x900,
// "both visible" = the heading on top or nothing painting above it) found the heading showing through for a few frames of an
// ordinary opening: 3 at 390x631 through the reader's "Loading the complete article…" placeholder (it paints nothing behind
// its text) and 1 at 1440 under the film card while it fades in; dev showed 3 of the same class. An opening keeps dev's
// stacking, so these transitional frames are dev's; this test reads the article's text only, so it does not count them.
for (const vp of [{ width: 390, height: 631 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) test.describe(`${vp.width}x${vp.height}, an opening`, () => {
  test.use({ viewport: vp, hasTouch: vp.width < 600 })
  test("the heading is never drawn over the article's text, in a seated opening or the restart's", async ({ page }) => {
    const j = journey(page)
    await landed(page, j)
    let inter = 0, frames = 0
    const sweep = async (what: string, ms: number) => {
      for (let t = 0; t <= ms; t += 50) {
        await page.evaluate(() => document.body.getBoundingClientRect().top)
        const h = await headingOverArticle(page)
        inter += h.inter; frames++
        expect(h.bad, `${what} +${t} ms: no heading line over the article's text`).toEqual([])
        await j.advance(50)
      }
    }
    await page.evaluate(() => { const a = (window as W).__neural; a.rigStart(a.nodes.findIndex((n: W) => n.ty === "positions" && n.t === "Side Control Top")); a.startRoll() })
    await sweep("a seated opening", 7000)
    const t0 = await endRound(page)
    await at(j, page, t0, 7400)
    await sweep("the restart's opening", 7000)
    expect(frames, "frames stepped").toBeGreaterThan(250)
    console.log(`[${vp.width}x${vp.height}] heading-and-article-text intersections over ${frames} frames: ${inter} (each with the article on top)`)
  })
})

// RED-PROOF (v1.280.3, each one replacement in app.src.jsx or xdc-template.html, rebuilt, the named tests run, the source
// restored and rebuilt after):
//  M2a  `clearTimers` keeps `endZoom` (the wide framing kept): red at all four "a node pressed while ... is framed close"
//       (the radius 2.9 px against 13.1 at the press, 1440, the verdict; 0.8 px at 390)
//  M2b  `clearTimers` keeps the verdict: red at both "a background tap while the verdict is up" ("the verdict is gone"); a
//       node press hides the verdict itself (`rollFromPosition`), so only the tap can kill it
//  M2c  `clearTimers` keeps the countdown line: red at both "a node pressed while the countdown is up" ("no countdown line")
//  M3a  `endRound` leaves the board in place: red at both "the round's notice is its own" ("the article is put away", +300 ms)
//  M3b  faint does not hide the reader: red at the same, at the same line
//  M3f  faint hides the reader but not its index: red at "1440x900 mouse › the round's notice is its own" ("no sampled point
//       of the index's box is the index's")
//  M3c  the centre without its z 7: red at both "reduced motion" (1440: the heading under the article's section titles; 390:
//       "You finished it" under the seat's star, z 3)
//  M3d  no release under reduced motion: red at both "reduced motion" ("back when the new roll starts")
//  NON-KILL, named: M3e, the announcer without its z 7. While the board is away nothing ambient reaches its top band, so no
//  test here sees it; the z is kept for the ladder's rule (the notice is never under anything ambient).
// On dev's own bundle (v1.280.0, 87d1e17ee): all ten tests red, each for the reason its claim names.
// STAR1-Q1 and STAR1-R1 (each one replacement, rebuilt, the named tests):
//  M3g  `setPaused` no longer gives the board back during a hold: red at "the drawer opened while the verdict is up…"
//  M3h  `endRound` puts the board away even with the clock held: red at "a round ended with the clock held…"
//  M3i  the verdict docked once, not every frame while held: red at 390x631's "a round ended with the clock held…" after the
//       window is resized ("every line of the verdict in the map's band": 44-146 px against a band of 72-136)
//  M3c2 the centre's z never lifted: red here (the verdict under the seat's star); M3k the centre lifted in openings too: red at
//       the "an opening" tests (a heading line over the article's text) and at reduced motion
//  NON-KILL, named: M3j, no dock at `_endBoard`: the per-frame dock in `updateCamera` docks the verdict on the next frame, so
//  removing the one-off call changes nothing a frame can show (a redundant line, kept so the verdict is placed before a frame).
// ESC2 (v1.359.0, the ruling: during a roll a press on any node leaves it, as on the bare map). Claim 2's presses now close
// (`_closePage`, then `_bareMap`, which hides the centre and the announcer and ends the zoom itself), so M2a-c no longer kill
// there: M2 (all three at once) ran green through this whole file. Re-proved, each rebuilt and run as above:
//  M2   red at "with the drawer open while the verdict is up…" (1440), the staging path that still runs through `clearTimers`:
//       the framing, 2.9 px against 5.3 at the press
//  K9M2 `_bareMap`'s centre line dropped with M2: red at all six claim-2 tests ("the verdict is gone")
//  NON-KILL, named: M2b and M2c alone. On the close path `_bareMap` repeats them (esc-leaves-roll.spec.ts: K9 and K3 kill
//  those); on the drawer's staging path the verdict and the line were gone under M2 too (the staged roll hides the verdict
//  itself, `rollFromPosition`).
// ESC2-R2 (F5), the drawer's search with the countdown up ("with the drawer's search open while the countdown is up…"):
//  M2, M2a, M2b, M2c: green at both sizes. NON-KILL, named, each: that road runs the reference teardown before the staging
//  (`_leaveRollForReference`: `hideCenter`, `endZoom = false`, `setEvent("", "", "muted")`), so `clearTimers`' end-screen
//  lines are a second writer there
//  M2cx `clearTimers`' countdown line AND the teardown's `setEvent` dropped: red at both ("no countdown line")
// ESC2-R3 (the reader's R2-2), the drawer open with "New roll in N…" up and a place pressed beside it ("with the drawer open
// while the countdown is up…", 1440): on this road no reference teardown runs, so `clearTimers`' end-screen lines are the
// writers the test meets first:
//  M2   red ("no countdown line")
//  M2a  red ("the round's end framing is over": endZoom stays)
//  M2c  red ("no countdown line"): the kill the verdict-time test above could not make
//  M2b  green, NON-KILL, named: `rollFromPosition` hides the centre itself (`hideCenter()` before it holds the clock), a
//       second writer of the verdict on every staging road
// PR #513's M2 (7 Dec 2026): during a live roll the first press beside the open drawer only closes it, so the two ESC2-R3 roads
// above (a round's end is the roll's) now claim the close alone. Their kills moved, each mutant rebuilt into the served bundle
// alone and run against a clean control:
//  M2   red at "a board held before its first move, its round ended…" (the framing) and at "with the countdown up, a
//       technique's ▶ in the drawer's Explore…" ("no countdown line")
//  M2a  red at "a board held before its first move…" (endZoom kept: the place drawn small)
//  M2c  red at "with the countdown up, a technique's ▶…" (+100 ms: the line up, "New roll in 2s…")
//  M2b  green, NON-KILL, named, as above (`rollFromPosition` hides the centre itself)
