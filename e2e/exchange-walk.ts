import { expect, type Page } from "@playwright/test"
import type { journey } from "./dsl"

/**
 * A MOVE PLAYED FROM THE HAND TO ITS LANDING, READ FRAME BY FRAME (v1.430.12). One move can keep a rule that its neighbours in the same
 * hand break: where a move lies on the map decides where the camera goes, and its card may lie over the place it lands on. So a claim
 * about an exchange is asked of a whole hand (camera-continuity.spec.ts) or of the moves that broke it (roll-motions.spec.ts).
 *
 * WHAT IS LIT IS READ OFF THE PAINT: every place that shines is a disc in a coloured gradient round its orb (the resting glow, an arrival's
 * bloom), or wears the mark of the place you stand on, which the map draws while no light travels. The travelling light itself is a white disc.
 */
export type Place = { who: "left" | "move" | "end"; a: number; lo: number; xl: number; xr: number }
/** `at`: which of the three the light stands on, null while it travels */
export type WalkFrame = { t: number; at: Place["who"] | null; W: number; H: number; cx: number; cy: number; vw: number; rows: number | null; lit: Place[]
  /** seconds since the landing's lights set off, how many of them have arrived, and each line's arrowheads: how strong, and whether its light is under way */
  land: number | null; arrived: number; heads: { b: number; o: number; run: boolean }[] }
export type Walked = { move: string; to: string; hand: number; frames: WalkFrame[] }

/** the transitions a side of a position is dealt, by name */
export const movesOf = (page: Page, seat: string, role: "top" | "bottom"): Promise<string[]> => page.evaluate(({ seat, role }) => {
  const a = (window as any).__neural, i = a.nodes.findIndex((n: any) => n.ty === "positions" && n.role === role && a.posFamily(n.t) === seat)
  return a.optionsFor(i, role).filter((o: any) => o.node.ty === "transitions").map((o: any) => o.node.t)
}, { seat, role })

/** `move` works, and is read until `after` seconds past the landing and half a second (30 frames) past its light's arrival there. */
export const walk = async (page: Page, j: ReturnType<typeof journey>, seat: string, role: "top" | "bottom", move: string, after = 1.2): Promise<Walked> => {
  for (const [tag, v] of Object.entries({ "ai-skill": .5, "max-moves": .99, "opp-finish": .99, role: 0 })) await j.rig(tag, Array(4).fill(v))
  await page.evaluate(({ seat, role }) => {
    const a = (window as any).__neural
    a.rollFromPosition(a.nodes.findIndex((n: any) => n.ty === "positions" && n.role === role && a.posFamily(n.t) === seat), undefined, role)
  }, { seat, role })
  await expect.poll(async () => { await j.advance(100); return page.evaluate(() => { const a = (window as any).__neural; return (a.optionIdxs || []).length > 0 && a._arriveGlideUntil == null && !a._staged }) }, { timeout: 30_000, message: `premise: ${seat} ${role} has its hand` }).toBe(true)
  await page.evaluate(() => (window as any).__neural.setPaused(false))
  await j.advance(2800)
  const r = await page.evaluate(async ({ move, after }) => {
    const a = (window as any).__neural, g = a._wayG, G = Object.getPrototypeOf(g), c = a.ctx, C = Object.getPrototypeOf(c)
    const card = (a._optionCards || []).find((q: any) => !q.opt.threat && q.opt.node.t === move); if (!card) return null
    let k = 0, ways: { b: number; o: number }[] = [], discs: { x: number; y: number; a: number }[] = []
    g.clearRect = function (...x: any[]) { k = 0; ways = []; return G.clearRect.apply(this, x) }
    g.fill = function (...x: any[]) { const w = a._ways[k++]; if (w) ways.push({ b: w.n.idx, o: Number(/rgba\(.*, *([\d.]+)\)/.exec(this.fillStyle)?.[1] ?? 1) }); return G.fill.apply(this, x) }
    c.createRadialGradient = function (...x: any[]) {
      const q = C.createRadialGradient.apply(this, x), d = { x: x[0], y: x[1], a: 0 }; discs.push(d)
      q.addColorStop = function (at: number, col: string) { if (at === 0 && !/^rgba\(255, ?255, ?255/.test(col)) d.a = Number(/([\d.e-]+)\)$/.exec(col)?.[1] ?? 1); return CanvasGradient.prototype.addColorStop.call(this, at, col) }
      return q
    }
    const shown = (el: any) => el && el.offsetHeight && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden" && +getComputedStyle(el).opacity > 0.05
    const left = a.focusIdx, x0 = a.now, frames: any[] = []; let t0: number | null = null, lights: any[] = []
    const read = () => {
      const W = a.W, H = a.H, s = W / a.cam.vw, nodeK = Math.max(0.4, Math.min(1, a.cam.vw / (a.graphW * 0.5)))
      const place = (who: string, i: number) => {   // a place's silhouette is its pair's, as in camera-continuity.spec.ts
        const n = a.nodes[i], p = { who, a: Math.max(0, !a.pulse && a.focusIdx === i ? 1 : 0, ...discs.filter((d) => Math.abs(d.x - n.x) < .01 && Math.abs(d.y - a._LY(n)) < .01).map((d) => d.a)), lo: -1e9, xl: 1e9, xr: -1e9 }
        for (const q of [n, n.pi >= 0 ? a.nodes[n.pi] : null]) if (q) { const x = W / 2 + (q.x - a.cam.cx) * s, h = q.r * nodeK * s * 1.6; p.lo = Math.max(p.lo, H / 2 + (a._LY(q) - a.cam.cy) * s + h); p.xl = Math.min(p.xl, x - h); p.xr = Math.max(p.xr, x + h) }
        return p
      }
      const tops = [a._landEl, a._landFilmEl, a._handShown() && a.optionsRef.current].filter(shown).map((el: HTMLElement) => el.getBoundingClientRect().top).filter((y: number) => y > 48)
      // (the light of a move that landed goes on to its place beside the landing's own, over the hand that is there already: `k`, v1.433.0)
      const own = (a.ripples || []).filter((q: any) => !q.k), way = (a.ripples || []).some((q: any) => q.k && !q.done)
      if (t0 == null && own.length && own[0].t0 > x0) { t0 = own[0].t0; lights = own }
      const end = a.currentPos !== left ? a.currentPos : a._execution?.result && a.pulse ? a.pulse.path[a.pulse.path.length - 1] : left
      const ex = a._execution, still = !a.pulse || a.pulse.done, at = ex ? (!still ? null : ex.result ? "end" : a.pulse ? "move" : null) : way ? null : t0 != null ? "end" : frames.length ? null : "left"
      frames.push({ t: a.now - x0, at, W, H, cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw, rows: tops.length ? Math.min(...tops) : null,
        lit: [place("left", left), place("move", card.opt.idx), ...(end !== left ? [place("end", end)] : [])], land: t0 == null ? null : a.now - t0, arrived: lights.filter((q) => q.done).length,
        heads: t0 == null ? [] : ways.map((w) => ({ ...w, run: lights.some((q) => (a._pins?.get(q.b)?.k ?? q.b) === w.b && a.now >= q.t0 && a.now < q.t0 + q.dur) })) })   // (a number on the edge of the map stands for several lines)
    }
    try {
      a._rig.resolve = [0]; a._rig.outcome = Array(16).fill(0)
      a.advance(1000 / 60); read()
      card.card.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" }); a._optPick(card.opt); if (!a._execution) return null
      // (a landing may wait for its hand's win chances or its choices, which take the real time they take: those frames are read, and not counted)
      // (the longest way of ten hands takes 10 s)
      for (let f = 0, waits = 0; f < 1200 && waits < 1500 && !(frames[frames.length - 1].land > after && frames.slice(-30).every((q) => q.at === "end")); ) {
        discs = []; a.advance(1000 / 60); read()
        if (!a._execution && t0 == null) { waits++; await new Promise((r) => setTimeout(r, 16)) } else if (f++ % 4 === 0) await new Promise(requestAnimationFrame)
      }
      return { to: a.nodes[a.currentPos].t, hand: lights.length, frames }
    } finally { delete g.clearRect; delete g.fill; delete c.createRadialGradient }
  }, { move, after })
  expect(r, `premise: ${move} is dealt from ${seat} ${role} and played`).toBeTruthy()
  expect(r!.frames.at(-1)!.land, `premise: ${move} came to its landing`).toBeGreaterThan(after)
  return { move, ...r! } as Walked
}

