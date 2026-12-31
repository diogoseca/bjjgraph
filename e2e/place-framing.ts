import { expect, type Page } from "@playwright/test"

/**
 * WHERE A PLACE STANDS ON THE MAP (v1.439.0). Until then every framing put the place at one point: its orb and its name centred across, in the middle of
 * the band over the cards. Since then it stands where the names of its own moves fit beside it (neural/src/place-view.src.js), so no spec may ask for a
 * point any more. What each of them was protecting is asked here instead, of the picture as it was drawn: the place and its name are whole, inside the
 * free map (right of an open pane, over the cards), and its moves stand there with it by name.
 */
type W = any
export const placed = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, k = a.W / a.cam.vw, n = a.nodes[a.focusIdx], boxes: W[] = a._lastNameBoxes || []
  const all = [n, a.nodes[n.pi]].filter(Boolean).map((q: W) => ({ x: (q.x - a.cam.cx) * k + a.W / 2, y: (a._LY(q) - a.cam.cy) * k + a.H / 2, r: a._nodeHalfW(q, k, a._nodeK, a._lodK, true) }))
  const name = boxes.find((b) => b.w === "position"), own = new Set(a.optionIdxs || []), box = (b: W) => b && { l: b.l, r: b.r, t: b.t, b: b.b }
  return { id: n.id as string, zoom: a.cam.vw / a.graphW, moves: own.size, named: boxes.filter((b) => b.w === "move" && own.has(b.i)).length,
    room: { l: a._paneLayout(true).left, r: a.W, t: 0, b: a._readerBand().bottom }, name: box(name) as W,
    ball: { l: Math.min(...all.map((q) => q.x - q.r)), r: Math.max(...all.map((q) => q.x + q.r)), t: Math.min(...all.map((q) => q.y - q.r)), b: Math.max(...all.map((q) => q.y + q.r)) } }
})
const whole = (c: W, room: W) => c.l >= room.l && c.r <= room.r && c.t >= room.t && c.b <= room.b

export async function expectPlaced(page: Page, where: string, { moves = 3 } = {}) {
  const p = await placed(page), info = JSON.stringify(p)
  expect(whole(p.ball, p.room), `${where}: the place is whole in the free map ${info}`).toBe(true)
  expect(p.name, `${where}: the place is named ${info}`).toBeTruthy()
  expect(whole(p.name, p.room), `${where}: its name is whole in the free map ${info}`).toBe(true)
  // (0.42 of the map's width is as far out as it ever stands, and a little for a camera that is still arriving)
  expect(p.zoom, `${where}: a part of the map, not the overview`).toBeLessThan(0.45)
  expect(p.named, `${where}: with its moves by name ${info}`).toBeGreaterThanOrEqual(Math.min(moves, p.moves))
  return p
}

type Clock = { advance(ms: number): Promise<unknown> }

/**
 * THE MAP WHERE A SPEC NEEDS IT, for the specs whose subject is not where a place stands: how a hovered pair is named, where a press lands, what a
 * control covers. They took the one framing there was for granted (a tenth of the deepest zoom, the place in the middle of the band). `near` sets that
 * zoom about the place, or about node `i`, and holds the camera there.
 */
export async function near(page: Page, clock: Clock, i?: number) {
  await page.evaluate((i) => {
    const a = (window as W).__neural, n = a.nodes[i ?? a.focusIdx], to = () => { const m = a.pairMid(n), vw = a.graphW * a.ROLL_ZOOM, c = { cx: m.x, cy: m.y + ((a.H - a._readerBand().bottom) / 2) * vw / a.W, vw }; Object.assign(a.cam, c, { lvw: Math.log(vw) }); a.camTarget = { ...c } }
    a.holdCamera(600); to()
  }, i)
  await clock.advance(17)
  // (the pair's halves are lifted apart by the zoom of the frame before: once more, from the middle they have now)
  await page.evaluate((i) => { const a = (window as W).__neural, m = a.pairMid(a.nodes[i ?? a.focusIdx]); a.cam.cx = a.camTarget.cx = m.x; a.cam.cy = a.camTarget.cy = m.y + ((a.H - a._readerBand().bottom) / 2) * a.cam.vw / a.W }, i)
  await clock.advance(17); await clock.advance(17)
}

/** The map dragged by the mouse, as a player does it, until node `i` (the place, if none is named) stands at a point of the window. */
export async function bring(page: Page, clock: Clock, to: { x: number; y: number }, i?: number) {
  const at = () => page.evaluate((i) => { const a = (window as W).__neural, n = a.nodes[i ?? a.focusIdx], r = a.canvas.getBoundingClientRect(), k = a.W / a.cam.vw; return { x: r.left + a.W / 2 + (n.x - a.cam.cx) * k, y: r.top + a.H / 2 + (a._LY(n) - a.cam.cy) * k } }, i)
  for (let turn = 0; turn < 8; turn++) {
    const p = await at(), far = { x: to.x - p.x, y: to.y - p.y }; if (Math.hypot(far.x, far.y) < 3) return p
    const by = { x: Math.max(-240, Math.min(240, far.x)), y: Math.max(-160, Math.min(160, far.y)) }
    const from = await page.evaluate((by) => { const a = (window as W).__neural, inside = (x: number, y: number) => x > 6 && y > 6 && x < innerWidth - 6 && y < innerHeight - 6
      for (let y = 60; y < innerHeight - 20; y += 13) for (let x = 20; x < innerWidth - 20; x += 13) if (inside(x + by.x, y + by.y) && a._onMap(document.elementFromPoint(x, y)) && a._pickAt(x, y)[0] < 0) return { x, y }
      return null }, by)
    expect(from, "a bare point of the map to drag from").not.toBeNull()
    await page.mouse.move(from!.x, from!.y); await page.mouse.down()
    for (let k = 1; k <= 10; k++) await page.mouse.move(from!.x + by.x * k / 10, from!.y + by.y * k / 10)
    await clock.advance(17); await page.mouse.up(); await clock.advance(17)
  }
  const p = await at(); expect(Math.hypot(to.x - p.x, to.y - p.y), "the map was dragged to where the case needs it").toBeLessThan(6); return p
}

/** `boot()` without the framing and the dimming, as while their file has not come (place-view.spec.ts holds that state): for the specs that read the ink of a
 *  ball or of a light itself and hold two frames against each other, which a map easing toward its strengths never lets be the same. */
export const STILL = { payloads: { "app/place-view.js": { never: true } } }
