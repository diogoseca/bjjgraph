import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/** HOVERING A NODE LIGHTS IT AS THE SELECTED NODE IS LIT (HOVER2). The owner, 5 Dec 2026, on the hover shipped in v1.353.0:
 * "Hovering a node on the map does what selecting it does, without opening its article -> show me the before/after pls cos i
 * dont see anything, maybe what you did was a miss, i was referring to the highlight of the current node, like the bloom
 * around it and edges that light up". The orchestrator's rulings (he may overturn them): a hover never opens the article,
 * never selects, never starts or discards a roll, never changes the address, sends no event; it does not move the camera
 * outside the drawer; the light goes when the mouse leaves; during a roll it lights nothing (ESC2: a press there leaves the
 * roll); with an article open it lights and the page's own position stays; a phone has no hover and taps as before; the
 * drawer's look (PUX1) stays as it is.
 * WHAT IS READ: the real frame, drawn twice off screen as map-light.spec.ts draws it (`draw()` into a scratch canvas), once as
 * it is and once with no pointer on the map (`_hover` null), and the lit frame minus the control, summed over RGB: on a ring
 * just outside the hovered orb (the glow's), and along each of its edges' middle stretch on screen, clear of every name and of
 * the glow (the edges pass). What the frame published (`_lastHoverLit`: the node a resting mouse lights) names the node; the
 * pixels are the claim. The selected node's MARK is read from the frame's own `shapePath` calls: the radius it draws at a
 * node's centre over the orb's own (1.28 for the mark; 1 for an orb alone).
 * MUTANTS (built into the bundle, `npm run dev:neural:app`, each run against this file under the lock; each red on the named
 * test; the script and its log: scratch/practice-ux/hover2/, deleted with the scratch, the table kept in the archive):
 *   H1  no glow for the hovered node (the glow's loop over the focus alone)                  → "the bare map…"
 *   H2  no edges for the hovered node (the edges pass over the focus alone)                  → "the bare map…"
 *   H3  the drawer's look on the bare map too (`NG_HOVER.drawerOnly` false)                  → "a resting mouse never…"
 *   H4  the light stays on the node the camera carried away (no 28 px test in `_hoverLit`)   → "the bare map…" (the camera step)
 *   H5  the pointer on the empty map keeps the last hover (`_updateHover`)                   → "the bare map…" (the leave step)
 *   H6  the light outlives the drawer over a roll (`_hoverLit` without `_pressSelects`)      → "the drawer shut again…"
 *   H7  the hovered node wears the selected node's mark                                      → "an article open…"
 *   H8  a pointer that is not a mouse lights (`_hoverLit` without `m`)                       → "a phone…"
 *   H9  the drawer open, during a roll, lights nothing (`_pressSelects` without `deckShown`) → "the drawer open…"
 *   H10 the name goes 0.5 s after the pointer stops, the light staying                       → "the bare map…" (the name step)
 *   H11 a rest that came over a roll lights once the roll is left (`_hoverLit` without `s`)  → "Esc out of a roll…" (and
 *       esc-leaves-roll.spec.ts: every press and Esc that leaves with the mouse on a node, "+0.1 s: no light drawn")
 *   H12 a label's seat-star box wins over the orb under the mouse where a press selects      → "zoomed in…"
 *       (`_updateHover`; over a roll the box keeps its precedence, as map-names.spec.ts holds). H10 also fails "zoomed in…"
 *       at its premise (no star anchors): on the bare map the only seat star is the hovered pair's own, on the label kept
 *       while lit, and its box is the one that took the mouse from the neighbouring orb (the owner's zoomed frames)
 * NOT COVERED: a pen's hover (`pointerType` "pen": not a mouse, so it lights nothing, as touch); the light on a node the
 * drawer's look has just flown to (the flight carries the orb from under the pointer, and H4's test is what lets it go).
 */

type W = any
type J = ReturnType<typeof journey>