/**
 * WHERE THE LIGHT IS LIES ABOVE THE CARDS, AND WHERE IT WAS IS OUT. The move from the light's arrival until it leaves, then the place it
 * leads to; the place you left from the light's arrival at the move until the landing (a move that leads back to it is asked nothing).
 * NOT ASKED: the first 0.7 s, in which the place you leave drains into the light while the camera already goes; and the bloom of the
 * move, which fades by itself after the light has gone on. `read` counts the frames asked, for the caller to refuse a zero.
 */
export const lightRule = ({ move, frames }: Walked) => {
  const read = { move: 0, end: 0, out: 0 }, wrong: string[] = [], from = frames.findIndex((f) => f.at === "move"), px = (n: number) => n.toFixed(0)
  for (const who of ["move", "end"] as const) {
    const asked = frames.flatMap((f) => (f.at === who && f.rows != null ? f.lit.filter((p) => p.who === who && p.xr > 0 && p.xl < f.W).map((p) => ({ t: f.t, by: p.lo - f.rows! })) : [])), low = asked.filter((p) => p.by >= -2)
    read[who] = asked.length
    if (low.length) wrong.push(`${move}: the ${who === "move" ? "move" : "landing"} under the cards, ${low.length} of ${asked.length} frames from ${low[0].t.toFixed(2)} s, by ${px(Math.max(...low.map((p) => p.by)))} px`)
  }
  const back = frames.at(-1)!.lit.every((p) => p.who !== "end"), gone = back || from < 0 ? [] : frames.slice(from).filter((f) => f.land == null).map((f) => ({ t: f.t, rows: f.rows, p: f.lit.find((p) => p.who === "left")! })), lit = gone.filter((f) => f.p.a > 0.02)
  read.out = gone.length
  if (lit.length) wrong.push(`${move}: the place you left lit again, ${lit.length} of ${gone.length} frames from ${lit[0].t.toFixed(2)} s, ${lit.filter((f) => f.rows != null && f.p.lo >= f.rows - 2 && f.p.xr > 0).length} of them under the cards`)
  return { read, wrong, back }
}
