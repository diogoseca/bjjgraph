import type { Page } from "@playwright/test"
import type { journey } from "./dsl"

// A PLACE DRAWN BESIDE THE QUESTION CARD'S ✕, AND A TOUCH THERE (XTAP, v1.403.1; moved here from touch-beside-control.spec.ts at
// XTAP2, v1.403.3, so the looks' own specs (last-rolls-places, map-cloze-look) press the same point the same way). Not under
// journeys/, so no config collects it as a spec.

type W = any
type J = ReturnType<typeof journey>

/** the ✕'s box and the card's, page px */
export const boxes = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, b = (el: Element) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
  return { x: b(document.querySelector("[data-land-close]")!), card: b(a._landEl) }
})

/** Moves the camera (no frame runs in test mode, so nothing moves it back before the tap) so that a place is DRAWN at `p`, by what
 *  the frame published (`_LY`, the lift it drew with), never by asking the app's pick, which is what the journey tests: a position
 *  role node (not where you stand nor its other half), the nearest orb to `p` by 8 px or more (the pick takes the nearest; a
 *  place's other half is drawn beside it), the most lifted
 *  first (a lifted orb's stored point lies off where it is drawn, so a pick on the stored point misses it: `lift`, px). `on`:
 *  what must own `p` (`elementFromPoint`): the canvas, or the ✕ itself. `bare`: instead, a point of map with no orb drawn within
 *  3x the pick's reach is brought under `p`. `only`: place one of these nodes (by index) and no other. Returns what is there, or null. */
export const place = (page: Page, p: { x: number; y: number }, on: "canvas" | "x", bare = false, minLift = 0, only: number[] | null = null) => page.evaluate(([p, on, bare, minLift, only]) => {
  const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), here = a.nodes[a.currentPos], keep = { cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw }
  const sc = () => a.W / a.cam.vw, own = () => { const el = document.elementFromPoint(p.x, p.y); return on === "x" ? !!el?.closest("[data-land-close]") : a._onMap(el) && !a._reader?.starAt?.({ clientX: p.x, clientY: p.y }) }
  const at = (wx: number, wy: number) => { a.cam.cx = wx - (p.x - c.left - a.W / 2) / sc(); a.cam.cy = wy - (p.y - c.top - a.H / 2) / sc(); a.draw() }
  const drawnNear = (wx: number, wy: number, r: number, but = -1) => a.nodes.some((m: W) => m.idx !== but && a.rsAllowsIdx(m.idx) && Math.hypot(m.x - wx, a._LY(m) - wy) * sc() < r)
  if (bare) {
    const xs = a.nodes.map((n: W) => n.x), ys = a.nodes.map((n: W) => n.y)
    for (let wy = Math.min(...ys); wy < Math.max(...ys); wy += 40 / sc()) for (let wx = Math.min(...xs); wx < Math.max(...xs); wx += 40 / sc()) {
      if (drawnNear(wx, wy, 3 * 28)) continue
      at(wx, wy)
      if (own()) return { idx: -1, id: null as string | null, lift: 0, zoom: 1 }
    }
  } else {
    // zoomed in as a pinch can (down to the wheel's floor, graphW x 0.006) until the lift is `minLift` px: the drawn lift grows with the zoom
    // `only`: these nodes, and no other (a look's shown place: where a press selects); else a position's role node, not where you stand
    const ok = only ? a.nodes.filter((n: W) => only.includes(n.idx) && a.rsAllowsIdx(n.idx))
      : a.nodes.filter((n: W) => n.ty === "positions" && n.role && a.rsAllowsIdx(n.idx) && !(here && (n.idx === here.idx || n.idx === here.pi || n.pi === here.idx)))
    const lift = (n: W) => Math.abs(a._LY(n) - n.y) * sc()
    for (const f of [1, 0.6, 0.4, 0.25, 0.15]) {
      a.cam.vw = Math.max(a.graphW * 0.006, keep.vw * f); a.cam.lvw = Math.log(a.cam.vw); a.draw()   // draw() publishes the lift at this zoom
      ok.sort((m: W, n: W) => lift(n) - lift(m))
      for (const n of ok.slice(0, 60)) {
        if (lift(n) < minLift) break
        at(n.x, a._LY(n))
        if (own() && !drawnNear(n.x, a._LY(n), 8, n.idx)) return { idx: n.idx as number, id: n.id as string, lift: +lift(n).toFixed(1), zoom: f }
      }
    }
  }
  a.cam.cx = keep.cx; a.cam.cy = keep.cy; a.cam.vw = keep.vw; a.cam.lvw = Math.log(keep.vw); a.draw()
  return null
}, [p, on, bare, minLift, only] as const)

/** a tap at `p`: Playwright's (`r` 0) or a CDP touch of radius `r`; what the browser gave its pointerdown, and the beats after.
 *  `hold`: run between the press and the lift (a CDP touch; frames run there only if it advances the clock) */
export async function tapAt(page: Page, j: J, p: { x: number; y: number }, r = 0, hold?: () => Promise<unknown>) {
  const n0 = await page.evaluate(() => {
    const w = window as W, a = w.__neural
    w.__xt = null
    document.addEventListener("pointerdown", (e) => {
      const t = e.target as Element
      if (w.__xt == null) w.__xt = { x: !!t.closest?.("[data-land-close]"), canvas: a._onMap(t), el: t.tagName + "." + String((t as W).className || "").slice(0, 24), type: e.pointerType, px: e.clientX, py: e.clientY }
    }, { capture: true, once: true })
    return (a.beats || []).length
  })
  if (!r && !hold) await page.touchscreen.tap(p.x, p.y)
  else {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, ...(r ? { radiusX: r, radiusY: r } : {}), force: 1, id: 1 }] })
    if (hold) await hold()
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await cdp.detach()
  }
  await j.advance(600)
  return page.evaluate((n0) => {
    const w = window as W, a = w.__neural, b = (a.beats || []).slice(n0)
    return { down: w.__xt, xBeat: b.some((e: W) => e.beat === "land_layer" && e.layer === "card" && e.on === false && e.src === "x"),
      staged: b.some((e: W) => e.beat === "roll_staged"), at: a.currentPos as number, beats: b.map((e: W) => e.beat + (e.src ? ":" + e.src : "")).slice(0, 12), path: location.pathname }
  }, n0)
}
