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
 *   H6  the light outlives its rule (`_hoverLit` without `_pressSelects`): no journey here tells it apart since dev v1.395.0's
 *       merge (every way found for the rule to turn under a still mouse moves the camera, so the 28 px test, H4, ends the light
 *       first); red in tests/hover_light.test.mjs, "the rule turned under a still mouse" (HOVER7, the reader's R6)
 *   G1  in a label's star box, lit where a press selects another node (`_hoverLit` without the box's press pick `p`)
 *       → "zoomed in… lit only where a press selects it", and tests/hover_light.test.mjs; L1o (HOVER6's rule back) → that and
 *       "Mount's page…" (see the walk's own list)
 *   H7  the hovered node wears the selected node's mark                                      → "an article open…"
 *   H8  a pointer that is not a mouse lights (`_hoverLit` without `m`)                       → "a phone…"
 *   H9  the drawer open, during a roll, lights (`_pressSelects` with `deckShown`, as before PR #513's M2) → "the drawer open…"
 *   K1  a drawer that keeps lights the map beside it (`_pressSelects` without `_keepDrawer`) → "the bare map beside a session's deck…"
 *   H10 the name goes 0.5 s after the pointer stops, the light staying                       → "the bare map…" (the name step)
 *   H11 a rest that came over a roll lights once the roll is left (`_hoverLit` without `s`)  → "Esc out of a roll…" (and
 *       esc-leaves-roll.spec.ts: every press and Esc that leaves with the mouse on a node, "+0.1 s: no light drawn")
 *   H12 a label's seat-star box wins over the orb under the mouse where a press selects      → "zoomed in…"
 *       (`_updateHover`; over a roll the box keeps its precedence, as map-names.spec.ts holds). H10 also fails "zoomed in…"
 *       at its premise (no star anchors): on the bare map the only seat star is the hovered pair's own, on the label kept
 *       while lit, and its box is the one that took the mouse from the neighbouring orb (the owner's zoomed frames)
 * NOT COVERED: a pen's hover (`pointerType` "pen": not a mouse, so it lights nothing, as touch); the light on a node the
 * drawer's look has just flown to (the flight carries the orb from under the pointer, and H4's test is what lets it go).
 *
 * THE PULSE (HOVER3). The owner, 7 Dec 2026 (U256 c): "some animation, like a pulse of signals from the main position to this
 * position ... every few seconds ... like this dashed line that moves from the inbound to the outbound node". While a node is
 * lit by the hover, a dash travels from the main node (the selected one, or where you stand) along the way to it: one edge of
 * the map's directed likelihoods, or one move between (`_hoverPath`); none where there is no way, none during a roll but the
 * roll's own (below), none once the mouse leaves; under reduced motion the way drawn still and dashed. Timed from the mouse's rest:
 * first 0.35 s after it, then every 2.6 s, 1.1 s along (the specs set the rest time to put a frame at a phase: `along`).
 * WHAT IS READ: points every 3 px along the way where the edges pass and the pulse draw it (each orb's drawn centre, `_LY`; until v1.416.3 the node's stored y, §6.2's sixth instance), clear of
 * the orbs and the names, in frames drawn off screen at one instant with only the rest time moved (which only the pulse reads
 * while a node is lit), against the frame of the instant of rest (no pulse yet). A dash is a point 24 or more brighter. The
 * leave is read at 14 set instants of the clock, against the same instants read before the mouse came (the selected node's
 * own edges change with the clock, so two different instants are no control), for a dash (24): those two reads, seconds
 * apart, differ by a unit of anti-aliasing at most.
 * MUTANTS (built into the bundle, each run against the four pulse tests under the lock; scratch/practice-ux/hover3/):
 *   P1  the way computed and published, never stroked                                         → "the pulse: a resting mouse…"
 *   P2  no edge check: a straight line from the main node to any lit node                     → "the pulse: none to a node…"
 *   P3  the pulse follows the mouse's rest, not the light (`_hover.idx` for `hv`): its test, "the pulse: during a roll… sends
 *       none", went with U272 b (below); its claim over a roll, no pulse to a node neither lit nor dealt, is RP2's
 *   P4  the pulse keeps the last lit node after the mouse leaves                              → "the pulse: a resting mouse…" (leave)
 *   P5  it travels under reduced motion                                                       → "the pulse under reduced motion…"
 *   P6  reversed: from the hovered node to the main one                                       → "the pulse: a resting mouse…"
 *   P7  no pause between pulses (every 1.3 s)                                                 → "the pulse: a resting mouse…"
 * NOT COVERED: that nothing is computed when nothing is hovered (`_hoverPath` runs only when `hv >= 0`; a mutant computing it
 * every frame draws the same pixels); the bare map, which has no main node, so no pulse (no test needs one); the two-step
 * way's choice among several moves between (the likeliest product; a test reads only a one-edge way).
 * THE ROLL'S PULSE (U272 b, v1.403.0; the owner's pick of (b) on HOVER3's Q3, the hover over a roll). Over a running roll
 * nothing is lit (ESC2) and nothing was sent; now a mouse resting on one of the moves the hand deals from where you stand
 * (`optionIdxs`, the hand on the table) is sent the same pulse, from there (`_rollPulseIdx`, published as `_lastRollPulse`):
 * no light, no look, no selection, and once its three pulses are spent, or under reduced motion, nothing is left drawn across
 * the hand. Read as the pulse above (`along`, `lit`, `moved`), the light as `lightOf`. MUTANTS (built into the bundle, each run
 * against these three tests and tests/hover_light.test.mjs; scratch/practice-ux/rp/, mutate-rp.py):
 *   RP1 the roll's pulse off (none over a roll, as before)                                   → "the roll's pulse: a resting mouse…"
 *   RP2 sent to any node under the mouse over a roll (no `optionIdxs`)                      → "the roll's pulse: none to a node…"
 *       (on what the frame published) and tests/hover_light.test.mjs
 *   RP3 the still way drawn across the hand once spent, and under reduced motion             → "the roll's pulse: after its three…"
 *   RP5 the roll's pulse lights its node too                                                 → "the roll's pulse: a resting mouse…"
 *   RP4 (the clock held ignored), RP6 (the seat's star box asks its own pair), RP7 (no clock carried through the roll's
 *   pulse), RP8 (any pointer): red in tests/hover_light.test.mjs, "over a running roll…"
 * NOT COVERED: RP9 (the pulse from the frame's main node, `drawFocus`, not where you stand) SURVIVES "the roll's pulse: a
 * resting mouse…": every roll here starts from a landing (`j.land`), where the main node is where you stand. They differ over
 * the first hand of a roll staged from a TECHNIQUE (the land keeps `focusIdx` on `_stagedTech` after play is pressed,
 * app.src.jsx's `land`; the reader's L1 of PR #540, by reading), and no journey here stages one. And no pixel read
 * of RP2 along a way: at the roll's framing the nodes a way leads to that the hand does not deal (its moves' landings) are off
 * screen, so "none to a node…" reads what the frame published.
 * THE PULSE AND THE MAP'S SLEEP (SLEEP1, dev v1.388.0): these journeys run in TEST MODE, where no loop runs and nothing
 * sleeps, so they are blind to it. That the pulse keeps the map awake while it travels, lets it sleep between two, wakes it for
 * the next by name (`hoverpulse`) and never again once the mouse leaves is pinned in PRODUCTION mode by map-sleeps.spec.ts
 * (claim 15, "hoverpulse: ...", mutants W1 to W6).
 */

type W = any
type J = ReturnType<typeof journey>

/** a roll in play at Mount Top, its hand dealt (esc-leaves-roll.spec.ts's `yours`) */
async function rolling(j: J) { await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100) }
/** where you stand and the hand dealt there (`optionIdxs`), the roll in play */
async function dealt(page: Page) {
  const s = await page.evaluate(() => { const a = (window as W).__neural; return { cur: a.currentPos as number, opts: (a.optionIdxs || []).slice() as number[], paused: !!a.paused, played: !!a._played, roam: !!a._roam } })
  expect([s.opts.length > 0, s.paused, s.played, s.roam], "premise: a roll in play, its hand dealt").toEqual([true, false, true, false])
  return s
}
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
  // the edges pass draws from orb to orb, at the frame's lift (draw(): "active edges"), so its lines are read where it draws them
  const s0 = S(n, a._LY(n)), edges: W[] = []
  for (const k of new Set<number>(a.adj[idx] || [])) {
    if (!a.rsAllowsIdx(k)) continue
    const e = S(a.nodes[k], a._LY(a.nodes[k]))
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

/** the URL's article open on Mount, its board held, its position in focus, the arrival's flares burnt out */
async function mountArticle(page: Page, j: J) {
  await j.boot("/Positions/Mount")
  await expect.poll(async () => { await j.advance(200); return page.evaluate(() => (window as W).__neural._reader?.root?.dataset.readerReady) },
    { message: "premise: the URL's page is read", timeout: 20_000 }).toBe("true")
  await j.readerLayoutSettled()
  await j.advance(2500)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a.paused, !!a._played, !!a._roam, a.focusIdx >= 0] }), "premise: the page's board, held, its position in focus").toEqual([true, false, false, true])
  await camAtRest(page, j)
}

/** A node the mouse can rest on, chosen by the map's DATA from the main node `from` (anywhere on the canvas 20 px in, where the
 *  canvas owns its point and the app's picker answers it: beside an article the map's band is short, and a move hangs below it): "edge", one with a
 *  directed edge from it (`_edgeW`: a position's move, a move's landing), the longest on screen first; "none", one with no
 *  way from it at all (no edge, and no node between with an edge in and an edge out); "via", one with no edge from it but a
 *  way through one node between; `only`, among these nodes; `not`, none of these. */
const wayTarget = async (page: Page, kind: "edge" | "none" | "via", from: number, only: number[] | null = null, not: number[] = []) => {
  const r = await page.evaluate(([kind, f, only, not]) => {
    const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, NN = a.nodes.length, E = a._edgeW, keep = a._hover
    const w = (u: number, v: number) => E.get(u * NN + v) || 0
    const S = (q: W, y: number) => ({ x: a.W / 2 + (q.x - a.cam.cx) * sc, y: a.H / 2 + (y - a.cam.cy) * sc })
    const fn = a.nodes[f], f0 = S(fn, a._LY(fn)), out: W[] = [], why = { kind: 0, inView: 0, canvas: 0, picked: 0 }
    try {
      for (const n of a.nodes) {
        if (n.idx === f || n.idx === fn.pi || n.pi === f || !a.rsAllowsIdx(n.idx) || (only && !(only as number[]).includes(n.idx)) || (not as number[]).includes(n.idx)) continue
        const way = w(f, n.idx) > 0 || (a.adj[f] || []).some((k: number) => w(f, k) > 0 && w(k, n.idx) > 0)
        if (kind === "edge" ? !(w(f, n.idx) > 0) : kind === "via" ? !way || w(f, n.idx) > 0 : way) continue
        why.kind++
        const p = S(n, a._LY(n)), m = 20
        if (p.x < m || p.x > a.W - m || p.y < m || p.y > a.H - m) continue
        why.inView++
        if (document.elementFromPoint(c.left + p.x, c.top + p.y) !== a.canvas) continue
        why.canvas++
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + p.x, clientY: c.top + p.y, pointerType: "mouse" })
        if (!a._hover || a._hover.idx !== n.idx) continue
        why.picked++
        out.push({ idx: n.idx, id: n.id, x: c.left + p.x, y: c.top + p.y, len: Math.hypot(p.x - f0.x, p.y - f0.y) })
      }
    } finally { a._hover = keep }
    out.sort((p, q) => q.len - p.len)
    return { t: out.find((o) => o.len >= 160) || null, why }
  }, [kind, from, only, not] as const)
  expect(r.t, `premise: a node with ${kind === "edge" ? "an edge" : kind === "via" ? "a way through one node" : "no way"} from the main node, 160 px or more from it ` + JSON.stringify(r.why)).not.toBeNull()
  return r.t!
}