/** a roll in play at Mount Top, its hand dealt (esc-leaves-roll.spec.ts's `yours`) */
async function rolling(j: J) { await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100) }
/** the bare map: a roll, then Esc (ESC2: free roam, the camera pulled back to the whole map) */
async function bare(page: Page, j: J) {
  await rolling(j)
  await page.keyboard.press("Escape")
  await j.advance(2500)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a._roam, !!a.deckShown] }), "premise: the bare map, the drawer shut").toEqual([true, false])
  await camAtRest(page, j)
}

/** A node the mouse can rest on: on the visible map `m` px in from its edges, the canvas owning its point, the app's own picker
 *  answering it (that node, at that point: `_updateHover`), not the node in focus nor its other half, with at least two
 *  edges; the one with the most edges. `why`: how many nodes each step let through, for a premise that finds none. `whole`:
 *  the whole canvas, not `_viewRect` (on a phone the pulled-back map is drawn below the band `_viewRect` names). */
const target = async (page: Page, not: number[] = [], m = 80, whole = false) => {
  const r = await page.evaluate(([not, m, whole]) => {
    const a = (window as W).__neural, R = whole ? { left: 0, top: 0, width: a.W, height: a.H } : a._viewRect(), c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, ly = a._LY
    const f = a.focusIdx, mine = new Set([f, f >= 0 ? a.nodes[f].pi : -1, ...(not as number[])]), keep = a._hover
    const out: W[] = [], why = { drawn: 0, inView: 0, canvas: 0, picked: 0, edges: 0, R: [R.left, R.top, R.width, R.height].map(Math.round) }
    try {
      for (const n of a.nodes) {
        if (mine.has(n.idx) || mine.has(n.pi) || !a.rsAllowsIdx(n.idx)) continue
        why.drawn++
        const x = a.W / 2 + (n.x - a.cam.cx) * sc, y = a.H / 2 + (ly(n) - a.cam.cy) * sc
        if (x < R.left + m || x > R.left + R.width - m || y < R.top + m || y > R.top + R.height - m) continue
        why.inView++
        if (document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
        why.canvas++
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
        if (!a._hover || a._hover.idx !== n.idx) continue
        why.picked++
        const edges = [...new Set(a.adj[n.idx] || [])].filter((k: number) => a.rsAllowsIdx(k)).length
        if (edges >= 2) { why.edges++; out.push({ idx: n.idx, id: n.id, x: c.left + x, y: c.top + y, edges }) }
      }
    } finally { a._hover = keep }
    out.sort((p, q) => q.edges - p.edges)
    return { t: out[0] || null, why }
  }, [not, m, whole] as const)
  expect(r.t, "premise: a node the mouse can rest on " + JSON.stringify(r.why)).not.toBeNull()
  return r.t!
}

/** where node `i`'s orb is drawn now (page px), and how far from the point `p` */
const orbAt = (page: Page, i: number, p: { x: number; y: number }) => page.evaluate(([i, p]) => {
  const a = (window as W).__neural, n = a.nodes[i], sc = a.W / a.cam.vw, c = a.canvas.getBoundingClientRect()
  const x = c.left + a.W / 2 + (n.x - a.cam.cx) * sc, y = c.top + a.H / 2 + (a._LY(n) - a.cam.cy) * sc
  return { x, y, d: Math.hypot(x - p.x, y - p.y) }
}, [i, p] as const)

/** the camera at rest: two reads 300 ms of the clock apart, under 0.05 px and 0.01 % of zoom (a pull-back or a flight eases) */
async function camAtRest(page: Page, j: J) {
  const cam = () => page.evaluate(() => { const a = (window as W).__neural; return [a.cam.cx, a.cam.cy, a.cam.vw, a.W / a.cam.vw] })
  await expect.poll(async () => {
    const a = await cam(); await j.advance(300); const b = await cam()
    return Math.max(Math.abs(b[0] - a[0]) * b[3], Math.abs(b[1] - a[1]) * b[3], Math.abs(b[2] / a[2] - 1) * 1e4) < 0.05
  }, { timeout: 30_000, message: "premise: the camera at rest" }).toBe(true)
}

/** a point of empty map: the canvas owns it and the app's picker finds no node there */
const emptyPoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, R = a._viewRect(), c = a.canvas.getBoundingClientRect(), keep = a._hover
  try {
    for (let y = R.top + 120; y < R.top + R.height - 120; y += 19) for (let x = R.left + 120; x < R.left + R.width - 120; x += 23) {
      if (document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
      a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
      if (!a._hover) return { x: c.left + x, y: c.top + y }
    }
  } finally { a._hover = keep }
  return null
})

