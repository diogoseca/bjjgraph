import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { boxes, place, tapAt } from "../beside-x"   // the place drawn beside the ✕ and the touch there (moved at XTAP2, v1.403.3)

/** A NODE DRAWN WITHIN A FINGER OF THE QUESTION CARD'S ✕ TAKES ITS OWN TAP (XTAP, v1.403.1; the OPEN work's finding T, CI met it
 * three times in map-press-closes-page; Cobbler's ruling (a), 16 Dec 2026: "the point decides"). A touch is an area: Chromium
 * gives a tap near a control to the control (its touch adjustment), and the map's canvas, with no listener of its own, never
 * competes, so a tap on a node drawn 1 to 5 px beside the ✕ closed the card instead of opening the node. The touch's pointer
 * events carry the finger's own point (only its click carries the moved one), so the app asks, at that point, the map's own tap
 * pick (`_pickAt`) and whether a press there selects (`_pressSelects`): a node there takes the tap (`_mapTouch`, attachInput's
 * pointerdown); bare map, or a node a press would not select (over a roll), leaves the ✕ the browser's help.
 * WHAT IS PLACED: the camera, moved (no frame runs in test mode, so nothing moves it back before the tap) so that a place is
 * DRAWN at a point the canvas owns 1 or 5 px right of the ✕'s box (the browser gives every finger there to the ✕: measured on
 * 390x631, radius 1 to 20), no other orb drawn within 8 px (the pick takes the nearest), zoomed in until it is drawn 34 px or
 * more off its stored point; drawn by what the frame published (`_LY`), never by asking the pick under test, and the most lifted
 * place first (its stored point lies off where it is drawn). WHAT IS READ: the element the browser gave the touch (its
 * pointerdown's target, read at the document and passed on), the premise that the browser moved it; then what the app did: the
 * place staged (`roll_staged`, where you now stand), the ✕'s beat (`land_layer` card off by "x") or not, the address. Two
 * fingers: Playwright's tap, and a CDP touch of radius 12.
 * MUTANTS (built into the bundle, each alone, against this file; scratch/practice-ux/xtap/build/mutate-xt.py):
 *   X1 the seam off (`_mapTouch` never true)                                  → "a node 1 or 5 px beside…"
 *   X2 the map always wins a moved touch (no pick, no `_pressSelects`)        → "a near miss of the ✕ on bare map…"
 *   X3 the pick on the stored `n.y`, not where the orb is drawn (`_LY`)      → "a node 1 or 5 px beside…" (zoomed in, the place drawn
 *                                                                              34 px or more off its stored point: the pick misses it)
 *   X4 `_pressSelects` dropped from `_mapTouch`                               → "over a running roll…"
 *   X5 the finger's own point not asked (`elementFromPoint`)                  → "a tap on the ✕ itself…"
 *   X6 the no-map guard dropped (`!this.cam || !this.nodes`)               → not this file: esc-leaves-roll's "before the map
 *                                                                              exists…" at 390x631 (CI's red at cc68f5395)
 *   X7 the lift re-picks a map touch with the camera of that moment (`mtap`'s → "…while the camera eases…" (another place staged)
 *      hover dropped in `end`; the bare map's step still barred)               and "…flies onto bare map…" (nothing staged)
 *   X78 X7 with the bare map's step allowed (the code before XTAP-R1's M1)   → both; the bare one with the page closed, M1 itself
 *   X9 the wrap's touchstart stop dropped (its touch events left to the ✕)   → "a drag begun beside the ✕…" (the card paged)
 *   X4 (again since XTAP-R1) → "a drag begun beside the ✕…", over a running roll: the map panned, the card heard nothing. Its
 *      TAP is no longer told apart: the lift then selects nothing, `mtap < 0` bars the bare map's step, and the browser's click
 *      still reaches the ✕, so the tap ends as the ✕'s (X4 alone passed "over a running roll…")
 *   X48 X4 with the bare map's step allowed                                   → "over a running roll…" (the roll left)
 *   (XTAP2, v1.403.3, the reader's N1: the halves of `_mapTouch`'s guard for a press the map consumes at its pointerdown, so the
 *   ✕'s click came too; scratch/practice-ux/xtap2/mutate-xt2.py) X12 the drawer's half → "with a phone's drawer open…" (the
 *   drawer shut as well); X10 the look's half → last-rolls-places' "…beside the question card's ✕ during the look…"; X11 the
 *   cloze's half → map-cloze-look's "…during a cloze's look…"; X1012 the whole guard → all three
 * NOT KILLED: X8, the bare map's step allowed for a map touch alone (`mtap < 0` dropped from both `_tapBackground` calls in
 * `end`): with the lift pressing the place taken, the step is reached only if a press there stops selecting between the press
 * and the lift (`_pressSelects`: the board starts a roll, a drawer that keeps opens), and no journey here changes it mid-touch.
 * X4 and X8 each back the other for a tap: X48 is red.
 * XTAP-R1 (the reader of PR #542; Cobbler's ruling, 16 Dec 2026): M1, the two ends of a press decided apart, the lift re-picking
 * with the camera of its moment (test mode runs no frame between a tap's down and up, so the first four tests cannot see it:
 * "…while the camera eases…" and "…flies onto bare map…" run frames between them); M2, the touch's own events (touchstart,
 * touchmove, touchend) stay on the control the browser moved it to, which the capture does not retarget ("a drag begun…").
 * NOT COVERED, by the census (390x631, a held page, every control in the wrap): the seam covers the controls whose pointerdown
 * reaches the wrap (the question card, its ✕ and its answer; the hand's ✕; the seat star; the dock; the reader's game part), and
 * no journey presses any but the card's ✕. It does not reach: the reader ARTICLE's own controls (the reader's root stops every
 * pointerdown from the article, reader.src.js, so the wrap never sees it: measured, a place drawn 3 px under the card, the "Also
 * known as" section's ✕ 3.5 px below took the touch and nothing happened); the hand's cards (`optionsRef` stops its own); the
 * logo and the search (each stops its own). A mouse and a pen are never moved by the browser, so `_mapTouch` never asks them.
 */