type Fr = { k?: number; gap?: boolean; rest?: boolean; spent?: boolean; at?: number }
/** THE PULSE AS THE FRAME DRAWS IT (HOVER3), read along the way `path` (node indices) where the edges pass and the pulse draw it
 *  (each orb's drawn centre, `_LY`): a point every 3 px of its stretches, clear of each orb on it (its drawn radius + 8 px) and of every
 *  name (12 px out), and per frame asked the brightest RGB sum of a 3x3 at each point, drawn off screen at THIS instant
 *  (`draw()` into a scratch canvas). The frames move only the pulses' clock (`_hover.pt`, HOVER7: the rest, carried while the
 *  hover stays on its node), which only the pulse reads: `k`, the pulse k of its travel (0.1 to 0.9); `gap`, between two pulses;
 *  `rest`, the instant the mouse came to rest (before the first); `spent`, past the third (NG_HOVER_PULSES). `at`: the frame drawn at that instant of the clock instead,
 *  for a map with no rest (the selected node's own edges change with the clock: compare two reads at the same instants). */
const along = (page: Page, path: number[], frames: Fr[]) => page.evaluate(([path, frames]) => {
  const a = (window as W).__neural, live = a.ctx, dpr = a.dpr || 1, h = a._hover, t0 = h ? h.pt : 0, now0 = a.now
  const W = a.W, H = a.H, sc = W / a.cam.vw, S = (q: W, y: number) => ({ x: W / 2 + (q.x - a.cam.cx) * sc, y: H / 2 + (y - a.cam.cy) * sc })
  const shots = (frames as W[]).map((fr) => {
    const c = document.createElement("canvas"); c.width = live.canvas.width; c.height = live.canvas.height
    const ctx = c.getContext("2d", { willReadFrequently: true })!
    if (h) h.pt = fr.k != null ? now0 - 0.35 - 2.6 - fr.k * 1.1 : fr.gap ? now0 - 0.35 - 2.6 - 1.8 : fr.rest ? now0 + 0.2 : fr.spent ? now0 - 0.35 - 3 * 2.6 : t0
    a.now = fr.at != null ? fr.at : now0
    a.ctx = ctx; ctx.save()
    try { a.draw() } finally { a.ctx = live; ctx.restore(); a.now = now0; if (h) h.pt = t0 }
    return { ctx, names: (a._lastNameBoxes || []).map((b: W) => ({ l: b.l, r: b.r, t: b.t, b: b.b })) }
  })
  a.draw()   // the real frame again on the live canvas, so what the page publishes is not a scratch frame's
  const names = shots.flatMap((s) => s.names), named = (x: number, y: number) => names.some((b: W) => x > b.l - 12 && x < b.r + 12 && y > b.t - 12 && y < b.b + 12)
  const P = (path as number[]).map((i) => S(a.nodes[i], a._LY(a.nodes[i])))
  const orbs = (path as number[]).map((i) => { const n = a.nodes[i]; return { ...S(n, a._LY(n)), r: a._nodeHalfW(n, sc, a._nodeK, a._lodK, true) } })
  let L = 0; const seg: number[] = []
  for (let i = 1; i < P.length; i++) L += seg[i - 1] = Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y)
  const pts: W[] = []
  for (let d = 0, i = 0, acc = 0; d <= L; d += 3) {
    while (i < seg.length - 1 && d > acc + seg[i]) acc += seg[i++]
    const u = seg[i] ? (d - acc) / seg[i] : 0, x = P[i].x + (P[i + 1].x - P[i].x) * u, y = P[i].y + (P[i + 1].y - P[i].y) * u
    if (x < 4 || y < 4 || x > W - 4 || y > H - 4 || named(x, y) || orbs.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + 8)) continue
    pts.push({ f: d / L, x, y })
  }
  const v = shots.map((s) => pts.map((p) => {
    let best = 0
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const q = s.ctx.getImageData(Math.floor((p.x + dx) * dpr), Math.floor((p.y + dy) * dpr), 1, 1).data; best = Math.max(best, q[0] + q[1] + q[2])
    }
    return best
  }))
  const hp = a._lastHoverPulse
  return { L, f: pts.map((p) => +p.f.toFixed(3)), v, pub: hp ? { path: hp.path, k: hp.k } : null }
}, [path, frames] as const)