/** The hovered node's light as the frame draws it: lit frame minus the control (no pointer), summed over RGB, on the glow's ring
 *  (the median of 24 points 6 px outside the drawn orb) and along each edge's middle stretch (t 0.2 to 0.8, the brightest
 *  pixel of a 3x3 around each point, beyond 60 px of the orb); a point inside any name's box (12 px out) is not read. */
const lightOf = (page: Page, idx: number) => page.evaluate((idx) => {
  const a = (window as W).__neural, live = a.ctx, dpr = a.dpr || 1
  const shot = () => {
    const c = document.createElement("canvas"); c.width = live.canvas.width; c.height = live.canvas.height
    const ctx = c.getContext("2d", { willReadFrequently: true })!
    a.ctx = ctx; ctx.save()
    try { a.draw() } finally { a.ctx = live; ctx.restore() }
    return { ctx, hv: a._lastHoverLit, names: (a._lastNameBoxes || []).map((b: W) => ({ l: b.l, r: b.r, t: b.t, b: b.b })) }
  }
  const lit = shot(), keep = a._hover
  a._hover = null
  let ctl: W
  try { ctl = shot() } finally { a._hover = keep }
  a.draw()   // the real frame again on the live canvas, so what the page publishes is not the control's
  const W = a.W, H = a.H, sc = W / a.cam.vw, n = a.nodes[idx]
  const px = (c: W, x: number, y: number) => { const d = c.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1).data; return d[0] + d[1] + d[2] }
  const diff = (x: number, y: number) => px(lit.ctx, x, y) - px(ctl.ctx, x, y)
  const names = lit.names.concat(ctl.names), named = (x: number, y: number) => names.some((b: W) => x > b.l - 12 && x < b.r + 12 && y > b.t - 12 && y < b.b + 12)
  const S = (q: W, y: number) => ({ x: W / 2 + (q.x - a.cam.cx) * sc, y: H / 2 + (y - a.cam.cy) * sc })
  const o = S(n, a._LY(n)), rOrb = a._nodeHalfW(n, sc, a._nodeK, a._lodK, true)
  const ring: number[] = []
  for (let k = 0; k < 24; k++) {
    const t = (k / 24) * 2 * Math.PI, x = o.x + Math.cos(t) * (rOrb + 6), y = o.y + Math.sin(t) * (rOrb + 6)
    if (!named(x, y) && x > 2 && y > 2 && x < W - 2 && y < H - 2) ring.push(diff(x, y))
  }
  ring.sort((p, q) => p - q)
  // the edges pass draws from each node's STORED y (draw(): "active edges"), so its lines are read where it draws them
  const s0 = S(n, n.y), edges: W[] = []
  for (const k of new Set<number>(a.adj[idx] || [])) {
    if (!a.rsAllowsIdx(k)) continue
    const e = S(a.nodes[k], a.nodes[k].y)
    let best = -1e9, seen = 0
    for (let t = 0.2; t <= 0.8001; t += 0.04) {
      const x = s0.x + (e.x - s0.x) * t, y = s0.y + (e.y - s0.y) * t
      if (x < 4 || y < 4 || x > W - 4 || y > H - 4 || named(x, y) || Math.hypot(x - o.x, y - o.y) < 60) continue
      seen++
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) best = Math.max(best, diff(x + dx, y + dy))
    }
    if (seen) edges.push({ k, best })
  }
  return {
    hv: lit.hv as number, ring: ring.length ? ring[ring.length >> 1] : null, ringN: ring.length,
    edges: edges.length, litEdges: edges.filter((e: W) => e.best >= 8).length, edgeBest: edges.map((e: W) => e.best),
  }
}, idx)