type W = any
type J = ReturnType<typeof journey>
test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })

/** the URL's page on Mount, its board held (a press on a node there selects it: `_pressSelects`), the question card up with its ✕ */
async function heldPage(page: Page, j: J) {
  await j.boot("/Positions/Mount")
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.advance(2500); await j.readerLayoutSettled(); await j.advance(1500); await j.readerLayoutSettled()
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a.paused, !!a._played, !!a._roam, !!document.querySelector("[data-land-close]")] }), "premise: the page's board held, the question card's ✕ up").toEqual([true, false, false, true])
}
/** a roll in play at Mount Top, its question card up (a press on the map there leaves the roll: ESC2) */
async function rolling(page: Page, j: J) {
  await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!a.paused, !!a._played, !a._roam, !!document.querySelector("[data-land-close]")] }), "premise: a roll in play, the question card's ✕ up").toEqual([true, true, true, true])
}

test("a place 6 px beside Search takes its own tap, and the search does not open as well", async ({ page }) => {
  // (the press was the place's and the click still Search's, so both happened: edge-line.src.js, `took`)
  const j = journey(page)
  await heldPage(page, j)
  const p = await page.evaluate(() => { const b = document.querySelector(".ng-search")!.getBoundingClientRect(); return { x: b.right + 6, y: (b.top + b.bottom) / 2 } })
  const at = await place(page, p, "canvas")
  expect(at, "premise: a place is drawn there, on the map").not.toBeNull()
  const r = await tapAt(page, j, p, 14)
  expect([r.down.canvas, r.down.x], "premise: the browser gave the finger to a control").toEqual([false, false])
  expect(await page.evaluate(() => { const a = (window as W).__neural; return { at: a.nodes[a.currentPos].id, search: !!a.deckShown } }), "the place is opened, and only it").toEqual({ at: at!.id, search: false })
})