/** the points where frame `x` is brighter than frame `ctl` by 24 or more (a pulse's dash), and where along the way they sit */
const lit = (r: { f: number[]; v: number[][] }, x: number, ctl: number) => {
  const on = r.f.filter((_, i) => r.v[x][i] - r.v[ctl][i] >= 24)
  return { n: on.length, of: r.f.length, at: on.length ? +(on.reduce((s, f) => s + f, 0) / on.length).toFixed(3) : null }
}
/** the largest change between two frames anywhere along the way */
const moved = (r: { v: number[][] }, x: number, y: number) => Math.max(0, ...r.v[x].map((p, i) => Math.abs(p - r.v[y][i])))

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

  // THE DRAWER OPEN OVER A LIVE ROLL (merged with dev v1.395.0, PR #513's M2, the orchestrator's ruling of 7 Dec 2026: "the
  // first press on the map, bare OR on a place, only closes the drawer"). A press there selects nothing, so nothing lights
  // (`_pressSelects`, the one rule both ask). Until that merge this test read "lights the node at once", and a second one, "the
  // drawer shut again over a roll: the light goes with the drawer", read the light leaving; it went at the merge, its subject
  // gone (nothing lit beside the drawer over a roll), and H9, the drawer open lighting, is red here instead.
  test("the drawer open, during a roll: a resting mouse lights nothing (a press there only closes the drawer), and the drawer's look follows as before", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    await page.evaluate(() => (window as W).__neural.setDeckOpen(true))
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => { const a = (window as W).__neural; return !!a.deckShown && !!a.paused && !!a._gameplanRuntime }) },
      { timeout: 30_000, message: "premise: the drawer open, the game held by it, gameplan.js in" }).toBe(true)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [!a._roam, !!a._played] }), "premise: the roll was in play").toEqual([true, true])
    const t = await target(page)
    await restOn(page, j, t!)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return a._hover ? a._hover.idx : null }), "premise: the mouse's rest on it").toBe(t!.idx)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring, L.litEdges], "nothing lit").toEqual([-1, 0, 0])
    expect(await page.evaluate((i) => (window as W).__neural._pressSelects(i), t!.idx), "...as a press there would only close the drawer").toBe(false)
    await j.advance(900)
    expect(await page.evaluate(() => { const s = (window as W).__neural._shown; return s && s.by }), "the drawer's look, as before (PUX1)").toBe(2)
    expect((await lightOf(page, t!.idx)).hv, "its look is not a place shown: still nothing lit").toBe(-1)
  })

  // A DRAWER THAT KEEPS (a session's deck, a checkpoint, a list run: `_keepDrawer`, dev v1.395.0's M1): a press on the map
  // beside it selects nothing, so nothing lights, on the bare map too (K1: `_pressSelects` without the keep term)
  test("the bare map beside a session's deck (a drawer that keeps): a resting mouse lights nothing, as a press there selects nothing", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await page.evaluate(() => {
      const a = (window as W).__neural, dk = Object.keys(a._lessonIndex || {})[0], e = a._lessonIndex[dk]
      a.openLessonStudy({ deckKey: dk, nodeId: e.nodeId }, { name: e.unit, lessons: [{ deckKey: dk, nodeId: e.nodeId }] }, { id: e.belt })
    })
    await j.advance(600); await j.decksSettled()
    await page.waitForFunction(() => (((window as W).__neural || {}).deck || []).length > 0, null, { timeout: 20_000 })
    await camAtRest(page, j)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a._roam, !!a.deckShown, !!a._keepDrawer()] }), "premise: the bare map, a session's deck beside it").toEqual([true, true, true])
    const t = await target(page)
    await restOn(page, j, t!)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return a._hover ? a._hover.idx : null }), "premise: the mouse's rest on it").toBe(t!.idx)
    const L = await lightOf(page, t!.idx)
    expect([L.hv, L.ring, L.litEdges], "nothing lit").toEqual([-1, 0, 0])
    expect(await page.evaluate((i) => (window as W).__neural._pressSelects(i), t!.idx), "...as a press there selects nothing").toBe(false)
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

  // ── HOVER6: the reader's M1 and L1 (the way to a hovered pair's star), and L2a (the ruleset under a still pointer) ──────
  /** pair orbs on the canvas (not the focus's pair), each where the app's own picker finds it */
  const pairOrbs = (page: Page) => page.evaluate(() => {
    const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, f = a.focusIdx, keep = a._hover, out: W[] = []
    try {
      for (const n of a.nodes) {
        if (n.pi < 0 || n.idx === f || (f >= 0 && n.idx === a.nodes[f].pi) || n.rep === false || !a.rsAllowsIdx(n.idx)) continue
        const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s
        if (x < 60 || y < 60 || x > innerWidth - 300 || y > innerHeight - 60 || document.elementFromPoint(x, y) !== a.canvas) continue
        a._hover = null; a._updateHover({ type: "probe", clientX: x, clientY: y, pointerType: "mouse" })
        if (a._hover?.idx === n.idx) out.push({ idx: n.idx, t: n.t, x, y })
      }
    } finally { a._hover = keep }
    return out
  })

  /** one step of a walk, as the page has it: the hover, the light the last frame drew, what a press HERE selects, asked as the
   *  tap router asks it (its two calls: the pick again on the pointerup, `_updateHover`, then `_pressSelects`), and whether the
   *  point is on the pair's own star button (a press there is the pair's own: its list menu) */
  const stepAt = (page: Page, p: { x: number; y: number }, X: number) => page.evaluate(([p, X]) => {
    const a = (window as W).__neural, keep = a._hover, h = keep ? keep.idx : -1, lit = a._lastHoverLit, f = a.focusIdx
    const onStar = !!document.elementFromPoint(p.x, p.y)?.closest(`[data-seat-star="${X}"]`)
    let press = -1
    try { a._updateHover({ type: "pointerup", clientX: p.x, clientY: p.y, pointerType: "mouse" }); const i = a._hover ? a._hover.idx : -1; press = i >= 0 && a._pressSelects(i) ? i : -1 }
    finally { a._hover = keep }
    return { h, lit, press, onStar, f }
  }, [p, X] as const)
  type Step = Awaited<ReturnType<typeof stepAt>>
  /** walk the mouse from `p0` to `p1` in `n` steps, a frame between (a real mouse gets frames), reading each step */
  async function walkSteps(page: Page, j: J, p0: { x: number; y: number }, p1: { x: number; y: number }, n: number, X: number) {
    const out: Step[] = []
    for (let i = 1; i <= n; i++) {
      const p = { x: p0.x + (p1.x - p0.x) * i / n, y: p0.y + (p1.y - p0.y) * i / n }
      await page.mouse.move(p.x, p.y); await j.advance(16)
      out.push(await stepAt(page, p, X))
    }
    return out
  }
  /** THE RULE (HOVER2; the orchestrator's ruling on the reader's R1 of the re-check, HOVER7): a node is lit only where a press
   *  would select it, and the hovered one is, the focus aside; on the pair's star button the pair is lit (a press there is its) */
  const agrees = (q: Step) => q.lit === (q.onStar ? q.h : q.press === q.h && q.h !== q.f ? q.h : -1)
  const show = (S: Step[]) => S.map((q) => `${q.h}/${q.lit}/${q.press}${q.onStar ? "*" : ""}`).join(" ")

  /*
   * THE WAY TO A HOVERED PAIR'S STAR (HOVER6; the reader's M1 of PR #511). HOVER2 let any orb within the pick's 28 px win over
   * a label's star box where a press selects; the way from a pair's orb to its own star passes within 28 px of other orbs, the
   * hover moved to one, and the label and its star went before the pointer arrived. Walked in 20 steps with a frame between, on
   * the bare map zoomed in: lost for 29 of 30 pairs before the fix (dev: 0 of 30), and 2 of 7 on Mount's page (dev 1 of 7,
   * Elbow Escape from Back, which this fix does not change). A hover from the pair's own orb keeps its box all the way; anywhere
   * else an orb wins only on its DRAWN shape (`_nodeHalfW`).
   * AND THE LIGHT AGREES WITH THE PRESS AT EVERY STEP (HOVER7, the re-check's R1): HOVER6 lit the pair anywhere in its box, so on
   * a neighbour's orb in it a click selected the neighbour under the pair's light (the reader's probe: 14 of 21 steps). The box's
   * hover now carries the press's own pick (`p`), and the pair is lit only where it is the pair, or on its star.
   *   S1  the old rule: any orb within 28 px wins                      → "arriving in its box from elsewhere"
   *   S3  no rest carried from the pair's own orb (the drawn-shape rule alone: lost 21 of 30) → "hovered at every step"
   *   S2  the star's own button unlit                                    → "lit only where a press selects it" (the star step)
   *   G1  the press pick (`p`) ignored                                    → "lit only where a press selects it" (Guillotine Setup lit
   *       at three steps where a press selects another orb); "Mount's page…" stays green, its label held dark by the 28 px test
   *   L1o HOVER6's rule back (G1, and the box lit anywhere in it)        → here, and "Mount's page…" (Ezekiel Choke from Mount lit
   *       on its label, a press there selecting nothing)
   *   R1  `_hoverLit` without the ruleset mask (L2a)                     → "the ruleset flipped under a still pointer"
   * H12 ("zoomed in…", above) holds: a mouse ON an orb a star box reaches over lights that orb.
   */
  test("zoomed in on the bare map: from a hovered pair's orb to its own star in 20 steps, the pair stays hovered, lit only where a press selects it, and its star opens the list menu", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    await page.mouse.move(720, 450)
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -240); await j.advance(250) }
    await camAtRest(page, j)
    // a pair whose straight way to its star passes within the pick's 28 px of another orb, off that orb's drawn shape (the way the
    // old rule cut), and with a neighbour's orb inside its box whose centre the pick gives to that neighbour (the stop)
    let got: W = null
    const tried: string[] = []
    for (const o of (await pairOrbs(page)).slice(0, 20)) {
      await page.mouse.move(5, 5); await j.advance(600)
      await page.mouse.move(o.x, o.y); await j.advance(100)
      const st = page.locator(`[data-seat-star="${o.idx}"]`)
      if (!(await st.count())) { tried.push(`${o.t}: no star`); continue }
      const b = (await st.boundingBox())!, s = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
      const geo = await page.evaluate(([o, s]) => {
        const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, me = a.nodes[o.idx], f = a.focusIdx
        const box = (a._seatStarAnchors || []).find((q: W) => q.idx === o.idx)
        if (!box) return null
        const inBox = (px: number, py: number) => { const x = px - rect.left, y = py - rect.top; return x >= box.roleX - 36 && x <= box.x + 22 && Math.abs(y - box.y) <= 22 }
        const at = (n: W) => ({ x: rect.left + a.W / 2 + (n.x - a.cam.cx) * sc, y: rect.top + a.H / 2 + (a._LY(n) - a.cam.cy) * sc })
        const nearest = (px: number, py: number) => { let best: W = null, bd = 28; for (const n of a.nodes) { if (!a.rsAllowsIdx(n.idx)) continue; const q = at(n), d = Math.hypot(q.x - px, q.y - py); if (d < bd) { bd = d; best = n } } return { best, bd } }
        let cut: W = null
        for (let i = 1; i <= 20 && !cut; i++) {
          const px = o.x + (s.x - o.x) * i / 20, py = o.y + (s.y - o.y) * i / 20
          if (!inBox(px, py)) continue
          const { best, bd } = nearest(px, py)
          if (best && best.idx !== o.idx && best.idx !== me.pi && bd > a._nodeHalfW(best, sc, a._nodeK, a._lodK, true)) cut = { t: best.t, x: px, y: py }
        }
        let stop: W = null
        for (const n of a.nodes) {
          if (n.idx === o.idx || n.idx === me.pi || n.idx === f || !a.rsAllowsIdx(n.idx)) continue
          const q = at(n)
          if (inBox(q.x, q.y) && document.elementFromPoint(q.x, q.y) === a.canvas && nearest(q.x, q.y).best?.idx === n.idx) { stop = { idx: n.idx, t: n.t, x: q.x, y: q.y }; break }
        }
        return { cut, stop }
      }, [o, s] as const)
      if (!geo?.cut) { tried.push(`${o.t}: way clear`); continue }
      if (!geo.stop) { tried.push(`${o.t}: no neighbour's orb in its box`); continue }
      got = { o, s, ...geo }; break
    }
    expect(got, `premise: a hovered pair whose way to its star crosses another orb's pick, with a neighbour's orb in its box (${tried.join(" · ")})`).not.toBeNull()
    const { o, s } = got
    const S = await walkSteps(page, j, o, s, 20, o.idx)
    const at = `${o.t}, past ${got.cut.t} (hover/lit/press, * on the star): ${show(S)}`
    expect(S.map((q) => q.h === o.idx), `hovered at every step (${at})`).toEqual(S.map(() => true))
    expect(S.map(agrees), `lit only where a press selects it, at every step (${at})`).toEqual(S.map(() => true))
    expect([S.some((q) => q.lit === o.idx && !q.onStar), S.some((q) => q.press !== o.idx && !q.onStar), S[S.length - 1].onStar],
      `premise: the walk lit the pair on its orb, crossed steps where a press selects another or nothing, and ended on its star (${at})`).toEqual([true, true, true])
    // a pointer ARRIVING at the cut from elsewhere (not from the pair's orb: no rest carried) is in the pair's box, off the
    // other orb's drawn shape: the box keeps its pair (the drawn-shape rule; the app's own picker, as a move there runs it)
    expect(await page.evaluate((p) => {
      const a = (window as W).__neural, keep = a._hover
      try { a._hover = null; a._updateHover({ type: "pointermove", target: a.canvas, clientX: p.x, clientY: p.y, pointerType: "mouse" }); return a._hover ? a._hover.idx : -1 } finally { a._hover = keep }
    }, got.cut), `arriving in its box from elsewhere, off ${got.cut.t}'s drawn shape: still ${o.t}`).toBe(o.idx)
    // ...on from the star to the neighbour's orb in the box, and stopped there: the pair keeps the hover (its name and star stay),
    // nothing is lit, and a press there selects the neighbour
    const T = await walkSteps(page, j, s, got.stop, 8, o.idx)
    const end = T[T.length - 1], at2 = `${o.t} to ${got.stop.t}: ${show(T)}`
    expect(T.map(agrees), `lit only where a press selects it, on to the neighbour (${at2})`).toEqual(T.map(() => true))
    expect([end.h, end.lit, end.press], `stopped on ${got.stop.t}'s orb in ${o.t}'s box: the pair hovered, nothing lit, a press selects ${got.stop.t} (${at2})`).toEqual([o.idx, -1, got.stop.idx])
    await walkSteps(page, j, got.stop, s, 8, o.idx)
    await j.clickByMouse(`[data-seat-star="${o.idx}"]`, "the hovered pair's star")
    await expect(page.locator("[data-list-picker]"), "its list menu opens").toBeVisible()
    expect(await page.evaluate(() => (window as W).__neural._pickAnchor?.getAttribute("data-seat-star")), "...for that pair").toBe(String(o.idx))
  })

  test("Mount's page (a board held): on the way to a pair's star the label, no orb in reach, lights nothing (a press there would close the page)", async ({ page }) => {
    const j = journey(page)
    await mountArticle(page, j)
    let got: W = null
    const tried: string[] = []
    for (const o of await pairOrbs(page)) {
      await page.mouse.move(5, 5); await j.advance(600)
      await page.mouse.move(o.x, o.y); await j.advance(100)
      const st = page.locator(`[data-seat-star="${o.idx}"]`)
      if (!(await st.count())) { tried.push(`${o.t}: no star`); continue }
      const b = (await st.boundingBox())!, s = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
      // a step of its way, off its star, where the app's own pick (a press's pointerup) finds no orb in reach
      const bare = await page.evaluate(([o, s]) => {
        const a = (window as W).__neural, keep = a._hover
        try {
          for (let i = 1; i <= 20; i++) {
            const x = o.x + (s.x - o.x) * i / 20, y = o.y + (s.y - o.y) * i / 20
            if (document.elementFromPoint(x, y)?.closest("[data-seat-star]")) continue
            a._updateHover({ type: "pointerup", clientX: x, clientY: y, pointerType: "mouse" })
            if (!a._hover) return i
          }
          return 0
        } finally { a._hover = keep }
      }, [o, s] as const)
      if (!bare) { tried.push(`${o.t}: an orb in reach the whole way`); continue }
      got = { o, s }; break
    }
    expect(got, `premise: a hovered pair on Mount's page whose way to its star crosses its label with no orb in reach (${tried.join(" · ")})`).not.toBeNull()
    const { o, s } = got
    const S = await walkSteps(page, j, o, s, 20, o.idx)
    const at = `${o.t} (hover/lit/press, * on the star): ${show(S)}`
    expect(S.map((q) => q.h === o.idx), `hovered at every step (${at})`).toEqual(S.map(() => true))
    expect(S.some((q) => q.press === -1 && !q.onStar), `premise: a step on its label with no orb in reach, where a press would close the page (${at})`).toBe(true)
    // (the first step on the star may still be unlit: at its outermost pixel the button came under the pointer after the move was read, on any page)
    const edge = S.findIndex((q) => q.onStar)
    expect(S.filter((q, i) => !(i === edge && q.lit === -1)).map(agrees), `lit only where a press selects it, at every step (${at})`).toEqual(S.slice(S[edge]?.lit === -1 ? 1 : 0).map(() => true))
  })

  test("the ruleset flipped under a still pointer: the hovered node it no longer draws is no longer lit", async ({ page }) => {
    const j = journey(page)
    await bare(page, j)
    // a node this ruleset draws and the other does not (the 62 no-gi nulls make some), on the map, where the picker finds it
    const t = await page.evaluate(() => {
      const a = (window as W).__neural, cur = a._giMode, other = cur === "gi" ? "nogi" : "gi", m0 = [...a._rulesetMask()]
      a._giMode = other; const m1 = [...a._rulesetMask()]; a._giMode = cur; a._rulesetMask()
      const c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, keep = a._hover, f = a.focusIdx
      try {
        for (const n of a.nodes) {
          if (!m0[n.idx] || m1[n.idx] || n.idx === f) continue
          const x = a.W / 2 + (n.x - a.cam.cx) * sc, y = a.H / 2 + (a._LY(n) - a.cam.cy) * sc
          if (x < 40 || y < 40 || x > a.W - 40 || y > a.H - 40 || document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
          a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
          if (a._hover?.idx === n.idx) return { idx: n.idx, id: n.id, x: c.left + x, y: c.top + y, other }
        }
      } finally { a._hover = keep }
      return null
    })
    expect(t, "premise: a node only this ruleset draws, under a free point of the map").not.toBeNull()
    await restOn(page, j, t!)
    expect(await page.evaluate(() => (window as W).__neural._lastHoverLit), `premise: ${t!.id} lit`).toBe(t!.idx)
    await page.evaluate((m) => (window as W).__neural.setGiMode(m), t!.other)
    await j.advance(100)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a._hover ? a._hover.idx : -1, a._lastHoverLit] }),
      `the ruleset flipped under a still pointer: still its rest, no longer lit`).toEqual([t!.idx, -1])
  })


  // ── THE PULSE (HOVER3) ───────────────────────────────────────────────────────────────────────────────────────────────────
  test("the pulse: a resting mouse on one of the main node's moves sends a dash along the edge, from the main node to it, every few seconds; it stops when the mouse leaves", async ({ page }) => {
    const j = journey(page)
    await mountArticle(page, j)
    const f = await page.evaluate(() => (window as W).__neural.focusIdx)
    const t = await wayTarget(page, "edge", f)
    const way = [f, t.idx]
    // the way before the mouse comes, at 14 instants 0.2 s apart (2.6 s, a pulse's whole cycle), 20 s ahead of the clock
    const T = await page.evaluate(() => (window as W).__neural.now + 20), ats = Array.from({ length: 14 }, (_, i) => ({ at: T + i * 0.2 }))
    const before = await along(page, way, ats)
    await restOn(page, j, t)
    expect(await page.evaluate(() => (window as W).__neural._lastHoverLit), `premise: ${t.id} lit`).toBe(t.idx)
    // frames: 0 the rest, 1 between two pulses, then the pulse 0.2, 0.5 and 0.8 of its travel
    const r = await along(page, way, [{ rest: true }, { gap: true }, { k: 0.2 }, { k: 0.5 }, { k: 0.8 }])
    const [early, mid, late] = [2, 3, 4].map((x) => lit(r, x, 0))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, L: Math.round(r.L), points: r.f.length, early, mid, late, gap: moved(r, 1, 0), pub: r.pub }) })
    expect(r.f.length, "premise: 40 or more points of the way read on screen").toBeGreaterThanOrEqual(40)
    expect(r.pub && r.pub.path, "the frame published the way it pulses: the main node to the hovered one").toEqual(way)
    expect(mid.n, `halfway through a pulse, a dash lights the way (${JSON.stringify(mid)})`).toBeGreaterThanOrEqual(8)
    expect([early.n >= 4, late.n >= 4], `and early and late in it (${JSON.stringify([early, late])})`).toEqual([true, true])
    expect(early.at!, `early in its travel the dash is near the main node (${early.at})`).toBeLessThan(0.35)
    expect(late.at!, `late in it, near the hovered node (${late.at})`).toBeGreaterThan(0.65)
    expect(early.at! < mid.at! && mid.at! < late.at!, `it travels from the main node to the hovered one (${[early.at, mid.at, late.at]})`).toBe(true)
    expect(moved(r, 1, 0), "between two pulses the way is as it was the instant the mouse came to rest: nothing drawn").toBe(0)
    // the mouse to the empty map: the light goes, and with it the pulse: at the same 14 instants the way is as it was before
    // the mouse came
    const p = await emptyPoint(page)
    expect(p, "premise: a point of empty map").not.toBeNull()
    await page.mouse.move(p!.x, p!.y); await j.advance(100)
    const after = await along(page, way, ats)
    // the points both reads hold: the names are laid out anew by a hover, so one may stand by the way in one read only (the way runs
    // past one since the lines go orb to orb, v1.416.3), and the points under a name are never read
    const both = after.f.map((x, k) => [k, before.f.indexOf(x)]).filter(([, b]) => b >= 0)
    expect(both.length, `premise: 40 or more points read both times (of ${before.f.length} and ${after.f.length})`).toBeGreaterThanOrEqual(40)
    const worst = Math.max(...ats.map((_, i) => Math.max(0, ...both.map(([k, b]) => Math.abs(after.v[i][k] - before.v[i][b])))))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ leftWorst: worst, pub: after.pub }) })
    // (24, a dash: two reads seconds apart differ by a unit of anti-aliasing at most, measured 0 and 1; a pulse left running, 407)
    expect([after.pub, worst < 24], `the mouse gone: no pulse published, and over a whole cycle no dash where there was none before the mouse came (${worst})`).toEqual([null, true])
  })

  test("the pulse: none to a node with no way from the main node, though it is lit", async ({ page }) => {
    const j = journey(page)
    await mountArticle(page, j)
    const f = await page.evaluate(() => (window as W).__neural.focusIdx)
    const t = await wayTarget(page, "none", f)
    await restOn(page, j, t)
    expect(await page.evaluate(() => (window as W).__neural._lastHoverLit), `premise: ${t.id} lit`).toBe(t.idx)
    const r = await along(page, [f, t.idx], [{ rest: true }, { k: 0.2 }, { k: 0.5 }, { k: 0.8 }, { gap: true }])
    const worst = Math.max(...[1, 2, 3, 4].map((x) => moved(r, x, 0)))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, points: r.f.length, worst, pub: r.pub }) })
    expect(r.f.length, "premise: 40 or more points of the straight line to it read on screen").toBeGreaterThanOrEqual(40)
    expect([r.pub, worst], "no pulse published, and nothing travels toward it at any moment of a pulse").toEqual([null, 0])
  })

  // THE ROLL'S PULSE (U272 b). Over a running roll nothing is lit (ESC2), but a mouse resting on one of the moves the hand
  // deals from where you stand is sent the pulse from there: the dash, its timing and its way as the hover's, and nothing else
  test("the roll's pulse: a resting mouse on one of your dealt moves is sent the dash from where you stand, every few seconds, nothing lit; it stops when the mouse leaves", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    const s = await dealt(page)
    const t = await wayTarget(page, "edge", s.cur, s.opts)
    const way = [s.cur, t.idx]
    // the way before the mouse comes, at 14 instants 0.2 s apart (a pulse's whole cycle), 20 s ahead of the clock
    const T = await page.evaluate(() => (window as W).__neural.now + 20), ats = Array.from({ length: 14 }, (_, i) => ({ at: T + i * 0.2 }))
    const before = await along(page, way, ats)
    await restOn(page, j, t)
    expect(await page.evaluate((i) => { const a = (window as W).__neural; return [a._hover ? a._hover.idx : null, a._pressSelects(i)] }, t.idx), "premise: the mouse rests on a dealt move, where a press would leave the roll").toEqual([t.idx, false])
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a._lastHoverLit, a._lastRollPulse] }), "the frame lit nothing and sent the roll's pulse to it").toEqual([-1, t.idx])
    const L = await lightOf(page, t.idx)
    expect([L.hv, L.ring, L.litEdges], `nothing lit: no glow, no edge (edges read ${L.edges})`).toEqual([-1, 0, 0])
    // frames: 0 the rest, 1 between two pulses, then the pulse 0.2, 0.5 and 0.8 of its travel
    const r = await along(page, way, [{ rest: true }, { gap: true }, { k: 0.2 }, { k: 0.5 }, { k: 0.8 }])
    const [early, mid, late] = [2, 3, 4].map((x) => lit(r, x, 0))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, L: Math.round(r.L), points: r.f.length, early, mid, late, gap: moved(r, 1, 0), pub: r.pub }) })
    expect(r.f.length, "premise: 40 or more points of the way read on screen").toBeGreaterThanOrEqual(40)
    expect(r.pub && r.pub.path, "the frame published the way it pulses: where you stand to the dealt move").toEqual(way)
    expect(mid.n, `halfway through a pulse, a dash lights the way (${JSON.stringify(mid)})`).toBeGreaterThanOrEqual(8)
    expect([early.n >= 4, late.n >= 4], `and early and late in it (${JSON.stringify([early, late])})`).toEqual([true, true])
    expect(early.at! < mid.at! && mid.at! < late.at!, `it travels from where you stand to the move (${[early.at, mid.at, late.at]})`).toBe(true)
    expect(moved(r, 1, 0), "between two pulses the way is as it was the instant the mouse came to rest: nothing drawn").toBe(0)
    const p = await emptyPoint(page)
    expect(p, "premise: a point of empty map").not.toBeNull()
    await page.mouse.move(p!.x, p!.y); await j.advance(100)
    const after = await along(page, way, ats)
    // a name written keeps its place and one the mouse was on is placed afresh (`_planNames`), so the names may cover other points
    // of the way than before (v1.422.0: the first names are placed as the board comes in): read at the points both reads hold
    const both = before.f.map((q: number, k: number) => [k, after.f.indexOf(q)]).filter(([, m]: number[]) => m >= 0)
    expect(both.length, `premise: 40 or more points read both times (${before.f.length} before, ${after.f.length} after)`).toBeGreaterThanOrEqual(40)
    const worst = Math.max(...ats.map((_, i) => Math.max(0, ...both.map(([k, m]: number[]) => Math.abs(after.v[i][m] - before.v[i][k])))))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ leftWorst: worst, pub: after.pub }) })
    expect([after.pub, worst < 24], `the mouse gone: no pulse published, and over a whole cycle no dash where there was none before the mouse came (${worst})`).toEqual([null, true])
  })

  test("the roll's pulse: after its three pulses nothing is left drawn across the hand, and under reduced motion nothing is drawn at all", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    const s = await dealt(page)
    const t = await wayTarget(page, "edge", s.cur, s.opts)
    const way = [s.cur, t.idx]
    await restOn(page, j, t)
    expect(await page.evaluate(() => (window as W).__neural._lastRollPulse), "premise: the roll's pulse sent to the dealt move").toBe(t.idx)
    const r = await along(page, way, [{ rest: true }, { spent: true }, { k: 0.5 }])
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, points: r.f.length, mid: lit(r, 2, 0), spent: moved(r, 1, 0) }) })
    expect(r.f.length, "premise: 40 or more points of the way read on screen").toBeGreaterThanOrEqual(40)
    expect(lit(r, 2, 0).n, "premise: halfway through a pulse, a dash").toBeGreaterThanOrEqual(8)
    expect(moved(r, 1, 0), "its three pulses spent, the mouse still on it: the way as it was at the instant of rest, no still way drawn over the hand").toBe(0)
    // the media query the app reads (`_reducedMotion`): emulateMedia, never the fixture option (CLAUDE.md 6.4)
    await page.emulateMedia({ reducedMotion: "reduce" })
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), "premise: reduced motion asked").toBe(true)
    const rm = await along(page, way, [{ rest: true }, { k: 0.2 }, { k: 0.5 }, { k: 0.8 }, { gap: true }, { spent: true }])
    const worst = Math.max(...[1, 2, 3, 4, 5].map((x) => moved(rm, x, 0)))
    expect(rm.f, "premise: the same points read as with motion allowed").toEqual(r.f)
    const still = moved({ v: [rm.v[0], r.v[0]] }, 0, 1)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ worst, still, pub: rm.pub }) })
    expect([worst, still], "under reduced motion: nothing travels, and the way is as it is with motion allowed at the instant of rest (no still way)").toEqual([0, 0])
    expect(rm.pub, "the frame published the way, with no phase").toEqual({ path: way, k: null })
  })

  // (at the roll's framing every node a way leads to that the hand does not deal, its moves' landings, is off screen: measured,
  // 11 of 11 on 16 Dec 2026, so this reads what the frame published, not pixels along a way; the header's NOT COVERED)
  test("the roll's pulse: none to a node on the map the hand does not deal", async ({ page }) => {
    const j = journey(page)
    await rolling(j)
    const s = await dealt(page)
    const t = await target(page, [s.cur, ...s.opts], 20, true)
    await restOn(page, j, t)
    expect(await page.evaluate((i) => { const a = (window as W).__neural; return [a._hover ? a._hover.idx : null, (a.optionIdxs || []).includes(i), !!a._hover?.m] }, t.idx), "premise: a mouse rests on it, not dealt").toEqual([t.idx, false, true])
    const r = await page.evaluate((i) => { const a = (window as W).__neural; a.draw(); return { lit: a._lastHoverLit, rp: a._lastRollPulse, pub: a._lastHoverPulse, way: a._hoverPath(a.currentPos, i) } }, t.idx)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, way: r.way }) })
    expect([r.lit, r.rp, r.pub], "nothing lit, no roll's pulse sent to it, no pulse published").toEqual([-1, -1, null])
  })

  test("the pulse under reduced motion: nothing travels; the way is drawn still, dashed", async ({ page }) => {
    const j = journey(page)
    // the media query the app reads (`_reducedMotion`): emulateMedia, never the fixture option (CLAUDE.md 6.4)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await mountArticle(page, j)
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), "premise: reduced motion asked").toBe(true)
    const f = await page.evaluate(() => (window as W).__neural.focusIdx)
    const t = await wayTarget(page, "edge", f)
    await restOn(page, j, t)
    expect(await page.evaluate(() => (window as W).__neural._lastHoverLit), `premise: ${t.id} lit`).toBe(t.idx)
    const frames: Fr[] = [{ rest: true }, { k: 0.2 }, { k: 0.5 }, { k: 0.8 }, { gap: true }]
    const still = await along(page, [f, t.idx], frames)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const moving = await along(page, [f, t.idx], [{ rest: true }])
    await page.emulateMedia({ reducedMotion: "reduce" })
    const worst = Math.max(...[1, 2, 3, 4].map((x) => moved(still, x, 0)))
    // the still line: the reduced frame minus the same instant with motion allowed, the mouse just come to rest (no pulse yet)
    const line = lit({ f: still.f, v: [still.v[0], moving.v[0]] }, 0, 1)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, points: still.f.length, worst, line, pub: still.pub }) })
    expect(still.f.length, "premise: 40 or more points of the way read on screen").toBeGreaterThanOrEqual(40)
    expect(worst, "nothing travels: the way is the same at every moment of what would be a pulse").toBe(0)
    expect(line.n / line.of, `the way is drawn, still and dashed, from the instant of rest (${JSON.stringify(line)})`).toBeGreaterThanOrEqual(0.3)
    expect(line.n / line.of, `dashed, not solid (${JSON.stringify(line)})`).toBeLessThan(0.9)
    expect(still.pub, "the frame published the way, still (no phase)").toEqual({ path: [f, t.idx], k: null })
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