/** What a hover must never touch: the address, the selection, the roll, the board, the article, the drawer, the camera. */
const state = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, r = a._reader
  return {
    path: location.pathname, focus: a.focusIdx, cur: a.currentPos, staged: a._staged ?? null, roam: !!a._roam, played: !!a._played,
    paused: !!a.paused, land: a._landIdx ?? null, deck: !!a.deckShown, shown: a._shown ? a._shown.by ?? 0 : null,
    article: r && r.articleEl && r.articleEl.isConnected ? getComputedStyle(r.articleEl).visibility + " " + (r.path || "") : "none",
    cam: [a.cam.cx, a.cam.cy, a.cam.vw],
  }
})

/** The radius the frame draws at each node's centre over its orb's own (`shapePath`, one frame): ~1.28 where the selected
 *  node's mark is drawn, ~1 where an orb is drawn alone. */
const markOf = (page: Page, idxs: number[]) => page.evaluate((idxs) => {
  const a = (window as W).__neural, sp = a.shapePath, calls: W[] = []
  a.shapePath = function (ctx: W, ty: W, x: number, y: number, r: number) { calls.push({ x, y, r }); return sp.apply(this, arguments as W) }
  try { a.draw() } finally { a.shapePath = sp }
  return idxs.map((i) => {
    const n = a.nodes[i], y = a._LY(n), rs = calls.filter((c) => Math.abs(c.x - n.x) < 1e-6 && Math.abs(c.y - y) < 1e-6).map((c) => c.r)
    return rs.length ? +(Math.max(...rs) / Math.min(...rs)).toFixed(3) : null
  })
}, idxs)

async function restOn(page: Page, j: J, t: { x: number; y: number }) {
  await page.mouse.move(t.x - 20, t.y - 20); await page.mouse.move(t.x, t.y)
  await j.advance(100)
}