// (for half a second after "Answer for Points" the map takes no press, `_mapWaits`. The place took Search's click there all the same, and the tap did nothing)
test("a place 6 px beside Search leaves the tap to Search while the map takes no press", async ({ page }) => {
  const j = journey(page)
  await heldPage(page, j)
  await page.evaluate(() => { const t = performance.now(); performance.now = () => t })   // the page's clock stands: the half second cannot run out here
  const go = await page.locator("[data-land-ask-go]").evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })
  await page.touchscreen.tap(go.x, go.y); await j.readerLayoutSettled()
  const p = await page.evaluate(() => { const b = document.querySelector(".ng-search")!.getBoundingClientRect(); return { x: b.right + 6, y: (b.top + b.bottom) / 2 } })
  const at = await place(page, p, "canvas")
  expect(at, "premise: a place is drawn there, on the map").not.toBeNull()
  expect(await page.evaluate((i) => { const a = (window as W).__neural; return [a._pressSelects(i), a._landTapGuard("land")] }, at!.idx), "premise: a press would open the place, and the map takes none just now").toEqual([true, true])
  const was = await page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].id })
  const r = await tapAt(page, j, p, 14)
  expect([r.down.canvas, r.down.x], "premise: the browser gave the finger to a control").toEqual([false, false])
  expect(await page.evaluate(() => { const a = (window as W).__neural; return { at: a.nodes[a.currentPos].id, search: !!a.deckShown } }), "the search opens, and the place does not").toEqual({ at: was, search: true })
})

test("a node 1 or 5 px beside the question card's ✕ takes its own tap: the node is staged, the ✕ does not fire", async ({ page }) => {
  const j = journey(page)
  // the place drawn 34 px or more off its stored point (zoomed in), so a pick on the stored point cannot name it (X3)
  const spots = [{ at: "1 px right of the ✕", dx: 1, r: 0 }, { at: "5 px right of the ✕", dx: 5, r: 0 }, { at: "5 px right of the ✕, a finger of radius 12", dx: 5, r: 12 }]
  for (const s of spots) {
    await heldPage(page, j)
    const B = await boxes(page)
    const p = { x: B.x.r + s.dx, y: B.x.t + (B.x.b - B.x.t) / 2 }
    const n = await place(page, p, "canvas", false, 34)
    expect(n, `premise (${s.at}): a place drawn at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}), the canvas owning that point, no other orb within 8 px, drawn 34 px or more off its stored point`).not.toBeNull()
    const path0 = await page.evaluate(() => location.pathname)
    const t = await tapAt(page, j, p, s.r)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ at: s.at, p, node: n!.id, lift: n!.lift, zoom: n!.zoom, down: t.down, beats: t.beats, path: [path0, t.path] }) })
    expect(t.down && t.down.x && t.down.type === "touch", `premise (${s.at}): the browser gave the touch to the ✕ itself (${JSON.stringify(t.down)}), not to the map under the finger`).toBe(true)
    expect([t.xBeat, t.staged, t.at], `${s.at}: the ✕ did not fire (no land_layer card off by "x"), and the tap staged ${n!.id}, the place under the finger`).toEqual([false, true, n!.idx])
  }
})

test("a tap on the ✕ itself, a place drawn under it, is the ✕'s: the card goes, nothing is staged", async ({ page }) => {
  const j = journey(page)
  await heldPage(page, j)
  const B = await boxes(page), p = { x: (B.x.l + B.x.r) / 2, y: (B.x.t + B.x.b) / 2 }
  const n = await place(page, p, "x")
  expect(n, "premise: a place drawn under the ✕'s centre, no other orb within 8 px").not.toBeNull()
  const t = await tapAt(page, j, p)
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, node: n!.id, down: t.down, beats: t.beats }) })
  expect(t.down && t.down.x, "premise: the touch is the ✕'s by its own point").toBe(true)
  expect([t.xBeat, t.staged], "the ✕ fired (the card off) and nothing was staged").toEqual([true, false])
})

test("a near miss of the ✕ on bare map keeps the browser's help: the card goes, and the page and its board stay", async ({ page }) => {
  const j = journey(page)
  await heldPage(page, j)
  const B = await boxes(page), p = { x: B.x.r + 1, y: B.x.t + (B.x.b - B.x.t) / 2 }
  expect(await place(page, p, "canvas", true), "premise: a point of bare map 1 px right of the ✕, no node in the pick's reach").not.toBeNull()
  const path0 = await page.evaluate(() => location.pathname)
  const t = await tapAt(page, j, p)
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, down: t.down, beats: t.beats, path: [path0, t.path] }) })
  expect(t.down && t.down.x, "premise: the browser gave the touch to the ✕").toBe(true)
  expect([t.xBeat, t.staged, t.path, await page.evaluate(() => { const a = (window as W).__neural; return [!!a.paused, !!a._roam] })], "the ✕ fired (the card off), nothing staged, the page and its held board stay").toEqual([true, false, path0, [true, false]])
})

test("over a running roll a node beside the ✕ leaves the ✕ the browser's help (a press on the map there would leave the roll): the card goes, the roll stays", async ({ page }) => {
  const j = journey(page)
  await rolling(page, j)
  const B = await boxes(page), p = { x: B.x.r + 1, y: B.x.t + (B.x.b - B.x.t) / 2 }
  const n = await place(page, p, "canvas")
  expect(n, "premise: a place drawn 1 px right of the ✕").not.toBeNull()
  expect(await page.evaluate((i) => (window as W).__neural._pressSelects(i), n!.idx), "premise: a press on it would not select it (it leaves the roll)").toBe(false)
  const t = await tapAt(page, j, p)
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, node: n!.id, down: t.down, beats: t.beats }) })
  expect(t.down && t.down.x, "premise: the browser gave the touch to the ✕").toBe(true)
  expect([t.xBeat, t.staged, await page.evaluate(() => { const a = (window as W).__neural; return [!a.paused, !a._roam, !!a._played] })], "the ✕ fired (the card off), nothing staged, and the roll goes on").toEqual([true, false, [true, true, true]])
})

/** at the lift: how far from the finger the place pressed is DRAWN (by what the frame published, `_LY`), and what the map's tap
 *  pick names there now (the pick the lift used to ask, with the camera of this moment) */
const atLift = (page: Page, p: { x: number; y: number }, idx: number) => page.evaluate(([p, idx]) => {
  const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, n = a.nodes[idx]
  const d = Math.hypot(c.left + a.W / 2 + (n.x - a.cam.cx) * sc - p.x, c.top + a.H / 2 + (a._LY(n) - a.cam.cy) * sc - p.y)
  return { d: +d.toFixed(1), pick: a._pickAt(p.x, p.y)[0] as number, cam: [+a.cam.cx.toFixed(1), +a.cam.cy.toFixed(1), +a.cam.vw.toFixed(1)] }
}, [p, idx] as const)

test("a touch the map took beside the ✕ presses the place it was taken for while the camera eases between the press and the lift: that place is staged, never the one that drifted under the finger", async ({ page }) => {
  const j = journey(page)
  await heldPage(page, j)
  const B = await boxes(page), p = { x: B.x.r + 5, y: B.x.t + (B.x.b - B.x.t) / 2 }
  // the camera moved to draw the place at `p` (`place`) eases back toward the page's own framing as soon as frames run
  const n = await place(page, p, "canvas")
  expect(n, "premise: a place drawn 5 px right of the ✕").not.toBeNull()
  let lift: Awaited<ReturnType<typeof atLift>> | null = null
  const t = await tapAt(page, j, p, 0, async () => { await j.advance(400); lift = await atLift(page, p, n!.idx) })
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, node: n!.id, lift, down: t.down, beats: t.beats, path: t.path }) })
  expect(t.down && t.down.x, "premise: the browser gave the touch to the ✕").toBe(true)
  expect(lift!.d >= 28 && lift!.pick >= 0 && lift!.pick !== n!.idx, `premise: frames ran between the press and the lift, ${n!.id} is drawn 28 px or more from the finger, and the pick there names another place (${JSON.stringify(lift)})`).toBe(true)
  expect([t.xBeat, t.staged, t.at], `the ✕ did not fire and the tap staged ${n!.id}, the place it was taken for`).toEqual([false, true, n!.idx])
})