test.describe("1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the bare map: a resting mouse lights the node, its bloom and its edges, named; the light goes when the mouse leaves", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    const t = await target(page)
    const off = await lightOf(page, t!.idx)
    expect([off.hv, off.ring], "premise: before the mouse comes, nothing is lit").toEqual([-1, 0])
    await restOn(page, j, t!)
    const on = await lightOf(page, t!.idx)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t!.id, ...on }) })
    expect(on.hv, `the frame lights ${t!.id}`).toBe(t!.idx)
    expect(on.ringN, "premise: the glow's ring is read").toBeGreaterThanOrEqual(12)
    expect(on.ring!, `its bloom: the ring outside the orb is brighter than with no pointer (${on.ring})`).toBeGreaterThanOrEqual(20)
    expect(on.edges, "premise: at least two of its edges are read on screen").toBeGreaterThanOrEqual(2)
    expect(on.litEdges / on.edges, `its edges light up (${on.edgeBest.join(", ")})`).toBeGreaterThanOrEqual(0.8)
    // at rest, a second on: lit and named still
    await j.advance(1000)
    const rest = await lightOf(page, t!.idx)
    expect([rest.hv, rest.ring! >= 20], "still lit after a second at rest").toEqual([t!.idx, true])
    expect(await page.evaluate(() => (window as W).__neural._lastHoverLabel?.idx ?? null), "and named, for as long as it is lit").toBe(t!.idx)
    // the mouse to the empty map: the light goes
    const p = await emptyPoint(page)
    expect(p, "premise: a point of empty map").not.toBeNull()
    await page.mouse.move(p!.x, p!.y); await j.advance(100)
    const gone = await lightOf(page, t!.idx)
    expect([gone.hv, gone.ring, gone.litEdges], "the mouse on the empty map: nothing lit").toEqual([-1, 0, 0])
    // back on it, then the mouse onto a control (the drawer's button): the light goes
    await restOn(page, j, t!)
    expect((await lightOf(page, t!.idx)).hv, "premise: lit again").toBe(t!.idx)
    const logo = await page.evaluate(() => { const r = document.querySelector(".ng-logo")!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
    await page.mouse.move(logo.x, logo.y); await j.advance(100)
    expect((await lightOf(page, t!.idx)).hv, "the mouse off the map, on a control: nothing lit").toBe(-1)
    // back on it, then the camera carries the orb away from under a still mouse: the light goes
    await restOn(page, j, t!)
    expect((await lightOf(page, t!.idx)).hv, "premise: lit again").toBe(t!.idx)
    await page.evaluate(() => { const a = (window as W).__neural, d = 150 / (a.W / a.cam.vw); a.cam.cx += d; a.camTarget = { ...a.camTarget, cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw } })
    const carried = await lightOf(page, t!.idx)
    expect(carried.hv, "the orb carried 150 px from under the still mouse: nothing lit").toBe(-1)
  })

  test("a resting mouse never selects, stages, opens the article, starts a roll, writes the address, moves the camera or sends an event", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    // the drawer's look is in (gameplan.js, what the drawer's first open loads), so a hover rule widened past the drawer would act
    await page.evaluate(() => (window as W).__neural._ensureGameplanRuntime())
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => !!(window as W).__neural._gameplanRuntime) }, { timeout: 30_000, message: "premise: gameplan.js is in" }).toBe(true)
    const t = await target(page)
    const s0 = await state(page)
    await page.evaluate(() => {
      const a = (window as W).__neural, w = window as W, tr = a.track, fx = a.fx, ex = a._trackExplore
      w.__sent = []
      a.track = function (e: string) { w.__sent.push("track " + e); return tr.apply(this, arguments as W) }
      a.fx = function (b: string) { w.__sent.push("fx " + b); return fx.apply(this, arguments as W) }
      a._trackExplore = function (i: number, s: string) { w.__sent.push("explore " + s); return ex.apply(this, arguments as W) }
    })
    await restOn(page, j, t!)
    expect((await lightOf(page, t!.idx)).hv, "premise: the node is lit").toBe(t!.idx)
    await j.advance(1500)
    const s1 = await state(page)
    const { cam: c0, ...r0 } = s0, { cam: c1, ...r1 } = s1
    expect(r1, "the address, the selection, the roll, the board, the article and the drawer are as they were").toEqual(r0)
    const sc = await page.evaluate(() => { const a = (window as W).__neural; return a.W / a.cam.vw })
    expect(Math.max(Math.abs(c1[0] - c0[0]) * sc, Math.abs(c1[1] - c0[1]) * sc, Math.abs(c1[2] / c0[2] - 1) * 1000), "the camera has not moved (px, and the zoom in 0.1 %)").toBeLessThan(0.5)
    expect(await page.evaluate(() => (window as W).__sent), "and nothing was sent: no event, no beat").toEqual([])
  })

  test("during a roll a resting mouse lights nothing (ESC2: a press there leaves the roll)", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    const t = await target(page)
    expect(await page.evaluate((i) => { const a = (window as W).__neural; return [!a._roam, !a.deckShown, !!a._played, a._pressSelects(i)] }, t!.idx), "premise: a roll in play, where a press on it would leave the roll").toEqual([true, true, true, false])
    await restOn(page, j, t!)
    expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return h ? h.idx : null }), "premise: the mouse rests on it").toBe(t!.idx)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring, L.litEdges], `nothing lit (edges read ${L.edges})`).toEqual([-1, 0, 0])
  })

  test("an article open: the hover lights beside the page's own position, which stays; the selected node wears its mark, the hovered one none", async ({ page }) => {
    const j = journey(page)
    await j.boot("/Positions/Mount")
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => (window as W).__neural._reader?.root?.dataset.readerReady) },
      { message: "premise: the URL's page is read", timeout: 20_000 }).toBe("true")
    await j.readerLayoutSettled()
    await j.advance(2500)   // the arrival's flares have burnt out (1.9 s), so a radius read below is the orb's or the mark's
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a.paused, !!a._played, !!a._roam, a.focusIdx >= 0] }), "premise: the page's board, held, its position in focus").toEqual([true, false, false, true])
    const t = await target(page)
    const s0 = await state(page), f = await page.evaluate(() => (window as W).__neural.focusIdx)
    await restOn(page, j, t!)
    const L = await lightOf(page, t!.idx)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t!.id, ...L }) })
    expect(L.hv, `the frame lights ${t!.id}`).toBe(t!.idx)
    expect(L.ring!, `its bloom (${L.ring})`).toBeGreaterThanOrEqual(20)
    expect(L.edges, "premise: an edge of it is read on screen").toBeGreaterThanOrEqual(1)
    expect(L.litEdges / L.edges, `its edges light up (${L.edgeBest.join(", ")})`).toBeGreaterThanOrEqual(0.8)
    const [mf, mh] = await markOf(page, [f, t!.idx])
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ markFocus: mf, markHovered: mh }) })
    expect(mf!, `the page's position wears the selected node's mark (${mf})`).toBeGreaterThanOrEqual(1.2)
    expect(mh!, `the hovered node wears none: light alone (${mh})`).toBeLessThan(1.1)
    await j.advance(1500)
    const s1 = await state(page)
    const { cam: c0, ...r0 } = s0, { cam: c1, ...r1 } = s1
    expect(r1, "the page's own position, the address and the article stay").toEqual(r0)
    const sc = await page.evaluate(() => { const a = (window as W).__neural; return a.W / a.cam.vw })
    expect(Math.max(Math.abs(c1[0] - c0[0]) * sc, Math.abs(c1[1] - c0[1]) * sc), "the camera stays on the page's position (px)").toBeLessThan(0.5)
  })

  test("the drawer open, during a roll: a resting mouse lights the node at once, and the drawer's look follows as before", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    await page.evaluate(() => (window as W).__neural.setDeckOpen(true))
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => { const a = (window as W).__neural; return !!a.deckShown && !!a.paused && !!a._gameplanRuntime }) },
      { timeout: 30_000, message: "premise: the drawer open, the game held by it, gameplan.js in" }).toBe(true)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [!a._roam, !!a._played] }), "premise: the roll was in play").toEqual([true, true])
    const t = await target(page)
    await restOn(page, j, t!)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring! >= 20], `lit at once, before the look settles (${L.ring})`).toEqual([t!.idx, true])
    await j.advance(900)
    expect(await page.evaluate(() => { const s = (window as W).__neural._shown; return s && s.by }), "the drawer's look, as before (PUX1)").toBe(2)
  })

  test("the drawer shut again over a roll, the mouse still on the node it lit: the light goes with the drawer", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    await page.evaluate(() => (window as W).__neural.setDeckOpen(true))
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => !!(window as W).__neural.deckShown) }, { timeout: 30_000, message: "premise: the drawer open" }).toBe(true)
    const t = await target(page)
    await restOn(page, j, t!)
    expect((await lightOf(page, t!.idx)).hv, "premise: lit, the drawer open").toBe(t!.idx)
    await page.evaluate(() => (window as W).__neural.setDeckOpen(false))
    await expect.poll(async () => { await j.advance(16); return page.evaluate(() => !(window as W).__neural.deckShown) }, { timeout: 10_000, message: "premise: the drawer shut" }).toBe(true)
    expect(await page.evaluate((i) => { const a = (window as W).__neural; return [!!a._roam, a._pressSelects(i), a._hover ? a._hover.idx : null] }, t!.idx), "premise: the roll back, where a press on it leaves the roll; the mouse's rest still on it").toEqual([false, false, t!.idx])
    expect((await orbAt(page, t!.idx, t!)).d, "premise: its orb still under the still mouse (px)").toBeLessThan(28)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring, L.litEdges], "the drawer shut, the roll back: nothing lit").toEqual([-1, 0, 0])
  })

  test("Esc out of a roll with the mouse resting on a node: the bare map comes unlit (ESC2), and the mouse's next rest lights", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    const t = await target(page)
    await restOn(page, j, t!)
    expect((await lightOf(page, t!.idx)).hv, "premise: over the roll, nothing lit").toBe(-1)
    await page.keyboard.press("Escape")
    await expect.poll(async () => { await j.advance(16); return page.evaluate(() => !!(window as W).__neural._roam) }, { timeout: 10_000, message: "premise: the bare map" }).toBe(true)
    expect(await page.evaluate((i) => { const a = (window as W).__neural; return [a._pressSelects(i), a._hover ? a._hover.idx : null] }, t!.idx), "premise: a press on it would select it now; the mouse's rest still on it").toEqual([true, t!.idx])
    expect((await orbAt(page, t!.idx, t!)).d, "premise: its orb still under the still mouse (px)").toBeLessThan(28)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring, L.litEdges], "the bare map at once: nothing lit under the still mouse").toEqual([-1, 0, 0])
    await camAtRest(page, j)
    const u = await target(page)
    await restOn(page, j, u)
    expect((await lightOf(page, u.idx)).hv, `the mouse's next rest lights ${u.id}`).toBe(u.idx)
  })

  test("zoomed in on the bare map: a resting mouse on an orb a label's seat-star box reaches over lights that orb, as a press picks it", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    await page.mouse.move(720, 450)
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -240); await j.advance(250) }
    await camAtRest(page, j)
    // a label's star box, as `_updateHover` reads it (canvas px)
    const r = await page.evaluate(() => {
      const box = (a: W, x: number, y: number) => (a._seatStarAnchors || []).some((s: W) => x >= s.roleX - 36 && x <= s.x + 22 && Math.abs(y - s.y) <= 22)
      const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, keep = a._hover, out: W[] = []
      const why = { anchors: (a._seatStarAnchors || []).length, inBox: 0, canvas: 0, picked: 0 }
      try {
        for (const n of a.nodes) {
          if (!a.rsAllowsIdx(n.idx)) continue
          const x = a.W / 2 + (n.x - a.cam.cx) * sc, y = a.H / 2 + (a._LY(n) - a.cam.cy) * sc
          if (x < 60 || y < 60 || x > a.W - 60 || y > a.H - 60 || !box(a, x, y)) continue
          why.inBox++
          if (document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
          why.canvas++
          a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
          if (!a._hover || a._hover.idx !== n.idx) continue
          why.picked++
          out.push({ idx: n.idx, id: n.id, x: c.left + x, y: c.top + y })
        }
      } finally { a._hover = keep }
      return { t: out[0] || null, why }
    })
    expect(r.t, "premise: an orb a label's star box reaches over " + JSON.stringify(r.why)).not.toBeNull()
    const t = r.t!
    await restOn(page, j, t)
    const at = await page.evaluate((p) => {
      const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), x = p.x - c.left, y = p.y - c.top
      return { box: (a._seatStarAnchors || []).some((s: W) => x >= s.roleX - 36 && x <= s.x + 22 && Math.abs(y - s.y) <= 22), h: a._hover ? a._hover.idx : null }
    }, t)
    expect(at.box, "premise: a star box still reaches over the point the mouse rests on").toBe(true)
    expect(at.h, `the mouse's rest is ${t.id}, the orb under it (a press there picks it)`).toBe(t.idx)
    const L = await lightOf(page, t.idx)
    expect([L.hv, L.ring! >= 20], `${t.id} lit (${L.ring})`).toEqual([t.idx, true])
  })
})

test.describe("390x631, touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })

  test("a phone: a pointer that is not a mouse lights nothing, and a tap on a node selects it as before", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    const t = await target(page, [], 30, true)
    // a touch pointer moving over it (what a tap's pointerup also writes): the app's own pointermove handler
    await page.evaluate((p) => {
      const c = (window as W).__neural.canvas
      c.dispatchEvent(new PointerEvent("pointermove", { pointerType: "touch", clientX: p.x, clientY: p.y, bubbles: true, isPrimary: true }))
    }, t!)
    await j.advance(100)
    expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return h ? h.idx : null }), "premise: the pointer is over it").toBe(t!.idx)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring, L.litEdges], "nothing lit").toEqual([-1, 0, 0])
    await page.touchscreen.tap(t!.x, t!.y)
    await j.advance(2500)
    expect(await page.evaluate((i) => { const a = (window as W).__neural, s = a.nodes[a._staged]; return !a._roam && s != null && (a._staged === i || s.pairId != null && s.pairId === a.nodes[i].pairId || a._stagedTech?.idx === i) }, t!.idx), "the tap staged what it pressed").toBe(true)
  })
})