test("a touch the map took beside the ✕ whose camera flies onto bare map before the lift: the place pressed is staged, and the page is not closed", async ({ page }) => {
  const j = journey(page)
  await heldPage(page, j)
  const B = await boxes(page), p = { x: B.x.r + 5, y: B.x.t + (B.x.b - B.x.t) / 2 }
  const n = await place(page, p, "canvas")
  expect(n, "premise: a place drawn 5 px right of the ✕").not.toBeNull()
  // the camera's target, at the same zoom, puts under the finger a point of map with no orb drawn within 3x the pick's reach
  const dest = await page.evaluate((p) => {
    const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw
    const xs = a.nodes.map((n: W) => n.x), ys = a.nodes.map((n: W) => n.y)
    for (let wy = Math.min(...ys); wy < Math.max(...ys); wy += 40 / sc) for (let wx = Math.min(...xs); wx < Math.max(...xs); wx += 40 / sc) {
      if (a.nodes.some((m: W) => a.rsAllowsIdx(m.idx) && Math.hypot(m.x - wx, a._LY(m) - wy) * sc < 3 * 28)) continue
      Object.assign(a.camTarget, { cx: wx - (p.x - c.left - a.W / 2) / sc, cy: wy - (p.y - c.top - a.H / 2) / sc, vw: a.cam.vw })
      return { wx: +wx.toFixed(1), wy: +wy.toFixed(1) }
    }
    return null
  }, p)
  expect(dest, "premise: a point of bare map to fly to").not.toBeNull()
  const path0 = await page.evaluate(() => location.pathname)
  let lift: Awaited<ReturnType<typeof atLift>> | null = null
  const t = await tapAt(page, j, p, 0, async () => { for (let i = 0; i < 40; i++) { await j.advance(100); lift = await atLift(page, p, n!.idx); if (lift.pick < 0 && lift.d > 3 * 28) break } })
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, node: n!.id, dest, lift, down: t.down, beats: t.beats, path: [path0, t.path] }) })
  expect(t.down && t.down.x, "premise: the browser gave the touch to the ✕").toBe(true)
  expect(lift!.pick, `premise: the camera flew while the finger was down, and the pick at the lift finds no place there (${JSON.stringify(lift)})`).toBe(-1)
  expect([t.xBeat, t.staged, t.at, t.path === "/"], `the ✕ did not fire, the tap staged ${n!.id}, the place it was taken for, and the page was not closed (${path0} -> ${t.path})`).toEqual([false, true, n!.idx, false])
})

test("a drag begun beside the ✕ over a place is the map's alone: the map pans, and the card's own touch gestures never start; the same drag begun on the ✕ itself, or over a running roll, is the card's", async ({ page }) => {
  const j = journey(page)
  const drag = async (p: { x: number; y: number }) => {
    const n0 = await page.evaluate(() => {
      const w = window as W, a = w.__neural
      w.__dr = { heard: 0, paged: 0, down: null, cam0: [a.cam.cx, a.cam.cy, a.W / a.cam.vw] }
      // what the card's own touch handlers would hear (bound on the card, as its swipe and `_readTouch` are), and its paging
      a._landEl.addEventListener("touchstart", () => { w.__dr.heard++ }, { passive: true })
      const pg = a._landPageTo.bind(a); a._landPageTo = (...r: W[]) => { w.__dr.paged++; return pg(...r) }
      document.addEventListener("pointerdown", (e) => { const t = e.target as Element; if (!w.__dr.down) w.__dr.down = { x: !!t.closest?.("[data-land-close]"), canvas: a._onMap(t) } }, { capture: true, once: true })
      return 0
    })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] })
    for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x - 10 * i, y: p.y, id: 1 }] })
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await cdp.detach()
    return page.evaluate((n0) => {
      const w = window as W, a = w.__neural, d = w.__dr
      return { down: d.down, heard: d.heard, paged: d.paged, panPx: +(Math.hypot(a.cam.cx - d.cam0[0], a.cam.cy - d.cam0[1]) * d.cam0[2]).toFixed(1), path: location.pathname, n0 }
    }, n0)
  }
  await heldPage(page, j)
  let B = await boxes(page)
  const p = { x: B.x.r + 5, y: B.x.t + (B.x.b - B.x.t) / 2 }
  const n = await place(page, p, "canvas")
  expect(n, "premise: a place drawn 5 px right of the ✕").not.toBeNull()
  const beside = await drag(p)
  // control: the same drag from the ✕'s own centre (the ✕'s by its own point), on a fresh held page
  await heldPage(page, j)
  B = await boxes(page)
  const onX = await drag({ x: (B.x.l + B.x.r) / 2, y: (B.x.t + B.x.b) / 2 })
  // over a running roll a place beside the ✕ is not the map's (a press there would leave the roll): the drag is the card's
  await rolling(page, j)
  B = await boxes(page)
  const pr = { x: B.x.r + 5, y: B.x.t + (B.x.b - B.x.t) / 2 }, nr = await place(page, pr, "canvas")
  expect(nr, "premise: over a roll, a place drawn 5 px right of the ✕").not.toBeNull()
  expect(await page.evaluate((i) => (window as W).__neural._pressSelects(i), nr!.idx), "premise: over the roll a press on it would not select it").toBe(false)
  const roll = await drag(pr)
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, node: n!.id, beside, onX, roll: { node: nr!.id, ...roll } }) })
  expect([beside.down?.x, onX.down?.x, roll.down?.x], "premise: the browser gave the three drags' pointerdown to the ✕").toEqual([true, true, true])
  expect({ heard: onX.heard > 0, paged: onX.paged > 0, panned: onX.panPx >= 40 }, "control: from the ✕'s own centre the drag is the card's (it hears it and pages), not the map's").toEqual({ heard: true, paged: true, panned: false })
  expect({ heard: roll.heard > 0, panned: roll.panPx >= 40 }, "over a running roll, beside the ✕ over a place: the drag is the card's (it hears it), the map does not pan").toEqual({ heard: true, panned: false })
  expect({ heard: beside.heard, paged: beside.paged, panned: beside.panPx >= 40 }, "beside the ✕ over a place: the map pans with the finger, and the card hears nothing and does not page").toEqual({ heard: 0, paged: 0, panned: true })
})

// XTAP2 (the reader's N1 on PR #542's re-check; Cobbler's ruling, 16 Dec 2026): a press the map consumes at its pointerdown
// never reaches the router, so nothing replaces the card, and the browser's click still reaches the ✕: one tap did both. The
// open drawer is the third such press (the reader's "not checked"): on a phone the press beside it only shuts it (SIDE-R2 P1),
// and the ✕ stays up under it with the map 5 px right of it (measured). The looks' own halves are in last-rolls-places.spec.ts
// ("…beside the question card's ✕ during the look…") and map-cloze-look.spec.ts ("…beside the question card's ✕ during a cloze's
// look…"). Mutant X12 (the drawer's half of `_mapTouch`'s guard dropped) → this test (the drawer shut as well)
test("with a phone's drawer open over a held page, a place beside the ✕ leaves the touch to the ✕ (a press on the map there only shuts the drawer): the card goes, the drawer stays", async ({ page }) => {
  const j = journey(page)
  await heldPage(page, j)
  const lg = await page.evaluate(() => {
    const el = document.querySelector(".ng-logo") as HTMLElement, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    return { x, y, ok: el.contains(document.elementFromPoint(x, y)) }
  })
  expect(lg.ok, "premise: the point pressed is the logo").toBe(true)
  await page.touchscreen.tap(lg.x, lg.y)
  await j.advance(800)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a.deckShown, a.sbOffset(), !!a.paused, !!a._played] }), "premise: the drawer open over the page's held board, a phone's (it covers the map: a press beside it shuts it)").toEqual([true, 0, true, false])
  const B = await boxes(page), p = { x: B.x.r + 5, y: B.x.t + (B.x.b - B.x.t) / 2 }
  const n = await place(page, p, "canvas")
  expect(n, "premise: a place drawn 5 px right of the ✕, the canvas owning that point").not.toBeNull()
  expect(await page.evaluate((i) => (window as W).__neural._pressSelects(i), n!.idx), "premise: a press there selects it (the board held), so only the drawer keeps the map from taking the touch").toBe(true)
  const t = await tapAt(page, j, p)
  test.info().annotations.push({ type: "measured", description: JSON.stringify({ p, node: n!.id, down: t.down, beats: t.beats }) })
  expect(t.down && t.down.x && t.down.type === "touch", `premise: the browser gave the touch to the ✕ (${JSON.stringify(t.down)})`).toBe(true)
  expect([t.xBeat, t.staged, await page.evaluate(() => !!(window as W).__neural.deckShown)], "the ✕ fired (the card off), nothing staged, and the drawer stays open: one tap, one thing").toEqual([true, false, true])
})
